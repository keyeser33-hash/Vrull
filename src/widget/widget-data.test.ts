import { createDatabase } from '@/data/db'
import { addFreeExercise, sessionSnapshot, startFreeSession } from '@/data/free-session'
import { completeOnboarding } from '@/data/profile'
import { appliedLog } from '@/data/reminder-actions'
import { createLocalStore } from '@/data/store'
import { finishWorkout, saveSet, startWorkout, trainingSnapshot } from '@/data/training'
import { currentI18n, language } from '@/i18n'
import { programDayName } from '@/i18n/domain'
import { loadLibrary } from '@/program/library'
import { applyWidgetTaps, widgetSnapshot } from './widget-data'

// Widget-i "Vrull sot" (V155) nga baza lokale: pjesët e ditës me Sot-in e fillimit të secilës, dhe gotat e radhës.

const USER = '11111111-1111-4111-8111-111111111111'
// E diel 20 dhjetor 2026, ora lokale e telefonit. Zgjimi 07:00: dita e ushqimit ndërrohet në 04:00.
const at = (day: number, hours: number, minutes = 0) => new Date(2026, 11, day, hours, minutes)
const PROFILE = { weightKg: 80, trainingDays: [7, 1, 2, 4], trainingTime: '17:15', wakeTime: '07:00', sleepTime: '23:00' }

async function setup(now = at(20, 10)) {
  let clock = at(20, 9)
  const store = createLocalStore(createDatabase(`widget-${crypto.randomUUID()}`), { userId: () => USER, now: () => clock })
  await completeOnboarding(store, PROFILE, () => at(20, 9))
  clock = now
  return { store, setClock: (date: Date) => (clock = date) }
}

afterEach(() => language.set('sq'))

describe('pamja e widget-it nga baza', () => {
  it('ditë stërvitjeje: katër pjesë deri në fund të ditës së nesërme, me stërvitjen, proteinën dhe ujin e secilës', async () => {
    const { store } = await setup()
    const snapshot = await widgetSnapshot(store, currentI18n())
    const plan = (await trainingSnapshot(store))!.plan
    const day = programDayName(currentI18n().t, plan.dayName, null)
    expect(snapshot.frames.map((frame) => [frame.from, frame.until])).toEqual([
      [at(20, 10).getTime(), at(21, 0).getTime()],
      [at(21, 0).getTime(), at(21, 4).getTime()],
      [at(21, 4).getTime(), at(22, 0).getTime()],
      [at(22, 0).getTime(), at(22, 4).getTime()],
    ])
    expect(snapshot.frames[0]).toMatchObject({ title: `${day} · 17:15`, action: 'start', actionLabel: 'Fillo' })
    expect(snapshot.frames[0].protein).toMatch(/^Proteina: mbeten \d+\u00a0g$/)
    // Widget-i i vogël (V255): çdo pjesë ka proteinën e ditës së vet me synimin, dhe synimin e ujit.
    for (const frame of snapshot.frames) expect(frame).toMatchObject({ proteinDay: { text: expect.stringMatching(/^Proteina 0 nga \d+\u00a0g$/), value: '0' }, water: { goal: 'nga 3,25\u00a0L' } })
    // 80 kg, ditë stërvitjeje: 3,25 L. Pjesa pas mesnate mbetet te dita e ushqimit e së dielës.
    expect(snapshot.frames[0].water).toMatchObject({ date: '2026-12-20', from: at(20, 4).getTime(), until: at(21, 4).getTime(), totalMl: 0, text: 'Uji 0,0 nga 3,25\u00a0L', template: 'Uji {total} nga 3,25\u00a0L' })
    expect(snapshot.frames[1].water?.date).toBe('2026-12-20')
    expect(snapshot.frames[2].water?.date).toBe('2026-12-21')
    // E hëna është ditë stërvitjeje dhe stërvitja e së dielës nuk u bë: ajo vazhdon (ditët e humbura ndjekin radhën).
    expect(snapshot.frames[1]).toMatchObject({ title: `${day} · 17:15`, action: 'start' })
  })

  it('pas mbylljes: "U krye për sot"; nga mesnata stërvitja e radhës, nga ndërrimi i ditës proteina e plotë', async () => {
    const { store, setClock } = await setup(at(20, 17, 15))
    const sessionId = await startWorkout(store)
    const [first] = (await trainingSnapshot(store))!.plan.slots
    await saveSet(store, { sessionId, slot: first, setNumber: 1, weightKg: 40, reps: 12 })
    setClock(at(20, 18, 20))
    await finishWorkout(store, sessionId)
    await store.put('diary_entries', { date: '2026-12-20', meal: 'lunch', food_id: null, grams: 100, kcal: 500, protein_g: 60, carbs_g: 30, fat_g: 10, logged_at: at(20, 13).toISOString() })
    setClock(at(20, 20))
    const next = programDayName(currentI18n().t, (await trainingSnapshot(store))!.plan.dayName, null)
    const { frames } = await widgetSnapshot(store, currentI18n())
    expect(frames[0]).toMatchObject({ title: 'U krye për sot', action: 'open', actionLabel: 'Hap' })
    expect(frames[1]).toMatchObject({ title: `${next} · 17:15`, action: 'start' })
    const left = (text: string | null) => Number(/mbeten (\d+)/.exec(text ?? '')?.[1])
    // Pas mesnate dita e ushqimit është ende e diela (60 g të ngrëna); nga 04:00 objektivi i plotë.
    expect(left(frames[1].protein)).toBe(left(frames[0].protein))
    expect(left(frames[2].protein)).toBeGreaterThan(left(frames[1].protein))
  })

  it('seanca e hapur: setet e ruajtura dhe "Vazhdo"; në anglisht', async () => {
    const { store } = await setup(at(20, 17, 15))
    const sessionId = await startWorkout(store)
    const [first] = (await trainingSnapshot(store))!.plan.slots
    await saveSet(store, { sessionId, slot: first, setNumber: 1, weightKg: 40, reps: 12 })
    language.set('en')
    const { frames, label } = await widgetSnapshot(store, currentI18n())
    expect(label).toBe('Vrull today')
    expect(frames[0].title).toMatch(/ · 1 of \d+ sets$/)
    expect(frames[0]).toMatchObject({ action: 'resume', actionLabel: 'Resume' })
  })

  it('stërvitja e lirë e hapur (V231): emri i saj dhe "Vazhdo", jo stërvitja e programit', async () => {
    const { store } = await setup(at(20, 17, 15))
    const sessionId = await startFreeSession(store)
    expect((await widgetSnapshot(store, currentI18n())).frames[0]).toMatchObject({ title: 'Stërvitje e lirë', action: 'resume', actionLabel: 'Vazhdo' })
    await addFreeExercise(store, sessionId, (await loadLibrary()).find((exercise) => exercise.name === 'Barbell Curl')!)
    const [slot] = (await sessionSnapshot(store))!.plan.slots
    await saveSet(store, { sessionId, slot, setNumber: 1, weightKg: 20, reps: 12 })
    expect((await widgetSnapshot(store, currentI18n())).frames[0].title).toBe('Krahë · 1 nga 3 sete')
  })
})

