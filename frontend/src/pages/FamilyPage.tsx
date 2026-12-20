import { useLanguage } from '../language'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { DeliveryStatus } from '../components/AccountControls'
import { automaticAlerts } from '../api/transport'
import { ShieldCheck } from 'lucide-react'
import { useAccount } from '../AccountProvider'
import { EnvironmentalPanel, RefreshForecast } from '../context/EnvironmentalProvider'
import FamilyContactForm from '../components/family/FamilyContactForm'
import NotificationPreview from '../components/family/NotificationPreview'
import AlertHistory from '../components/family/AlertHistory'
import { emailValid } from '../components/Fields'

export default function FamilyPage() {
  const { t } = useLanguage()
  const { profile, history, session } = useAccount()
  const [records, setRecords] = useState(history.list)
  const [editing, setEditing] = useState(false)
  const settings = profile?.notifications
  const recipient = settings?.enabled && settings.consent ? settings.email : undefined

  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-bold">{t("Family care")}</h1>
      <div className="rounded-2xl bg-navy p-6 text-white">
        <h2 className="flex items-center gap-3 text-xl font-bold"><ShieldCheck aria-hidden />{t("Review before sending")}</h2>
        <p className="mt-2">{t("Save a trusted contact and open your current advisory in your email app.")} {t(automaticAlerts ? 'Scheduled emails require separate consent and recipient confirmation.' : 'You decide when to send it.')}</p>
      </div>
      {!settings ? <section className="panel">
        <h2 className="mb-4 text-2xl font-bold">{t("Set up your profile first")}</h2>
        <Link to="/profile" className="primary">{t("Create profile")}</Link>
      </section> : <>
        <FamilyContactForm saved={settings} onEdit={setEditing} />
        {automaticAlerts && session && !editing && <DeliveryStatus email={session.email} key={JSON.stringify(settings)} />}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <Link className="control text-ocean underline" to="/profile">{t("Edit health profile")}</Link>
          <RefreshForecast />
        </div>
        {editing || !recipient || !emailValid(recipient) ?
          <p className="panel">{t("Save a valid contact and consent to preview an email.")}</p> :
          <EnvironmentalPanel activity={profile.activity}>
            {({ advisory, meta }) => <NotificationPreview recipient={recipient} city={meta.city}
              advisory={advisory} clock={meta.clock} onPreview={(item, clock) => {
                history.record(item, clock)
                setRecords(history.list())
              }} />}
          </EnvironmentalPanel>}
        <AlertHistory records={records} />
      </>}
    </div>
  )
}
