import { localDate, localDay, shiftDate } from '@/lib/calendar'
import { templateOf } from './program-template'
import { typedName } from '@/i18n/domain'
import { basePlan } from '@/program/engine'
import { templateSubstitutes } from '@/program/hidden'
import { workoutMinutes } from '@/program/week-plan'
import { mondayOf } from '@/progress/weekly-goals'
import { type LibraryExercise, libraryTracking, loadLibrary, muscleKeys } from '@/program/library'
import { type Scope, slotRules, type SlotRules } from '@/program/rules'
import { isTechniqueBlock } from '@/program/shortcut-to-size'
import { MAX_GROUP_SIZE, supersetGroups, supersetPlaces } from '@/program/supersets'
import { isTemplateId, type ProgramTemplate, type TemplateId, templateById } from '@/program/templates'
import type { Block, Prescription, Program, ProgramWeek, ProgressionRule, SessionPlan, SlotOverride, Technique } from '@/program/types'
import { forgetDays, rememberDays, savedDays } from './program-days'
import { hiddenIds } from './hidden-exercises'
import { markRemoved, removedIds } from './removed-programs'
import { keepingSeconds } from './slot-seconds'
import type { LocalStore } from './store'
import type { LocalRow } from './tables'
import { exerciseFromLibrary, type ExerciseRecord, holdByTime, programModel, livePointer } from './training'

// Editori i programeve (SPEC §4, TH-11): krijo, kopjo dhe ndrysho programe, blloqe, ditë,
// slote dhe rregullat e tyre sipas bllokut dhe javës. Çdo veprim shkruan përmes store-it; motori
// (src/program/engine.ts) i lexon rregullat. Ndryshimet vlejnë nga stërvitja e radhës: seancat
// e kaluara ruajnë ushtrimet dhe setet e tyre.

const byPosition = (a: LocalRow, b: LocalRow) => Number(a.position) - Number(b.position)

async function rows(store: LocalStore, table: 'program_blocks' | 'program_days', programId: string) {
  return (await store.where(table, 'program_id', programId)).sort(byPosition)
}

/** Pozicionet 0..n-1 pas një heqjeje ose lëvizjeje, të shkruara përnjëherë: një ekran që lexon në mes nuk sheh dy rreshta në një vend. */
async function renumber(store: LocalStore, table: 'program_blocks' | 'program_days' | 'program_slots', ordered: LocalRow[]) {
  await store.updateMany(
    table,
    ordered.map((row, position) => ({ row, position })).filter(({ row, position }) => Number(row.position) !== position).map(({ row, position }) => ({ id: row.id, position })),
  )
}

const MAX_GROUP_NUMBER = 20

const groupOf = (row: LocalRow): number | null => (row.superset_group as number | null | undefined) ?? null

/** Slotet e ditës sipas radhës. */
async function daySlots(store: LocalStore, dayId: string) {
  return (await store.where('program_slots', 'day_id', dayId)).sort(byPosition)
}

/**
 * Numrat e superset-eve të ditës pas një ndryshimi të radhës (V110): një numër që mbetet vetëm te një slot
 * bëhet null; pjesët e ndara të të njëjtit numër (ose mbi 4 slote) marrin numra të ndryshëm.
 */
export async function normalizeSupersets(store: LocalStore, dayId: string) {
  const slots = await daySlots(store, dayId)
  const next = new Map<string, number | null>()
  const used = new Set<number>()
  // Vargjet e njëpasnjëshme me të njëjtin numër, në çdo kufi prej MAX_GROUP_SIZE.
  const runs: LocalRow[][] = []
  for (const slot of slots) {
    const group = groupOf(slot)
    const last = runs[runs.length - 1]
    if (group !== null && last && groupOf(last[0]) === group && last.length < MAX_GROUP_SIZE) last.push(slot)
    else runs.push([slot])
  }
  const free = () => Array.from({ length: MAX_GROUP_NUMBER }, (_, index) => index + 1).find((number) => !used.has(number)) ?? null
  const taken = new Set<number>()
  for (const run of runs) {
    const group = groupOf(run[0])
    if (group === null || run.length < 2) {
      for (const slot of run) next.set(slot.id, null)
      continue
    }
    // Pjesa e parë e një numri e mban; një pjesë tjetër e të njëjtit numër merr numrin e lirë të parë.
    const number = taken.has(group) ? null : group
    if (number !== null) {
      taken.add(number)
      used.add(number)
    }
    for (const slot of run) next.set(slot.id, number)
  }
  for (const run of runs) {
    if (run.length < 2 || next.get(run[0].id) !== null) continue
    if (groupOf(run[0]) === null) continue
    const number = free()
    if (number !== null) used.add(number)
    for (const slot of run) next.set(slot.id, number)
  }
  await store.updateMany(
    'program_slots',
    slots.map((slot) => ({ slot, value: next.get(slot.id) ?? null })).filter(({ slot, value }) => groupOf(slot) !== value).map(({ slot, value }) => ({ id: slot.id, superset_group: value })),
  )
}

/** Slotet e grupit ku bën pjesë sloti (vetë sloti i pari), sipas radhës; vetëm vetë slotin kur nuk është në grup. */
async function groupMates(store: LocalStore, slot: LocalRow): Promise<string[]> {
  const slots = await daySlots(store, String(slot.day_id))
  const group = supersetGroups(
    slots.map((row) => ({ id: row.id, position: Number(row.position), supersetGroup: groupOf(row) })),
    (row) => row.id,
  ).find((candidate) => candidate.keys.includes(slot.id))
  return group ? group.keys : [slot.id]
}

/**
 * "Lidhe me ushtrimin e mëparshëm": sloti, bashkë me superset-in ose qarkun e vet kur ka, bashkohet me grupin e
 * slotit para tij, ose të dy marrin një numër të ri të lirë në ditë. Refuzon slotin e parë dhe një bashkim mbi 4
 * slote. Slotet që hyjnë marrin pushimin e grupit.
 */
