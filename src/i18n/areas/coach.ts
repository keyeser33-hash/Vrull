import type { Messages, TranslationOf } from '../translate'

// Shënimi i trajnerit pas mbylljes (Vala 14, V158), nga rregullat e programit. Çelësat: 'coach.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'coach.title': 'Shënimi i trajnerit',
  // Rreshti i parë: përparimi më i madh kundrejt herës së kaluar të ushtrimit (`progress/coach-note.ts`).
  'coach.weight': '{exercise}: +{amount} nga herën e kaluar',
  'coach.reps': { one: '{exercise}: +{count} përsëritje me {weight}', other: '{exercise}: +{count} përsëritje me {weight}' },
  'coach.e1rm': '{exercise}: e1RM +{amount} nga herën e kaluar',
  'coach.held': 'Mbajte peshat e herës së kaluar',
  'coach.lighter': 'Sot më lehtë se herën e kaluar',
  // Rreshti i dytë: pesha e herës tjetër nga motori i programit ("65 kg × 10–12").
  'coach.next': 'Herën tjetër: {exercise} {load}',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'coach.title': 'Coach note',
  'coach.weight': '{exercise}: +{amount} since last time',
  'coach.reps': { one: '{exercise}: +{count} rep at {weight}', other: '{exercise}: +{count} reps at {weight}' },
  'coach.e1rm': '{exercise}: e1RM +{amount} since last time',
  'coach.held': 'You held last time’s weights',
  'coach.lighter': 'Lighter than last time today',
  'coach.next': 'Next time: {exercise} {load}',
}
