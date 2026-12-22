import type { Messages, TranslationOf } from '../translate'

// Kamera e fotove të progresit me hijen (V192). Çelësat: 'photoCamera.*'.

export const sq = {
  'photoCamera.title': 'Kamera e fotove',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'photoCamera.title': 'Photo camera',
}
