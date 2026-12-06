import type { Messages, TranslationOf } from '../translate'

// Kardio (V112, SPEC §0.3k): fleta, rreshti te Sot, mbyllja e stërvitjes, Progresi › Kjo javë dhe historiku.
// Çelësat: 'cardio.*'.

export const sq = {
  'cardio.title': 'Kardio',
  'cardio.kind.walk': 'Ecje',
  'cardio.kind.run': 'Vrapim',
  'cardio.kind.cycle': 'Biçikletë',
  'cardio.kind.elliptical': 'Eliptik',
  'cardio.kind.row': 'Kanotazh',
  'cardio.kind.swim': 'Not',
  'cardio.kind.stairs': 'Shkallë',
  'cardio.kind.jump_rope': 'Litar',
  'cardio.kind.hike': 'Ecje në mal',
  'cardio.kind.other': 'Tjetër',
  'cardio.intensity.moderate': 'Mesatare',
  'cardio.intensity.vigorous': 'E fortë',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'cardio.title': 'Cardio',
  'cardio.kind.walk': 'Walk',
  'cardio.kind.run': 'Run',
  'cardio.kind.cycle': 'Cycling',
  'cardio.kind.elliptical': 'Cross-trainer',
  'cardio.kind.row': 'Rowing',
  'cardio.kind.swim': 'Swim',
  'cardio.kind.stairs': 'Stairs',
  'cardio.kind.jump_rope': 'Skipping rope',
  'cardio.kind.hike': 'Hike',
  'cardio.kind.other': 'Other',
  'cardio.intensity.moderate': 'Moderate',
  'cardio.intensity.vigorous': 'Vigorous',
}
