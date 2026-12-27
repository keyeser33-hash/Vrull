import { localDate, localDay } from '@/lib/calendar'
import { mergeSwapLists, sameValue } from './field-merge'
import { pastTargetsEntry, PAST_TARGETS_PREFIX } from './targets-profile'
import type { Row } from './tables'

// Cilësimet te rikthimi (V249b, V262f). Rreshti i cilësimeve mbetet ai me datën më të re, por `reminders` mban edhe
// historikë: seancat dhe javët e lehta, pauzat, objektivat e kaluar, gatimet, ditët e ruajtura të programeve dhe listat
// "Mos e propozo", të hequrat dhe ndërrimet. Këto merren nga të dy rreshtat; për të njëjtin çelës fiton rreshti që mbetet.

/** Një çelës për zë: ai që mungon shtohet. */
const ENTRY_PREFIXES = ['program_days:', 'light_sessions:', 'light_weeks:', 'pauses:', 'dish:', PAST_TARGETS_PREFIX]

/** Një çelës me një listë të tërë: bashkohet zë për zë. */
const MAPS = ['hidden_exercises', 'removed_exercises', 'swap_log', 'swap_keep']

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

/**
 * Historikët e skedarit para se të shtohen mbi rreshtin e telefonit. Një pauzë e hapur mbyllet në ditën e kopjes, që
 * llogaria të mos mbetet në pauzë nga një kopje e vjetër. Te një llogari tjetër objektivat e kaluar të skedarit vlejnë
 * vetëm deri kur nisin ata të telefonit, dhe profili i fundit i skedarit ruhet si ai i ditëve para asaj date.
 */
function historyOf(file: Row, phone: Row, options: { exportedAt: string; sameAccount: boolean }): Json {
  const exported = localDay(options.exportedAt)
  const boundary = typeof phone.targets_from === 'string' ? phone.targets_from.slice(0, 10) : localDate(new Date(String(phone.created_at)))
  const history: Json = {}
  for (const [key, value] of Object.entries(object(file.reminders))) {
    if (!options.sameAccount && key.startsWith(PAST_TARGETS_PREFIX) && key.slice(PAST_TARGETS_PREFIX.length) > boundary) continue
    if (key.startsWith('pauses:') && object(value).to === null) {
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
  const next = addHistory(mine, historyOf(file, phone, options))
  return sameValue(next, mine) ? null : next
}

/** `reminders` kur skedari fiton: ata të skedarit me historikët që vetëm telefoni i ka. */
export const withPhoneHistory = (file: Row, phone: Row): Json => addHistory(object(file.reminders), object(phone.reminders))
