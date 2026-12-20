import { useLanguage } from '../../language'
import { useState, type FormEvent } from 'react'
import { automaticAlerts } from '../../api/transport'
import { Trash2, Users } from 'lucide-react'
import { Choice, Field, emailValid, useSubmission } from '../Fields'
import { useAccount } from '../../AccountProvider'
import type { Notifications } from '../../api/profile'

export default function FamilyContactForm({ saved, onEdit }: { saved: Notifications; onEdit: (editing: boolean) => void }) {
  const { t, display } = useLanguage()
  const { updateNotifications } = useAccount()
  const { errors, busy, submit, validate } = useSubmission()
  const [enabled, setEnabled] = useState(saved.enabled)
  const [email, setEmail] = useState(saved.enabled ? saved.email ?? '' : '')
  const [consent, setConsent] = useState(saved.enabled && saved.consent)
  const [automatic, setAutomatic] = useState(!!(saved.enabled && saved.automatic))
  const [feedback, setFeedback] = useState('')

  function resetFeedback() {
    onEdit(true)
    validate({})
    setFeedback('')
  }

  function disable() {
    resetFeedback()
    submit(async () => {
      await updateNotifications({ enabled: false })
      onEdit(false)
      setEnabled(false)
      setEmail('')
      setAutomatic(false); setConsent(false)
      setFeedback('Notifications disabled. Contact and consent cleared.')
    })
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!enabled) return disable()
    const next: Record<string, string> = {}
    const address = email.trim()
    if (address && !emailValid(address)) next.recipient = 'Enter a valid email address.'
    if (!consent) next.authorize = 'Give consent or disable notifications before saving.'
    if (!validate(next)) return
    submit(async () => {
      await updateNotifications({ enabled: true, email: address || undefined, consent: true, automatic: automaticAlerts && automatic && !!address })
      onEdit(false)
      setEmail(address)
      setFeedback('Preferences saved.')
    })
  }

  return (
    <section className="panel">
      <h2 className="flex items-center gap-3 text-2xl font-bold"><Users aria-hidden />{t("Family contact")}</h2>
      <p className="my-4 rounded-xl bg-ice p-4 font-semibold text-pine wrap-anywhere">
        {!saved.enabled ? t('Notifications disabled') : saved.email ?
          t('Requested · Unverified contact ·') + ' ' + saved.email : t('Incomplete preference · No recipient configured')}
      </p>
      <form noValidate autoComplete="off" onSubmit={save}>
        <fieldset disabled={busy} className="space-y-4">
          <Choice id="enable" label="Enable family notifications" checked={enabled} onChange={e => {
            resetFeedback()
            setEnabled(e.target.checked)
            setAutomatic(false); setConsent(false)
            setEmail('')
          }} />
          {enabled ? <>
            <Field id="recipient" type="email" label="Family contact email (optional)" value={email}
              placeholder="family@example.com" error={errors.recipient} onChange={e => {
                resetFeedback()
                setEmail(e.target.value)
                setAutomatic(false); setConsent(false)
              }} />
            {automaticAlerts && email && <Choice id="automatic" label="Send a confirmation request and enable scheduled alerts after the recipient accepts."
              checked={automatic} onChange={e => { resetFeedback(); setAutomatic(e.target.checked) }} />}
            <Choice id="authorize" label="I authorize the use of this contact for environmental alerts."
              checked={consent} error={errors.authorize} onChange={e => {
                resetFeedback()
                setConsent(e.target.checked)
                if (saved.enabled && !e.target.checked) {
                  setEnabled(false)
                  setEmail('')
                }
              }} />
          </> : saved.enabled && <p>{t("Saving will remove the contact and revoke consent.")}</p>}
          <div className="flex flex-wrap gap-3">
            <button className="primary" type="submit">{display(busy ? 'Saving…' : 'Save preferences')}</button>
            {saved.enabled && <button type="button" onClick={disable} className="control border border-emergency text-emergency">
              <Trash2 size={20} aria-hidden />{t(saved.email ? 'Remove contact and revoke consent' : 'Revoke consent')}
            </button>}
          </div>
        </fieldset>
        {errors.form && <p role="alert" className="error">{display(errors.form)}</p>}
        <p role="status" className="mt-2 font-semibold text-pine">{display(feedback)}</p>
      </form>
    </section>
  )
}