export async function linkSlotToPrevious(store: LocalStore, slotId: string) {
  const slot = await store.get('program_slots', slotId)
  if (!slot) throw new Error('Sloti nuk gjendet.')
  const slots = await daySlots(store, String(slot.day_id))
  const index = slots.findIndex((row) => row.id === slotId)
  if (index <= 0) throw new Error('Ushtrimi i parë i ditës nuk ka të mëparshëm.')
  const previous = slots[index - 1]
  const mates = await groupMates(store, previous)
  if (mates.includes(slotId)) return
  const own = await groupMates(store, slot)
  if (mates.length + own.length > MAX_GROUP_SIZE) throw new Error('Një superset ose qark ka deri në 4 ushtrime.')
  let group = groupOf(previous)
  if (group === null || mates.length < 2) {
    const used = new Set(slots.map(groupOf).filter((value): value is number => value !== null))
    group = Array.from({ length: MAX_GROUP_NUMBER }, (_, number) => number + 1).find((number) => !used.has(number)) ?? null
    if (group === null) throw new Error('Dita ka shumë grupe.')
    await store.put('program_slots', { id: previous.id, superset_group: group })
  }
  for (const id of own) await store.put('program_slots', { id, superset_group: group, rest_seconds: previous.rest_seconds })
  await normalizeSupersets(store, String(slot.day_id))
}

/** "Shkëpute": sloti del nga grupi; ai që mbetet vetëm bëhet ushtrim vetëm. */
export async function unlinkSlot(store: LocalStore, slotId: string) {
  const slot = await store.get('program_slots', slotId)
  if (!slot) return
  await store.put('program_slots', { id: slotId, superset_group: null })
  await normalizeSupersets(store, String(slot.day_id))
}

/**
 * Treguesi i ruajtur drejt një blloku dhe një dite që ekzistojnë (`livePointer`): pas shtimit, dhe para heqjes së
 * `removing`, që një fshirje e ndërprerë të mos e lërë mbi rreshtin e fshirë.
 */
async function repairState(store: LocalStore, programId: string, removing?: string) {
  const [state] = await store.where('program_state', 'program_id', programId)
  if (!state) return
  const blocks = (await rows(store, 'program_blocks', programId)).filter((row) => row.id !== removing)
  const days = (await rows(store, 'program_days', programId)).filter((row) => row.id !== removing)
  const pointer = await livePointer(
    store,
    state,
    blocks.map((block) => ({ id: block.id, position: Number(block.position), weeks: Number(block.weeks) })),
    days.map((day) => ({ id: day.id, position: Number(day.position) })),
  )
  // Pa asnjë ditë ose bllok (program që po ndërtohet) shkruhet ajo që ka.
  const next = pointer
    ? { block_id: pointer.blockId, week: pointer.week, day_id: pointer.dayId, ...(pointer.completed && !state.completed_at ? { completed_at: store.now().toISOString() } : {}) }
    : {
        block_id: blocks.find((block) => block.id === state.block_id)?.id ?? blocks[0]?.id ?? null,
        week: blocks.some((block) => block.id === state.block_id) ? state.week : 1,
        day_id: days.find((day) => day.id === state.day_id)?.id ?? days[0]?.id ?? null,
      }
  if (next.block_id === state.block_id && next.week === state.week && next.day_id === state.day_id && !('completed_at' in next)) return
  await store.put('program_state', { id: state.id, ...next })
}

export async function createProgram(store: LocalStore, name: string): Promise<string> {
  return (await store.put('programs', { name: name.trim(), source: 'custom' })).id
}

/** Shablloni i programit, për emrin që shkroi përdoruesi (`typedName`). */
const templateOfProgram = async (store: LocalStore, programId: unknown) => templateOf(await store.get('programs', String(programId)))

export async function renameProgram(store: LocalStore, programId: string, name: string) {
  await store.put('programs', { id: programId, name: typedName('name', name, await templateOfProgram(store, programId)) })
}

/** Kopje e plotë: blloqet, ditët, slotet dhe rregullat, me id të reja; pa historinë. */
export async function duplicateProgram(store: LocalStore, programId: string, name: string): Promise<string> {
  const copy = await createProgram(store, name)
  // Emrat e kopjuar janë ata të shabllonit: kopja i përkthen si origjinali (V224f). Bashkë shkojnë "Progresi
  // i zgjuar" dhe përshkrimi. Jashtë mbeten `source` (vetëm programi i parë Shortcut to Size) dhe `draft`.
  const original = await store.get('programs', programId)
  await store.put('programs', { id: copy, template: templateOf(original), progression: original?.progression ?? null, description: original?.description ?? null })
  const blockIds = new Map<string, string>()
  for (const block of await rows(store, 'program_blocks', programId)) {
    blockIds.set(block.id, (await store.put('program_blocks', { program_id: copy, position: block.position, name: block.name, weeks: block.weeks })).id)
  }
  const dayIds = new Map<string, string>()
  for (const day of await rows(store, 'program_days', programId)) {
    dayIds.set(day.id, (await store.put('program_days', { program_id: copy, position: day.position, name: day.name })).id)
  }
  const slotIds = new Map<string, string>()
  for (const slot of await store.where('program_slots', 'program_id', programId)) {
    const created = await store.put('program_slots', {
      program_id: copy,
      day_id: dayIds.get(String(slot.day_id)),
      position: slot.position,
      exercise_id: slot.exercise_id,
      sets: slot.sets,
      rest_seconds: slot.rest_seconds,
      notes: slot.notes ?? null,
      superset_group: slot.superset_group ?? null,
    })
    slotIds.set(slot.id, created.id)
  }
  const rules = await store.where('slot_prescriptions', 'program_id', programId)
  await store.insertMany(
    'slot_prescriptions',
    rules.map((rule) => ({
      ...ruleValues(rule),
      program_id: copy,
      slot_id: slotIds.get(String(rule.slot_id)),
      block_id: rule.block_id ? blockIds.get(String(rule.block_id)) : null,
      week: rule.week ?? null,
    })),
  )
  return copy
}

/** Draftet bosh që i krijoi ky telefon: vetëm ato pastrohen vetë (V264a). */
const OWN_DRAFTS_KEY = 'own-drafts'

