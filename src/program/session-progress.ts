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
  doneSets: number
  totalSets: number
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
  return {
    slots,
    current,
    next,
    doneSets: slots.reduce((total, entry) => total + entry.done, 0),
    totalSets: slots.reduce((total, entry) => total + entry.slot.sets, 0),
  }
}

/**
 * Pushimi pas një seti (ose segmenti) të `slot`, me setet e seancës bashkë me të (`after`): 0 kur seanca
 * mbaroi; 0 kur një ushtrim tjetër i hapur i grupit ka më pak sete (raundi vazhdon pa pushim, V110);
 * përndryshe pushimi i slotit. Rest-pause dhe drop set-i kanë rregullat e tyre te thirrësi. Seanca dhe
 * njoftimi i seancës e marrin nga këtu, që pushimi të jetë i njëjtë.
 */
export function restAfterSet(plan: Pick<SessionPlan, 'slots'>, after: { slotId: string | null }[], slot: PlannedSlot): number {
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
  }
  return slot.restSeconds
}
