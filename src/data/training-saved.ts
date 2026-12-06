import type { CardioEntry } from './cardio'

// Pika e vetme pas ruajtjes së një stërvitjeje (V126): "Mbyll stërvitjen" (`finishWorkout`) dhe kardio (`addCardio`,
// `updateCardio`) dhe fshirja e kardios (`removeCardio`) njoftojnë dëgjuesit këtu; app-data.ts regjistron shkrimin te Health Connect. Dëgjuesit nisen pas
// ruajtjes dhe nuk priten: mbyllja e seancës nuk vonon dhe nuk ndalet kurrë nga ta, një gabim i tyre vetëm regjistrohet.

export type TrainingSaved =
  | {
      kind: 'session'
      sessionId: string
      /** `program_days.id` i seancës, për emrin e ditës. */
      dayId: string | null
      /** Siç ishin në mbyllje: "E bëra" i ndryshon më pas, por shkrimi nuk duhet të varet nga radha e leximeve. */
      startedAt: string | null
      endedAt: string
    }
  | { kind: 'cardio'; entry: CardioEntry }
  /** Një kardio e fshirë (`removeCardio`): ExerciseSession-i me të njëjtën id fshihet te Health Connect. */
  | { kind: 'removed'; id: string }

export type TrainingSavedListener = (event: TrainingSaved) => unknown

const listeners = new Set<TrainingSavedListener>()

/** Regjistron një dëgjues; kthen funksionin që e heq. */
export function onTrainingSaved(listener: TrainingSavedListener): () => void {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

/** Njofton dëgjuesit pa i pritur; gabimi i tyre (edhe i menjëhershëm) vetëm regjistrohet. */
export function trainingSaved(event: TrainingSaved) {
  for (const listener of listeners) {
    void Promise.resolve()
      .then(() => listener(event))
      .catch((error: unknown) => console.warn('Pas ruajtjes së stërvitjes', error))
  }
}
