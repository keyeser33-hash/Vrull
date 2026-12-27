import type { Messages, TranslationOf } from '../translate'

// Java e lehtë (V234). Çelësat: 'lightweek.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'lightweek.title': 'Java e lehtë',
  'lightweek.what': 'Rreth një të tretën më pak sete, 90% e peshës dhe RIR 3. Pas saj peshat vazhdojnë nga ato para javës së lehtë.',
  'lightweek.reason.stall': '{exercises} nuk kanë përparuar prej tri javësh.',
  'lightweek.reason.readiness': 'Gatishmëria ishte e ulët {count} nga 7 ditët e fundit.',
  'lightweek.for': 'Për cilën javë',
  'lightweek.thisWeek': 'Këtë javë',
  'lightweek.scope': {
    one: 'Vlen për stërvitjen që mbetet këtë javë.',
    other: 'Vlen për {count} stërvitjet që mbeten këtë javë.',
  },
  'lightweek.scopeWeek': '{week}: të gjitha stërvitjet bëhen të lehta.',
  'lightweek.choose': 'Zgjidh',
  'lightweek.notNow': 'Jo tani',
  'lightweek.open': 'Bëje javë të lehtë',
  'lightweek.again': 'Java e lehtë mund të zgjidhet përsëri nga {date}.',
  'lightweek.left': { one: 'mbetet {count} stërvitje', other: 'mbeten {count} stërvitje' },
  'lightweek.remove': 'Hiqe',
  'lightweek.removeSpoken': 'Hiqe javën e lehtë: {week}',
  'lightweek.chosen': 'Java e lehtë u zgjodh',
  'lightweek.removed': 'Java e lehtë u hoq',
  'lightweek.weights': '90% e peshës',
  'lightweek.row': { one: '90% e peshës së javës · {count} set', other: '90% e peshës së javës · {count} sete' },
  'lightweek.today': 'Java e lehtë · 90% e peshës',
  'lightweek.session': 'Java e lehtë · 90% e peshës, RIR 3',
  'lightweek.next': 'Herën tjetër, javë e lehtë: {exercise} {load}',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'lightweek.title': 'Light week',
  'lightweek.what': 'About a third fewer sets, 90% of the weight and RIR 3. After it, weights carry on from those before the light week.',
  'lightweek.reason.stall': '{exercises} have not improved for three weeks.',
  'lightweek.reason.readiness': 'Your readiness was low on {count} of the last 7 days.',
  'lightweek.for': 'Which week',
  'lightweek.thisWeek': 'This week',
  'lightweek.scope': {
    one: 'Applies to the workout left this week.',
    other: 'Applies to the {count} workouts left this week.',
  },
  'lightweek.scopeWeek': '{week}: every workout becomes lighter.',
  'lightweek.choose': 'Choose',
  'lightweek.notNow': 'Not now',
  'lightweek.open': 'Make it a light week',
  'lightweek.again': 'You can choose a light week again from {date}.',
  'lightweek.left': { one: '{count} workout left', other: '{count} workouts left' },
  'lightweek.remove': 'Remove',
  'lightweek.removeSpoken': 'Remove the light week: {week}',
  'lightweek.chosen': 'Light week chosen',
  'lightweek.removed': 'Light week removed',
  'lightweek.weights': '90% of the weight',
  'lightweek.row': { one: '90% of the week’s weight · {count} set', other: '90% of the week’s weight · {count} sets' },
  'lightweek.today': 'Light week · 90% of the weight',
  'lightweek.session': 'Light week · 90% of the weight, RIR 3',
  'lightweek.next': 'Next time, light week: {exercise} {load}',
}
