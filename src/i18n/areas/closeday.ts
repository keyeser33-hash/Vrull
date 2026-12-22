import type { Messages, TranslationOf } from '../translate'

// "Krejt si në plan", kontrolli javor nga ditë të plota (Vala 16, V172, V173). Çelësat: 'closeday.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'closeday.all': 'Krejt si në plan',
  'closeday.allYesterday': 'Krejt si dje',
  'closeday.allText': '{meals} · {kcal} kcal',
  'closeday.yesterdayOnly': 'Dje ka vetëm për: {meals}.',
  'closeday.later': { one: '{count} vakt vjen më vonë', other: '{count} vakte vijnë më vonë' },
  'closeday.logged': { one: '{count} vakt u regjistrua', other: '{count} vakte u regjistruan' },
  'closeday.finishSkipping': { one: 'Mbyll me {count} vakt të kapërcyer', other: 'Mbyll me {count} vakte të kapërcyera' },
  'closeday.check.days': { one: '{count} ditë e plotë nga {needed} që duhen për kontrollin.', other: '{count} ditë të plota nga {needed} që duhen për kontrollin.' },
  'closeday.check.weighIns': 'Asnjë peshim këtë javë: kontrolli do të paktën një.',
  'closeday.check.mismatch': 'Ushqimi i shënuar nuk përputhet me peshën, ndaj objektivat mbeten.',
  'closeday.check.logged': '{days} ditë të plota nga 7, mesatarisht {kcal} kcal.',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'closeday.all': 'All as planned',
  'closeday.allYesterday': 'All like yesterday',
  'closeday.allText': '{meals} · {kcal} kcal',
  'closeday.yesterdayOnly': 'Yesterday only covers: {meals}.',
  'closeday.later': { one: '{count} meal comes later', other: '{count} meals come later' },
  'closeday.logged': { one: '{count} meal logged', other: '{count} meals logged' },
  'closeday.finishSkipping': { one: 'Close with {count} meal skipped', other: 'Close with {count} meals skipped' },
  'closeday.check.days': { one: '{count} full day out of the {needed} the check needs.', other: '{count} full days out of the {needed} the check needs.' },
  'closeday.check.weighIns': 'No weigh-in this week: the check needs at least one.',
  'closeday.check.mismatch': 'The food you logged doesn’t match your weight, so the targets stay.',
  'closeday.check.logged': '{days} full days out of 7, {kcal} kcal on average.',
}
