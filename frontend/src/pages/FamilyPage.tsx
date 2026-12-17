import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ShieldCheck } from 'lucide-react'
import { useDemo } from '../DemoProvider'
import { EnvironmentalPanel, ScenarioSelector } from '../context/EnvironmentalProvider'
import FamilyContactForm from '../components/family/FamilyContactForm'
import NotificationPreview from '../components/family/NotificationPreview'
import AlertHistory from '../components/family/AlertHistory'
import { emailValid } from '../components/Fields'

export default function FamilyPage() {
  const { profile, history } = useDemo()
  const [records, setRecords] = useState(history.list)
  const [editing, setEditing] = useState(false)
  const settings = profile?.notifications
  const recipient = settings?.enabled && settings.consent ? settings.email : undefined

  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-bold">Family care</h1>
      <div className="rounded-2xl bg-navy p-6 text-white">
        <h2 className="flex items-center gap-3 text-xl font-bold"><ShieldCheck aria-hidden />Demo only · No messages are sent</h2>
        <p className="mt-2">You control optional family alerts. Use fictional email addresses only.
          Real delivery would require recipient authorization and verification.
          Refreshing or logging out clears this demo.</p>
      </div>
      {!settings ? <section className="panel">
        <h2 className="mb-4 text-2xl font-bold">Set up your demo profile first</h2>
        <Link to="/profile" className="primary">Create profile</Link>
      </section> : <>
        <FamilyContactForm saved={settings} onEdit={setEditing} />
        <div className="flex flex-wrap items-end justify-between gap-4">
          <Link className="control text-ocean underline" to="/profile">Edit health profile</Link>
          <ScenarioSelector />
        </div>
        {editing || !recipient || !emailValid(recipient) ?
          <p className="panel">Save a valid fictional contact and consent to preview an email.</p> :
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
