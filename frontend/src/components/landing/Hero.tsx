import { ArrowRight, ChevronDown, CloudSnow, Snowflake, Clock, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router-dom'
import { example } from '../../data/example'

export default function Hero() {
  return (
    <section className="winter">
      <div className="wrap grid items-center gap-12 py-14 lg:grid-cols-[1.3fr_1fr] lg:py-24">
        <div>
          <p className="eyebrow"><Snowflake aria-hidden /> Winter heart health</p>
          <h1 className="my-6 text-[clamp(2.25rem,4.8vw,4.25rem)] leading-[1.07] font-bold tracking-[-.055em] text-balance">
            A colder tomorrow. <span className="block text-ocean">A more prepared you.</span>
          </h1>
          <p className="max-w-xl text-xl text-slate-700 sm:text-2xl sm:leading-relaxed">
            Personalized winter precautions, advance environmental warnings and connected family care for the people who matter most.
          </p>
          <div className="mt-9 flex flex-wrap gap-4">
            <Link className="primary" to="/register">Get started <ArrowRight aria-hidden /></Link>
            <a className="control border border-ocean bg-white text-ocean hover:bg-ice" href="#how-it-works">
              How it works <ChevronDown aria-hidden />
            </a>
          </div>
        </div>
        <aside aria-label="Advisory preview" className="w-full max-w-[25rem] justify-self-center rounded-3xl border border-white bg-white p-6 shadow-[0_22px_60px_#174e8130] sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-bold">Morning outlook</h2>
            <span className="rounded-full bg-ice px-3 py-1 text-base font-semibold text-ocean">Simulated</span>
          </div>
          <div className="my-5 flex items-center gap-6 text-6xl font-semibold tracking-tight">
            <CloudSnow aria-hidden className="fill-blue-100 text-ocean" size={74} strokeWidth={1.5}/>
            {example.temperature}
          </div>
          <p className="flex items-center gap-2 text-base"><Clock aria-hidden size={19}/>{example.period}</p>
          <div className="my-5 rounded-xl bg-orange-50 p-4">
            <p className="flex items-center gap-2 font-bold text-warning"><TriangleAlert aria-hidden/>Cold spell ahead</p>
            <p className="mt-1">Consider a later walk when it’s warmer.</p>
          </div>
          <a className="inline-flex min-h-12 items-center gap-2 font-bold text-ocean hover:underline" href="#example">
            View sample advisory <ArrowRight aria-hidden size={20}/>
          </a>
        </aside>
      </div>
    </section>
  )
}
