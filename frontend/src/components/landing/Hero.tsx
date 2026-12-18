import { useState } from 'react'
import { ArrowRight, ChevronDown, Snowflake, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router-dom'
import { walkPreview } from '../../data/example'

export default function Hero() {
  const [hour, choose] = useState(walkPreview[0]!)
  return (
    <section className="winter">
      <div className="wrap grid items-center gap-12 py-14 lg:grid-cols-[1.3fr_1fr] lg:py-24">
        <div>
          <p className="eyebrow"><Snowflake aria-hidden /> Winter heart health</p>
          <h1 className="my-6 text-[clamp(2.25rem,4.8vw,4.25rem)] leading-[1.07] font-bold tracking-[-.055em] text-balance">
            Your morning walk, <span className="block text-ocean">an hour or two later?</span>
          </h1>
          <p className="max-w-xl text-xl text-slate-700 sm:text-2xl sm:leading-relaxed">
            Compare temperatures before you step out. See when a cold spell overlaps your plans and preview a note for family.
          </p>
          <div className="mt-7 flex flex-wrap gap-2 sm:gap-4">
            <Link className="primary max-sm:gap-1 max-sm:px-3" to="/register">Get started <ArrowRight aria-hidden /></Link>
            <a className="control max-sm:gap-1 max-sm:px-3 border border-ocean bg-white text-ocean hover:bg-ice" href="#how-it-works">
              How it works <ChevronDown aria-hidden />
            </a>
          </div>
        </div>
        <aside aria-label="Advisory preview" className="w-full max-w-[25rem] justify-self-center rounded-3xl border border-white bg-white p-6 shadow-[0_22px_60px_#174e8130] sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-bold">Walk forecast</h2>
            <span className="rounded-full bg-ice px-3 py-1 text-base font-semibold text-ocean">Simulated</span>
          </div>
          <svg aria-hidden="true" viewBox="0 0 320 116" className="mt-5 w-full rounded-t-2xl bg-sky-50">
            <path stroke="#81acc7" strokeDasharray="4 5" fill="none" d="M38 76Q160 18 282 20"/>
            <circle cx={hour.x} cy={hour.y} r="19" fill="#ffdf89"/>
            <circle cx={hour.x} cy={hour.y} r="13" fill="#ffb63f"/>
            <path fill="#c4e3f7" d="M0 107 91 58 133 85 203 43 320 93V116H0Z"/>
            <path fill="white" d="M164 66 203 43 247 62 214 56 207 63 199 54Z"/>
            <path fill="#78babb" d="M0 90Q110 122 193 85T320 82V116H0Z"/>
            {[14, 32, 250, 268, 296].map((x, i) => <path key={x} fill="#116265"
              transform={`translate(${x} ${105 - i % 2 * 7})`} d="M0-42 -9-20H-5L-14-4H-2V4H2V-4H14L5-20H9Z"/>)}
            <path fill="white" d="M0 99Q70 90 160 103T320 94V116H0Z"/>
          </svg>
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Sample walk time in IST">
            {walkPreview.map(item => <button type="button" key={item.time} aria-pressed={item === hour}
              className="rounded-xl bg-ice py-2 text-base hover:underline aria-pressed:bg-ocean aria-pressed:text-white"
              onClick={() => choose(item)}>
              {item.time}<strong className="block text-2xl">{item.degrees}&deg;C</strong>
            </button>)}
          </div>
          <div className="my-4 rounded-xl bg-orange-50 p-4" aria-live="polite">
            <p className="flex items-center gap-2 font-bold text-warning"><TriangleAlert aria-hidden/>Cold spell ahead</p>
            <p className="mt-1">{hour === walkPreview[0] ? 'Try a later start to compare temperatures.' :
              <>{hour.degrees - walkPreview[0]!.degrees}&deg;C warmer than 6 am. Check air quality too.</>}</p>
          </div>
          <a className="inline-flex min-h-12 items-center gap-2 font-bold text-ocean hover:underline" href="#example">
            View sample advisory <ArrowRight aria-hidden size={20}/>
          </a>
        </aside>
      </div>
    </section>
  )
}
