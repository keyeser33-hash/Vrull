import type { Messages, TranslationOf } from '../translate'

// "Vaktet e mia" dhe "Si më parë" te fleta e vaktit dhe te kërkimi (Vala 17, V178, V179). Çelësat: 'ownmeal.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'ownmeal.title': 'Vaktet e mia',
  'ownmeal.all': 'Të gjitha',
  'ownmeal.save': 'Ruaje me emër',
  'ownmeal.saveTitle': 'Ruaje te vaktet e mia',
  'ownmeal.saveHint': 'Herën tjetër e regjistron të tërin me një prekje, te çdo vakt.',
  'ownmeal.name': 'Emri i vaktit',
  'ownmeal.namePlaceholder': 'Sanduiçi im',
  'ownmeal.replaces': 'E ke tashmë një vakt me këtë emër. Ky e zëvendëson.',
  'ownmeal.taken': 'E ke tashmë një vakt me këtë emër.',
  'ownmeal.saved': '{name}: u ruajt te vaktet e mia',
  'ownmeal.log': 'Regjistro {name}, {kcal} kcal',
  'ownmeal.chip': '{name} · {kcal} kcal',
  'ownmeal.row': { one: '{count} ushqim · {kcal} kcal · {protein} g proteinë', other: '{count} ushqime · {kcal} kcal · {protein} g proteinë' },
  'ownmeal.add': 'Shto {name} në shportë',
  'ownmeal.done': 'Ruaj emrin',
  'ownmeal.remove': 'Hiqe nga vaktet e mia',
  'ownmeal.removed': '{name} u hoq. Ditari nuk ndryshon.',
  'ownmeal.last': 'Si më parë',
  'ownmeal.lastLabel': 'Si më parë: {date}, {kcal} kcal',
  'ownmeal.lastDetail': '{date} · {kcal} kcal',
  'ownmeal.lastSection': 'Herën e fundit · {meal}, {date}',
  'ownmeal.addLast': 'Shto në shportë vaktin e herës së fundit: {meal}, {date}',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'ownmeal.title': 'My meals',
  'ownmeal.all': 'All',
  'ownmeal.save': 'Save with a name',
  'ownmeal.saveTitle': 'Save to my meals',
  'ownmeal.saveHint': 'Next time you log it all with one tap, at any meal.',
  'ownmeal.name': 'Meal name',
  'ownmeal.namePlaceholder': 'My sandwich',
  'ownmeal.replaces': 'You already have a meal with this name. This one replaces it.',
  'ownmeal.taken': 'You already have a meal with this name.',
  'ownmeal.saved': '{name}: saved to my meals',
  'ownmeal.log': 'Log {name}, {kcal} kcal',
  'ownmeal.chip': '{name} · {kcal} kcal',
  'ownmeal.row': { one: '{count} food · {kcal} kcal · {protein} g protein', other: '{count} foods · {kcal} kcal · {protein} g protein' },
  'ownmeal.add': 'Add {name} to the basket',
  'ownmeal.done': 'Save the name',
  'ownmeal.remove': 'Remove from my meals',
  'ownmeal.removed': '{name} removed. Your diary doesn’t change.',
  'ownmeal.last': 'Like last time',
  'ownmeal.lastLabel': 'Like last time: {date}, {kcal} kcal',
  'ownmeal.lastDetail': '{date} · {kcal} kcal',
  'ownmeal.lastSection': 'Last time · {meal}, {date}',
  'ownmeal.addLast': 'Add last time’s meal to the basket: {meal}, {date}',
}
