import type { Messages, TranslationOf } from '../translate'

// Ritmi i setit (V228). Çelësat: 'rhythm.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'rhythm.title': 'Ritmi',
  'rhythm.ready': 'Gati',
  'rhythm.down': 'Ule',
  'rhythm.up': 'Ngrije',
  'rhythm.stop': 'Ndal ritmin',
  'rhythm.sound': 'Tingulli',
  'rhythm.downLabel': 'Ulja',
  'rhythm.upLabel': 'Ngritja',
  'rhythm.downMore': 'Ulja: një sekondë më shumë',
  'rhythm.downLess': 'Ulja: një sekondë më pak',
  'rhythm.upMore': 'Ngritja: një sekondë më shumë',
  'rhythm.upLess': 'Ngritja: një sekondë më pak',
  'rhythm.group': 'Ritmi i setit',
  'rhythm.count': { one: '{count} përsëritje', other: '{count} përsëritje' },
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'rhythm.title': 'Rhythm',
  'rhythm.ready': 'Ready',
  'rhythm.down': 'Lower',
  'rhythm.up': 'Lift',
  'rhythm.stop': 'Stop the rhythm',
  'rhythm.sound': 'Sound',
  'rhythm.downLabel': 'Down',
  'rhythm.upLabel': 'Up',
  'rhythm.downMore': 'Lowering: one second more',
  'rhythm.downLess': 'Lowering: one second less',
  'rhythm.upMore': 'Lifting: one second more',
  'rhythm.upLess': 'Lifting: one second less',
  'rhythm.group': 'Set rhythm',
  'rhythm.count': { one: '{count} rep', other: '{count} reps' },
}
