import { useLanguage } from '../language'
import { useState } from 'react'
import { ExternalLink, Hospital, Phone, TriangleAlert } from 'lucide-react'
import { useAccount } from '../AccountProvider'
import { Field } from '../components/Fields'

const signs = [
  'Pain, pressure or discomfort in the chest',
  'Shortness of breath, even without chest discomfort',
  'Discomfort in an arm, shoulder, jaw or back',
  'Cold sweats, nausea or feeling lightheaded',
]

function EmergencyCallCard() {
  const { t } = useLanguage()
  return (
    <section className="rounded-2xl bg-emergency p-5 text-white sm:p-7">
      <h1 className="text-3xl font-bold">{t("Emergency assistance")}</h1>
      <p className="my-4 text-xl">{t("If you suspect a heart attack, call emergency services immediately.")}</p>
      <a className="flex min-h-20 flex-wrap items-center justify-center gap-3 rounded-xl bg-white px-4 py-3 text-2xl font-bold text-emergency focus-visible:outline-white"
        href="tel:112">
        <Phone aria-hidden />{t("Call")} <strong className="text-5xl">112</strong> {t("in India")}
      </a>
      <p className="mt-4 font-semibold">{t("Do not wait for an advisory or delay calling to search for a hospital.")}</p>
    </section>
  )
}

function WarningSigns() {
  const { t, display } = useLanguage()
  return (
    <section className="panel">
      <h2 className="flex items-start gap-3 text-2xl font-bold">
        <TriangleAlert className="mt-1 shrink-0 text-warning" aria-hidden />{t("Possible heart attack warning signs")}
      </h2>
      <ul className="my-5 list-disc space-y-3 pl-6 marker:text-emergency">
        {signs.map(sign => <li key={sign}>{display(sign)}</li>)}
      </ul>
      <p>{t("Symptoms vary. Other signs are possible, and symptoms can start mildly.")}</p>
    </section>
  )
}

function HospitalSearch({ city }: { city: string }) {
  const { t } = useLanguage()
  const [place, setPlace] = useState(city)
  const location = place.trim()
  const valid = /\p{L}/u.test(location) && /^[\p{L}\p{M}\d .,'’()&-]+$/u.test(location)
  const query = encodeURIComponent('Hospitals in ' + location)
  return (
    <section className="panel space-y-4">
      <h2 className="flex items-center gap-3 text-2xl font-bold"><Hospital aria-hidden />{t("Find hospitals")}</h2>
      <p className="font-semibold text-emergency">{t("Call 112 first in an emergency.")}</p>
      <Field id="location" label="City or area" autoComplete="off" value={place} maxLength={100}
        placeholder={t("Enter a city or area")}
        error={!location || valid ? undefined : 'Enter a city or area without personal details.'}
        onChange={event => setPlace(event.target.value)} />
      <p>{t("Use a place name only. Opening the link shares this search with Google Maps, an external service. Hospital availability is not guaranteed.")}</p>
      {valid && <a className="primary" href={`https://www.google.com/maps/search/?api=1&query=${query}`}
        target="_blank" rel="noopener noreferrer">
        {t("Search Google Maps")} <ExternalLink aria-hidden size={20} />
      </a>}
    </section>
  )
}

export default function EmergencyPage() {
  const { t } = useLanguage()
  const { profile } = useAccount()
  return (
    <div className="space-y-5">
      <EmergencyCallCard />
      <WarningSigns />
      <HospitalSearch city={profile?.city ?? ''} />
      <section className="panel">
        <h2 className="text-xl font-bold">{t("Official information")}</h2>
        <div className="links my-3 flex flex-col items-start gap-2 text-ocean underline">
          <a href="https://www.mha.gov.in/emergency-response-support-system-erss">{t("Government of India · Emergency Response Support System")}</a>
          <a href="https://www.heart.org/en/health-topics/heart-attack/warning-signs-of-a-heart-attack">{t("American Heart Association · Heart attack warning signs")}</a>
        </div>
        <p>{t("General information only. Winter Heart Shield cannot diagnose symptoms or replace emergency medical care.")}</p>
      </section>
    </div>
  )
}
