import { useSyncExternalStore } from 'react'
import type { Format, NumberOptions } from '@/i18n/format'
import { weightStep as kgStep } from '@/program/loads'
import type { Equipment } from '@/program/types'
import { safeStorage } from './safe-storage'

// Njësia e peshës (V115, SPEC §0.3l): kg (parazgjedhja) ose lb. Baza ruan gjithmonë kg; ky është
// vendi i vetëm që kthen, formaton dhe lexon pesha me lb: asnjë ekran nuk shumëzon vetë me 0,4536.
// Si sfondi: kopja në telefon (ky skedar) që asnjë ekran të mos presë bazën, dhe `user_settings.weight_unit`
// që sinkronizohet (data/weight-unit.ts).

export const WEIGHT_UNITS = ['kg', 'lb'] as const
export type WeightUnit = (typeof WEIGHT_UNITS)[number]
export const DEFAULT_WEIGHT_UNIT: WeightUnit = 'kg'
const STORAGE_KEY = 'th-weight-unit'

export const KG_PER_LB = 0.45359237

export const isWeightUnit = (value: unknown): value is WeightUnit => value === 'kg' || value === 'lb'

const cents = (value: number) => Math.round(value * 100) / 100

/** Hyrja në njësinë e zgjedhur → kg për bazën (lb × 0,45359237, 2 shifra). */
export function toKg(value: number, unit: WeightUnit): number {
  return unit === 'lb' ? cents(value * KG_PER_LB) : value
}

/** Kg nga baza → njësia e zgjedhur, pa rrumbullakim (formatimi rrumbullakos). */
export function fromKg(kg: number, unit: WeightUnit): number {
  return unit === 'lb' ? kg / KG_PER_LB : kg
}

/** Hapat në lb (V115): shufra dhe EZ 5, dumbbell 5, kabllo dhe makineri 10, kettlebell 5. */
const LB_STEPS: Partial<Record<Equipment, number>> = { barbell: 5, ez_bar: 5, dumbbell: 5, cable: 10, machine: 10, kettlebell: 5 }
const LB_DEFAULT_STEP = 5

/**
 * Hapi i peshës në njësinë e shfaqur. Në kg: `weight_steps` i përdoruesit ose parazgjedhja e §7; në lb:
 * hapat e V115 (`weight_steps` vlen vetëm në kg).
 */
export function weightStep(equipment: Equipment, unit: WeightUnit, stepsKg: Partial<Record<Equipment, number>> = {}): number {
  return unit === 'lb' ? (LB_STEPS[equipment] ?? LB_DEFAULT_STEP) : kgStep(equipment, stepsKg)
}

const EQUIPMENT: readonly Equipment[] = ['barbell', 'ez_bar', 'dumbbell', 'cable', 'machine', 'bodyweight', 'kettlebell', 'band', 'other']

/**
 * Hapat që merr motori (në kg): në lb, hapat e lb të kthyer saktë në kg që pesha e sugjeruar të bjerë
 * te një hap lb; në kg, `weight_steps` siç është.
 */
export function stepsKgFor(unit: WeightUnit, stepsKg: Partial<Record<Equipment, number>> = {}): Partial<Record<Equipment, number>> {
  if (unit === 'kg') return stepsKg
  return Object.fromEntries(EQUIPMENT.map((equipment) => [equipment, weightStep(equipment, 'lb') * KG_PER_LB]))
}

/** Hapi i një pajisjeje në kg (për motorin dhe pjesën e peshave): hapi në njësinë e zgjedhur, i kthyer saktë. */
export function stepKg(equipment: Equipment, unit: WeightUnit, stepsKg: Partial<Record<Equipment, number>> = {}): number {
  return unit === 'lb' ? weightStep(equipment, 'lb') * KG_PER_LB : kgStep(equipment, stepsKg)
}

/** Rrumbullakim poshtë te hapi (në njësinë e zgjedhur) i një pesha në kg; kthen kg. */
export function roundToStep(kg: number, unit: WeightUnit, step: number): number {
  const steps = Math.floor(fromKg(kg, unit) / step + 1e-9)
  return toKg(cents(steps * step), unit)
}

/** Një hap lart ose poshtë (−1/+1) në njësinë e shfaqur; kthen kg, jo nën 0. */
export function stepWeight(kg: number, direction: 1 | -1, step: number, unit: WeightUnit): number {
  let shown = cents(fromKg(kg, unit))
  if (unit === 'lb') {
    // Kg ruhen me dy shifra: 140 lb kthehet 139,99. Lexohet me një shifër, dhe një vlerë e rrëshqitur më parë
    // (140,1) kthehet te hapi i plotë (V267b).
    shown = Math.round(fromKg(kg, unit) * 10) / 10
    const whole = Math.round(shown / step) * step
    if (step >= LB_DEFAULT_STEP && Math.abs(shown - whole) < 0.25) shown = whole
  }
  return Math.max(0, toKg(cents(shown + direction * step), unit))
}

