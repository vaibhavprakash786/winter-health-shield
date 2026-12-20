import { useLanguage } from '../language'
import AccountControls from '../components/AccountControls'
import { automaticAlerts, cloud } from '../api/transport'
import { Navigate } from 'react-router-dom'
import { useRef, useState, type FormEvent } from 'react'
import { HeartPulse, ArrowRight, Check, Users } from 'lucide-react'
import { conditions, type Condition } from '../api/profile'
import { displayCity } from '../api/dashboard'
import { useAccount } from '../AccountProvider'
import { Choice, Field, emailValid, useSubmission } from '../components/Fields'

const steps = ['Basic information', 'Health information', 'Preferences and review']

function toggleCondition(selected: Condition[], value: Condition) {
  const exclusive = (item: Condition) =>
    item === 'No known conditions' || item === 'Prefer not to disclose'
  if (selected.includes(value)) return selected.filter(item => item !== value)
  return exclusive(value) ? [value] : [...selected.filter(item => !exclusive(item)), value]
}

export default function ProfilePage() {
  const { t, display } = useLanguage()
  const { session, profile, save } = useAccount()
  const [step, setStep] = useState(0)
  const heading = useRef<HTMLHeadingElement>(null)
  const { errors, validate, busy, submit } = useSubmission()
  const [name, setName] = useState(profile?.name ?? session?.name ?? '')
  const [age, setAge] = useState(profile?.age.toString() ?? '')
  const [city, setCity] = useState(profile?.city ?? '')
  const [selected, setSelected] = useState<Condition[]>(profile?.conditions ?? [])
  const [activity, setActivity] = useState(profile?.activity ?? 'No preference')
  const family = profile?.notifications
  const [enabled, setEnabled] = useState(!!family?.enabled)
  const [contact, setContact] = useState(family?.enabled ? family.email ?? '' : '')
  const [consent, setConsent] = useState(!!family?.enabled)

  if (!session) return <Navigate replace to="/login" />

  function move(to: number) {
    validate({})
    setStep(to)
    heading.current?.focus()
  }

  function advance(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next: Record<string, string> = {}
    if (step === 0) {
      if (!/\p{L}/u.test(name)) next.name = 'Enter your name.'
      if (!/^\d+$/.test(age) || Number(age) < 1 || Number(age) > 120)
        next.age = 'Enter an age in whole years from 1 to 120.'
      if (!/\p{L}/u.test(city)) next.city = 'Enter a city name.'
    }
    if (step === 2 && enabled) {
      if (contact.trim() && !emailValid(contact.trim())) next.contact = 'Enter a valid email or leave this blank.'
      if (!consent) next.consent = 'Consent is required to enable this preference.'
    }
    if (!validate(next)) return
    if (step < 2) return move(step + 1)
    submit(() => save({
      name: name.trim(), age: Number(age), city: city.trim(), activity, conditions: selected,
      notifications: enabled && consent
        ? { enabled: true, consent, automatic: automaticAlerts && !!(family?.enabled && family.email === contact.trim() && family.automatic), email: contact.trim() || undefined }
        : { enabled: false },
    }))
  }

  return (
    <section className="panel">
      <h1 className="flex items-center gap-3 text-3xl font-bold">
        <HeartPulse className="shrink-0 text-pine" aria-hidden />{t("Health profile")}
      </h1>
      <p className="my-5 rounded-xl bg-ice p-4"><strong>{display(cloud ? 'Saved in AWS.' : 'Saved locally without database encryption.')}</strong>
        {t("The advisory engine uses age, conditions and outdoor preference for reminders. Live lookup sends the city to Open-Meteo.")}</p>
      <div aria-hidden className="mb-4 flex gap-2">
        {steps.map((title, i) => (
          <span key={title} className={`h-2 flex-1 rounded-full ${i <= step ? 'bg-pine' : 'bg-blue-100'}`} />
        ))}
      </div>
      <h2 ref={heading} tabIndex={-1} className="mb-5 text-2xl font-bold" aria-live="polite">
        <span className="eyebrow">{t("Step")} {display(step + 1)} {t("of 3")}</span>{display(steps[step])}
      </h2>
      <form onSubmit={advance} noValidate autoComplete="off">
        <fieldset disabled={busy} className="space-y-4">
          {step === 0 && <>
            <Field label="Full name" id="name" required value={name} error={errors.name}
              onChange={e => setName(e.target.value)} />
            <Field label="Age" id="age" required inputMode="numeric" value={age} error={errors.age}
              onChange={e => setAge(e.target.value)} />
            <Field label="City" id="city" required value={city} error={errors.city}
              onChange={e => setCity(e.target.value)} />
            <p>{t("City will help match local weather and air quality to your profile. No street address is needed.")}</p>
          </>}
          {step === 1 && <>
            <p>{t("These optional details will help personalize environmental precautions. They do not generate medical diagnoses.")}</p>
            <fieldset>
              <legend className="mb-2 font-semibold">{t("Select any that apply (optional)")}</legend>
              {conditions.map(item => (
                <Choice key={item} id={'condition-' + conditions.indexOf(item)} label={item}
                  checked={selected.includes(item)} onChange={() => setSelected(toggleCondition(selected, item))} />
              ))}
            </fieldset>
          </>}
          {step === 2 && <>
            <label className="block font-semibold">{t("Preferred outdoor activity time")}
              <select className="entry mt-1" value={activity} onChange={e => setActivity(e.target.value)}>
                {['No preference', 'Morning', 'Afternoon', 'Evening'].map(time => <option key={time} value={time}>{display(time)}</option>)}
              </select>
            </label>
            <div className="space-y-3 rounded-xl border border-blue-200 p-4">
              <h3 className="flex items-center gap-2 font-bold"><Users aria-hidden /> {t("Family notifications")}</h3>
              <p>{t("Review a draft in Family care and send it from your email app.")}</p>
              <Choice id="family" label="Enable family notifications" checked={enabled}
                onChange={e => { setEnabled(e.target.checked); setConsent(false); setContact('') }} />
              {enabled && <>
                <Field id="contact" type="email" label="Family contact email (optional)" error={errors.contact}
                  value={contact} onChange={e => { setContact(e.target.value); setConsent(false) }} />
                <Choice id="consent" required label="I consent to using this family contact for alerts."
                  checked={consent} error={errors.consent} onChange={e => setConsent(e.target.checked)} />
              </>}
            </div>
            <div className="rounded-xl bg-ice p-4 wrap-anywhere">
              <h3 className="mb-2 font-bold text-pine">{t("Review your profile")}</h3>
              <p>{name} {t("· Age")} {display(age)} · {displayCity(city)}</p>
              <p>{t("Health information —")} {display(selected.map(value => display(value)).join(', ') || 'Left blank')}</p>
              <p>{t("Outdoor time —")} {display(activity)}</p>
              <p>{t("Family alerts —")} {enabled ? contact.trim() || t('Requested without email') : t('Off')}</p>
            </div>
          </>}
          <div className="flex flex-wrap justify-end gap-3 pt-3">
            {step > 0 && <button className="control mr-auto border border-ocean text-ocean" type="button"
              onClick={() => move(step - 1)}>{t("Back")}</button>}
            <button className="primary" type="submit">
              {step < 2 ? <>{t("Continue")} <ArrowRight aria-hidden /></> :
                <>{display(busy ? 'Saving…' : 'Confirm and save')} <Check aria-hidden /></>}
            </button>
          </div>
        </fieldset>
      </form>
      {cloud && <AccountControls email={session.email} />}
      {errors.form && <p role="alert" className="error">{display(errors.form)}</p>}
    </section>
  )
}
