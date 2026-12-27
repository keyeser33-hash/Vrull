import 'fake-indexeddb/auto'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { createDatabase } from './db'
import { keepGap, readGaps } from './programme-gap'
import { deleteProgram, programList, type TemplateNames } from './program-editor'
import { startTemplate } from './program-start'
import { completeOnboarding, updateProfile } from './profile'
import { dayTypeFor } from './nutrition'
import { reminderInput } from './reminders'
import { createLocalStore } from './store'
import { todayView } from './today'
import { skipWorkout, startWorkout, saveSet, finishWorkout, trainingSnapshot, upgradeShortcutToSize, restartProgram } from './training'
import { weekGoalsView, weekSummary } from './weekly-goals'
import { historyOverview, pastSession } from './history'
import { templateOf } from './program-template'
import { planReminders } from '@/reminders/plan'
import { currentI18n } from '@/i18n'

// Mes dy programeve, ditët e ndryshuara dhe fshirja e një programi (V253b, c, d, i).

const USER = '11111111-1111-4111-8111-111111111111'
const NAMES = { program: { full_body_3: 'Full body 3' }, block: {}, day: {} } as unknown as TemplateNames

beforeAll(() => vi.useRealTimers())

async function setup(days = [1, 2, 4, 5]) {
  const clock = { now: new Date('2026-12-07T09:00:00') }
  const store = createLocalStore(createDatabase(`between-${crypto.randomUUID()}`), { userId: () => USER, now: () => clock.now })
  await completeOnboarding(store, { weightKg: 80, trainingDays: days, trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => new Date('2026-12-06T08:00:00'))
  const sts = (await programList(store)).find((program) => program.active)!.id
  return { store, clock, sts }
}

type Store = Awaited<ReturnType<typeof setup>>['store']

async function train(store: Store) {
  const sessionId = await startWorkout(store)
  const [slot] = (await trainingSnapshot(store))!.plan.slots
  await saveSet(store, { sessionId, slot, setNumber: 1, weightKg: 40, reps: 10 })
  await finishWorkout(store, sessionId)
  return sessionId
}

/** Kapërcen gjithë programin, që të mbarojë. */
async function finishProgramme(store: Store) {
  for (let i = 0; i < 200 && !(await trainingSnapshot(store))!.pointer.completed; i++) await skipWorkout(store)
  expect((await trainingSnapshot(store))!.pointer.completed).toBe(true)
}

describe('pas programit të mbaruar (V253d)', () => {
  it('pa njoftime stërvitjeje, dita e ushqimit pushim, pa "të planifikuara" te Sot', async () => {
    const { store, clock } = await setup()
    await finishProgramme(store)
    clock.now = new Date('2026-12-14T08:00:00')
    const input = await reminderInput(store, clock.now)
    expect(planReminders(input, currentI18n()).filter((reminder) => reminder.kind === 'training')).toEqual([])
    expect((await dayTypeFor(store, '2026-12-14', [1, 2, 4, 5])).dayType).toBe('rest')
    const view = await todayView(store)
    expect(view.week.map((day) => day.state)).toEqual(Array(7).fill('rest'))
    expect((await weekGoalsView(store)).training).toMatchObject({ target: 0, met: null })
  })

  it('boshllëku ruhet kur nis programi tjetër', async () => {
    const { store, clock } = await setup()
    await finishProgramme(store)
    clock.now = new Date('2026-12-28T10:00:00')
    await startTemplate(store, 'full_body_3', NAMES)
    expect(await readGaps(store)).toEqual([{ from: '2026-12-08', until: '2026-12-27' }])
    expect((await dayTypeFor(store, '2026-12-14', [1, 3, 5])).dayType).toBe('rest')
    expect((await dayTypeFor(store, '2026-12-28', [1, 3, 5])).dayType).toBe('training')
  })

  it('boshllëku ruhet edhe kur riniset', async () => {
    const { store, clock } = await setup()
    await finishProgramme(store)
    clock.now = new Date('2026-12-28T10:00:00')
    const [first] = (await store.all('program_blocks')).sort((a, b) => Number(a.position) - Number(b.position))
    await restartProgram(store, first.id)
    expect(await readGaps(store)).toEqual([{ from: '2026-12-08', until: '2026-12-27' }])
  })

  it('pa boshllëk kur programi ende vazhdon', async () => {
    const { store } = await setup()
    await keepGap(store)
    expect(await readGaps(store)).toEqual([])
  })
})

describe('javët e mbyllura mbajnë ditët e tyre (V253c)', () => {
  it('pas ndërrimit të ditëve java e kaluar mbetet 4 nga 4', async () => {
    const { store, clock } = await setup()
    for (const day of ['07', '08', '10', '11']) {
      clock.now = new Date(`2026-12-${day}T18:00:00`)
      await train(store)
    }
    clock.now = new Date('2026-12-14T09:00:00')
    await updateProfile(store, { trainingDays: [1, 2, 3, 4, 5, 6] }, () => clock.now)
    expect((await weekSummary(store, '2026-12-07'))!.goals.training).toMatchObject({ done: 4, target: 4, met: true })
    expect((await weekGoalsView(store)).streak).toBe(1)
  })
})

describe('fshirja e një programi me stërvitje (V253b)', () => {
  it('del nga listat, historiku mban emrat dhe "Zhbëj" e kthen', async () => {
    const { store, clock, sts } = await setup()
    clock.now = new Date('2026-12-07T18:00:00')
    const sessionId = await train(store)
    const before = await pastSession(store, sessionId)
    await startTemplate(store, 'full_body_3', NAMES)
    const undo = await deleteProgram(store, sts)
    expect((await programList(store)).map((program) => program.id)).not.toContain(sts)
    expect(await pastSession(store, sessionId)).toMatchObject({ blockName: before!.blockName, dayName: before!.dayName, dayNumber: before!.dayNumber, template: 'shortcut_to_size' })
    expect((await historyOverview(store)).weeks[0]).toMatchObject({ programName: 'Shortcut to Size' })
    await undo()
    expect((await programList(store)).map((program) => program.id)).toContain(sts)
  })

  it('pa stërvitje fshihet si më parë, edhe me "Zhbëj"', async () => {
    const { store, sts } = await setup()
    await startTemplate(store, 'full_body_3', NAMES)
    const undo = await deleteProgram(store, sts)
    expect(await store.get('programs', sts)).toBeUndefined()
    await undo()
    expect((await programList(store)).map((program) => program.id)).toContain(sts)
    expect(await store.where('program_slots', 'program_id', sts)).not.toEqual([])
  })
})

describe('kopjet e vjetra të Shortcut to Size (V253i)', () => {
  it('njihen nga përmbajtja dhe marrin shabllonin, pa ndryshuar tjetër', async () => {
    const { store, sts } = await setup()
    const rows = async (table: 'program_blocks' | 'program_days') => (await store.where(table, 'program_id', sts)).map((row) => row)
    const copy = async (name: string, rename: (day: string) => string = (day) => day) => {
      const program = await store.put('programs', { name, source: 'custom' })
      for (const block of await rows('program_blocks')) await store.put('program_blocks', { program_id: program.id, position: block.position, name: block.name, weeks: block.weeks })
      for (const day of await rows('program_days')) await store.put('program_days', { program_id: program.id, position: day.position, name: rename(String(day.name)) })
      return program.id
    }
    const old = await copy('Shortcut to Size (kopje)')
    const changed = await copy('I imi', (day) => `${day} e imja`)
    await upgradeShortcutToSize(store)
    expect(templateOf(await store.get('programs', old))).toBe('shortcut_to_size')
    expect((await store.get('programs', old))!.name).toBe('Shortcut to Size (kopje)')
    expect(templateOf(await store.get('programs', changed))).toBeNull()
  })
})