const ownDrafts = async (store: LocalStore): Promise<string[]> => {
  const kept = await store.readDevice(OWN_DRAFTS_KEY)
  return Array.isArray(kept) ? kept.filter((id): id is string => typeof id === 'string') : []
}

/** Draft i krijuar këtu, pa asnjë ushtrim dhe pa asnjë seancë: askush tjetër s'ka çfarë të humbë prej tij. */
async function isOwnBlankDraft(store: LocalStore, programId: string) {
  if (!(await ownDrafts(store)).includes(programId) || !(await store.get('programs', programId))?.draft) return false
  const [slots, sessions] = await Promise.all([store.where('program_slots', 'program_id', programId), store.where('workout_sessions', 'program_id', programId)])
  return slots.length === 0 && sessions.length === 0
}

/**
 * Fshin programin; programi aktiv nuk fshihet. Vetëm del nga listat (V253b, V264a): rreshtat mbeten, që historiku të mbajë
 * emrat dhe një telefon tjetër që e nisi të mos mbetet pa program. Përjashtim: drafti bosh i këtij telefoni. Kthen "Zhbëj".
 */
export async function deleteProgram(store: LocalStore, programId: string): Promise<() => Promise<void>> {
  const [settings] = await store.all('user_settings')
  if (settings?.active_program_id === programId) throw new Error('Programi aktiv nuk fshihet. Zgjidh një tjetër më parë.')
  if (!(await isOwnBlankDraft(store, programId))) {
    await markRemoved(store, programId, true)
    return () => markRemoved(store, programId, false)
  }
  const tables = ['slot_prescriptions', 'program_slots', 'program_days', 'program_blocks', 'program_state'] as const
  const own = await Promise.all(tables.map(async (table) => (await store.where(table, 'program_id', programId)).map((row) => ({ table, id: row.id }))))
  const rows = [...own.flat(), { table: 'programs' as const, id: programId }]
  const days = await savedDays(store, programId)
  await store.setDeleted(rows, true)
  await forgetDays(store, programId)
  return async () => {
    await store.setDeleted(rows, false)
    if (days) await rememberDays(store, programId, days)
  }
}

export async function addBlock(store: LocalStore, programId: string, block: { name: string; weeks: number }): Promise<string> {
  const position = (await rows(store, 'program_blocks', programId)).length
  const id = (await store.put('program_blocks', { program_id: programId, position, name: block.name.trim(), weeks: block.weeks })).id
  await repairState(store, programId)
  return id
}

/** Emri ose javët e bllokut. Kur blloku shkurtohet, treguesi kalon te java e fundit, ose pas saj kur ajo është bërë. */
export async function updateBlock(store: LocalStore, blockId: string, changes: { name?: string; weeks?: number }) {
  const current = changes.name ? await store.get('program_blocks', blockId) : undefined
  const block = await store.put('program_blocks', {
    id: blockId,
    ...(changes.name ? { name: typedName('block', changes.name, await templateOfProgram(store, current?.program_id)) } : {}),
    ...(changes.weeks ? { weeks: changes.weeks } : {}),
  })
  if (changes.weeks) await repairState(store, String(block.program_id))
}

/** Kopje e bllokut menjëherë pas tij, me rregullat që vlejnë vetëm për të. */
export async function copyBlock(store: LocalStore, blockId: string, name: string): Promise<string> {
  const block = await store.get('program_blocks', blockId)
  if (!block) throw new Error('Blloku nuk gjendet.')
  const programId = String(block.program_id)
  const ordered = await rows(store, 'program_blocks', programId)
  const created = await store.put('program_blocks', { program_id: programId, position: Number(block.position) + 1, name: name.trim(), weeks: block.weeks })
  const index = ordered.findIndex((row) => row.id === blockId)
  await renumber(store, 'program_blocks', [...ordered.slice(0, index + 1), created, ...ordered.slice(index + 1)])
  const rules = (await store.where('slot_prescriptions', 'program_id', programId)).filter((rule) => rule.block_id === blockId)
  await store.insertMany(
    'slot_prescriptions',
    rules.map((rule) => ({ ...ruleValues(rule), program_id: programId, slot_id: rule.slot_id, block_id: created.id, week: rule.week ?? null })),
  )
  return created.id
}

export async function removeBlock(store: LocalStore, blockId: string) {
  const block = await store.get('program_blocks', blockId)
  if (!block) return
  const programId = String(block.program_id)
  if ((await rows(store, 'program_blocks', programId)).length === 1) throw new Error('Programi duhet të ketë të paktën një bllok.')
  const rules = (await store.where('slot_prescriptions', 'program_id', programId)).filter((rule) => rule.block_id === blockId)
  await repairState(store, programId, blockId)
  await store.setDeleted([...rules.map((rule) => ({ table: 'slot_prescriptions' as const, id: rule.id })), { table: 'program_blocks', id: blockId }], true)
  await renumber(store, 'program_blocks', await rows(store, 'program_blocks', programId))
}

async function move(store: LocalStore, table: 'program_blocks' | 'program_days', id: string, direction: -1 | 1) {
  const row = await store.get(table, id)
  if (!row) return
  const ordered = await rows(store, table, String(row.program_id))
  const index = ordered.findIndex((candidate) => candidate.id === id)
  const target = index + direction
  if (target < 0 || target >= ordered.length) return
  ;[ordered[index], ordered[target]] = [ordered[target], ordered[index]]
  await renumber(store, table, ordered)
}

export const moveBlock = (store: LocalStore, blockId: string, direction: -1 | 1) => move(store, 'program_blocks', blockId, direction)

export async function addDay(store: LocalStore, programId: string, name: string): Promise<string> {
  const position = (await rows(store, 'program_days', programId)).length
  const id = (await store.put('program_days', { program_id: programId, position, name: name.trim() })).id
  await repairState(store, programId)
  return id
}

export async function renameDay(store: LocalStore, dayId: string, name: string) {
  const day = await store.get('program_days', dayId)
  await store.put('program_days', { id: dayId, name: typedName('day', name, await templateOfProgram(store, day?.program_id)) })
}

export const moveDay = (store: LocalStore, dayId: string, direction: -1 | 1) => move(store, 'program_days', dayId, direction)

