import { useLanguage } from '../language'
import { useState } from 'react'
import type { BloodPressureReading, MedicationRoutine } from '../planner/types'
import PlannerBackup from '../components/planner/PlannerBackup'
import {
  ArrowLeft,
  Calendar,
  CloudSun,
  HeartPulse,
  MapPin,
  Phone,
  Shirt,
  Sun,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAccount } from '../AccountProvider'
import AdvisoryCard from '../components/dashboard/AdvisoryCard'
import { EmergencyCard } from '../components/dashboard/Summaries'
import BloodPressureJournal from '../components/planner/BloodPressureJournal'
import DailyChecklist from '../components/planner/DailyChecklist'
import EnvironmentalToolsSection from '../components/planner/EnvironmentalToolsSection'
import MedicationRoutinePanel from '../components/planner/MedicationRoutinePanel'
import NutritionSection from '../components/planner/NutritionSection'
import PlannerProgress from '../components/planner/PlannerProgress'
import PreventiveEducation from '../components/planner/PreventiveEducation'
import SmokingCessationSection from '../components/planner/SmokingCessationSection'
import { EnvironmentalPanel, RefreshForecast } from '../context/EnvironmentalProvider'
import { formatIstDate } from '../planner/ist'
import { useDailyPlanner } from '../planner/useDailyPlanner'

export default function HeartHealthPage() {
  const { session, profile } = useAccount()

  return <DailyPage key={session?.email ?? 'guest'} session={session} profile={profile} />
}

