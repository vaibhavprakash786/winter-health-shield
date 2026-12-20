import type { HealthProfile } from '../api/profile'
import type { PreventiveGuidance } from './types'

export const EDUCATIONAL_SOURCES = {
  ahaCold: {
    label: 'American Heart Association — Cold Weather and Cardiovascular Disease',
    url: 'https://www.heart.org/en/health-topics/consumer-healthcare/what-is-cardiovascular-disease/cold-weather-and-cardiovascular-disease',
  },
  ahaLifestyle: {
    label: 'American Heart Association — Lifestyle Changes for Heart Attack Prevention',
    url: 'https://www.heart.org/en/health-topics/heart-attack/life-after-a-heart-attack/lifestyle-changes-for-heart-attack-prevention',
  },
  niaCold: {
    label: 'National Institute on Aging — Cold Weather Safety for Older Adults',
    url: 'https://www.nia.nih.gov/health/safety/cold-weather-safety-older-adults',
  },
  whoUv: {
    label: 'WHO — Ultraviolet Radiation',
    url: 'https://www.who.int/news-room/fact-sheets/detail/ultraviolet-radiation',
  },
} as const

export function selectPreventiveGuidance(profile: HealthProfile | null): PreventiveGuidance[] {
  const cards: PreventiveGuidance[] = []
  const conditions = new Set(profile?.conditions ?? [])
  const age = profile?.age

  // Always include general winter cardiovascular awareness
  cards.push({
    id: 'general-cold-awareness',
    category: 'Winter awareness',
    title: 'Pace outdoor activity in cold air',
    summary:
      'Cold temperatures cause blood vessels to narrow and can raise strain on the heart, especially during sudden exertion.',
    points: [
      'Check today’s temperature, wind, and air quality before stepping outside.',
      'Dress in warm, removable layers including a cap, scarf, and gloves.',
      'Avoid sudden heavy physical exertion in cold morning or late-evening air.',
      'Return indoors promptly if you feel chilled, dizzy, or unusually short of breath.',
    ],
    sourceLabel: EDUCATIONAL_SOURCES.ahaCold.label,
    sourceUrl: EDUCATIONAL_SOURCES.ahaCold.url,
  })

  if (age != null && age >= 60) {
    cards.push({
      id: 'older-adults-cold',
      category: 'Older adults (60+)',
      title: 'Extra cold-weather safety for older adults',
      summary:
        'Older adults can lose body heat faster and may feel cold less quickly, making indoor warmth and steady pacing important.',
      points: [
        'Keep living spaces comfortably warm and wear socks and warm layers indoors when chilly.',
        'Check weather and cold-spell advisories before morning walks or errands.',
        'Follow your clinician’s existing guidance on safe activity levels during winter.',
      ],
      sourceLabel: EDUCATIONAL_SOURCES.niaCold.label,
      sourceUrl: EDUCATIONAL_SOURCES.niaCold.url,
      conditionTag: `Age ${age}`,
    })
  }

  if (conditions.has('High blood pressure')) {
    cards.push({
      id: 'hypertension-guidance',
      category: 'High blood pressure',
      title: 'Support blood pressure awareness in winter',
      summary:
        'Blood pressure often trends higher in colder weather; steady routines and clinician-directed monitoring help.',
      points: [
        'Follow your existing clinician-directed blood pressure measurement routine.',
        'Review your existing prescribed medication schedule without skipping doses.',
        'Choose lower-salt home-cooked meals and limit salty pickles, papads, and packaged snacks.',
      ],
      sourceLabel: EDUCATIONAL_SOURCES.ahaLifestyle.label,
      sourceUrl: EDUCATIONAL_SOURCES.ahaLifestyle.url,
      conditionTag: 'High blood pressure',
    })
  }

  if (conditions.has('Diabetes')) {
    cards.push({
      id: 'diabetes-guidance',
      category: 'Diabetes',
      title: 'Maintain steady meals and activity routines',
      summary:
        'Consistent meal timing, blood sugar checks, and clinician-approved movement support cardiovascular health.',
      points: [
        'Review your existing meal and glucose monitoring schedule.',
        'Choose high-fibre whole grains and vegetables as advised by your care team.',
        'Follow clinician-directed guidance for winter walking and warm-up routines.',
      ],
      sourceLabel: EDUCATIONAL_SOURCES.ahaLifestyle.label,
      sourceUrl: EDUCATIONAL_SOURCES.ahaLifestyle.url,
      conditionTag: 'Diabetes',
    })
  }

  if (conditions.has('Existing heart disease') || conditions.has('Previous heart attack')) {
    cards.push({
      id: 'cardiac-condition-guidance',
      category: 'Cardiovascular care',
      title: 'Extra precaution with existing heart conditions',
      summary:
        'Cold air and fine particle pollution (PM2.5) can add extra workload on the heart.',
      points: [
        'Review both temperature and air quality advisories before going outdoors.',
        'Stick to clinician-approved physical activity levels and warm up gradually indoors.',
        'Keep your existing prescribed medications and emergency contacts easily accessible.',
      ],
      sourceLabel: EDUCATIONAL_SOURCES.ahaCold.label,
      sourceUrl: EDUCATIONAL_SOURCES.ahaCold.url,
      conditionTag: conditions.has('Previous heart attack')
        ? 'Previous heart attack'
        : 'Existing heart disease',
    })
  }

  // General preventive lifestyle card (covers nutrition, cholesterol check-ins, and avoiding tobacco)
  cards.push({
    id: 'general-lifestyle-prevention',
    category: 'Preventive lifestyle',
    title: 'Everyday heart-protective habits',
    summary:
      'Balanced eating, regular check-ups (including blood pressure and cholesterol tests as advised), and avoiding tobacco support long-term heart health.',
    points: [
      'Discuss regular lipid/cholesterol and blood pressure check-ups with your doctor.',
      'Prefer fresh vegetables, seasonal fruits, dals, and whole grains over heavily processed foods.',
      'Avoid tobacco smoke and secondhand smoke whenever possible.',
    ],
    sourceLabel: EDUCATIONAL_SOURCES.ahaLifestyle.label,
    sourceUrl: EDUCATIONAL_SOURCES.ahaLifestyle.url,
  })

  return cards
}
