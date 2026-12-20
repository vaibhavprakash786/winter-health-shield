import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import Hero from '../components/landing/Hero'
import { ProblemSection, FeaturesSection, HowItWorks } from '../components/landing/Overview'
import { useAccount } from '../AccountProvider'

function CallToAction() {
  const { session } = useAccount()
  if (session) return null
  return (
    <section className="block-space wrap text-center">
      <h2 className="heading">Make a winter plan of your own</h2>
      <p>Save a city and your preferred time outdoors for personalized forecasts.</p>
      <Link className="primary mt-7" to="/register">Get started <ArrowRight aria-hidden /></Link>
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