export async function removeDay(store: LocalStore, dayId: string) {
  const day = await store.get('program_days', dayId)
  if (!day) return
  if ((await rows(store, 'program_days', String(day.program_id))).length === 1) throw new Error('Programi duhet të ketë të paktën një ditë.')
  const programId = String(day.program_id)
  const slots = await store.where('program_slots', 'day_id', dayId)
  const gone = await Promise.all(slots.map((slot) => slotRows(store, slot.id)))
  await repairState(store, programId, dayId)
  await store.setDeleted([...gone.flat(), { table: 'program_days', id: dayId }], true)
  await renumber(store, 'program_days', await rows(store, 'program_days', programId))
}

export async function addSlot(
  store: LocalStore,
  dayId: string,
  slot: { exerciseId: string; sets: number; restSeconds: number },
): Promise<string> {
  const day = await store.get('program_days', dayId)
  if (!day) throw new Error('Dita nuk gjendet.')
  const position = (await store.where('program_slots', 'day_id', dayId)).length
  const id = (
    await store.put('program_slots', {
      program_id: day.program_id,
      day_id: dayId,
      position,
      exercise_id: slot.exerciseId,
      sets: slot.sets,
      rest_seconds: slot.restSeconds,
    })
  ).id
  await normalizeSupersets(store, dayId)
  return id
}

export async function updateSlot(store: LocalStore, slotId: string, changes: { exerciseId?: string; sets?: number; restSeconds?: number }) {
  const slot = await store.put('program_slots', {
    id: slotId,
    ...(changes.exerciseId ? { exercise_id: changes.exerciseId } : {}),
    ...(changes.sets ? { sets: changes.sets } : {}),
    ...(changes.restSeconds !== undefined ? { rest_seconds: changes.restSeconds } : {}),
  })
  // Pushimi pas raundit është i gjithë grupit (V110): ruhet i njëjtë te çdo slot i tij.
  if (changes.restSeconds === undefined) return
  for (const mate of await groupMates(store, slot)) {
    if (mate !== slotId) await store.put('program_slots', { id: mate, rest_seconds: changes.restSeconds })
  }
}

export async function moveSlot(store: LocalStore, slotId: string, direction: -1 | 1) {
  const slot = await store.get('program_slots', slotId)
  if (!slot) return
  const ordered = (await store.where('program_slots', 'day_id', String(slot.day_id))).sort(byPosition)
  const index = ordered.findIndex((candidate) => candidate.id === slotId)
  const target = index + direction
  if (target < 0 || target >= ordered.length) return
  ;[ordered[index], ordered[target]] = [ordered[target], ordered[index]]
  await renumber(store, 'program_slots', ordered)
  await normalizeSupersets(store, String(slot.day_id))
}

/** Sloti me rregullat e tij, që fshihen bashkë. */
async function slotRows(store: LocalStore, slotId: string) {
  const rules = await store.where('slot_prescriptions', 'slot_id', slotId)
  return [...rules.map((rule) => ({ table: 'slot_prescriptions' as const, id: rule.id })), { table: 'program_slots' as const, id: slotId }]
}

export async function removeSlot(store: LocalStore, slotId: string) {
  const slot = await store.get('program_slots', slotId)
  if (!slot) return
  await store.setDeleted(await slotRows(store, slotId), true)
  const rest = (await store.where('program_slots', 'day_id', String(slot.day_id))).sort(byPosition)
  await renumber(store, 'program_slots', rest)
  await normalizeSupersets(store, String(slot.day_id))
}

export type RuleScope = Scope

export interface RuleFields {
  exerciseId?: string | null
  sets?: number | null
  restSeconds?: number | null
  prescription?: Prescription | null
  technique?: Technique | null
  /** Rregulli i progresit të programeve të tua (V9); ruhet si rregull në çdo nivel. */
  progression?: ProgressionRule | null
}

const FIELD_COLUMNS: Record<keyof RuleFields, string> = {
  exerciseId: 'exercise_id',
  sets: 'sets',
  restSeconds: 'rest_seconds',
  prescription: 'prescription',
  technique: 'technique',
  progression: 'progression',
}

const ruleValues = (rule: LocalRow) => ({
  exercise_id: rule.exercise_id ?? null,
  sets: rule.sets ?? null,
  rest_seconds: rule.rest_seconds ?? null,
  prescription: rule.prescription ?? null,
  technique: rule.technique ?? null,
  progression: rule.progression ?? null,
})

const sameScope = (rule: LocalRow, scope: RuleScope) => (rule.block_id ?? null) === scope.blockId && (rule.week ?? null) === scope.week

/**
 * Vendos (ose heq me null) fusha për slotin në një fushëveprim: i gjithë programi, një bllok,
 * një javë, ose një javë e një blloku. Rreshti pa asnjë fushë fshihet.
 */
export async function setRule(store: LocalStore, slotId: string, scope: RuleScope, fields: RuleFields) {
  if (fields.exerciseId === undefined) return writeRule(store, slotId, scope, fields)
  await keepingSeconds(store, slotId, () => writeRule(store, slotId, scope, fields))
}

async function writeRule(store: LocalStore, slotId: string, scope: RuleScope, fields: RuleFields) {
  const slot = await store.get('program_slots', slotId)
  if (!slot) throw new Error('Sloti nuk gjendet.')
  const existing = (await store.where('slot_prescriptions', 'slot_id', slotId)).find((rule) => sameScope(rule, scope))
  const changes = Object.fromEntries(Object.entries(fields).map(([key, value]) => [FIELD_COLUMNS[key as keyof RuleFields], value ?? null]))
  const next = { ...(existing ? ruleValues(existing) : {}), ...changes }
  if (Object.values(next).every((value) => value === null || value === undefined)) {
    if (existing) await store.remove('slot_prescriptions', existing.id)
    return
  }
  await store.put('slot_prescriptions', {
    id: existing?.id,
    program_id: slot.program_id,
    slot_id: slotId,
    block_id: scope.blockId,
    week: scope.week,
    ...next,
  })
}

