import { useLanguage } from '../../language'
import { Apple, Utensils } from 'lucide-react'
import { INDIAN_MEAL_IDEAS, NUTRITION_CARDS } from '../../planner/nutrition'

export default function NutritionSection() {
  const { t, display } = useLanguage()
  return (
    <section className="panel space-y-6" aria-labelledby="nutrition-heading">
      <div className="space-y-2">
        <h2 id="nutrition-heading" className="flex items-center gap-2 text-2xl font-bold">
          <Apple className="shrink-0 text-pine" aria-hidden />
          {t("Heart-Healthy Indian Nutrition Guide")}
        </h2>
        <p className="rounded-xl border border-blue-200 bg-ice p-4 text-base font-medium text-navy">
          {t("General educational suggestions only. This guide does not prescribe calorie targets, medical diets, or fluid limits. If you have allergies, diabetes, kidney disease, or other clinician-directed dietary restrictions, always follow your doctor or dietitian.")}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {NUTRITION_CARDS.map(card => (
          <article
            key={card.id}
            className="space-y-2 rounded-2xl border border-blue-100 bg-white p-4 shadow-xs"
          >
            <h3 className="text-lg font-bold text-ocean">{display(card.title)}</h3>
            <p className="text-base font-medium text-navy">{display(card.examples)}</p>
            <p className="text-sm text-slate-700">{display(card.tip)}</p>
          </article>
        ))}
      </div>

      <div className="space-y-3">
        <h3 className="flex items-center gap-2 text-xl font-bold">
          <Utensils size={20} className="text-pine" aria-hidden />
          {t("Example Indian Meal Ideas")}
        </h3>
        <div className="grid gap-4 md:grid-cols-2">
          {INDIAN_MEAL_IDEAS.map(meal => (
            <article key={meal.meal} className="space-y-2 rounded-2xl bg-ice p-4">
              <h4 className="text-lg font-bold text-navy">{display(meal.meal)}</h4>
              <ul className="list-disc space-y-1 pl-5 text-base">
                {meal.ideas.map(idea => (
                  <li key={idea}>{display(idea)}</li>
                ))}
              </ul>
              <p className="text-sm font-medium text-pine">{display(meal.note)}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