function DailyPage({ session, profile }: Pick<ReturnType<typeof useAccount>, 'session' | 'profile'>) {
  const { t, display, advisoryText } = useLanguage()
  const planner = useDailyPlanner(session?.email)
  const [readings, setReadings] = useState<BloodPressureReading[]>([])
  const [routine, setRoutine] = useState<{ day: string; items: MedicationRoutine[] }>({ day: planner.dateIst, items: [] })
  const medications = routine.day === planner.dateIst ? routine.items :
    routine.items.map(item => ({ ...item, takenToday: false }))
  const {
    accountKey,
    plan,
    progress,
    toggleComplete,
    setActivityTime,
    toggleActivityEnabled,
    addCustomActivity,
    removeCustomActivity,
    resetToday,
  } = planner

  const hasSunlightActivity = plan.activities.some(
    a => a.id === 'afternoon-sunlight' && a.enabled,
  )
  const hasWalkActivity = plan.activities.some(
    a => a.id === 'afternoon-walk' && a.enabled,
  )

  const greetingName = profile?.name ?? session?.name ?? 'Friend'

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/dashboard" className="control text-ocean">
          <ArrowLeft size={20} aria-hidden />
          {t("Back to dashboard")}
        </Link>
        {profile && <RefreshForecast />}
      </div>

      {/* Header & personalized greeting */}
      <section className="panel space-y-3" aria-label={t("Planner overview")}>
        <p className="eyebrow">
          <HeartPulse size={18} aria-hidden />
          {t("Preventive awareness & daily routine")}
        </p>
        <h1 className="text-3xl font-bold sm:text-4xl">{t("My Daily Heart Health Plan")}</h1>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-lg">
          <p className="font-semibold text-navy">{t("Hello,")} {display(greetingName)}</p>
          <p className="flex items-center gap-2 text-navy">
            <Calendar size={20} className="shrink-0 text-pine" aria-hidden />
            <span>{display(formatIstDate(`${plan.dateIst}T12:00:00+05:30`))} (IST)</span>
          </p>
          <p className="flex items-center gap-2 text-navy">
            <MapPin size={20} className="shrink-0 text-pine" aria-hidden />
            <span>
              {profile?.city ? `${t('Saved location')} · ${profile.city}` : t('No saved location')}
            </span>
          </p>
        </div>

        <p className="text-base text-slate-700">
          {t("An organized daily checklist and educational guide to help you review winter precautions. This planner does not predict or diagnose heart attacks or replace your clinician’s care.")}
        </p>

        {/* Quick links to existing planning tools */}
        <nav aria-label={t("Quick planning tools")} className="flex flex-wrap gap-2 pt-1">
          <Link to="/forecast" className="control bg-ice text-ocean">
            <CloudSun size={18} aria-hidden />
            {t("Forecast & Walk Comparison")}
          </Link>
          <Link to="/sunlight" className="control bg-ice text-ocean">
            <Sun size={18} aria-hidden />
            {t("Sunlight Planner")}
          </Link>
          <Link to="/wardrobe" className="control bg-ice text-ocean">
            <Shirt size={18} aria-hidden />
            {t("Smart Winter Wardrobe")}
          </Link>
        </nav>
      </section>

      {/* Immediate emergency guidance — never delayed */}
      <div
        role="region"
        aria-label={t("Emergency notice")}
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-navy"
      >
        <p className="text-base font-semibold">
          {t("Experiencing chest pain, sudden shortness of breath, or stroke symptoms? Seek immediate emergency help—do not wait for a checklist or advisory.")}
        </p>
        <div className="flex flex-wrap gap-2">
          <a href="tel:112" className="control bg-emergency text-white">
            <Phone size={18} aria-hidden />
            {t("Call 112")}
          </a>
          <Link to="/emergency" className="control border border-red-300 bg-white text-emergency">
            {t("Emergency guidance")}
          </Link>
        </div>
      </div>

      {/* Environmental & Advisory Summary + Integrated Tools */}
      {!session ? (
        <section className="panel space-y-3" aria-label={t("Sign in notice")}>
          <h2 className="text-2xl font-bold">{t("Sign in for live local advisories")}</h2>
          <p className="text-base">
            {t("You can use the daily checklist, nutrition guide, and preventive education below right away. Sign in and save your city to view live weather, US AQI, and personalized environmental advisories.")}
          </p>
          <div className="flex flex-wrap gap-3">
            <Link to="/login" className="primary">
              {t("Log in")}
            </Link>
            <Link to="/register" className="control border border-ocean bg-white text-ocean">
              {t("Register")}
            </Link>
          </div>
        </section>
      ) : !profile ? (
        <section className="panel space-y-3" aria-label={t("Profile setup notice")}>
          <h2 className="text-2xl font-bold">{t("Complete your health profile")}</h2>
          <p className="text-base">
            {t("Save your city and optional health preferences to unlock live environmental advisories, sunlight windows, and tailored preventive education.")}
          </p>
          <Link to="/profile" className="primary">
            {t("Create health profile")}
          </Link>
        </section>
      ) : (
        <EnvironmentalPanel activity={profile.activity}>
          {data => (
              <div className="space-y-5">
                <section className="panel space-y-3" aria-label={t("Today's environmental summary")}>
                  <h2 className="text-2xl font-bold">{t("Today's Environmental Summary")}</h2>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="rounded-xl bg-ice p-4">
                      <p className="text-sm font-bold text-ocean uppercase">{t("Temperature")}</p>
                      <p className="mt-1 text-2xl font-bold">
                        {display(data.weather?.temperatureC != null ? `${data.weather.temperatureC} °C` : 'Unavailable')}
                      </p>
                      {data.weather?.feelsLike != null && (
                        <p className="text-base text-slate-700">{t("Feels like")} {display(data.weather.feelsLike)} °C</p>
                      )}
                    </div>
                    <div className="rounded-xl bg-ice p-4">
                      <p className="text-sm font-bold text-ocean uppercase">{t("Air Quality")}</p>
                      <p className="mt-1 text-2xl font-bold">
                        {display(data.air ? `${data.air.scale} ${data.air.aqi}` : 'Unavailable')}
                      </p>
                      {data.air?.pm25 != null && (
                        <p className="text-base text-slate-700">PM2.5 {display(data.air.pm25)} µg/m³</p>
                      )}
                    </div>
                    <div className="rounded-xl bg-ice p-4">
                      <p className="text-sm font-bold text-ocean uppercase">{t("Current Advisory")}</p>
                      <p className="mt-1 text-xl font-bold text-warning">{display(data.advisory.level)}</p>
                      <p className="text-base text-slate-700">{advisoryText(data.advisory.title)}</p>
                    </div>
                  </div>
                </section>

                <AdvisoryCard advisory={data.advisory} clock={data.meta.clock} />

                <EnvironmentalToolsSection
                  data={data}
                  hasSunlightActivity={hasSunlightActivity}
                  hasWalkActivity={hasWalkActivity}
                  onAddSunlightActivity={() => {
                    if (!plan.activities.find(a => a.id === 'afternoon-sunlight')?.enabled) {
                      toggleActivityEnabled('afternoon-sunlight')
                    }
                  }}
                  onAddWalkActivity={() => {
                    if (!plan.activities.find(a => a.id === 'afternoon-walk')?.enabled) {
                      toggleActivityEnabled('afternoon-walk')
                    }
                  }}
                />
              </div>
          )}
        </EnvironmentalPanel>
      )}

      {/* Daily Routine Progress */}
      <PlannerProgress progress={progress} />

      {/* Daily Preventive Checklist */}
      <DailyChecklist
        activities={plan.activities}
        completions={plan.completions}
        onToggleComplete={toggleComplete}
        onChangeTime={setActivityTime}
        onToggleEnabled={toggleActivityEnabled}
        onAddCustom={addCustomActivity}
        onRemoveCustom={removeCustomActivity}
        onResetToday={resetToday}
      />

      {/* Personalized Preventive Education */}
      <PreventiveEducation profile={profile} />

      {/* Heart-Healthy Indian Nutrition */}
      <NutritionSection />

      {/* Voluntary Smoke-Free Support */}
      <SmokingCessationSection key={`smoking-${accountKey}`} />

      <PlannerBackup email={session?.email}
        snapshot={{ day: planner.dateIst, readings, medications, prefs: planner.prefs, done: planner.done }}
        restore={saved => {
          setReadings(saved.readings)
          setRoutine({ day: saved.day, items: saved.medications })
          planner.restore(saved.prefs, saved.day === planner.dateIst ? saved.done : {})
        }} />
      <BloodPressureJournal readings={readings} setReadings={setReadings} />
      <MedicationRoutinePanel items={medications} setItems={update =>
        setRoutine({ day: planner.dateIst, items: update(medications) })} />

      <EmergencyCard />
    </div>
  )
}
