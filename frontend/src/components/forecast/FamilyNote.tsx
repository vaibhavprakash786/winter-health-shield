import { useLanguage } from '../../language'
import { useState } from 'react'
import { Copy } from 'lucide-react'
import type { Metadata } from '../../api/dashboard'

export default function FamilyNote({ meta, date, usual, alternative }: {
  meta?: Metadata; date: string; usual: string; alternative: string
}) {
  const { t, display, language } = useLanguage()
  const [override, change] = useState<boolean>()
  const hindi = override ?? (language === 'hi-IN')
  const [status, setStatus] = useState('')
  const demo = meta?.simulated !== false
  const stamp = new Date(date).toLocaleDateString(hindi ? 'hi-IN' : 'en-IN',
    { timeZone: 'Asia/Kolkata', dateStyle: 'long' })
  const place = [meta?.city, stamp, 'IST'].filter(Boolean).join(' · ')
  const note = hindi
    ? `${demo ? 'सिर्फ़ उदाहरण · ' : ''}${place}\n30 मिनट की सैर के दो विकल्प\n${usual}\n${alternative}\nआखिरी आँकड़ा बताता है कि सैर के कितने मिनट चेतावनी के दौरान पड़ते हैं। निकलने से पहले साथ मिलकर मौसम और हवा की गुणवत्ता जाँचें। किसी भी समय सुरक्षा की गारंटी नहीं है।`
    : `${demo ? 'Example only · ' : ''}${place}\nTwo starts for a 30-minute walk\n${usual}\n${alternative}\nMinutes show advisory overlap. Let’s check the weather and air before leaving. Neither time guarantees safety.`
  return <details className="mt-4 border-t border-slate-200 pt-3">
    <summary className="cursor-pointer py-2 font-bold text-ocean">{t("Family note · हिन्दी / English")}</summary>
    <label className="block">{t("Note language")}
      <select className="entry mt-1" value={hindi ? 'hi' : 'en'}
        onChange={e => { change(e.target.value === 'hi'); setStatus('') }}>
        <option value="en">English</option><option lang="hi" value="hi">हिन्दी</option>
      </select>
    </label>
    <p className="my-3 whitespace-pre-line rounded-xl bg-ice p-4 select-text" lang={hindi ? 'hi' : 'en'}>{note}</p>
    <button className="primary" onClick={async () => {
      try {
        await navigator.clipboard.writeText(note)
        setStatus('Copied. Nothing was sent.')
      } catch {
        setStatus('Select the text above to copy it manually.')
      }
    }}><Copy aria-hidden /> {t("Copy note")}</button>
    <p role="status">{display(status)}</p>
  </details>
}
