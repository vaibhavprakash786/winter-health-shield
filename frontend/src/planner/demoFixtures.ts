import type { BloodPressureReading, MedicationRoutine } from './types'

export const DEMO_BP_READINGS: BloodPressureReading[] = [
  {
    id: 'demo-bp-1',
    systolic: 128,
    diastolic: 80,
    pulse: 72,
    date: '2026-12-17',
    time: '08:15',
    notes: 'Fictional demonstration entry (morning, seated)',
    demo: true,
  },
  {
    id: 'demo-bp-2',
    systolic: 132,
    diastolic: 82,
    pulse: 74,
    date: '2026-12-18',
    time: '08:20',
    notes: 'Fictional demonstration entry (cold morning)',
    demo: true,
  },
  {
    id: 'demo-bp-3',
    systolic: 126,
    diastolic: 78,
    pulse: 70,
    date: '2026-12-19',
    time: '08:10',
    notes: 'Fictional demonstration entry (after warm rest)',
    demo: true,
  },
]

export const DEMO_MEDICATIONS: MedicationRoutine[] = [
  {
    id: 'demo-med-1',
    name: 'Sample Morning Tablet (Demo)',
    schedule: 'Clinician-prescribed morning schedule',
    reminderTime: '08:00',
    takenToday: false,
    notes: 'Fictional example only. Enter your own clinician-directed routine for session preview.',
    demo: true,
  },
]
