import { useLanguage } from '../language'
import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import Hero from '../components/landing/Hero'
import { ProblemSection, FeaturesSection, HowItWorks } from '../components/landing/Overview'
import { useAccount } from '../AccountProvider'

function CallToAction() {
  const { t } = useLanguage()
  const { session } = useAccount()
  if (session) return null
  return (
    <section className="block-space wrap text-center">
      <h2 className="heading">{t("Make a winter plan of your own")}</h2>
      <p>{t("Save a city and your preferred time outdoors for personalized forecasts.")}</p>
      <Link className="primary mt-7" to="/register">{t("Get started")} <ArrowRight aria-hidden /></Link>
    </section>
  )
}

export default function LandingPage() {
  return (
    <div className="bg-white">
      <Hero />
      <ProblemSection />
      <FeaturesSection />
      <HowItWorks />

      <CallToAction />
    </div>
  )
}
