import { useState } from 'react'
import { MAX_REPS, MAX_SECONDS } from '@/data/history'
import { type AfterRow, type AfterSet, afterTracking, validAfterSet } from '@/data/workout-after'
import { useI18n } from '@/i18n/use-i18n'
import { shownWeight, toKg, useWeightUnit } from '@/lib/weight-unit'

/** Vlerat e një seti siç shkruhen te fushat. */
interface Draft {
  weight: string
  reps: string
}

interface AfterItem {
  row: AfterRow
  done: boolean
  /** "Setet veç e veç": një fushë për çdo set. */
  open: boolean
  sets: Draft[]
  /** Vlerat me të cilat u hap rreshti, për numrin e ndryshimeve. */
  initial: readonly Draft[]
}

export type AfterTableState = ReturnType<typeof useAfterTable>

/** Numër nga fusha: presja dhe pika vlejnë të dyja; bosh ose i pavlefshëm = null. */
export function parseAfter(text: string, max: number): number | null {
  const value = Number(text.trim().replace(',', '.'))
  return text.trim() !== '' && Number.isFinite(value) && value >= 0 && value <= max ? value : null
}

/** Sa përsëritje ose sekonda mban një set te serveri. */
export const maxAmount = (timed: boolean) => (timed ? MAX_SECONDS : MAX_REPS)

/** Përsëritjet ose sekondat e shkruara: numër i plotë, nga 1 deri te kufiri; përndryshe null. */
export function parseAmount(text: string, timed: boolean): number | null {
  const value = parseAfter(text, maxAmount(timed))
  return value !== null && value > 0 && Number.isInteger(value) ? value : null
}

/** Një vend ka dy rreshta pas një ndërrimi në mes të ushtrimit (V270b). */
export const afterKey = (row: AfterRow) => `${row.slot.slotId}:${row.exercise.id}`

const uniform = (sets: readonly Draft[]) => sets.every((set) => set.weight === sets[0].weight && set.reps === sets[0].reps)

/** Gjendja e tabelës. Rreshtat lexohen një herë, kur hapet: një rilexim i bazës nuk i prish ato që po shkruhen. */
export function useAfterTable(rows: readonly AfterRow[]) {
  const { fmt } = useI18n()
  const unit = useWeightUnit()
  const text = (value: number | null) => (value === null ? '' : fmt.number(value))
  // Pesha shkruhet në njësinë e zgjedhur dhe ruhet në kg (V115).
  const weightText = (kg: number | null) => (kg === null ? '' : fmt.number(shownWeight(kg, unit)))
  const maxWeight = unit === 'lb' ? 2200 : 999
  const kgOf = (input: string) => {
    const value = parseAfter(input, maxWeight)
    return value === null ? null : toKg(value, unit)
  }
  const toItem = (row: AfterRow): AfterItem => {
    const sets = row.sets.map((set) => ({ weight: weightText(set.weightKg), reps: text(afterTracking(row) === 'timed' ? set.seconds : set.reps) }))
    return { row, done: true, open: !uniform(sets), sets, initial: sets }
  }
  const [items, setItems] = useState<AfterItem[]>(() => rows.map(toItem))
  // Fusha del si gabim vetëm pasi përdoruesi e preku (V74): të paprekurat mbeten asnjanëse.
  const [touched, setTouched] = useState<ReadonlySet<string>>(new Set())

  const values = ({ row, sets, initial }: AfterItem): AfterSet[] =>
    sets.map((set, at) => {
      // Një fushë e paprekur mban vlerën e saktë: te lb teksti i rrumbullakosur do ta ndryshonte peshën (V251a).
      const kept: AfterSet | undefined = row.sets[at]
      const tracking = afterTracking(row)
      const timed = tracking === 'timed'
      const amount = parseAmount(set.reps, timed)
      const typed: AfterSet = { id: kept?.id, ...(kept?.setNumber && { setNumber: kept.setNumber }), weightKg: tracking === 'weight_reps' ? kgOf(set.weight) : null, reps: timed ? null : amount, seconds: timed ? amount : null }
      if (!kept) return typed
      const weightKg = set.weight === initial[at]?.weight ? kept.weightKg : typed.weightKg
      return set.reps === initial[at]?.reps ? { ...kept, weightKg } : { ...typed, weightKg }
    })
  const update = (index: number, change: (item: AfterItem) => AfterItem) => setItems((current) => current.map((item, at) => (at === index ? change(item) : item)))
  const done = items.filter((item) => item.done)

  return {
    items,
    unit,
    kgOf,
    touched,
    touch: (key: string) => setTouched((current) => (current.has(key) ? current : new Set(current).add(key))),
    toggleDone: (index: number) => update(index, (item) => ({ ...item, done: !item.done })),
    toggleOpen: (index: number) => update(index, (item) => ({ ...item, open: !item.open })),
    /** `set` null: të gjitha setet njësoj. */
    setField: (index: number, set: number | null, field: keyof Draft, value: string) =>
      update(index, (item) => ({ ...item, sets: item.sets.map((entry, at) => (set === null || at === set ? { ...entry, [field]: value } : entry)) })),
    /** Një set më shumë merr vlerat e të fundit. */
    setCount: (index: number, count: number) => update(index, (item) => ({ ...item, sets: Array.from({ length: count }, (_, at) => item.sets[at] ?? item.sets.at(-1)!) })),
    append: (added: readonly AfterRow[]) =>
      setItems((current) => [...current, ...added.filter((row) => !current.some((item) => afterKey(item.row) === afterKey(row))).map(toItem)]),
    done: done.length,
    changed: done.filter((item) => JSON.stringify(item.sets) !== JSON.stringify(item.initial)).length,
    /** Ushtrimet "Bërë" me një vlerë që mungon. */
    missing: done.filter((item) => values(item).some((set) => !validAfterSet(set, afterTracking(item.row)))).length,
    /** Ushtrimet "Bërë" me vlerat e shkruara. */
    picked: () => done.map((item) => ({ ...item.row, sets: values(item) })),
  }
}