describe('gotat e widget-it', () => {
  it('secila te dita e ushqimit e çastit të prekjes, me orën e saj, një herë; sasitë që serveri s\'i pranon nuk shkruhen', async () => {
    const { store } = await setup(at(21, 9))
    const applied = appliedLog()
    const taps = [
      { id: 'mbremje', ml: 250, at: at(20, 22).getTime() },
      // 01:00 e së hënës i përket ende ditës së ushqimit të së dielës.
      { id: 'pas-mesnate', ml: 250, at: at(21, 1).getTime() },
      { id: 'mengjes', ml: 250, at: at(21, 5).getTime() },
      { id: 'zero', ml: 0, at: at(21, 5).getTime() },
    ]
    expect(await applyWidgetTaps(store, taps, applied)).toEqual(['mbremje', 'pas-mesnate', 'mengjes', 'zero'])
    // E njëjta radhë përsëri (app-i u mbyll para se ta hiqte): asgjë e re.
    expect(await applyWidgetTaps(store, taps, applied)).toEqual(['mbremje', 'pas-mesnate', 'mengjes', 'zero'])
    const rows = (await store.all('water_logs')).map((row) => [row.date, row.ml, row.logged_at]).sort((a, b) => String(a[2]).localeCompare(String(b[2])))
    expect(rows).toEqual([
      ['2026-12-20', 250, at(20, 22).toISOString()],
      ['2026-12-20', 250, at(21, 1).toISOString()],
      ['2026-12-21', 250, at(21, 5).toISOString()],
    ])
    const { frames } = await widgetSnapshot(store, currentI18n())
    expect(frames[0].water).toMatchObject({ date: '2026-12-21', totalMl: 250, text: 'Uji 0,25 nga 3,25\u00a0L' })
  })
})