const defaultDigits = (unit: WeightUnit, options?: NumberOptions): NumberOptions => (unit === 'lb' && !options ? { maxDigits: 1 } : (options ?? {}))

/** "80 kg" / "176,4 lb" me hapësirën që nuk thyhet; `options` si te `fmt.unit`. */
export function formatWeight(fmt: Format, kg: number, unit: WeightUnit, options?: NumberOptions): string {
  return fmt.unit(fromKg(kg, unit), unit, defaultDigits(unit, options))
}

/** Vetëm numri në njësinë e zgjedhur (kolonat e tabelave, ku njësia është te titulli). */
export function formatWeightNumber(fmt: Format, kg: number, unit: WeightUnit, options?: NumberOptions): string {
  return fmt.number(fromKg(kg, unit), defaultDigits(unit, options))
}

/** Hyrja e përdoruesit ("62,5", "225") në njësinë e zgjedhur → kg; null kur nuk është numër pozitiv ose zero. */
export function parseWeight(input: string | number, unit: WeightUnit): number | null {
  const value = typeof input === 'number' ? input : Number(input.trim().replace(',', '.'))
  if (typeof input === 'string' && input.trim() === '') return null
  if (!Number.isFinite(value) || value < 0) return null
  return toKg(value, unit)
}

export function readWeightUnit(): WeightUnit {
  const saved = safeStorage.getItem(STORAGE_KEY)
  return isWeightUnit(saved) ? saved : DEFAULT_WEIGHT_UNIT
}

export interface WeightUnitStore {
  get(): WeightUnit
  /** Ndërron njësinë, e ruan në telefon dhe njofton dëgjuesit; e njëjta vlerë nuk bën asgjë. */
  set(next: WeightUnit): void
  subscribe(listener: () => void): () => void
}

export function createWeightUnitStore(): WeightUnitStore {
  let current = readWeightUnit()
  const listeners = new Set<() => void>()
  return {
    get: () => current,
    set(next) {
      if (next === current) return
      current = next
      safeStorage.setItem(STORAGE_KEY, next)
      listeners.forEach((listener) => listener())
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

/** Njësia e app-it; ekranet e lexojnë me `useWeightUnit`, Pamja e ndërron. */
export const weightUnit = createWeightUnitStore()

export function useWeightUnit(): WeightUnit {
  return useSyncExternalStore(weightUnit.subscribe, weightUnit.get)
}

/** Numri që shfaqet në njësinë e zgjedhur, i rrumbullakuar (1 shifër në lb, 2 në kg), për parametrat e katalogut. */
export function shownWeight(kg: number, unit: WeightUnit): number {
  const scale = unit === 'lb' ? 10 : 100
  return Math.round(fromKg(kg, unit) * scale) / scale
}

/** Rrumbullakimi i një numri që përdoruesi e ka në njësinë e zgjedhur (fusha e peshës). */
export const roundShown = (value: number, unit: WeightUnit) => (unit === 'lb' ? Math.round(value * 10) / 10 : Math.round(value * 100) / 100)

const oneDecimalFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1, useGrouping: false })
/** Një shifër pas presjes, me të njëjtin rrumbullakim si numrat që shfaqen (`fmt`). */
export const roundDisplay = (value: number) => Number(oneDecimalFormat.format(value))

/** Ndryshimi i dy peshave siç shihen: diferenca e numrave të rrumbullakosur në njësinë e zgjedhur (V221e), në kg. */
export function shownChangeKg(beforeKg: number, afterKg: number, unit: WeightUnit): number {
  const diff = roundDisplay(roundDisplay(fromKg(afterKg, unit)) - roundDisplay(fromKg(beforeKg, unit)))
  return unit === 'lb' ? diff * KG_PER_LB : diff
}

/** Parametrat e "Shkruaj një peshë mes {min} dhe {max} {unit}" për peshën e trupit (30–300 kg). */
export const bodyWeightRange = (unit: WeightUnit) => ({ min: shownWeight(30, unit), max: shownWeight(300, unit), unit, example: unit === 'lb' ? 177.5 : 80.5 })

const LB_INCREMENTS = [2, 2.5, 5, 10, 20]

/**
 * Shtesat e rregullit të progresit (kg në bazë): në kg 1–10; në lb 2–20 lb të kthyera në kg. Vlera e tanishme
 * e rregullit hyn në listë kur nuk është aty (rregull i vjetër në kg, i parë me lb).
 */
export function incrementOptions(unit: WeightUnit, current: number | null = null): number[] {
  const base = unit === 'lb' ? LB_INCREMENTS.map((value) => toKg(value, 'lb')) : [1, 1.25, 2, 2.5, 5, 10]
  const extra = current !== null && !base.some((value) => Math.abs(value - current) < 0.005) ? [current] : []
  return [...base, ...extra].sort((a, b) => a - b)
}
