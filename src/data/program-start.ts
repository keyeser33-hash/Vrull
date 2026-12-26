import { templateById, templateSummary, trainsSameMuscles, type TemplateId } from '@/program/templates'
import { sameValue } from './field-merge'
import { createFromTemplate, rowTemplate, type TemplateNames } from './program-editor'
import { rememberDays, savedDays } from './program-days'
import { DEFAULT_PROFILE, isTime, readProfile } from './profile'
import { fitDays } from '@/program/recommend'
import type { ProgramWeek } from '@/program/types'
import { settingsRow } from './settings-row'
import type { LocalStore } from './store'
import type { LocalRow } from './tables'
import { switchProgram } from './training'

// Nisja e çdo programi (V102 hapi 7 "Fillo programin", V103 "Fillo këtë program", V215): programi bëhet
// aktiv dhe ditët e stërvitjes bëhen ato të tij. Ditët dhe orët e programit që lihet mbahen mend
// (program-days.ts) dhe kthehen kur kthehet te ai. Programi i mëparshëm mban treguesin e vet; seancat,
// rekordet dhe e1RM-ja janë të ushtrimeve, ndaj mbeten.

/** Ditët e stërvitjes që do të ketë përdoruesi me këtë shabllon (ato të tanishmet kur numri përputhet). */
export function daysForTemplate(templateId: TemplateId, current: readonly number[]): number[] {
  const template = templateById(templateId)
  return fitDays(current, templateSummary(template).days, trainsSameMuscles(template))
}

/** Ditët që propozon fleta: ato të ruajtura siç ishin; pa kujtesë, të tanishmet të përshtatura me `count` ditë. */
export function proposedDays(current: readonly number[], saved: readonly number[] | null, count: number, template: TemplateId | null = null): number[] {
  if (saved?.length) return [...saved].sort((a, b) => a - b)
  return fitDays(current, Math.min(count, 7), template !== null && trainsSameMuscles(templateById(template)))
}

/**
 * Ku vazhdon programi ("Vazhdo nga Faza 2 · Java 2"): vetëm kur ishte nisur dhe s'ka mbaruar; përndryshe null
 * (nisje si e re, ose rinisja e programit të mbaruar).
 */
export async function resumePoint(store: LocalStore, programId: string): Promise<(ProgramWeek & { blockName: string }) | null> {
  const [[state], blocks, days] = await Promise.all([
    store.where('program_state', 'program_id', programId),
    store.where('program_blocks', 'program_id', programId),
    store.where('program_days', 'program_id', programId),
  ])
  if (!state || state.completed_at) return null
  const byPosition = (a: LocalRow, b: LocalRow) => Number(a.position) - Number(b.position)
  const ordered = [...blocks].sort(byPosition)
  const block = ordered.find((row) => row.id === state.block_id)
  if (!block) return null
  const run = Number(state.run ?? 1)
  const week = Number(state.week)
  const started = Boolean(state.started_at) || run > 1 || week > 1 || block !== ordered[0] || state.day_id !== [...days].sort(byPosition)[0]?.id
  return started ? { blockName: String(block.name), blockWeeks: Number(block.weeks), week, run } : null
}

/**
 * E bën programin aktiv. `trainingDays`: ditët që zgjodhi përdoruesi ("Ndrysho ditët"); pa to, `proposedDays`.
 * Ditët që ke tani mbajnë orën e tanishme (edhe kur u ndryshua ndërkohë); ditët që shtohen marrin orën e ruajtur të
 * programit; përndryshe orën e ditës së parë. Programi aktiv, ditët dhe orët shkruhen me një shkrim të vetëm.
 */
export async function startProgramme(store: LocalStore, programId: string, trainingDays?: number[]) {
  const row = await settingsRow(store)
  const leaving = (row?.active_program_id as string | null | undefined) ?? null
  if (leaving === programId) return
  const current = (await readProfile(store)).trainingDays
  const times = (row?.training_times as Record<string, string> | undefined) ?? {}
  if (leaving) {
    const kept = current.flatMap((day) => (isTime(times[String(day)] ?? '') ? [[String(day), times[String(day)]]] : []))
    await rememberDays(store, leaving, { days: current, times: Object.fromEntries(kept) })
  }
  const saved = await savedDays(store, programId)
  const count = (await store.where('program_days', 'program_id', programId)).length
  const program = await store.get('programs', programId)
  const days = [...(trainingDays ?? (count ? proposedDays(current, saved?.days ?? null, count, program ? rowTemplate(program) : null) : current))].sort((a, b) => a - b)
  const first = times[String(current[0])] ?? DEFAULT_PROFILE.trainingTime
  const timeOf = (day: number) => {
    const kept = [saved?.times[String(day)], times[String(day)]]
    return (current.includes(day) ? [times[String(day)]] : kept).find((time) => isTime(time ?? '')) ?? first
  }
  const next = Object.fromEntries(days.map((day) => [String(day), timeOf(day)]))
  const unchanged = sameValue(days, row?.training_days) && sameValue(next, times)
  await switchProgram(store, programId, unchanged ? {} : { training_days: days, training_times: next })
}

/** Krijon kopjen e shabllonit dhe e nis si çdo program. */
export async function startTemplate(store: LocalStore, templateId: TemplateId, names: TemplateNames, trainingDays?: number[]): Promise<string> {
  const programId = await createFromTemplate(store, templateId, names)
  await store.put('programs', { id: programId, draft: false })
  await startProgramme(store, programId, trainingDays)
  return programId
}