/** Rregullat e një jave (blloku dhe java) kopjohen te një javë tjetër; ato të javës së synuar zëvendësohen. */
export async function copyWeek(store: LocalStore, programId: string, from: { blockId: string; week: number }, to: { blockId: string; week: number }) {
  // Java e kopjuar mund të sjellë ose të heqë ushtrime (V211): çdo slot i prekur provohet veç.
  const touched = (await store.where('slot_prescriptions', 'program_id', programId)).filter((rule) => sameScope(rule, from) || sameScope(rule, to))
  const slotIds = [...new Set(touched.map((rule) => String(rule.slot_id)))]
  const run = slotIds.reduce<() => Promise<unknown>>((inner, slotId) => () => keepingSeconds(store, slotId, inner), () => copyRules(store, programId, from, to))
  await run()
}

async function copyRules(store: LocalStore, programId: string, from: { blockId: string; week: number }, to: { blockId: string; week: number }) {
  const rules = await store.where('slot_prescriptions', 'program_id', programId)
  const source = rules.filter((candidate) => sameScope(candidate, from))
  await store.insertMany(
    'slot_prescriptions',
    source.map((rule) => ({ ...ruleValues(rule), program_id: programId, slot_id: rule.slot_id, block_id: to.blockId, week: to.week })),
    { replacing: rules.filter((candidate) => sameScope(candidate, to)).map((rule) => rule.id) },
  )
}

const BASE_FIELDS = ['exerciseId', 'sets', 'restSeconds'] as const

/**
 * Ndryshimi nga editori. Për gjithë programin, ushtrimi, setet dhe pushimi shkojnë te sloti vetë
 * (dhe hiqen nga rregulli pa bllok e pa javë, që të mos e mbulojnë); çdo gjë tjetër bëhet rregull.
 */
export async function editSlot(store: LocalStore, slotId: string, scope: RuleScope, fields: RuleFields) {
  if (!fields.exerciseId) return changeSlot(store, slotId, scope, fields)
  await keepingSeconds(store, slotId, () => changeSlot(store, slotId, scope, fields))
}

async function changeSlot(store: LocalStore, slotId: string, scope: RuleScope, fields: RuleFields) {
  // Pushimi i një sloti në grup ndryshon gjithë grupin (V110), në të njëjtin nivel.
  if (fields.restSeconds !== undefined && (scope.blockId !== null || scope.week !== null)) {
    const slot = await store.get('program_slots', slotId)
    if (slot) for (const mate of await groupMates(store, slot)) if (mate !== slotId) await setRule(store, mate, scope, { restSeconds: fields.restSeconds })
  }
  if (scope.blockId !== null || scope.week !== null) return writeRule(store, slotId, scope, fields)
  const base = Object.fromEntries(BASE_FIELDS.filter((key) => fields[key] !== undefined && fields[key] !== null).map((key) => [key, fields[key]]))
  if (Object.keys(base).length > 0) {
    await updateSlot(store, slotId, base)
    const rule = (await store.where('slot_prescriptions', 'slot_id', slotId)).find((row) => sameScope(row, scope))
    if (rule) await writeRule(store, slotId, scope, Object.fromEntries(Object.keys(base).map((key) => [key, null])))
  }
  const rest = Object.fromEntries(Object.entries(fields).filter(([key]) => !(key in base)))
  if (Object.keys(rest).length > 0) await writeRule(store, slotId, scope, rest)
}

/** Program i ri, gati për t'u plotësuar: një bllok me 4 javë dhe një ditë. */
export async function startProgram(store: LocalStore, name: string): Promise<string> {
  const programId = await createProgram(store, name)
  await addBlock(store, programId, { name: 'Blloku 1', weeks: 4 })
  await addDay(store, programId, 'Dita 1')
  return programId
}

/** "Progresi i zgjuar" që merr një program i ri nga e para (bordi "Ndërto"): RIR ≥ 2, +2,5 kg. */
const DEFAULT_PROGRESSION: ProgressionRule = { minRir: 2, incrementKg: 2.5 }

/** Emrat e programit, blloqeve dhe ditëve të një shablloni, në gjuhën e përdoruesit (`builder.template.*`). */
export interface TemplateNames {
  program: Record<TemplateId, string>
  block: Record<string, string>
  day: Record<string, string>
}

type ExerciseValues = { library_id: string | null; name: string; equipment: string; tracking: string; primary_muscles: string[]; secondary_muscles: string[] }

/** Si krijohet ushtrimi i shabllonit që mungon: muskujt e Shtojcës E, ose ata të bibliotekës. */
async function templateExerciseValues(template: ProgramTemplate): Promise<(id: string) => ExerciseValues> {
  const source = template.source
  if (source.kind === 'defs') {
    return (id) => {
      const def = source.exercises.find((candidate) => candidate.id === id)
      if (!def) throw new Error(`Ushtrimi ${id} mungon te shablloni.`)
      return { library_id: def.libraryId, name: def.name, equipment: def.equipment, tracking: def.tracking, primary_muscles: def.primary, secondary_muscles: def.secondary }
    }
  }
  const library = new Map((await loadLibrary()).map((entry) => [entry.id, entry]))
  return (id) => {
    const entry = library.get(id)
    if (!entry) throw new Error(`Ushtrimi ${id} mungon te biblioteka.`)
    return libraryValues(entry, source.tracking[id] ?? libraryTracking(entry))
  }
}

function libraryValues(entry: LibraryExercise, tracking: string): ExerciseValues {
  const primary = muscleKeys(entry.primary)
  return {
    library_id: entry.id,
    name: entry.name,
    equipment: entry.equipment,
    tracking,
    primary_muscles: primary,
    secondary_muscles: muscleKeys(entry.secondary).filter((key) => !primary.includes(key)),
  }
}

/**
 * Ushtrimet e shabllonit si ushtrime të përdoruesit, një herë secili: ai me të njëjtën ID të bibliotekës
 * ose me të njëjtin emër ripërdoret, që historia të mbetet bashkë (§4). Kthen ID-në e shabllonit → rreshti.
 */
