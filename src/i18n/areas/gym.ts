import type { Messages, TranslationOf } from '../translate'

// Pajisjet e palestrës dhe disqet mbi shufër (V227). Çelësat: 'gym.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'gym.title': 'Pajisjet e palestrës',
  'gym.plates': 'Disqet',
  'gym.plates.note': 'Shufra rritet me {step}: dyfishi i diskut më të vogël.',
  'gym.dumbbells': 'Dumbbell-at',
  'gym.dumbbellStep': 'Hapi i dumbbell-ave',
  'gym.dumbbellMax': 'Dumbbell-i më i rëndë',
  'gym.noLimit': 'Pa kufi',
  'gym.maxField': 'Pesha, {unit}',
  'gym.maxNote': 'Pesha e sugjeruar nuk e kalon. Lëre bosh për pa kufi.',
  'gym.maxInvalid': 'Shkruaj një peshë mes 1 dhe {max}.',
  'gym.cableStep': 'Hapi i kabllove',
  'gym.machineStep': 'Hapi i makinerive',
  'gym.stacks': 'Kabllot dhe makineritë',
  'gym.lb': 'Me lb hapat janë të fiksuar dhe disqet në kg nuk përdoren.',
  'gym.saveFailed': 'Ndryshimi nuk u ruajt. Provo përsëri.',
  'gym.heaviest': 'Dumbbell-i më i rëndë i palestrës: shto përsëritje',
  'gym.sheet.title': 'Shufra dhe disqet',
  'gym.sheet.side': 'Disqet e një ane',
  'gym.noLoad': 'Me këto disqe nuk bëhet',
  'gym.plateCount': '{count} × {weight}',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'gym.title': 'Gym equipment',
  'gym.plates': 'Plates',
  'gym.plates.note': 'The barbell goes up in {step}: twice the smallest plate.',
  'gym.dumbbells': 'Dumbbells',
  'gym.dumbbellStep': 'Dumbbell step',
  'gym.dumbbellMax': 'Heaviest dumbbell',
  'gym.noLimit': 'No limit',
  'gym.maxField': 'Weight, {unit}',
  'gym.maxNote': 'The suggested weight never goes above it. Leave empty for no limit.',
  'gym.maxInvalid': 'Enter a weight between 1 and {max}.',
  'gym.cableStep': 'Cable step',
  'gym.machineStep': 'Machine step',
  'gym.stacks': 'Cables and machines',
  'gym.lb': 'In lb the steps are fixed and the kg plates are not used.',
  'gym.saveFailed': 'The change was not saved. Try again.',
  'gym.heaviest': 'Heaviest dumbbell in the gym: add reps',
  'gym.sheet.title': 'Bar and plates',
  'gym.sheet.side': 'Plates on one side',
  'gym.noLoad': 'These plates cannot make it',
  'gym.plateCount': '{count} × {weight}',
}
