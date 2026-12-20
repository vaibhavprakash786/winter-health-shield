import { useLanguage } from '../language'
import { useState } from 'react'
import { apiFetch, identity } from '../api/transport'
import { ist } from '../api/dashboard'
import { accountStorageKey } from '../planner/storage'

async function request(path: string, body = {}) {
  const response = await apiFetch('/api/' + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
  const result = await response.json()
  if (!response.ok) throw Error(result.error || 'Please sign in again.')
  return result
}

export function DeliveryStatus({ email }: { email: string }) {
  const { t, display } = useLanguage()
  const [data, setData] = useState<{ state: string; dispatches: { at: number; status: string }[] }>()
  const [status, setStatus] = useState('')
  async function refresh() {
    setStatus('Checking…')
    setData(undefined)
    try {
      setData(await request('deliveries', { accountEmail: email }))
      setStatus('')
    } catch {
      setStatus('Status unavailable. Please try again.')
    }
  }
  return <section className="panel space-y-3">
    <h2 className="text-xl font-bold">{t("Scheduled email history")}</h2>
    <button className="control bg-ice text-ocean" onClick={refresh}>{t("Check recipient and dispatch status")}</button>
    <p role="status">{display(status || data?.state)}</p>
    {data && <>
      <p>{t("Last 30 days across your contacts. Service acceptance does not confirm inbox delivery.")}</p>
      {!data.dispatches.length && <p>{t("No recorded dispatches.")}</p>}
      {data.dispatches.map((entry, index) =>
        <p key={index}>{display(ist(new Date(entry.at * 1000).toISOString()))} · {display(entry.status)}</p>)}
    </>}
  </section>
}

export default function AccountControls({ email }: { email: string }) {
  const { display, t } = useLanguage()
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function handle(remove: boolean) {
    if (remove && (typed !== email || !window.confirm(display('Permanently delete your login and saved account data?')))) return
    setBusy(true)
    setError('')
    try {
      if (remove) {
        await request('delete', { confirm: typed })
        try {
          const prefix = 'whs.planner.v1.' + accountStorageKey(email) + '.'
          for (const key of Object.keys(localStorage)) if (key.startsWith(prefix)) localStorage.removeItem(key)
        } finally {
          try { await (await identity()).signOut() } finally { window.location.replace('/') }
        }
      } else {
        const data = await request('export', { accountEmail: email })
        const a = document.createElement('a')
        a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
        a.download = 'winter-heart-shield.json'
        a.click()
        window.setTimeout(() => URL.revokeObjectURL(a.href), 30000)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not confirm your request. Please retry.')
    } finally {
      setBusy(false)
    }
  }
  return <details className="panel mt-5">
    <summary className="cursor-pointer text-xl font-bold">{t("Account and privacy")}</summary>
    <div className="mt-4 space-y-4">
      <p>{t("Your download includes private health data. Keep it on a trusted device.")}</p>
      <button disabled={busy} className="control bg-ice text-ocean" onClick={() => handle(false)}>{t("Download account data")}</button>
      <p>{t("Deletion removes your login, profile, saved planner, contact and history. Backups expire separately. Clear browser data on other devices. Sign in again if your session began over five minutes ago.")}</p>
      <label className="block">{t("Type")} {email} {t("to confirm deletion")}
        <input className="entry" value={typed} onChange={e => setTyped(e.target.value)} />
      </label>
      <button disabled={busy || typed !== email} className="control border text-emergency" onClick={() => handle(true)}>{t("Delete my account")}</button>
      {error && <p role="alert">{display(error)}</p>}
    </div>
  </details>
}
