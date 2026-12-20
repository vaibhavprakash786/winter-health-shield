import { useLanguage } from '../language'
import { useState } from 'react'
import { identity } from '../api/transport'
import { Field, useSubmission } from './Fields'

export default function Recover() {
  const { t, display } = useLanguage()
  const [email, sent] = useState('')
  const [done, finish] = useState(false)
  const { submit, busy, errors } = useSubmission()
  return <details className="mt-4">
    <summary className="cursor-pointer py-2 font-bold text-ocean">{t("Forgot your password?")}</summary>
    {done ? <p role="status">{t("Password updated. Sign in above.")}</p> :
      <form className="space-y-3" onSubmit={e => {
        e.preventDefault()
        const fields = new FormData(e.currentTarget)
        submit(async () => {
          const auth = await identity()
          if (!email) {
            const username = String(fields.get('address')).trim().toLowerCase()
            await auth.resetPassword({ username })
            sent(username)
          } else {
            await auth.confirmResetPassword({ username: email,
              confirmationCode: String(fields.get('pin')).trim(), newPassword: String(fields.get('replacement')) })
            finish(true)
          }
        })
      }}>
        {!email ? <Field label="Recovery email" id="address" name="address" required type="email" /> : <>
          <Field label="Recovery code" id="pin" name="pin" required />
          <Field label="New password" id="replacement" name="replacement" minLength={12} type="password" required />
        </>}
        {errors.form && <p role="alert" className="error">{display(errors.form)}</p>}
        <button className="primary" disabled={busy}>{display(email ? 'Update password' : 'Send recovery code')}</button>
      </form>}
  </details>
}
