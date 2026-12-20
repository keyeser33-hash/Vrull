import type { Messages, TranslationOf } from '../translate'

// Ngrohja para setit të parë të rëndë (Vala 14, V156). Çelësat: 'warmup.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'warmup.title': 'Ngrohja',
  // Rreshti nën nëntitullin e setit të parë (routes/session-warmup.tsx).
  'warmup.row.sets': { one: 'Ngrohja · {count} set', other: 'Ngrohja · {count} sete' },
  'warmup.row.progress': 'Ngrohja · {done} nga {total}',
  'warmup.row.done': 'Ngrohja u bë',
  // "25 kg × 8"
  'warmup.set': '{weight} × {reps}',
  // Fleta.
  'warmup.sheet.for': 'Para setit të punës: {weight}',
  'warmup.sheet.forBar': 'Para setit të punës: {weight} · shufra {bar}',
  'warmup.percent': '{percent}%',
  'warmup.emptyBar': 'Shufra bosh',
  'warmup.sheet.note': 'Pushim i shkurtër mes tyre. Ngrohja nuk ruhet si set dhe nuk hyn te rekordet.',
  'warmup.sheet.back': 'Te seti i punës',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'warmup.title': 'Warm-up',
  'warmup.row.sets': { one: 'Warm-up · {count} set', other: 'Warm-up · {count} sets' },
  'warmup.row.progress': 'Warm-up · {done} of {total}',
  'warmup.row.done': 'Warm-up done',
  'warmup.set': '{weight} × {reps}',
  'warmup.sheet.for': 'Before your working set: {weight}',
  'warmup.sheet.forBar': 'Before your working set: {weight} · {bar} bar',
  'warmup.percent': '{percent}%',
  'warmup.emptyBar': 'Empty bar',
  'warmup.sheet.note': "Short rests in between. The warm-up isn't saved as a set and doesn't count towards records.",
  'warmup.sheet.back': 'Back to the working set',
}
