import type { Messages, TranslationOf } from '../translate'

// Njësia e peshës (V115, SPEC §0.3l): kg ose lb te Cilësimet › Pamja dhe hapat e parë. Çelësat: 'units.*'.

export const sq = {
  'units.weight': 'Njësia e peshës',
  'units.weightHint': 'Baza ruan gjithmonë kilogramë; njësia ndryshon vetëm si shfaqen peshat dhe si i shkruan. Ushqimi dhe gjatësia mbeten metrikë.',
  'units.option.kg': 'Kilogramë',
  'units.option.lb': 'Paund',
  'units.chooseLabel': 'Njësia e peshës: kg ose lb',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'units.weight': 'Weight unit',
  'units.weightHint': 'The app always stores kilograms; the unit only changes how weights are shown and typed. Food and height stay metric.',
  'units.option.kg': 'Kilograms',
  'units.option.lb': 'Pounds',
  'units.chooseLabel': 'Weight unit: kg or lb',
}
