// Superset-et dhe qarqet (V110, SPEC §0.3k), pa UI: slotet e njëpasnjëshme të një dite me të njëjtin
// `supersetGroup` janë një grup, 2 ushtrime superset dhe 3–4 qark. Një numër që nuk ka fqinj me të njëjtin
// numër nuk krijon grup. Shkronja e grupit (A, B…) vjen nga radha e grupeve në ditë, jo nga numri i ruajtur,
// që editori, seanca dhe faqja e programit të thonë të njëjtën shkronjë.

export const MAX_GROUP_SIZE = 4

export interface SupersetGroup {
  /** "A", "B"… sipas radhës së grupeve në ditë. */
  letter: string
  kind: 'superset' | 'circuit'
  /** Çelësat e sloteve të grupit, sipas radhës në ditë. */
  keys: string[]
}

export interface SupersetPlace {
  group: SupersetGroup
  /** Vendi i slotit në grup, nga 0 (A1 = 0). */
  index: number
}

interface GroupSlot {
  position: number
  supersetGroup?: number | null
}

const letterOf = (index: number) => String.fromCharCode(65 + (index % 26))

/** Grupet e një dite, sipas radhës; `keyOf` jep çelësin e slotit (`slotId` te plani, `id` te rreshti). */
export function supersetGroups<S extends GroupSlot>(slots: readonly S[], keyOf: (slot: S) => string): SupersetGroup[] {
  const ordered = [...slots].sort((a, b) => a.position - b.position)
  const groups: SupersetGroup[] = []
  let run: S[] = []
  const flush = () => {
    if (run.length >= 2) groups.push({ letter: letterOf(groups.length), kind: run.length === 2 ? 'superset' : 'circuit', keys: run.map(keyOf) })
    run = []
  }
  for (const slot of ordered) {
    const group = slot.supersetGroup ?? null
    if (group !== null && run.length > 0 && run[0].supersetGroup === group && run.length < MAX_GROUP_SIZE) {
      run.push(slot)
      continue
    }
    flush()
    if (group !== null) run = [slot]
  }
  flush()
  return groups
}

/** Grupi dhe vendi i çdo sloti që është në një grup; slotet vetëm nuk janë te harta. */
export function supersetPlaces<S extends GroupSlot>(slots: readonly S[], keyOf: (slot: S) => string): Map<string, SupersetPlace> {
  const places = new Map<string, SupersetPlace>()
  for (const group of supersetGroups(slots, keyOf)) group.keys.forEach((key, index) => places.set(key, { group, index }))
  return places
}
