import type { I18n } from '@/i18n'
import { muscleName, programBlockName, programDayName, programName, programWeekLabel } from '@/i18n/domain'
import { repRangeText } from '@/program/rep-range'
import type { ProgramWeek, Target, Technique } from '@/program/types'

// Tekstet e programit (V2-E1-09) në të dyja gjuhët: javët, setet, intervalet dhe pajisjet. Emrat e
// domenit (grupet e muskujve, blloqet dhe ditët e Shortcut to Size) vijnë nga `@/i18n/domain`.

type T = I18n['t']
type Fmt = I18n['fmt']

/** "Faza 1 · Java 2", ose emri i bllokut kur ka një javë ("Java 0"); xhiro e dytë e thotë. */
export function weekLabel(t: T, block: { blockName: string; blockWeeks: number; week: number; run?: number }, template: string | null): string {
  return programWeekLabel(t, { ...block, run: block.run ?? 1 }, template)
}

type Place = Omit<ProgramWeek, 'blockName'> & { blockName: string | null }

/** Te fleta "Ndërro programin?": ku ndalon programi aktiv, pasi të mbyllet seanca e hapur; null kur mbaron ose s'ka tregues. */
export function stopsAt(t: T, leaving: { stops?: Place | null } | null, pointer: (Place & { completed?: boolean }) | null, template: string | null): string | null {
  const place = leaving?.stops !== undefined ? leaving.stops : pointer?.completed ? null : pointer
  return place ? programWeekLabel(t, place, template) : null
}


/** "Java 2" (pa fazën), ose emri i bllokut kur ka një javë. */
export function weekShort(t: T, block: { blockName: string; blockWeeks: number; week: number }, template: string | null): string {
  return block.blockWeeks === 1 ? programBlockName(t, block.blockName, template) : t('plan.week', { week: block.week })
}

/** Intervali i përsëritjeve ose koha: "9–11", "20–30+", "60 s", "5". */
export function rangeText(fmt: Fmt, target: Target): string {
  switch (target.kind) {
    case 'reps':
      return repRangeText(target, fmt.number)
    case 'timed':
      return fmt.unit(target.seconds, 's')
    case 'percent_1rm':
    case 'linear':
      return fmt.number(target.reps)
  }
}

/** "4 × 9–11", "3 × 60 s". */
export const setsText = (fmt: Fmt, sets: number, target: Target) => `${fmt.number(sets)} × ${rangeText(fmt, target)}`

/** "Shpatullat, trapezi": grupet me radhë, vetëm i pari me shkronjë të madhe. */
export const groupList = (t: T, groups: string[], lower = false) =>
  groups.map((group, index) => (index === 0 && !lower ? muscleName(t, group) : muscleName(t, group).toLowerCase())).join(', ')

/** "Shpatullat · gjoksi, tricepsi": kryesorët, pastaj ndihmësit. */
export const musclesLine = (t: T, primary: string[], secondary: string[]) =>
  dotted([groupList(t, primary), groupList(t, secondary.filter((group) => !primary.includes(group)), primary.length > 0)])

export function techniqueName(t: T, technique: Technique): string | null {
  return technique.type === 'none' ? null : t(`programme.technique.${technique.type}`)
}

/** Shkronja e parë e madhe, sipas gjuhës: "e hënë 9" → "E hënë 9". */
export const capitalize = (text: string, locale: string) => text.charAt(0).toLocaleUpperCase(locale) + text.slice(1)

/** "E hënë 9" / "Monday 9". */
export const dayShort = (fmt: Fmt, date: Date) => capitalize(`${fmt.weekday(date)} ${date.getDate()}`, fmt.locale)

/** Lista me " · ", pa vlerat bosh. */
export const dotted = (parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(' · ')

const noonOf = (date: string) => new Date(`${date}T12:00:00`)

/** "8–12 nëntor", "29 nëntor – 3 dhjetor"; me vitin kur nuk është ai i `now`; "8 nëntor" për një ditë. Pa `now` viti nuk thuhet. */
export function periodText(fmt: Fmt, from: string | null, to: string | null, now: Date | null): string | null {
  if (!from || !to) return null
  const [start, end] = [noonOf(from), noonOf(to)]
  const year = now !== null && (end.getFullYear() !== now.getFullYear() || start.getFullYear() !== now.getFullYear())
  const last = fmt.date(end, { weekday: false, year })
  if (from === to) return last
  if (from.slice(0, 7) === to.slice(0, 7)) return `${start.getDate()}–${last}`
  return `${fmt.date(start, { weekday: false, year: year && start.getFullYear() !== end.getFullYear() })} – ${last}`
}

/** "Programi im (Dita 1, Dita 2); …": ku është një ushtrim yti (V254). */
export function programPlaces(t: T, use: { programs: { name: string; template: string | null; days: string[] }[] } | undefined): string {
  return (use?.programs ?? [])
    .map((program) => `${programName(t, program.name, program.template)} (${program.days.map((day) => programDayName(t, day, program.template)).join(', ')})`)
    .join('; ')
}
