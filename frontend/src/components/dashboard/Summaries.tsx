import { automaticAlerts } from '../../api/transport'
import { Phone, Users, UserRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { HealthProfile } from '../../api/profile'

export function ProfileSummary({ profile }: { profile: HealthProfile }) {
  const { notifications } = profile
  return (
    <div className="grid gap-5 md:grid-cols-2">
      <section className="panel wrap-anywhere">
        <h2 className="mb-3 flex items-center gap-2 text-xl font-bold"><UserRound aria-hidden />Your profile</h2>
        <p>{profile.name} · Age {profile.age} · {profile.city}</p>
        <p>Outdoor time · {profile.activity}</p>
        <details>
          <summary className="cursor-pointer py-3">Health information</summary>
          <p>{profile.conditions.join(', ') || 'Not disclosed'}</p>
        </details>
        <Link className="control text-ocean underline" to="/profile">Edit profile</Link>
      </section>
      <section className="panel">
        <h2 className="mb-3 flex items-center gap-2 text-xl font-bold"><Users aria-hidden />Family notifications</h2>
        <p className="font-semibold text-pine">{notifications.enabled ? 'Family sharing enabled' : 'Notifications disabled'}</p>
        {notifications.enabled && !notifications.email && <p>Contact information not provided.</p>}
        {notifications.enabled && notifications.email && <p>Contact configured · Unverified</p>}
        <p>{automaticAlerts && notifications.enabled && notifications.automatic
          ? 'Scheduled email requires recipient confirmation.' : 'No messages are sent automatically.'}</p>
        <Link className="control text-ocean underline" to="/family">View family care</Link>
      </section>
    </div>
  )
}

export function EmergencyCard() {
  return (
    <section className="panel border-red-200">
      <h2 className="text-xl font-bold text-emergency">Medical emergency?</h2>
      <p>Call immediately. Do not wait for a dashboard advisory.</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <a href="tel:112" className="control bg-emergency text-white"><Phone aria-hidden />Call 112 in India</a>
        <Link className="control text-ocean underline" to="/emergency">Emergency assistance page</Link>
      </div>
    </section>
  )
}
