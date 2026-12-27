import type { MonthReport } from './month'

// Raporti i nëntorit 2026 si e jep `monthReport` te month.test.ts, për provat e teksteve, të faqeve dhe të ekranit.

export const NOVEMBER: MonthReport = {
  month: '2026-11',
  first: '2026-11-01',
  last: '2026-11-30',
  until: '2026-11-30',
  days: 30,
  current: false,
  training: {
    sessions: 4,
    workSets: 15,
    minutes: 264,
    volumeKg: 11880,
    records: 5,
    muscles: [],
    lifts: [
      { exerciseId: 'bench', name: 'Bench Press', sets: 7, startKg: 84, endKg: 86.67 },
      { exerciseId: 'squat', name: 'Squat', sets: 5, startKg: 106.67, endKg: 114 },
      { exerciseId: 'rdl', name: 'Romanian Deadlift', sets: 2, startKg: 98, endKg: 105 },
    ],
  },
  body: {
    weight: { first: { monday: '2026-11-02', averageKg: 88.2 }, last: { monday: '2026-11-30', averageKg: 87 } },
    measurements: [
      { key: 'body_fat_pct', from: 18, to: 17.5 },
      { key: 'waist_cm', from: 86, to: 84.5 },
      { key: 'arm_left_cm', from: 38, to: 38.5 },
    ],
  },
  food: { loggedDays: 3, averageKcal: 2500, averageProteinG: 160, targetKcal: 3100, targetProteinG: 176, waterDays: 2, waterLoggedDays: 3 },
  cardio: { minutes: 75, sessions: 2 },
  habits: { done: 25, planned: 47 },
  readiness: { average: 76, days: 2 },
}

/** Një muaj pa asnjë të dhënë. */
export const EMPTY: MonthReport = {
  ...NOVEMBER,
  month: '2026-09',
  first: '2026-09-01',
  last: '2026-09-30',
  until: '2026-09-30',
  training: null,
  body: null,
  food: null,
  cardio: null,
  habits: null,
  readiness: null,
}
