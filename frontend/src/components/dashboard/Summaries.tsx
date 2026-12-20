import { useLanguage } from '../../language'
import { automaticAlerts } from '../../api/transport'
import { Phone, Users, UserRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { HealthProfile } from '../../api/profile'

export function ProfileSummary({ profile }: { profile: HealthProfile }) {
  const { t, display } = useLanguage()
  const { notifications } = profile
  return (
    <div className="grid gap-5 md:grid-cols-2">
      <section className="panel wrap-anywhere">
        <h2 className="mb-3 flex items-center gap-2 text-xl font-bold"><UserRound aria-hidden />{t("Your profile")}</h2>
        <p>{profile.name} {t("· Age")} {display(profile.age)} · {profile.city}</p>
        <p>{t("Outdoor time ·")} {display(profile.activity)}</p>
        <details>
          <summary className="cursor-pointer py-3">{t("Health information")}</summary>
          <p>{display(profile.conditions.map(value => display(value)).join(', ') || 'Not disclosed')}</p>
        </details>
        <Link className="control text-ocean underline" to="/profile">{t("Edit profile")}</Link>
      </section>
      <section className="panel">
        <h2 className="mb-3 flex items-center gap-2 text-xl font-bold"><Users aria-hidden />{t("Family notifications")}</h2>
        <p className="font-semibold text-pine">{display(notifications.enabled ? 'Family sharing enabled' : 'Notifications disabled')}</p>
        {notifications.enabled && !notifications.email && <p>{t("Contact information not provided.")}</p>}
        {notifications.enabled && notifications.email && <p>{t("Contact configured · Unverified")}</p>}
        <p>{automaticAlerts && notifications.enabled && notifications.automatic
          ? t('Scheduled email requires recipient confirmation.') : t('No messages are sent automatically.')}</p>
        <Link className="control text-ocean underline" to="/family">{t("View family care")}</Link>
      </section>
    </div>
  )
}

export function EmergencyCard() {
  const { t } = useLanguage()
  return (
    <section className="panel border-red-200">
      <h2 className="text-xl font-bold text-emergency">{t("Medical emergency?")}</h2>
      <p>{t("Call immediately. Do not wait for a dashboard advisory.")}</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <a href="tel:112" className="control bg-emergency text-white"><Phone aria-hidden />{t("Call 112 in India")}</a>
        <Link className="control text-ocean underline" to="/emergency">{t("Emergency assistance page")}</Link>
      </div>
    </section>
  )
}
