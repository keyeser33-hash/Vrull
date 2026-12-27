import { isLightDay, lightSlot } from './light-week'
import { resolveRow } from './rules'
import type { ExerciseInfo, Pointer, Prescription, Program, SessionPlan, SlotOverride, Target, Technique, Tracking } from './types'

const byPosition = <T extends { position: number }>(a: T, b: T) => a.position - b.position

/** Vlera e një fushe për slotin në këtë bllok dhe javë (rregulli më i saktë, shih rules.ts). */
function resolve<K extends keyof SlotOverride>(
  overrides: SlotOverride[],
  slotId: string,
  pointer: Pointer,
  field: K,
): NonNullable<SlotOverride[K]> | undefined {
  return resolveRow(overrides, slotId, pointer, field)?.[field] as NonNullable<SlotOverride[K]> | undefined
}

const cycle = <T>(items: T[], week: number) => items[(week - 1) % items.length]

function targetFor(prescription: Prescription | undefined, week: number): Target {
  if (prescription?.type === 'rep_ladder') {
    const range = cycle(prescription.ladder, week)
    return { kind: 'reps', min: range.min, max: range.max, beyond: Boolean(range.beyond) }
  }
  if (prescription?.type === 'timed') return { kind: 'timed', seconds: prescription.seconds }
  if (prescription?.type === 'percent_1rm') {
    const step = cycle(prescription.weeks, week)
    return { kind: 'percent_1rm', percent: step.percent, reps: step.reps, amrap: Boolean(step.amrap) }
  }
  if (prescription?.type === 'rir') {
    const { reps, rir } = prescription
    return { kind: 'reps', min: reps.min, max: reps.max, beyond: Boolean(reps.beyond), rir }
  }
  if (prescription?.type === 'rpe') {
    const { reps, rpe } = prescription
    return { kind: 'reps', min: reps.min, max: reps.max, beyond: Boolean(reps.beyond), rpe }
  }
  if (prescription?.type === 'linear') {
    const { startKg, incrementKg, reps, failuresBeforeDeload, deloadPercent } = prescription
    return { kind: 'linear', reps, startKg, incrementKg, failuresBeforeDeload, deloadPercent }
  }
  return { kind: 'reps', min: 0, max: null, beyond: false }
}

/** Synimi i një ushtrimi me kohë kur programi s'ka asnjë recetë me sekonda (V211). */
export const HOLD_SECONDS = 30
const FREE_REPS: Target = { kind: 'reps', min: 8, max: 12, beyond: false }
/** Receta me përsëritje kur sloti s'ka asnjë të tillë: ajo e ushtrimit të ri te ndërtuesi. */
const FREE_RECIPE: Prescription = { type: 'rir', reps: { min: 8, max: 12 }, rir: { min: 2, max: 2 } }

/**
 * Synimi që i përgjigjet mënyrës së ushtrimit (V211): një ushtrim me kohë ka gjithnjë sekonda, të tjerët kurrë.
 * `fallback`: receta e slotit e llojit të duhur, kur ka një.
 */
export function fitTarget(target: Target, tracking: Tracking | undefined, fallback?: Target): Target {
  if (tracking === undefined || (tracking === 'timed') === (target.kind === 'timed')) return target
  return fallback ?? (tracking === 'timed' ? { kind: 'timed', seconds: HOLD_SECONDS } : FREE_REPS)
}

/** Si regjistrohet seti i një sloti: një recetë "Kohë" e vënë vetë te një ushtrim me përsëritje jep sekonda (V228e). */
export const slotTracking = (tracking: Tracking, target: Target): Tracking => (target.kind === 'timed' ? 'timed' : tracking)

/** Receta me përsëritje që zë vendin e një me sekonda dhe i mban ato për kur ushtrimi me kohë kthehet (V211). */
export const repsKeeping = (seconds: number): Prescription => ({ type: 'rir', reps: { min: 8, max: 12 }, rir: { min: 2, max: 2 }, holdSeconds: seconds })

