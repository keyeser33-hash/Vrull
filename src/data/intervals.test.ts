import { PRESETS, skipPhase, startRun, stopRun } from '@/program/intervals'
import { cardioDay } from './cardio'
import { createDatabase } from './db'
import { logRun, readCustomProtocol, readRun, readSound, saveCustomProtocol, writeRun, writeSound } from './intervals'
import { completeOnboarding } from './profile'
import { settingsRow } from './settings-row'
import { createLocalStore } from './store'
import { SAMPLE_PROFILE } from '@/routes/programme-test-setup'

const NOW = new Date(2026, 8, 6, 18, 0)
const make = () => createLocalStore(createDatabase(`intervals-${crypto.randomUUID()}`), { userId: () => 'u', now: () => NOW })

describe('intervalet te baza', () => {
  it('"Të miat" ruhet te reminders pa prishur çelësat e tjerë', async () => {
    const store = make()
    await completeOnboarding(store, SAMPLE_PROFILE, () => NOW)
    await store.patchKeys('user_settings', (await settingsRow(store))!.id, 'reminders', { tjeter: 1 })
    await saveCustomProtocol(store, { work: 45, rest: 15, rounds: 6, warmup: 0, cooldown: 60 })
    expect(await readCustomProtocol(store)).toEqual({ work: 45, rest: 15, rounds: 6, warmup: 0, cooldown: 60 })
    expect((await settingsRow(store))!.reminders).toMatchObject({ tjeter: 1 })
  })

  it('numërimi dhe tingulli ruhen në telefon; tingulli është i ndezur në fillim', async () => {
    const store = make()
    expect(await readRun(store)).toBeNull()
    expect(await readSound(store)).toBe(true)
    const run = startRun('tabata', PRESETS.tabata, NOW.getTime())
    await writeRun(store, run)
    await writeSound(store, false)
    expect(await readRun(store)).toEqual(run)
    expect(await readSound(store)).toBe(false)
    await writeRun(store, null)
    expect(await readRun(store)).toBeNull()
  })

  it('shënimi është kardio e fortë me minutat e bëra, te dita e nisjes', async () => {
    const store = make()
    await completeOnboarding(store, SAMPLE_PROFILE, () => NOW)
    const run = startRun('fourByFour', PRESETS.fourByFour, NOW.getTime() - 3600_000)
    expect(await logRun(store, run, 'row')).toBe(true)
    const [entry] = await cardioDay(store, '2026-09-06')
    expect(entry).toMatchObject({ kind: 'row', minutes: 25, intensity: 'vigorous', distanceKm: null })
  })

  it('pa minuta nuk shënohet gjë', async () => {
    const store = make()
    expect(await logRun(store, stopRun(skipPhase(startRun('tabata', PRESETS.tabata, NOW.getTime()), NOW.getTime()), NOW.getTime()), 'run')).toBe(false)
    expect(await cardioDay(store, '2026-09-06')).toEqual([])
  })
})
