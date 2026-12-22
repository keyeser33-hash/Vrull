import type { Messages, TranslationOf } from '../translate'

// Seti nga pushimi me përsëritjet e vërteta, "Më vonë" dhe "Jo sot" te seanca (Vala 16, V170, V171). Çelësat: 'later.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'later.save': 'Ruaj setin {set} · {value}',
  'later.saveSegment': 'Ruaj segmentin · {value}',
  'later.orWith': 'Ose ruaj me',
  'later.saveWith': 'Ruaj setin {set} me {value}',
  'later.move': 'Më vonë',
  'later.moveFor': 'Më vonë: {exercise} shkon në fund',
  'later.drop': 'Jo sot',
  'later.dropFor': 'Jo sot: hiq {exercise} nga seanca',
  'later.dropped': 'Jo sot',
  'later.restore': 'Kthe',
  'later.restoreFor': 'Kthe {exercise} te seanca',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'later.save': 'Save set {set} · {value}',
  'later.saveSegment': 'Save segment · {value}',
  'later.orWith': 'Or save with',
  'later.saveWith': 'Save set {set} with {value}',
  'later.move': 'Later',
  'later.moveFor': 'Later: {exercise} goes to the end',
  'later.drop': 'Not today',
  'later.dropFor': 'Not today: remove {exercise} from the session',
  'later.dropped': 'Not today',
  'later.restore': 'Bring back',
  'later.restoreFor': 'Bring {exercise} back to the session',
}