/** `fitTarget` për një slot të planit; një set me kohë nuk ka teknikë. */
export function fitSlot<S extends { target: Target; technique: Technique }>(slot: S, tracking: Tracking | undefined): S {
  const target = fitTarget(slot.target, tracking)
  if (target === slot.target) return slot
  return { ...slot, target, ...(target.kind === 'timed' ? { technique: { type: 'none' } as Technique } : {}) }
}

/** A e ka pasur sloti një ushtrim me kohë, si ushtrimin e vet ose me një rregull. */
const hadTimed = (program: Program, slot: { id: string; exerciseId: string }) =>
  [slot.exerciseId, ...program.overrides.flatMap((row) => (row.slotId === slot.id && row.exerciseId ? [row.exerciseId] : []))].some((id) => program.exercises[id]?.tracking === 'timed')

/**
 * Receta e slotit e llojit të kërkuar, kur ajo e javës nuk është. Me përsëritje: rregulli i zakonshëm pa recetat me
 * kohë. Me kohë: java e fundit para kësaj në të njëjtin bllok, pastaj blloqet e mëparshme, pastaj të tjerat.
 */
function recipeFor(program: Program, slotId: string, pointer: Pointer, timed: boolean): Prescription | undefined {
  const rows = program.overrides.flatMap((row) => {
    if (row.slotId !== slotId || !row.prescription) return []
    if ((row.prescription.type === 'timed') === timed) return [row]
    // Sekondat e ruajtura te një rresht që u bë me përsëritje.
    const kept = timed && row.prescription.type === 'rir' ? row.prescription.holdSeconds : undefined
    return kept ? [{ ...row, prescription: { type: 'timed', seconds: kept } as Prescription }] : []
  })
  if (!timed) return resolve(rows, slotId, pointer, 'prescription') ?? undefined
  const position = new Map(program.blocks.map((block) => [block.id, block.position]))
  const here = position.get(pointer.blockId) ?? 0
  /** Sa larg është rreshti nga java e tanishme; null kur nuk vlen. */
  const distance = (row: SlotOverride): [number, number] | null => {
    const week = row.week ?? 0
    if (row.blockId === null) return [3, -week]
    if (row.blockId === pointer.blockId) return week < pointer.week ? [0, -week] : null
    const at = position.get(row.blockId)
    if (at === undefined) return null
    return at < here ? [1, (here - at) * 1000 - week] : [2, (at - here) * 1000 - week]
  }
  const near = rows
    .flatMap((row) => {
      const at = distance(row)
      return at ? [{ row, at }] : []
    })
    .sort((a, b) => a.at[0] - b.at[0] || a.at[1] - b.at[1])
  return near[0]?.row.prescription ?? undefined
}

/**
 * Receta e slotit në këtë vend, sipas ushtrimit që del aty (V211): rregulli i vetëm i motorit, i editorit, i ditës dhe
 * i faqes së programit. `prescription`: ajo e nivelit. Një ushtrim me kohë ka gjithnjë sekonda; një ushtrim me
 * përsëritje nuk merr sekondat e një ushtrimi me kohë të slotit. Një recetë "Kohë" e zgjedhur vetë për një ushtrim
 * tjetër mbetet.
 */
export function fitPrescription(
  program: Program,
  slot: { id: string; exerciseId: string },
  exerciseId: string,
  pointer: Pointer,
  prescription: Prescription | undefined,
): Prescription | undefined {
  const tracking = program.exercises[exerciseId]?.tracking
  if (tracking === undefined) return prescription
  const timed = tracking === 'timed'
  const wrong = timed ? prescription?.type !== 'timed' : prescription?.type === 'timed' && hadTimed(program, slot)
  if (!wrong) return prescription
  return recipeFor(program, slot.id, pointer, timed) ?? (timed ? { type: 'timed', seconds: HOLD_SECONDS } : FREE_RECIPE)
}

/**
 * Sekondat që dalin vërtet për ushtrimin me kohë në javët e nivelit (bllok, javë, ose gjithë programi): nga më e
 * pakta te më e shumta; null kur ushtrimi nuk del në asnjë javë me sekonda.
 */
