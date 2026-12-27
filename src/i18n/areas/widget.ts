import type { Messages, TranslationOf } from '../translate'

// Widget-et në ekranin kryesor të Android-it: "Vrull sot" (Vala 14, V155) dhe "Uji dhe proteina" (Vala 29, V255). Çelësat: 'widget.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.
// Telefoni i merr tekstet gati nga JS-i (src/widget/widget-state.ts); `{total}` te uji e plotëson widget-i vetë
// pas një "+250 ml" kur app-i fle, prandaj mbetet si tekst, jo si parametër.

export const sq = {
  'widget.title': 'Vrull sot',
  'widget.train': '{day} · {time}',
  'widget.session': { one: '{day} · {done} nga {count} set', other: '{day} · {done} nga {count} sete' },
  'widget.rest': 'Ditë pushimi',
  'widget.done': 'U krye për sot',
  'widget.none': 'Pa program të hapur',
  'widget.completed': 'Programi u përfundua',
  'widget.skipped': 'Stërvitja u kapërcye',
  'widget.setup': 'Hape Vrullin për të nisur',
  'widget.stale': 'Hape Vrullin për ditën e re',
  'widget.protein.left': 'Proteina: mbeten {amount}',
  'widget.protein.done': 'Proteina u mbyll',
  'widget.water': 'Uji {total} nga {target}',
  'widget.water.noTarget': 'Uji {total}\u00a0L',
  // Widget-i i vogël "Uji dhe proteina" (V255): nën numrin, "nga 3,5 L" ose "nga 180 g".
  'widget.goal': 'nga {target}',
  'widget.action.start': 'Fillo',
  'widget.action.resume': 'Vazhdo',
  'widget.action.open': 'Hap',
  'widget.water.add': '+{ml}\u00a0ml',
  'widget.water.addShort': '+{ml}',
  'widget.water.spoken': 'Shto {ml} ml ujë',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'widget.title': 'Vrull today',
  'widget.train': '{day} · {time}',
  'widget.session': { one: '{day} · {done} of {count} set', other: '{day} · {done} of {count} sets' },
  'widget.rest': 'Rest day',
  'widget.done': 'Done for today',
  'widget.none': 'No programme open',
  'widget.completed': 'Programme complete',
  'widget.skipped': 'Workout skipped',
  'widget.setup': 'Open Vrull to get started',
  'widget.stale': 'Open Vrull for the new day',
  'widget.protein.left': 'Protein: {amount} to go',
  'widget.protein.done': 'Protein goal reached',
  'widget.water': 'Water {total} of {target}',
  'widget.water.noTarget': 'Water {total}\u00a0L',
  'widget.goal': 'of {target}',
  'widget.action.start': 'Start',
  'widget.action.resume': 'Resume',
  'widget.action.open': 'Open',
  'widget.water.add': '+{ml}\u00a0ml',
  'widget.water.addShort': '+{ml}',
  'widget.water.spoken': 'Add {ml} ml of water',
}
