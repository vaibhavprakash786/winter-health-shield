import { useState, type FormEvent } from 'react'
import { Trash2, Users } from 'lucide-react'
import { Choice, Field, emailValid, useSubmission } from '../Fields'
import { useDemo } from '../../DemoProvider'
import type { Notifications } from '../../api/demo'

export default function FamilyContactForm({ saved, onEdit }: { saved: Notifications; onEdit: (editing: boolean) => void }) {
  const { updateNotifications } = useDemo()
  const { errors, busy, submit, validate } = useSubmission()
  const [enabled, setEnabled] = useState(saved.enabled)
  const [email, setEmail] = useState(saved.enabled ? saved.email ?? '' : '')
  const [consent, setConsent] = useState(saved.enabled && saved.consent)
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
      setConsent(false)
      setFeedback('Notifications disabled. Contact and consent cleared.')
    })
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!enabled) return disable()
    const next: Record<string, string> = {}
    const address = email.trim()
    if (address && !emailValid(address)) next.recipient = 'Enter a valid fictional email address.'
    if (!consent) next.authorize = 'Give consent or disable notifications before saving.'
    if (!validate(next)) return
    submit(async () => {
      await updateNotifications({ enabled: true, email: address || undefined, consent: true })
      onEdit(false)
      setEmail(address)
      setFeedback('Demo preferences saved.')
    })
  }

  return (
    <section className="panel">
      <h2 className="flex items-center gap-3 text-2xl font-bold"><Users aria-hidden />Family contact</h2>
      <p className="my-4 rounded-xl bg-ice p-4 font-semibold text-pine wrap-anywhere">
        {!saved.enabled ? 'Notifications disabled' : saved.email ?
          'Requested · Unverified contact · ' + saved.email : 'Incomplete preference · No recipient configured'}
      </p>
      <form noValidate autoComplete="off" onSubmit={save}>
        <fieldset disabled={busy} className="space-y-4">
          <Choice id="enable" label="Enable family notifications" checked={enabled} onChange={e => {
            resetFeedback()
            setEnabled(e.target.checked)
            setConsent(false)
            setEmail('')
          }} />
          {enabled ? <>
            <Field id="recipient" type="email" label="Family contact email (optional)" value={email}
              placeholder="family@example.com" error={errors.recipient} onChange={e => {
                resetFeedback()
                setEmail(e.target.value)
                setConsent(false)
              }} />
            <Choice id="authorize" label="I authorize the use of this fictional contact for environmental alerts."
              checked={consent} error={errors.authorize} onChange={e => {
                resetFeedback()
                setConsent(e.target.checked)
                if (saved.enabled && !e.target.checked) {
                  setEnabled(false)
                  setEmail('')
                }
              }} />
          </> : saved.enabled && <p>Saving will remove the contact and revoke consent.</p>}
          <div className="flex flex-wrap gap-3">
            <button className="primary" type="submit">{busy ? 'Saving…' : 'Save preferences'}</button>
            {saved.enabled && <button type="button" onClick={disable} className="control border border-emergency text-emergency">
              <Trash2 size={20} aria-hidden />{saved.email ? 'Remove contact and revoke consent' : 'Revoke consent'}
            </button>}
          </div>
        </fieldset>
        {errors.form && <p role="alert" className="error">{errors.form}</p>}
        <p role="status" className="mt-2 font-semibold text-pine">{feedback}</p>
      </form>
    </section>
  )
}
