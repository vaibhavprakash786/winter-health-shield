import { useLanguage } from '../../language'
import { CheckCircle, Users, Snowflake } from 'lucide-react'
import { example } from '../../data/example'

export default function AdvisoryPreview() {
  const { t, display } = useLanguage()
  return (
    <section id="example" tabIndex={-1} className="bg-navy text-white">
      <div className="wrap block-space grid items-center gap-10 lg:grid-cols-2">
        <div>
          <p className="eyebrow text-teal-200">{t("Simulated example · Fictional profile")}</p>
          <h2 className="heading">{t("A different plan for Meera’s morning")}</h2>
          <p className="max-w-md text-xl">{display(example.profile)}</p>
          <p className="mt-5 max-w-md">{t("An unusually cold start could put extra strain on her heart during her walk. Here’s the advisory she might see the evening before.")}</p>
        </div>
        <article className="panel text-navy">
          <p className="text-base text-slate-600">{t("Simulated advisory issued")} {display(example.issued)}</p>
          <h3 className="my-3 flex items-center gap-3 text-2xl font-bold text-ocean">
            <Snowflake aria-hidden/>{t("Cold spell ·")} {display(example.temperature)} {t('expected')}
          </h3>
          <p className="font-semibold">{display(example.period)}</p>
          <ul className="my-5 space-y-4 border-y border-blue-100 py-5">
            {example.precautions.map(text => (
              <li key={text} className="flex gap-3"><CheckCircle className="mt-1 shrink-0 text-pine" aria-hidden/>{display(text)}</li>
            ))}
          </ul>
          <p className="flex items-center gap-3 font-bold text-pine"><Users aria-hidden/>{t("Optional family alert")}</p>
          <p>{t("Meera could ask a family member to check in. No notification is sent in this example.")}</p>
        </article>
      </div>
    </section>
  )
}
