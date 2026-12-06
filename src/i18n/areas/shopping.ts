import type { Messages, TranslationOf } from '../translate'

// Lista e blerjeve (V107, bordi "Ushqimi › Lista e blerjeve"): Plani im për 7 ditët që vijnë, e grupuar sipas dyqanit,
// me "E mora" në telefon dhe "Ndaj listën" si tekst. Çelësat: 'shopping.*'. Emrat e ushqimeve vijnë nga `foodName`,
// sasitë me njësi nga `portionText` (vezë, copë, kanoçe) dhe `fmt.unit`.

export const sq = {
  'shopping.title': 'Lista e blerjeve',
  'shopping.subtitle': '7 ditët që vijnë · {training} stërvitje, {rest} pushim',
  'shopping.link': 'Lista e blerjeve',
  'shopping.list': 'Ushqimet për të blerë',
  'shopping.aisle.produce': 'Fruta dhe perime',
  'shopping.aisle.meat': 'Mish dhe peshk',
  'shopping.aisle.dairy': 'Bulmet dhe vezë',
  'shopping.aisle.bakery': 'Furra',
  'shopping.aisle.pantry': 'Ushqime të thata',
  'shopping.aisle.other': 'Të tjera',
  'shopping.got': 'E mora: {name}',
  'shopping.loaf': { one: '{count} bukë · {slices} feta', other: '{count} bukë · {slices} feta' },
  'shopping.share': 'Ndaj listën',
  'shopping.shareTitle': 'Lista e blerjeve',
  'shopping.copied': 'Lista u kopjua',
  'shopping.shareFailed': 'Lista nuk u nda. Provo përsëri.',
  'shopping.note': 'Sasitë vijnë nga Plani im dhe objektivat e tua; ndryshimi i planit e ndryshon listën.',
  'shopping.empty.title': 'Plani nuk ka ushqime',
  'shopping.empty.text': 'Shto ushqime te Plani im dhe lista del këtu.',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'shopping.title': 'Shopping list',
  'shopping.subtitle': 'Next 7 days · {training} training, {rest} rest',
  'shopping.link': 'Shopping list',
  'shopping.list': 'Foods to buy',
  'shopping.aisle.produce': 'Fruit and vegetables',
  'shopping.aisle.meat': 'Meat and fish',
  'shopping.aisle.dairy': 'Dairy and eggs',
  'shopping.aisle.bakery': 'Bakery',
  'shopping.aisle.pantry': 'Dry goods',
  'shopping.aisle.other': 'Other',
  'shopping.got': 'Got it: {name}',
  'shopping.loaf': { one: '{count} loaf · {slices} slices', other: '{count} loaves · {slices} slices' },
  'shopping.share': 'Share list',
  'shopping.shareTitle': 'Shopping list',
  'shopping.copied': 'List copied',
  'shopping.shareFailed': 'The list was not shared. Try again.',
  'shopping.note': 'Amounts come from My plan and your targets; changing the plan changes the list.',
  'shopping.empty.title': 'The plan has no foods',
  'shopping.empty.text': 'Add foods to My plan and the list appears here.',
}
