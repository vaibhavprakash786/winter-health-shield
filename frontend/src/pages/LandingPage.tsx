import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import Hero from '../components/landing/Hero'
import { ProblemSection, FeaturesSection, HowItWorks } from '../components/landing/Overview'
import AdvisoryPreview from '../components/landing/AdvisoryPreview'

function CallToAction() {
  return (
    <section className="block-space wrap text-center">
      <h2 className="heading">Make a winter plan of your own</h2>
      <p>Creating your health profile will be the first step. Registration is coming soon.</p>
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
      <AdvisoryPreview />
      <CallToAction />
    </div>
  )
}
