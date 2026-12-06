import type { Messages, TranslationOf } from '../translate'

// Muzika ime (V137, SPEC §0.3p): MP3-të në telefon, faqja Cilësimet › Muzika ime dhe luajtësi i Vrullit te "Trupi në
// ritëm". Çelësat: 'musicLocal.*'.

export const sq = {
  'musicLocal.title': 'Muzika ime',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'musicLocal.title': 'My music',
}
