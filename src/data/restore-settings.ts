import { localDate, localDay } from '@/lib/calendar'
import { mergeSwapLists, sameValue } from './field-merge'
import { pastTargetsEntry, PAST_TARGETS_PREFIX } from './targets-profile'
import type { Row } from './tables'

// Cilësimet te rikthimi (V249b, V262f). Rreshti i cilësimeve mbetet ai me datën më të re, por `reminders` mban edhe
// historikë: seancat dhe javët e lehta, pauzat, objektivat e kaluar, gatimet, ditët e ruajtura të programeve, importet,
// programet e hequra, pushimet mes programeve (V264d) dhe listat
// "Mos e propozo", të hequrat dhe ndërrimet. Këto merren nga të dy rreshtat; për të njëjtin çelës fiton rreshti që mbetet.
// Te e njëjta llogari një telefon me cilësime më të reja s'i merr nga kopja ato që heqja i fshin (të fshehurat, të
// hequrat, javët e lehta): mungesa e tyre është zgjedhje e përdoruesit.

/** Një çelës për zë: ai që mungon shtohet. */
const ENTRY_PREFIXES = ['program_days:', 'light_sessions:', 'light_weeks:', 'pauses:', 'dish:', 'workout_import:', 'program_removed:', 'programme_gap:', PAST_TARGETS_PREFIX]

/** Një çelës me një listë të tërë: bashkohet zë për zë. */
const MAPS = ['hidden_exercises', 'removed_exercises', 'swap_log', 'swap_keep']

/** Ato që përdoruesi i heq vetë: te e njëjta llogari nuk kthehen nga kopja. */
const UNDOABLE = ['hidden_exercises', 'removed_exercises', 'light_weeks:']

type Json = Record<string, unknown>
const object = (value: unknown): Json => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Json) : {})

/** `winner` me historikët e `loser` që i mungojnë. */
function addHistory(winner: Json, loser: Json): Json {
  const next: Json = { ...winner }
  for (const [key, value] of Object.entries(loser)) {
    if (!(key in next) && ENTRY_PREFIXES.some((prefix) => key.startsWith(prefix))) next[key] = value
  }
  for (const key of MAPS) {
    if (!(key in loser)) continue
    const [mine, other] = [object(next[key]), object(loser[key])]
    const merged: Json = { ...other, ...mine }
    if (key === 'swap_log') {
      for (const [slot, list] of Object.entries(other)) {
        const kept = mine[slot]
        if (Array.isArray(kept) && Array.isArray(list)) merged[slot] = mergeSwapLists(list, kept)
      }
    }
    next[key] = merged
  }
  return next
}

/** Një fotografi objektivash pa asnjë zgjedhje: ajo që lë "Plani i Jimit" te hapat e parë. */
const isBlankTargets = (key: string, value: unknown) => key.startsWith(PAST_TARGETS_PREFIX) && !object(value).from && object(value).choice !== 'jim'

/** Dita e parë e llogarisë në telefon: më e hershmja nga krijimi i cilësimeve, `targets_from` dhe fotografitë e saj. */
function firstDay(phone: Row): string {
  const past = Object.keys(object(phone.reminders)).filter((key) => key.startsWith(PAST_TARGETS_PREFIX)).map((key) => key.slice(PAST_TARGETS_PREFIX.length))
  const from = typeof phone.targets_from === 'string' ? [phone.targets_from.slice(0, 10)] : []
  return [localDate(new Date(String(phone.created_at))), ...from, ...past].sort()[0]
}

/**
 * Historikët e skedarit para se të shtohen mbi rreshtin e telefonit. Një pauzë e hapur mbyllet në ditën e kopjes, që
 * llogaria të mos mbetet në pauzë nga një kopje e vjetër; te një llogari tjetër edhe ajo me fund pas asaj dite. Atje
 * objektivat e kaluar të skedarit vlejnë vetëm deri te dita e parë e telefonit, dhe profili i fundit i skedarit ruhet si
 * ai i ditëve para saj.
 */
function historyOf(file: Row, phone: Row, options: { exportedAt: string; sameAccount: boolean }): Json {
  const exported = localDay(options.exportedAt)
  const boundary = firstDay(phone)
  const history: Json = {}
  for (const [key, value] of Object.entries(object(file.reminders))) {
    if (options.sameAccount && UNDOABLE.some((prefix) => key.startsWith(prefix))) continue
    if (!options.sameAccount && key.startsWith(PAST_TARGETS_PREFIX) && key.slice(PAST_TARGETS_PREFIX.length) > boundary) continue
    const to = key.startsWith('pauses:') ? object(value).to : undefined
    if (to === null || (!options.sameAccount && typeof to === 'string' && to > exported)) {
      if (key.slice('pauses:'.length) <= exported) history[key] = { ...object(value), to: exported }
      continue
    }
    history[key] = value
  }
  const last = options.sameAccount ? null : pastTargetsEntry(file, boundary)
  if (last) history[last[0]] ??= last[1]
  return history
}

/** `reminders` pas bashkimit, kur skedari humbet: ata të telefonit me historikët e skedarit; null pa asgjë të re. */
export function withFileHistory(phone: Row, file: Row, options: { exportedAt: string; sameAccount: boolean }): Json | null {
  const mine = object(phone.reminders)
  const history = historyOf(file, phone, options)
  // Fotografia bosh e ditës së parë të telefonit ia lë vendin asaj të kopjes.
  const kept = Object.fromEntries(Object.entries(mine).filter(([key, value]) => !(key in history && isBlankTargets(key, value))))
  const next = addHistory(kept, history)
  return sameValue(next, mine) ? null : next
}

/** `reminders` kur skedari fiton: ata të skedarit me historikët që vetëm telefoni i ka. */
export function withPhoneHistory(file: Row, phone: Row, options: { sameAccount: boolean }): Json {
  const mine = Object.entries(object(phone.reminders)).filter(([key, value]) => options.sameAccount || !isBlankTargets(key, value))
  return addHistory(object(file.reminders), Object.fromEntries(mine))
}
