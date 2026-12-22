import type { Messages, TranslationOf } from '../translate'

// Kopja automatike dhe rikthimi nga hyrja (Vala 15, V165, V166). Çelësat: 'copy.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'copy.auto': 'Kopja automatike',
  'copy.autoDetail': 'Çdo ditë te Documents/Vrull. Pa fotot dhe videot.',
  'copy.last': 'Kopja e fundit: {when} · Documents/Vrull',
  'copy.today': 'sot, {time}',
  'copy.none': 'Ende pa kopje',
  'copy.failed': 'Kopja e fundit dështoi: {reason}',
  'copy.reason.space': 'nuk ka vend në telefon',
  'copy.reason.access': 'telefoni nuk e lejoi shkrimin',
  'copy.reason.unknown': 'skedari nuk u shkrua',
  'copy.save': 'Ruaj një kopje tani',
  'copy.saving': 'Po ruhet',
  'copy.saved': 'U ruajt',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'copy.auto': 'Automatic copy',
  'copy.autoDetail': 'Every day to Documents/Vrull. Without photos and videos.',
  'copy.last': 'Last copy: {when} · Documents/Vrull',
  'copy.today': 'today, {time}',
  'copy.none': 'No copy yet',
  'copy.failed': 'The last copy failed: {reason}',
  'copy.reason.space': 'there is no space on the phone',
  'copy.reason.access': 'the phone did not allow writing',
  'copy.reason.unknown': 'the file was not written',
  'copy.save': 'Save a copy now',
  'copy.saving': 'Saving',
  'copy.saved': 'Saved',
}