export function heldRange(
  program: Program,
  slotId: string,
  exerciseId: string,
  scope: { blockId: string | null; week: number | null },
): { min: number; max: number } | null {
  const slot = program.slots.find((candidate) => candidate.id === slotId)
  if (!slot) return null
  const seconds = program.blocks
    .filter((block) => scope.blockId === null || block.id === scope.blockId)
    .flatMap((block) =>
      Array.from({ length: block.weeks }, (_, index) => index + 1)
        .filter((week) => scope.week === null || week === scope.week)
        .flatMap((week) => {
          const planned = planSession(program, { run: 1, blockId: block.id, week, dayId: slot.dayId, completed: false }).slots.find((entry) => entry.slotId === slotId)
          return planned?.exerciseId === exerciseId && planned.target.kind === 'timed' ? [planned.target.seconds] : []
        }),
    )
  return seconds.length ? { min: Math.min(...seconds), max: Math.max(...seconds) } : null
}

/**
 * Teknika e setit të fundit pas rregullave të §5: jo për kohën; drop set-i pa peshë bëhet
 * rest-pause, përveç llastikut (drop set-i bëhet me llastikun më të lehtë).
 */
function techniqueFor(technique: Technique | undefined, target: Target, exercise: ExerciseInfo | undefined): Technique {
  if (!technique || target.kind === 'timed') return { type: 'none' }
  if (technique.type === 'drop_set' && exercise?.tracking === 'bodyweight_reps' && exercise.equipment !== 'band') {
    return { type: 'rest_pause' }
  }
  return technique
}

/** Stërvitja siç bëhet: plani i programit, me më pak sete dhe RIR 3 kur java e saj është e lehtë (V234). */
export function planSession(program: Program, pointer: Pointer): SessionPlan {
  const plan = basePlan(program, pointer)
  return program.light && isLightDay(program.light, pointer) ? { ...plan, light: true, slots: plan.slots.map((slot) => ({ ...lightSlot(slot), lightDay: true as const })) } : plan
}

/**
 * Plani i programit pa javën e lehtë: për editorin, krahasimin e javëve dhe propozimin e peshave, që duan recetën dhe jo
 * stërvitjen e një jave të caktuar.
 */
export function basePlan(program: Program, pointer: Pointer): SessionPlan {
  const block = program.blocks.find((candidate) => candidate.id === pointer.blockId)
  const day = program.days.find((candidate) => candidate.id === pointer.dayId)
  if (!block || !day) throw new Error('Treguesi i programit nuk gjen bllokun ose ditën.')
  const days = [...program.days].sort(byPosition)
  const slots = program.slots.filter((slot) => slot.dayId === day.id).sort(byPosition)
  return {
    run: pointer.run,
    blockId: block.id,
    blockName: block.name,
    blockPosition: block.position,
    week: pointer.week,
    blockWeeks: block.weeks,
    dayId: day.id,
    dayName: day.name,
    dayNumber: days.indexOf(day) + 1,
    slots: slots.map((slot) => {
      const field = <K extends keyof SlotOverride>(name: K) => resolve(program.overrides, slot.id, pointer, name)
      const prescription = field('prescription')
      const exerciseId = field('exerciseId') ?? slot.exerciseId
      const target = targetFor(fitPrescription(program, slot, exerciseId, pointer, prescription), pointer.week)
      // Rregulli i slotit në nivelin më të saktë; pa të, ai i gjithë programit (V2-E1-10).
      const progression = field('progression') ?? program.progression ?? undefined
      return {
        slotId: slot.id,
        position: slot.position,
        exerciseId,
        sets: field('sets') ?? slot.sets,
        restSeconds: field('restSeconds') ?? slot.restSeconds,
        target,
        technique: techniqueFor(field('technique'), target, program.exercises[exerciseId]),
        ...(prescription?.type === 'rep_ladder' && prescription.blockIncreaseKg
          ? { blockIncreaseKg: prescription.blockIncreaseKg }
          : {}),
        ...(progression ? { progression } : {}),
        ...(slot.supersetGroup ? { supersetGroup: slot.supersetGroup } : {}),
      }
    }),
  }
}

/** Vetëm radha e programit: blloqet me javët e tyre dhe ditët (treguesi lexohet edhe pa modelin e plotë). */
export interface ProgramOrder {
  blocks: readonly { id: string; position: number; weeks: number }[]
  days: readonly { id: string; position: number }[]
}

