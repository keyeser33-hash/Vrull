import type { Messages, TranslationOf } from '../translate'

// Pesha nga faza në fazë dhe krahasimi me të njëjtën gjë (Vala 16, V168, V169). Çelësat: 'phase.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'phase.weights.up': '{week}: {last}\u00a0{unit} brenda intervalit, tani +{increment}\u00a0{unit}',
  'phase.weights.light': '{week}: {last}\u00a0{unit} ishte e lehtë, tani +{increment}\u00a0{unit} sipas 1RM-së',
  'phase.weights.hold': '{week}: {last}\u00a0{unit}, mesatarisht nën {min} përsëritje. Pesha mbetet.',
  'phase.weights.repsFirst': '{week}: {last}\u00a0{unit}. Shto përsëritjet: me {reps} në çdo set vjen +{increment}\u00a0{unit}.',
  'phase.weights.laterMixed': 'Më vonë: me të njëjtin interval mbeten peshat e {week}, ndryshe vlejnë të propozuarat.',
  'phase.weights.laterMixedLast': 'Më vonë: me të njëjtin interval mbetet pesha e fundit, ndryshe vlejnë të propozuarat.',
  'phase.volume.more': '+{amount} nga {week}',
  'phase.volume.less': '−{amount} nga {week}',
  'phase.volume.same': 'Njësoj si {week}',
  'phase.volume.first': 'Hera e parë me këto përsëritje',
  'phase.coach.weight': '{exercise}: +{kg} nga {week}',
  'phase.coach.e1rm': '{exercise}: e1RM +{kg} nga {week}',
  'phase.coach.held': 'Mbajte peshat si te {week}',
  'phase.coach.lighter': 'Sot më lehtë se te {week}',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'phase.weights.up': '{week}: {last}\u00a0{unit} within the range, now +{increment}\u00a0{unit}',
  'phase.weights.light': '{week}: {last}\u00a0{unit} was light, now +{increment}\u00a0{unit} going by your 1RM',
  'phase.weights.hold': '{week}: {last}\u00a0{unit}, under {min} reps on average. The weight stays.',
  'phase.weights.repsFirst': '{week}: {last}\u00a0{unit}. Add reps first: {reps} in every set brings +{increment}\u00a0{unit}.',
  'phase.weights.laterMixed': 'Later: where the range is the same the {week} weights stay, elsewhere the proposed ones apply.',
  'phase.weights.laterMixedLast': 'Later: where the range is the same the last weight stays, elsewhere the proposed ones apply.',
  'phase.volume.more': '+{amount} on {week}',
  'phase.volume.less': '−{amount} on {week}',
  'phase.volume.same': 'Same as {week}',
  'phase.volume.first': 'First time with these reps',
  'phase.coach.weight': '{exercise}: +{kg} on {week}',
  'phase.coach.e1rm': '{exercise}: e1RM +{kg} on {week}',
  'phase.coach.held': 'You kept the weights of {week}',
  'phase.coach.lighter': 'Lighter today than in {week}',
}
