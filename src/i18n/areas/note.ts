import type { Messages, TranslationOf } from '../translate'

// Shënimi i përdoruesit për një ushtrim (V182). Çelësat: 'note.*'.

export const sq = {
  'note.title': 'Shënimi yt',
  'note.yours': 'Shënimi yt',
  'note.add': 'Shto shënim',
  'note.example': 'P.sh. karrigia në 4, kapja e ngushtë',
  'note.hint': 'Del nën emrin e ushtrimit sa herë e bën, në çdo program.',
  'note.remove': 'Hiqe',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'note.title': 'Your note',
  'note.yours': 'Your note',
  'note.add': 'Add a note',
  'note.example': 'E.g. seat on 4, narrow grip',
  'note.hint': 'Shows under the exercise name every time you do it, in every programme.',
  'note.remove': 'Remove',
}