async function templateExercises(store: LocalStore, template: ProgramTemplate): Promise<Map<string, string>> {
  const used = new Set<string>([
    ...template.program.slots.map((slot) => slot.exerciseId),
    ...template.program.overrides.flatMap((row) => (row.exerciseId ? [row.exerciseId] : [])),
  ])
  const rows = await store.all('exercises')
  // "Mos e propozo" (V243): një program i propozuar e merr alternativën në vend të ushtrimit të hequr.
  const hidden = await hiddenIds(store)
  const substitutes = hidden.size ? templateSubstitutes(template, await loadLibrary(), hidden) : new Map<string, LibraryExercise>()
  const byLibrary = new Map(rows.filter((row) => row.library_id).map((row) => [String(row.library_id), row.id]))
  const byName = new Map(rows.map((row) => [String(row.name).toLowerCase(), row.id]))
  const valuesOf = await templateExerciseValues(template)
  const found = new Map<string, string>()
  for (const id of used) {
    const substitute = substitutes.get(id)
    const values = substitute ? libraryValues(substitute, libraryTracking(substitute)) : valuesOf(id)
    // Shortcut to Size i gjen ushtrimet sipas emrit (si ensureShortcutToSize); biblioteka sipas ID-së, pastaj emrit.
    const existing = (substitute || template.source.kind === 'library' ? byLibrary.get(substitute?.id ?? id) : undefined) ?? byName.get(values.name.toLowerCase())
    const row = existing ? rows.find((candidate) => candidate.id === existing) : undefined
    if (row && values.tracking === 'timed') await holdByTime(store, row)
    const rowId = existing ?? (await store.put('exercises', values)).id
    byName.set(values.name.toLowerCase(), rowId)
    if (values.library_id) byLibrary.set(values.library_id, rowId)
    found.set(id, rowId)
  }
  return found
}

/**
 * Kopje e një shablloni si program i ri, draft (bordi "Programet"; GLOSSARY "Shablloni"): blloqet,
 * ditët, slotet, rregullat dhe progresi i zgjuar, pa lidhje me shabllonin. Shortcut to Size, kur
 * përdoruesi s'e ka ende, merr burimin e tij (`source`), që programi të njihet si ai i §5.
 */
export async function createFromTemplate(store: LocalStore, templateId: TemplateId, names: TemplateNames): Promise<string> {
  const template = templateById(templateId)
  const label = (kind: 'block' | 'day', name: string) => (template.localized ? (names[kind][name] ?? name) : name)
  const firstSts = templateId === 'shortcut_to_size' && !(await store.all('programs')).some((row) => row.source === 'shortcut_to_size')
  const exerciseIds = await templateExercises(store, template)
  const program = await store.put('programs', {
    name: names.program[templateId],
    source: firstSts ? 'shortcut_to_size' : 'custom',
    template: templateId,
    draft: true,
    progression: template.progression,
  })
  await insertProgramParts(store, program.id, template.program, exerciseIds, label)
  return program.id
}

/**
 * Një rregull për çdo slot, bllok dhe javë: vlera e parë jo-null e çdo fushe mbetet, si te motori. Dy shkrime të të njëjtit
 * rresht do ta shënonin kopjen e re si të ndryshuar (V253e).
 */
function onePerLevel(overrides: readonly SlotOverride[]): SlotOverride[] {
  const merged = new Map<string, SlotOverride>()
  for (const row of overrides) {
    const key = `${row.slotId}|${row.blockId}|${row.week}`
    const earlier = merged.get(key)
    merged.set(key, earlier ? { ...row, ...(Object.fromEntries(Object.entries(earlier).filter(([, value]) => value !== null && value !== undefined)) as SlotOverride) } : row)
  }
  return [...merged.values()]
}

/**
 * Blloqet, ditët, slotet dhe rregullat e një programi të motorit (shablloni, PDF-ja) te programi
 * `programId`, me id të reja; `exerciseIds` kthen ushtrimet e përkufizimit në rreshtat e `exercises`.
 */
export async function insertProgramParts(
  store: LocalStore,
  programId: string,
  definition: Program,
  exerciseIds: Map<string, string>,
  label: (kind: 'block' | 'day', name: string) => string = (_kind, name) => name,
) {
  const blocks = [...definition.blocks].sort((a, b) => a.position - b.position)
  const days = [...definition.days].sort((a, b) => a.position - b.position)
  const blockRows = await store.insertMany(
    'program_blocks',
    blocks.map((block, position) => ({ program_id: programId, position, name: label('block', block.name), weeks: block.weeks })),
  )
  const dayRows = await store.insertMany(
    'program_days',
    days.map((day, position) => ({ program_id: programId, position, name: label('day', day.name) })),
  )
  const blockId = new Map(blocks.map((block, index) => [block.id, blockRows[index].id]))
  const dayId = new Map(days.map((day, index) => [day.id, dayRows[index].id]))
  const slotRows = await store.insertMany(
    'program_slots',
    definition.slots.map((slot) => ({
      program_id: programId,
      day_id: dayId.get(slot.dayId),
      position: slot.position,
      exercise_id: exerciseIds.get(slot.exerciseId),
      sets: slot.sets,
      rest_seconds: slot.restSeconds,
      superset_group: slot.supersetGroup ?? null,
    })),
  )
  const slotId = new Map(definition.slots.map((slot, index) => [slot.id, slotRows[index].id]))
  await store.insertMany(
    'slot_prescriptions',
    onePerLevel(definition.overrides).map((row) => ({
      program_id: programId,
      slot_id: slotId.get(row.slotId),
      block_id: row.blockId ? blockId.get(row.blockId) : null,
      week: row.week,
      exercise_id: row.exerciseId ? exerciseIds.get(row.exerciseId) : null,
      sets: row.sets ?? null,
      rest_seconds: row.restSeconds ?? null,
      prescription: row.prescription ?? null,
      technique: row.technique ?? null,
      progression: row.progression ?? null,
    })),
  )
}

