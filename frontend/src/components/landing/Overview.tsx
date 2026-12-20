import { useLanguage } from '../../language'
import { ThermometerSnowflake, Wind, CalendarClock, CloudSun,
  HeartPulse, Users, Phone, AirVent, Snowflake } from 'lucide-react'

const reasons = [
  { icon: ThermometerSnowflake, title: 'Cold and circulation',
    text: 'Cold can narrow blood vessels and raise blood pressure. That can make the heart work harder, especially for people with heart conditions.' },
  { icon: Wind, title: 'The air we breathe',
    text: 'Fine particles in polluted air can affect the heart and lungs. Older adults can be especially sensitive to these effects.' },
  { icon: CalendarClock, title: 'Time to adjust',
    text: 'Knowing about a cold morning or poor air quality in advance gives you time to change plans or arrange a check-in.' },
]

export function ProblemSection() {
  const { t, display } = useLanguage()
  return (
    <section className="wrap block-space">
      <p className="eyebrow">{t("Why winter matters")}</p>
      <h2 className="heading">{t("How winter can affect your heart")}</h2>
      <div className="mt-10 grid gap-8 md:grid-cols-3 md:divide-x md:divide-blue-100">
        {reasons.map(({ icon: Icon, title, text }) => (
          <div className="md:pr-6" key={title}>
            <Icon aria-hidden size={38} className="text-ocean"/>
            <h3 className="mt-4 mb-2 text-2xl font-bold">{display(title)}</h3>
            <p>{display(text)}</p>
          </div>
        ))}
      </div>
      <div className="links mt-6 flex flex-wrap gap-x-6 text-base text-ocean underline">
        <a href="https://www.bhf.org.uk/informationsupport/support/practical-support/will-cold-weather-affect-my-heart-condition">
          {t("British Heart Foundation — Cold weather and your heart")}
        </a>
        <a href="https://www.epa.gov/pmcourse/frequent-questions-about-particle-pollution">
          {t("US EPA — Particle pollution and health")}
        </a>
      </div>
    </section>
  )
}

const features = [
  { icon: CloudSun, title: 'Walk comparison', text: 'Compare two start times for the same half-hour walk.' },
  { icon: AirVent, title: 'Air quality awareness', text: 'Check the reading, its scale and when it was recorded.' },
  { icon: HeartPulse, title: 'Personalized precautions', text: 'Get practical suggestions based on local conditions and your health profile.' },
  { icon: Snowflake, title: 'Advance cold-spell warnings', text: 'Find out when unusual cold is expected and how long it may last.' },
  { icon: Users, title: 'Family check-in', text: 'Review a local advisory and share it from your email app.' },
  { icon: Phone, title: 'Emergency assistance', text: 'Available now — use the emergency phone link to call 112 in India.' },
]

function FeatureCard({ icon: Icon, title, text }: typeof features[number]) {
  const { display } = useLanguage()
  return (
    <li className="panel">
      <Icon size={52} aria-hidden className="rounded-2xl bg-teal-50 p-3 text-pine"/>
      <h3 className="mt-5 mb-2 text-xl font-bold">{display(title)}</h3>
      <p>{display(text)}</p>
    </li>
  )
}

export function FeaturesSection() {
  const { t } = useLanguage()
  return (
    <section id="features" tabIndex={-1} className="bg-ice">
      <div className="wrap block-space">
        <p className="eyebrow">{t("Features")}</p>
        <h2 className="heading">{t("Support for everyday winter decisions")}</h2>
        <p>{t("Emergency calling is available without an account. Choose a forecast date to compare two outings.")}</p>
        <ul className="mt-9 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {features.map(feature => <FeatureCard key={feature.title} {...feature} />)}
        </ul>
      </div>
    </section>
  )
}

const steps = [
  'Create a basic health profile with the details you choose to share.',
  'Monitor local weather and air quality in one place.',
  'See personalized precautions for the conditions ahead.',
  'Check advance alerts in time to adjust your plans.',
]

export function HowItWorks() {
  const { t, display } = useLanguage()
  return (
    <section id="how-it-works" tabIndex={-1} className="wrap block-space">
      <p className="eyebrow">{t("How it works")}</p>
      <h2 className="heading">{t("From your profile to an early warning")}</h2>
      <ol className="steps mt-10 grid md:grid-cols-4">
        {steps.map((step, index) => (
          <li key={step} className="relative flex gap-4 pb-7 md:flex-col md:pr-6">
            <span aria-hidden className="z-10 grid size-12 shrink-0 place-items-center rounded-full bg-ocean text-xl font-bold text-white">
              {display(index + 1)}
            </span>
            {display(step)}
          </li>
        ))}
      </ol>
    </section>
  )
}
