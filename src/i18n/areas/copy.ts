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
  'copy.login.open': 'Rikthe nga një kopje',
  'copy.login.note': 'Vrull hapet me të dhënat e kopjes, pa pritur serverin. Ato dërgohen te serveri kur të hysh përsëri me llogarinë tënde.',
  'copy.login.replaces': 'Ky telefon ka të dhënat e një llogarie tjetër. Kur hapet kjo kopje, ato fshihen nga telefoni, edhe ato që nuk janë dërguar ende te serveri.',
  'copy.login.noOwner': 'Kopja nuk thotë e cilës llogari është. Hyr me llogarinë tënde dhe riktheje te Cilësimet › Llogaria.',
  'copy.delete.stays': 'Kopjet te Documents/Vrull mbeten në telefon; i fshin ti nga Skedarët.',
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
  'copy.login.open': 'Restore from a copy',
  'copy.login.note': 'Vrull opens with the data in the copy, without waiting for the server. It is sent to the server when you sign in again with your account.',
  'copy.login.replaces': 'This phone has the data of another account. When this copy opens, that data is deleted from the phone, including anything not yet sent to the server.',
  'copy.login.noOwner': 'The copy does not say which account it belongs to. Sign in with your account and restore it in Settings › Account.',
  'copy.delete.stays': 'The copies in Documents/Vrull stay on the phone; you can delete them in your Files app.',
}