/** Program i ri nga e para, draft: një bllok me 4 javë, një ditë dhe progresi i zgjuar i ndezur. */
export async function createBlankProgram(store: LocalStore, names: { program: string; block: string; day: string }): Promise<string> {
  const programId = (await store.put('programs', { name: names.program.trim(), source: 'custom', draft: true, progression: DEFAULT_PROGRESSION })).id
  await store.writeDevice(OWN_DRAFTS_KEY, [...(await ownDrafts(store)), programId])
  await addBlock(store, programId, { name: names.block, weeks: 4 })
  await addDay(store, programId, names.day)
  return programId
}

/**
 * Draftet bosh (V2-E1-11): "Ndërto program" e krijon draftin menjëherë, ndaj një draft pa asnjë ushtrim
 * mbetej te "Të mitë" kur përdoruesi dilte pa bërë asgjë. Fshihen kur përdoruesi kthehet te Programet ose
 * te "Ndërto timin", vetëm te telefoni që i krijoi (V264a): ai i tjetrit mund të jetë duke u ndërtuar, dhe
 * `programList` thjesht nuk e tregon.
 */
export async function discardEmptyDrafts(store: LocalStore) {
  const [settings] = await store.all('user_settings')
  for (const programId of await ownDrafts(store)) {
    if (settings?.active_program_id !== programId && (await isOwnBlankDraft(store, programId))) await deleteProgram(store, programId)
  }
}

/** "Ruaj programin": drafti bëhet program i zakonshëm (ndryshimet ruhen gjithsesi menjëherë). */
export async function saveDraft(store: LocalStore, programId: string) {
  await store.put('programs', { id: programId, draft: false })
}

/** "Progresi i zgjuar" i gjithë programit; null e fik. */
export async function setProgramProgression(store: LocalStore, programId: string, rule: ProgressionRule | null) {
  await store.put('programs', { id: programId, progression: rule })
}

/** Radha e re e ushtrimeve të ditës (tërheqja ose butonat lart/poshtë); lista ka çdo slot të ditës një herë. */
export async function reorderSlots(store: LocalStore, dayId: string, slotIds: string[]) {
  const current = await store.where('program_slots', 'day_id', dayId)
  const same = current.length === slotIds.length && new Set(slotIds).size === slotIds.length && current.every((row) => slotIds.includes(row.id))
  if (!same) throw new Error('Radha nuk përputhet me ushtrimet e ditës.')
  const byId = new Map(current.map((row) => [row.id, row]))
  await renumber(
    store,
    'program_slots',
    slotIds.map((id) => byId.get(id)!),
  )
  await normalizeSupersets(store, dayId)
}

/** Kopje e ditës në fund të programit, me ushtrimet dhe rregullat e tyre. */
export async function copyDay(store: LocalStore, dayId: string, name: string): Promise<string> {
  const day = await store.get('program_days', dayId)
  if (!day) throw new Error('Dita nuk gjendet.')
  const programId = String(day.program_id)
  const copy = await addDay(store, programId, name)
  const slots = (await store.where('program_slots', 'day_id', dayId)).sort(byPosition)
  const created = await store.insertMany(
    'program_slots',
    slots.map((slot) => ({
      program_id: programId,
      day_id: copy,
      position: slot.position,
      exercise_id: slot.exercise_id,
      sets: slot.sets,
      rest_seconds: slot.rest_seconds,
      notes: slot.notes ?? null,
      superset_group: slot.superset_group ?? null,
    })),
  )
  const slotIds = new Map(slots.map((slot, index) => [slot.id, created[index].id]))
  const rules = (await store.where('slot_prescriptions', 'program_id', programId)).filter((rule) => slotIds.has(String(rule.slot_id)))
  await store.insertMany(
    'slot_prescriptions',
    rules.map((rule) => ({ ...ruleValues(rule), program_id: programId, slot_id: slotIds.get(String(rule.slot_id)), block_id: rule.block_id ?? null, week: rule.week ?? null })),
  )
  return copy
}

/** Ushtrimi i slotit në një nivel, i zgjedhur nga biblioteka. */
export async function setSlotExercise(store: LocalStore, slotId: string, scope: RuleScope, library: LibraryExercise) {
  await editSlot(store, slotId, scope, { exerciseId: await exerciseFromLibrary(store, library) })
}

const SHORT_REST_GROUPS = new Set(['abdominals', 'calves'])

/** Ushtrim i ri në fund të ditës, nga biblioteka: 3 sete; pushim 90 s, 60 s për barkun dhe pulpat (§4). */
export async function addSlotFromLibrary(store: LocalStore, dayId: string, library: LibraryExercise): Promise<string> {
  const exerciseId = await exerciseFromLibrary(store, library)
  const restSeconds = library.primary.some((group) => SHORT_REST_GROUPS.has(group)) ? 60 : 90
  return addSlot(store, dayId, { exerciseId, sets: 3, restSeconds })
}

/**
 * Shablloni nga i cili nisi programi. Programi i parë Shortcut to Size (i krijuar para V101 nga `training.ts`)
 * nuk ka `template`, por ka `source`: njihet si i njëjti shabllon, që Programet ta tregojnë si "Aktiv".
 */
export function rowTemplate(row: LocalRow): TemplateId | null {
  if (isTemplateId(row.template)) return row.template
  return row.source === 'shortcut_to_size' ? 'shortcut_to_size' : null
}

export interface ProgramSummary {
  id: string
  name: string
  active: boolean
  /** Ende pa "Ruaj programin" (bordi "Programet": "Draft"). */
  draft: boolean
  template: TemplateId | null
  description: string | null
  blocks: number
  days: number
  /** Javët e numëruara të programit: pa Java 0, javën e teknikës (V97b). */
  weeks: number
  /** Treguesi, kur programi ka një: blloku, java dhe java e numëruar e programit (nga 1; 0 te Java 0, V97b). */
  pointer: (ProgramWeek & { weekOfProgram: number; completed: boolean }) | null
}

