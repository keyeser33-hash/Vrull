import { restartBlock } from '@/program/engine'
import { templateById, templateSummary, trainsSameMuscles, type TemplateId } from '@/program/templates'
import { sameValue } from './field-merge'
import { createFromTemplate, rowTemplate, type TemplateNames } from './program-editor'
import { rememberDays, savedDays } from './program-days'
import { removedIds } from './removed-programs'
import { DEFAULT_PROFILE, isTime, readProfile } from './profile'
import { fitDays } from '@/program/recommend'
import type { ProgramWeek } from '@/program/types'
import { settingsRow } from './settings-row'
import type { LocalStore } from './store'
import type { LocalRow } from './tables'
import { restartProgram, switchProgram } from './training'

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

/**
 * "Rinis nga e para" i një programi të mbaruar (V271b): bëhet aktiv dhe hap një xhiro të re te blloku i parë i vërtetë
 * (V167b). Vetëm nisja nuk do të mjaftonte: ai do të mbetej i përfunduar dhe programi që po ecën do të ndalej kot.
 */
export async function restartFinished(store: LocalStore, programId: string, trainingDays?: number[]) {
  await startProgramme(store, programId, trainingDays)
  const blocks = (await store.where('program_blocks', 'program_id', programId)).map((row) => ({ id: row.id, position: Number(row.position), weeks: Number(row.weeks) }))
  if (blocks.length) await restartProgram(store, restartBlock(blocks).id)
}

/** Kopjet e shabllonit që janë te "Të mitë", pa aktiven, nga më e reja. */
async function copiesOf(store: LocalStore, templateId: TemplateId): Promise<LocalRow[]> {
  const [programs, settings] = await Promise.all([store.all('programs'), settingsRow(store)])
  const removed = removedIds(settings)
  return programs
    .filter((row) => rowTemplate(row) === templateId && !row.draft && !removed.has(row.id) && row.id !== settings?.active_program_id)
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
}

/** Kopja e nisur dhe e pambaruar e shabllonit (V253e): ku vazhdon dhe me cilat ditë; null kur s'ka. */
export async function resumableCopy(store: LocalStore, templateId: TemplateId) {
  for (const row of await copiesOf(store, templateId)) {
    const point = await resumePoint(store, row.id)
    if (point) return { id: row.id, point, days: (await savedDays(store, row.id))?.days ?? null }
  }
  return null
}

/** Kopja pa asnjë stërvitje dhe pa asnjë ndryshim: nisja e shabllonit e ripërdor, jo një të dytë. */
async function untouchedCopy(store: LocalStore, templateId: TemplateId): Promise<string | null> {
  const { program } = templateById(templateId)
  for (const row of await copiesOf(store, templateId)) {
    const [state] = await store.where('program_state', 'program_id', row.id)
    if (state?.completed_at || (await resumePoint(store, row.id)) || (await store.where('workout_sessions', 'program_id', row.id)).length > 0) continue
    const tables = await Promise.all((['program_blocks', 'program_days', 'program_slots', 'slot_prescriptions'] as const).map((table) => store.where(table, 'program_id', row.id)))
    const [blocks, days, slots] = tables
    const whole = blocks.length === program.blocks.length && days.length === program.days.length && slots.length === program.slots.length
    if (whole && tables.flat().every((entry) => entry.created_at === entry.updated_at)) return row.id
  }
  return null
}

/** Krijon kopjen e shabllonit (ose merr një të paprekur) dhe e nis si çdo program. */
export async function startTemplate(store: LocalStore, templateId: TemplateId, names: TemplateNames, trainingDays?: number[]): Promise<string> {
  const programId = (await untouchedCopy(store, templateId)) ?? (await createFromTemplate(store, templateId, names))
  await store.put('programs', { id: programId, draft: false })
  await startProgramme(store, programId, trainingDays)
  return programId
}
