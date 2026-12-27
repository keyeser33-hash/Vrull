import type { Messages, TranslationOf } from '../translate'

// Ndërrimi që mbahet mend dhe "Mos e propozo" (V243). Çelësat: 'swaps.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'swaps.last': 'Herën e fundit · {date}',
  'swaps.lastWeight': 'Herën e fundit: {weight} · {date}',
  'swaps.keep.title': 'Mbaje për gjithë fazën?',
  'swaps.keep.text': '{exercise} po zë sërish vendin e {planned}.',
  'swaps.keep.yes': 'Po, mbaje',
  'swaps.keep.no': 'Jo',
  'swaps.hide': 'Mos e propozo',
  'swaps.unhide': 'Propozoje përsëri',
  'swaps.hide.note': 'E heq nga alternativat, "Përshtate për sot" dhe programet e reja. Kërkimi dhe historiku e mbajnë.',
  'swaps.hidden.note': 'Nuk propozohet që nga {date}.',
  'swaps.hidden.tag': 'Nuk propozohet',
  'swaps.hidden.filter': 'Nuk propozohen · {count}',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'swaps.last': 'Last time · {date}',
  'swaps.lastWeight': 'Last time: {weight} · {date}',
  'swaps.keep.title': 'Keep it for the whole phase?',
  'swaps.keep.text': '{exercise} is standing in for {planned} again.',
  'swaps.keep.yes': 'Yes, keep it',
  'swaps.keep.no': 'No',
  'swaps.hide': "Don't suggest",
  'swaps.unhide': 'Suggest it again',
  'swaps.hide.note': 'Removes it from alternatives, "Adjust for today" and new programmes. Search and history keep it.',
  'swaps.hidden.note': 'Not suggested since {date}.',
  'swaps.hidden.tag': 'Not suggested',
  'swaps.hidden.filter': 'Not suggested · {count}',
}