/** Të gjitha programet: aktivi i pari, pastaj sipas emrit. */
export async function programList(store: LocalStore): Promise<ProgramSummary[]> {
  const [programs, blocks, days, slots, states, [settings]] = await Promise.all([
    store.all('programs'),
    store.all('program_blocks'),
    store.all('program_days'),
    store.all('program_slots'),
    store.all('program_state'),
    store.all('user_settings'),
  ])
  const count = (list: LocalRow[], programId: string) => list.filter((row) => row.program_id === programId).length
  const removed = removedIds(settings)
  const built = new Set(slots.map((slot) => slot.program_id))
  return programs
    // Drafti bosh nuk del: i vetja pastrohet, ai i telefonit tjetër pret ushtrimet e veta (V264a).
    .filter((row) => !removed.has(row.id) && (!row.draft || built.has(row.id) || settings?.active_program_id === row.id))
    .map((row): ProgramSummary => {
      const own = blocks.filter((block) => block.program_id === row.id).sort(byPosition)
      const state = states.find((candidate) => candidate.program_id === row.id)
      const index = own.findIndex((block) => block.id === state?.block_id)
      // Java 0 (java e teknikës) nuk numërohet as te "java e tanishme", as te totali (V97b).
      const counted = (list: LocalRow[]) => list.filter((block) => !isTechniqueBlock(String(block.name))).reduce((sum, block) => sum + Number(block.weeks), 0)
      const before = counted(own.slice(0, Math.max(index, 0)))
      return {
        id: row.id,
        name: String(row.name),
        active: settings?.active_program_id === row.id,
        draft: Boolean(row.draft),
        template: rowTemplate(row),
        description: (row.description as string | null | undefined) || null,
        blocks: own.length,
        days: count(days, row.id),
        weeks: counted(own),
        pointer:
          state && index >= 0
            ? {
                blockName: String(own[index].name),
                blockWeeks: Number(own[index].weeks),
                week: Number(state.week),
                run: Number(state.run ?? 1),
                weekOfProgram: isTechniqueBlock(String(own[index].name)) ? 0 : before + Number(state.week),
                completed: Boolean(state.completed_at),
              }
            : null,
      }
    })
    .sort((a, b) => Number(b.active) - Number(a.active) || a.name.localeCompare(b.name, 'sq'))
}

export interface EditorSlot {
  id: string
  exerciseId: string
  name: string
  /** ID-ja te free-exercise-db, për foton. */
  libraryId: string | null
  sets: number
  restSeconds: number
  /** Numri i grupit të superset-it ose qarkut (V110); null kur ushtrimi është vetëm. */
  supersetGroup: number | null
}

/** Grupi dhe vendi i çdo sloti të ditës që është në superset ose qark (V110); slotet vetëm nuk janë te harta. */
export const daySupersetPlaces = (slots: EditorSlot[]) => supersetPlaces(slots.map((slot, position) => ({ ...slot, position })), (slot) => slot.id)

export interface EditorDay {
  id: string
  number: number
  name: string
  slots: EditorSlot[]
}

export interface ProgramEditorView {
  id: string
  name: string
  active: boolean
  draft: boolean
  template: TemplateId | null
  /** "Progresi i zgjuar" i gjithë programit; null: i fikur. */
  progression: ProgressionRule | null
  engine: Program
  exercises: Record<string, ExerciseRecord>
  blocks: Block[]
  days: EditorDay[]
  /**
   * E hëna kur nis blloku i parë (YYYY-MM-DD): java kalendarike e `started_at` të programit, ose, kur
   * programi s'ka nisur ende, e hëna e radhës (sot, nëse sot është e hënë).
   */
  startsOn: string
  /** Çfarë vlen për slotin në një nivel dhe nga vjen. */
  rules: (slotId: string, scope: RuleScope) => SlotRules
  /** Blloku dhe java e tanishme e programit (treguesi); pa tregues ose kur ka mbaruar, blloku i parë dhe java 1 (V144). */
  current: { blockId: string; week: number }
  /** Kohëzgjatja e një dite në javën e tanishme, e njëjta llogari si te Sot dhe Programi (V144). */
  dayMinutes: (dayId: string) => number
  /** Plani i një dite në një bllok dhe javë, për shikimin paraprak. */
  plan: (blockId: string, week: number, dayId: string) => SessionPlan
}

export async function programEditor(store: LocalStore, programId: string): Promise<ProgramEditorView | null> {
  const [model, [settings], states] = await Promise.all([programModel(store, programId), store.all('user_settings'), store.where('program_state', 'program_id', programId)])
  if (!model) return null
  const startedAt = states.find((state) => state.started_at)?.started_at
  const today = localDate(store.now())
  const startsOn = startedAt ? mondayOf(localDay(String(startedAt))) : mondayOf(shiftDate(today, 6))
  const { engine, exercises } = model
  const order = <T extends { position: number }>(list: T[]) => [...list].sort((a, b) => a.position - b.position)
  const blocks = order(engine.blocks)
  const [state] = states
  const at = state && !state.completed_at ? blocks.find((block) => block.id === state.block_id) : undefined
  const current = at ? { blockId: at.id, week: Math.min(Math.max(Number(state.week), 1), at.weeks) } : { blockId: blocks[0]?.id ?? '', week: 1 }
  const plan = (blockId: string, week: number, dayId: string) => basePlan(engine, { run: 1, blockId, week, dayId, completed: false })
  return {
    id: programId,
    name: String(model.row.name),
    active: settings?.active_program_id === programId,
    draft: Boolean(model.row.draft),
    template: rowTemplate(model.row),
    progression: engine.progression ?? null,
    engine,
    exercises,
    blocks,
    days: order(engine.days).map((day, index) => ({
      id: day.id,
      number: index + 1,
      name: day.name,
      slots: order(engine.slots.filter((slot) => slot.dayId === day.id)).map((slot) => ({
        id: slot.id,
        exerciseId: slot.exerciseId,
        name: exercises[slot.exerciseId]?.name ?? '',
        libraryId: exercises[slot.exerciseId]?.libraryId ?? null,
        sets: slot.sets,
        restSeconds: slot.restSeconds,
        supersetGroup: slot.supersetGroup ?? null,
      })),
    })),
    startsOn,
    rules: (slotId, scope) => slotRules(engine, slotId, scope),
    current,
    dayMinutes: (dayId) => (blocks.length ? workoutMinutes(plan(current.blockId, current.week, dayId).slots) : 0),
    plan,
  }
}
