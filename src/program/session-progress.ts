import { planSetCounts } from './extra-work'
import { isFreeSlot } from './free-workout'
import { supersetPlaces } from './supersets'
import type { PlannedSlot, SessionPlan } from './types'

export interface SlotProgress {
  slot: PlannedSlot
  done: number
}

export interface SessionProgress {
  slots: SlotProgress[]
  /** Ushtrimi në ekran; null kur të gjitha setet janë bërë. */
  current: number | null
  /** Ushtrimi pas të tanishmit që ka ende sete. */
  next: number | null
  /** Setet e planit; ato shtesë (V241) numërohen veç. */
  doneSets: number
  totalSets: number
  extraSets: number
}

/**
 * Ku jemi në seancë: setet e bëra për çdo ushtrim, ushtrimi në ekran dhe ai që vjen pas. Brenda një
 * superset-i ose qarku (V110) ushtrimet bëhen me radhë, një set secili: në ekran del ai i grupit me më
 * pak sete të bëra, dhe kur janë njësoj, i pari.
 */
export function sessionProgress(
  plan: Pick<SessionPlan, 'slots'>,
  sets: { slotId: string | null }[],
  selectedSlotId?: string | null,
): SessionProgress {
  const slots = plan.slots.map((slot) => ({
    slot,
    done: Math.min(slot.sets, sets.filter((set) => set.slotId === slot.slotId).length),
  }))
  const open = (index: number) => slots[index].done < slots[index].slot.sets
  const places = supersetPlaces(plan.slots, (slot) => slot.slotId)
  /** Raundi i grupit: ushtrimi i hapur me më pak sete, i pari kur janë njësoj. */
  const inRound = (index: number) => {
    const place = places.get(slots[index].slot.slotId)
    if (!place) return index
    let best = index
    for (const key of place.group.keys) {
      const candidate = slots.findIndex((entry) => entry.slot.slotId === key)
      if (candidate >= 0 && open(candidate) && (slots[candidate].done < slots[best].done || (slots[candidate].done === slots[best].done && candidate < best))) best = candidate
    }
    return best
  }
  const selected = slots.findIndex((entry) => entry.slot.slotId === selectedSlotId)
  const first = slots.findIndex((_, index) => open(index))
  const current = selected >= 0 && open(selected) ? selected : first >= 0 ? inRound(first) : null
  let next: number | null = null
  if (current !== null) {
    for (let step = 1; step < slots.length; step++) {
      const index = (current + step) % slots.length
      if (open(index)) {
        next = index
        break
      }
    }
  }
  const { done, total, extra } = planSetCounts(slots)
  return { slots, current, next, doneSets: done, totalSets: total, extraSets: extra }
}

/**
 * Pushimi pas një seti (ose segmenti) të `slot`, me setet e seancës bashkë me të (`after`): 0 kur seanca
 * mbaroi; 0 kur një ushtrim tjetër i hapur i grupit ka më pak sete (raundi vazhdon pa pushim, V110);
 * përndryshe pushimi i slotit. Rest-pause dhe drop set-i kanë rregullat e tyre te thirrësi. Seanca dhe
 * njoftimi i seancës e marrin nga këtu, që pushimi të jetë i njëjtë.
 */
export function restAfterSet(plan: Pick<SessionPlan, 'slots'>, after: { slotId: string | null }[], slot: PlannedSlot): number {
  // Stërvitja e lirë (V231) s'ka set të fundit derisa të mbyllet: pas tij mund të vijë një ushtrim tjetër.
  if (plan.slots.every((entry) => isFreeSlot(entry.slotId))) return slot.restSeconds
  const progress = sessionProgress(plan, after)
  if (progress.current === null) return 0
  const place = supersetPlaces(plan.slots, (entry) => entry.slotId).get(slot.slotId)
  if (place) {
    const doneOf = (slotId: string) => progress.slots.find((entry) => entry.slot.slotId === slotId)
    const mine = doneOf(slot.slotId)?.done ?? 0
    const roundGoesOn = place.group.keys.some((key) => {
      const entry = doneOf(key)
      return key !== slot.slotId && !!entry && entry.done < entry.slot.sets && entry.done < mine
    })
    if (roundGoesOn) return 0
    // Pushimi pas raundit: më i gjati i grupit, që të mos varet nga ushtrimi që e mbyll raundin.
    return Math.max(...place.group.keys.map((key) => doneOf(key)?.slot.restSeconds ?? 0))
  }
  return slot.restSeconds
}

/**
 * Ushtrimi i grupit që vjen pas një seti të `slot` (setet bashkë me të, `after`): brenda raundit ushtrimi tjetër,
 * pas raundit i pari i raundit tjetër; null kur sloti s'është në grup ose grupi mbaroi. Seanca e mban në ekran,
 * që një grup i nisur me dorë nga lista të vazhdojë edhe kur një ushtrim para tij është ende i hapur.
 */
export function groupNext(plan: Pick<SessionPlan, 'slots'>, after: { slotId: string | null }[], slot: Pick<PlannedSlot, 'slotId'>): string | null {
  const place = supersetPlaces(plan.slots, (entry) => entry.slotId).get(slot.slotId)
  if (!place) return null
  const progress = sessionProgress(plan, after)
  let best: SlotProgress | null = null
  for (const key of place.group.keys) {
    const entry = progress.slots.find((candidate) => candidate.slot.slotId === key)
    if (entry && entry.done < entry.slot.sets && (!best || entry.done < best.done)) best = entry
  }
  return best?.slot.slotId ?? null
}
