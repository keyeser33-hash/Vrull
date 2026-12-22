import type { Messages, TranslationOf } from '../translate'

// Pesha nga faza në fazë dhe krahasimi me të njëjtën gjë (Vala 16, V168, V169). Çelësat: 'phase.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'phase.weights.up': '{week}: {last} {unit} brenda intervalit, faza e re +{increment} {unit}',
  'phase.weights.hold': '{week}: {last} {unit}, mesatarisht nën {min} përsëritje. Pesha mbetet.',
  'phase.weights.repsFirst': '{week}: {last} {unit}. Shto përsëritjet: me {reps} në çdo set vjen +{increment} {unit}.',
  'phase.volume.more': '+{amount} nga {week}',
  'phase.volume.less': '−{amount} nga {week}',
  'phase.volume.same': 'Njësoj si {week}',
  'phase.volume.first': 'Hera e parë me këto përsëritje',
  'phase.coach.weight': '{exercise}: +{kg} nga {week}',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'phase.weights.up': '{week}: {last} {unit} within the range, the new phase adds {increment} {unit}',
  'phase.weights.hold': '{week}: {last} {unit}, under {min} reps on average. The weight stays.',
  'phase.weights.repsFirst': '{week}: {last} {unit}. Add reps first: {reps} in every set brings +{increment} {unit}.',
  'phase.volume.more': '+{amount} on {week}',
  'phase.volume.less': '−{amount} on {week}',
  'phase.volume.same': 'Same as {week}',
  'phase.volume.first': 'First time with these reps',
  'phase.coach.weight': '{exercise}: +{kg} on {week}',
}
