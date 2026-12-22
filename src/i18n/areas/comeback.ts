import type { Messages, TranslationOf } from '../translate'

// Sot pas stërvitjes, rikujtuesi i mbrëmjes me një buton dhe kujtesat e kthimit (Vala 16, V172c, V175, V176). Çelësat: 'comeback.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'comeback.done': 'E bërë sot',
  'comeback.doneMinutes': '{minutes} min',
  'comeback.doneSets': { one: '{count} set', other: '{count} sete' },
  'comeback.allPlan': 'Krejt si në plan',
  'comeback.allPlanDone': { one: '{count} vakt u regjistrua', other: '{count} vakte u regjistruan' },
  'comeback.allPlanDoneText': 'Si në plan. Hape app-in kur të duash t’i ndryshosh.',
  'comeback.day8': '{workout} të pret',
  'comeback.day8Text': 'Nis me peshë më të lehtë, pjesën tjetër e bën programi.',
  'comeback.day15': 'Programi yt është aty ku e le',
  'comeback.day15Text': 'E radhës: {workout}. Një stërvitje e shkurtër mjafton për t’u kthyer.',
  'comeback.day29': 'Të dhënat e tua janë këtu',
  'comeback.day29Text': 'Kur të duash të rifillosh, nis me {workout}. Kjo është kujtesa e fundit.',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'comeback.done': 'Done today',
  'comeback.doneMinutes': '{minutes} min',
  'comeback.doneSets': { one: '{count} set', other: '{count} sets' },
  'comeback.allPlan': 'All as planned',
  'comeback.allPlanDone': { one: '{count} meal logged', other: '{count} meals logged' },
  'comeback.allPlanDoneText': 'As planned. Open the app to change them.',
  'comeback.day8': '{workout} is waiting for you',
  'comeback.day8Text': 'Start lighter and the programme takes care of the rest.',
  'comeback.day15': 'Your programme is where you left it',
  'comeback.day15Text': 'Next up: {workout}. One short workout is enough to get back.',
  'comeback.day29': 'Your data is here',
  'comeback.day29Text': 'When you want to restart, begin with {workout}. This is the last reminder.',
}
