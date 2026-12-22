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
  'closeday.check.days': { one: 'Java {week}: {count} ditë e plotë nga {needed} që duhen. Kontrolli tjetër del {date}.', other: 'Java {week}: {count} ditë të plota nga {needed} që duhen. Kontrolli tjetër del {date}.' },
  'closeday.check.weighIns': 'Java {week}: asnjë peshim, dhe kontrolli do të paktën një. Kontrolli tjetër del {date}.',
  'closeday.check.mismatch': 'Java {week}: ushqimi i shënuar nuk përputhet me peshën, ndaj objektivat mbeten. Kontrolli tjetër del {date}.',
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
  'closeday.check.days': { one: 'Week {week}: {count} full day out of the {needed} needed. The next review comes on {date}.', other: 'Week {week}: {count} full days out of the {needed} needed. The next review comes on {date}.' },
  'closeday.check.weighIns': 'Week {week}: no weigh-in, and the review needs at least one. The next review comes on {date}.',
  'closeday.check.mismatch': 'Week {week}: the food you logged doesn’t match your weight, so the targets stay. The next review comes on {date}.',
  'closeday.check.logged': '{days} full days out of 7, {kcal} kcal on average.',
}
