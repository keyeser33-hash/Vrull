import type { Messages, TranslationOf } from '../translate'

// Shto te stërvitja e sotme dhe "Bëje sot këtë" (V241, V242). Çelësat: 'extra.*'.
// Një skedar për zonë, që detyrat paralele të mos prekin të njëjtin skedar; sq.ts dhe en.ts i bashkojnë.

export const sq = {
  'extra.addExercise': 'Shto ushtrim',
  'extra.add.text': 'Ushtrimi hyn në fund, me 3 sete, vetëm për sot. Programi nuk ndryshon.',

  // "Edhe një set" (V241): seanca dhe stërvitja e mbyllur.
  'extra.set.add': 'Edhe një set',
  'extra.set.addFor': 'Edhe një set te {exercise}',
  'extra.set.note': 'Set shtesë, jashtë planit.',
  'extra.set.remove': 'Hiqe',
  'extra.set.removeFor': 'Hiq setin shtesë te {exercise}',

  // "Shto set" te një stërvitje e mbyllur (V241d).
  'extra.past.hint': 'Gabim në regjistrim, ose një set që harrove? Zgjidh setin dhe ndryshoje, ose shtoje. e1RM, rekordet dhe peshat e sugjeruara rillogariten.',
  'extra.past.pick': 'Prek setin që do të ndryshosh, ose shto një.',
  'extra.past.add': 'Shto set',
  'extra.past.addFor': 'Shto set te {exercise}',
  'extra.past.save': 'Ruaj setin',

  // Stërvitja e lirë për një ditë të shkuar (V241e).
  'extra.after.empty': 'Zgjidh ditën dhe ushtrimet që bëre. Radha e programit nuk lëviz.',
  'extra.after.intro': 'Ushtrimet që ke bërë më parë vijnë me vlerat e herës së fundit. Ndrysho vetëm çfarë ndryshoi.',
  'extra.after.date': 'Data',
  'extra.after.repsLimit': 'Përsëritjet: numër i plotë, nga 1 deri në {max}.',
  'extra.after.secondsLimit': 'Sekondat: numër i plotë, nga 1 deri në {max}.',

  // Mbyllja: krahasimi i volumit kur njëra stërvitje ka punë shtesë (V241c).
  'extra.volume.plan': 'vetëm setet e planit',

  // "Bëje sot këtë" (V242): faqja e stërvitjes dhe "Kapërce" te Sot.
  'extra.pick.title': 'Bëje sot këtë',
  'extra.pick.today': 'Sot: {workout}.',
  'extra.pick.other': '{other} mbetet për {when}.',
  'extra.pick.otherNext': '{other} mbetet te radha e programit.',
  'extra.pick.workout': 'Stërvitja {number}',
  'extra.pick.tomorrow': 'nesër',
  'extra.pick.for.1': 'të hënën',
  'extra.pick.for.2': 'të martën',
  'extra.pick.for.3': 'të mërkurën',
  'extra.pick.for.4': 'të enjten',
  'extra.pick.for.5': 'të premten',
  'extra.pick.for.6': 'të shtunën',
  'extra.pick.for.7': 'të dielën',
  'extra.pick.soon': {
    one: '{muscle}: stërvitja e fundit para një ore, më pak se 48 orë pushim.',
    other: '{muscle}: stërvitja e fundit para {count} orësh, më pak se 48 orë pushim.',
  },
  'extra.pick.note': 'Vlen vetëm për sot. Pas saj programi vazhdon te e para e pabërë, dhe asgjë nuk quhet e kapërcyer.',
  'extra.pick.blocked': 'Ke një seancë të hapur me sete. Mbylle atë, pastaj zgjidhe këtë.',
  'extra.pick.picked': 'E zgjedhur vetëm për sot.',
  'extra.pick.when': 'Stërvitja: {when}.',
  'extra.pick.undo': 'Kthehu te radha e programit',
  'extra.pick.undoText': 'Kjo stërvitje mbetet te vendi i saj, dhe sot vjen ajo e radhës.',
} as const satisfies Messages

export const en: TranslationOf<typeof sq> = {
  'extra.addExercise': 'Add exercise',
  'extra.add.text': 'The exercise goes at the end, with 3 sets, for today only. Your programme does not change.',

  'extra.set.add': 'One more set',
  'extra.set.addFor': 'One more set of {exercise}',
  'extra.set.note': 'Extra set, outside the plan.',
  'extra.set.remove': 'Remove',
  'extra.set.removeFor': 'Remove the extra set of {exercise}',

  'extra.past.hint': 'Logged something wrong, or forgot a set? Pick the set and change it, or add one. e1RM, records and suggested weights are recalculated.',
  'extra.past.pick': 'Tap the set you want to change, or add one.',
  'extra.past.add': 'Add set',
  'extra.past.addFor': 'Add a set of {exercise}',
  'extra.past.save': 'Save set',

  'extra.after.empty': 'Pick the day and the exercises you did. Your programme stays where it is.',
  'extra.after.intro': 'Exercises you have done before come with their last values. Change only what changed.',
  'extra.after.date': 'Date',
  'extra.after.repsLimit': 'Reps: a whole number from 1 to {max}.',
  'extra.after.secondsLimit': 'Seconds: a whole number from 1 to {max}.',

  'extra.volume.plan': 'plan sets only',

  'extra.pick.title': 'Do this one today',
  'extra.pick.today': 'Today: {workout}.',
  'extra.pick.other': '{other} stays for {when}.',
  'extra.pick.otherNext': '{other} stays in its place in the programme.',
  'extra.pick.workout': 'Workout {number}',
  'extra.pick.tomorrow': 'tomorrow',
  'extra.pick.for.1': 'Monday',
  'extra.pick.for.2': 'Tuesday',
  'extra.pick.for.3': 'Wednesday',
  'extra.pick.for.4': 'Thursday',
  'extra.pick.for.5': 'Friday',
  'extra.pick.for.6': 'Saturday',
  'extra.pick.for.7': 'Sunday',
  'extra.pick.soon': {
    one: '{muscle}: last trained an hour ago, less than 48 hours of rest.',
    other: '{muscle}: last trained {count} hours ago, less than 48 hours of rest.',
  },
  'extra.pick.note': 'Only for today. After it the programme goes on from the first workout you have not done, and nothing counts as skipped.',
  'extra.pick.blocked': 'You have an open session with sets. Finish it, then choose this one.',
  'extra.pick.picked': 'Chosen for today only.',
  'extra.pick.when': 'Workout: {when}.',
  'extra.pick.undo': 'Back to the programme order',
  'extra.pick.undoText': 'This workout stays in its place, and today is the next one again.',
}