/** Treguesi pas mbylljes (ose kapërcimit) të stërvitjes së radhës. Pas të fundit: "Përfunduar". */
export function advance(program: ProgramOrder, pointer: Pointer): Pointer {
  if (pointer.completed) return pointer
  const days = [...program.days].sort(byPosition)
  const blocks = [...program.blocks].sort(byPosition)
  const dayIndex = days.findIndex((day) => day.id === pointer.dayId)
  if (dayIndex + 1 < days.length) return { ...pointer, dayId: days[dayIndex + 1].id }
  const blockIndex = blocks.findIndex((block) => block.id === pointer.blockId)
  if (pointer.week < blocks[blockIndex].weeks) return { ...pointer, week: pointer.week + 1, dayId: days[0].id }
  if (blockIndex + 1 < blocks.length) return { ...pointer, blockId: blocks[blockIndex + 1].id, week: 1, dayId: days[0].id }
  return { ...pointer, completed: true }
}

/**
 * Treguesi pas mbylljes kur disa stërvitje përpara janë mbyllur tashmë (V210): e para pas asaj që nuk është as e bërë,
 * as e kapërcyer (`isClosed`), që një stërvitje e kthyer të mos i përsërisë ato pas saj. Pa asnjë të mbetur: "Përfunduar".
 */
export function advanceOpen(program: ProgramOrder, pointer: Pointer, isClosed: (at: Pointer) => boolean): Pointer {
  let next = advance(program, pointer)
  while (!next.completed && isClosed(next)) next = advance(program, next)
  return next
}

/**
 * Treguesi dhe çdo stërvitje e hapur pas tij, me radhë: i vetmi rregull për "javën e parë me stërvitje të hapur" (peshat
 * e javës) dhe për fundin e fazës, që një stërvitje e kthyer të mos i numërojë prapë ato që janë mbyllur.
 */
export function openWorkouts(program: Program, pointer: Pointer, isClosed: (at: Pointer) => boolean): Pointer[] {
  const list: Pointer[] = []
  for (let at = pointer; !at.completed; at = advanceOpen(program, at, isClosed)) list.push(at)
  return list
}

/** A vjen `at` pas `than` sipas radhës së programit (blloku, java, dita). */
export function isLater(program: Program, at: Pick<Pointer, 'blockId' | 'week' | 'dayId'>, than: Pick<Pointer, 'blockId' | 'week' | 'dayId'>): boolean {
  const blocks = [...program.blocks].sort(byPosition)
  const days = [...program.days].sort(byPosition)
  const order = (place: typeof at) => [blocks.findIndex((block) => block.id === place.blockId), place.week, days.findIndex((day) => day.id === place.dayId)]
  const [mine, theirs] = [order(at), order(than)]
  const differs = mine.findIndex((value, index) => value !== theirs[index])
  return differs >= 0 && mine[differs] > theirs[differs]
}

/** Rinisja e programit nga një bllok (Shortcut to Size: nga Faza 1), si xhiro e re. */
export function restart(program: Program, pointer: Pointer, blockId: string): Pointer {
  const [firstDay] = [...program.days].sort(byPosition)
  return { run: pointer.run + 1, blockId, week: 1, dayId: firstDay.id, completed: false }
}

/**
 * Blloku i parë i vërtetë (V167b): ai pas bllokut hyrës prej një jave në krye (Java 0), kur pas tij vjen një tjetër; përndryshe
 * blloku me pozicionin më të vogël. E përdorin "Rinis programin" dhe arritja "Faza 1".
 */
export function restartBlock<T extends { position: number; weeks: number }>(blocks: readonly T[]): T {
  const sorted = [...blocks].sort(byPosition)
  return sorted[sorted.length > 1 && sorted[0].weeks === 1 ? 1 : 0]
}

/** "Java 0" për një bllok me një javë; "Faza 1 · Java 2" për të tjerët. */
export function blockWeekLabel(plan: Pick<SessionPlan, 'blockName' | 'blockWeeks' | 'week'>): string {
  return plan.blockWeeks === 1 ? plan.blockName : `${plan.blockName} · Java ${plan.week}`
}
