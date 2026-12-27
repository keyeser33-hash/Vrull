import { localDay } from '@/lib/calendar'
import type { HistorySet } from './loads'

// Setet e një ushtrimi pa kaluar gjithë historinë (V263d). Peshat e një jave pyesin për dyzet ushtrime, disa herë secilin;
// me tre vjet të importuara çdo pyetje kalonte 16 000 sete. Indeksi ndërtohet në pyetjen e parë mbi një listë dhe jeton sa
// lista: historia është e njëjta listë derisa ndryshon një set (`trainingHistory`), dhe askush nuk e ndryshon në vend.

const indexes = new WeakMap<readonly HistorySet[], Map<string, HistorySet[]>>()
const NONE: HistorySet[] = []

/** Setet e një ushtrimi, me radhën e historisë. Lista është e përbashkët: filtrohet ose kopjohet, nuk ndryshohet. */
export function setsOf(history: readonly HistorySet[], exerciseId: string): readonly HistorySet[] {
  let index = indexes.get(history)
  if (!index) {
    index = new Map()
    for (const set of history) {
      const mine = index.get(set.exerciseId)
      if (mine) mine.push(set)
      else index.set(set.exerciseId, [set])
    }
    indexes.set(history, index)
  }
  return index.get(exerciseId) ?? NONE
}

let zone = NaN
let days = new WeakMap<object, string>()

/** Dita vendore e një seti, e llogaritur një herë: setet e historisë mbeten të njëjtat objekte. Një zonë tjetër orare i nis nga e para. */
export function dayOfSet(set: { loggedAt: string }): string {
  let day = days.get(set)
  if (!day) days.set(set, (day = localDay(set.loggedAt)))
  return day
}

/** Thirret kur ndërtohet historia: telefoni mund të ketë ndërruar zonën orare ndërkohë. */
export function checkZone(now = new Date()) {
  const offset = now.getTimezoneOffset()
  if (offset === zone) return
  zone = offset
  days = new WeakMap()
}
