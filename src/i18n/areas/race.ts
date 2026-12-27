import type { Messages, TranslationOf } from '../translate'

// Gara e javës (V238). Çelësat: 'race.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'race.title': 'Gara e javës · {unit}',
  'race.goal.training': { one: 'Fundi i korsisë: {count} stërvitje e mbyllur.', other: 'Fundi i korsisë: {count} stërvitje të mbyllura.' },
  'race.goal.food': { one: 'Fundi i korsisë: {count} ditë ushqimi.', other: 'Fundi i korsisë: {count} ditë ushqimi.' },
  'race.goal.protein': { one: 'Fundi i korsisë: {count} ditë proteine.', other: 'Fundi i korsisë: {count} ditë proteine.' },
  'race.goal.water': { one: 'Fundi i korsisë: {count} ditë uji.', other: 'Fundi i korsisë: {count} ditë uji.' },
  'race.goal.record': { one: 'Fundi i korsisë: {count} rekord.', other: 'Fundi i korsisë: {count} rekorde.' },
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'race.title': 'Race of the week · {unit}',
  'race.goal.training': { one: 'End of the lane: {count} workout completed.', other: 'End of the lane: {count} workouts completed.' },
  'race.goal.food': { one: 'End of the lane: {count} food day.', other: 'End of the lane: {count} food days.' },
  'race.goal.protein': { one: 'End of the lane: {count} protein day.', other: 'End of the lane: {count} protein days.' },
  'race.goal.water': { one: 'End of the lane: {count} water day.', other: 'End of the lane: {count} water days.' },
  'race.goal.record': { one: 'End of the lane: {count} record.', other: 'End of the lane: {count} records.' },
}
