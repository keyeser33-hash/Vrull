// Një përdorues i besueshëm në mes të Shortcut to Size, për provat live (README › Të dhënat e provës).
// Rreshtat i shkruan vetë kodi i app-it: faqja importon funksionet e vërteta të `src/data` (një paketë e vogël e Vite-s) dhe i thërret me
// një orë që ecën ditë pas dite, ndaj treguesi, peshat e propozuara, objektivat dhe rekordet dalin nga vetë app-i.
//
//   LIVE_ROOT=… LIVE_PORT=… LIVE_PROFILE=… node tools/live-check/seed.mjs [--data 2026-12-22] [--javet 6] [--rinis]
//
// `--data`: dita që quhet "sot" (parazgjedhja: sot); `--javet`: sa javë para saj nisi programi (13 e mbyllin të gjithin); `--rinis`: fshin të dhënat e provës që ka profili dhe nis nga e para.
import { copyFile, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = join(HERE, '../..')
const ROOT = (process.env.LIVE_ROOT ??= '/tmp/live/root')
const PORT = (process.env.LIVE_PORT ??= '4173')
const PROFILE = (process.env.LIVE_PROFILE ??= '/tmp/live/profile')
const arg = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined)
const day = arg('--data') ?? new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Tirane' }).format(new Date())
const weeks = Number(arg('--javet') ?? 6)
if (!Number.isInteger(weeks) || weeks < 1) throw new Error('--javet duhet një numër i plotë, si 13')
if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error(`--data duhet si 2026-12-22, jo "${day}"`)

process.env.VITE_SUPABASE_URL = 'https://smoke.invalid'
process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'prove'

// Funksionet e app-it që përdor mbushja; një emër që ndryshon te `src` e ndal build-in këtu, jo mbushjen në mes.
const ENTRY = `
export { createDatabase } from '@/data/db'
export { createLocalStore } from '@/data/store'
export { completeOnboarding } from '@/data/profile'
export { saveProfile } from '@/data/profile-card'
export { EMPTY_TARGETS_PROFILE, saveTargetsProfile } from '@/data/targets-profile'
export { saveSex, saveTrainingProfile } from '@/data/training-profile'
export { savePlanBase } from '@/data/plan-base'
export { saveFoodSetup } from '@/data/schedule-settings'
export { ensureSupplements, setSupplementTaken, supplementList } from '@/data/supplements'
export { finishWorkout, programView, saveSet, sessionForNext, skipWorkout, trainingHistory, trainingSnapshot } from '@/data/training'
export { workoutWeights } from '@/data/week-weights'
export { logFood, logTemplateMeal, nutritionDay } from '@/data/nutrition'
export { saveCatalogFood } from '@/data/foods'
export { addWater } from '@/data/water'
export { currentOneRm, dropWeight, personalRecords, roundDown, weightStep } from '@/program/loads'
export { loadCommon } from '@/catalog/load'
export { catalogFiles } from '@/catalog/files'
`

/** Ekzekutohet në faqe: `v` janë funksionet e `ENTRY`. Gjithçka shkruhet deri në orën 12:00 të ditës `day`. */
async function fill(v, { day, weeks, restart }) {
  if ((await indexedDB.databases()).some((info) => info.name === 'training-hub')) {
    if (!restart) throw new Error('Profili ka të dhëna; shto --rinis ose jep një LIVE_PROFILE të ri.')
    await new Promise((resolve, reject) => Object.assign(indexedDB.deleteDatabase('training-hub'), { onsuccess: resolve, onerror: reject, onblocked: reject }))
  }
  const userId = JSON.parse(localStorage.getItem('sb-smoke-auth-token')).user.id
  let clock = new Date()
  const db = v.createDatabase()
  const store = v.createLocalStore(db, { userId: () => userId, now: () => new Date(clock) })

  // Rastësi me farë: i njëjti `--data` jep gjithnjë të njëjtat të dhëna.
  let state = 20
  const random = () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const between = (min, max) => min + Math.floor(random() * (max - min + 1))
  const dateOf = (offset) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + offset)
  const iso = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  const setClock = (offset, minutes) => {
    clock = dateOf(offset)
    clock.setMinutes(minutes)
  }

  // E hëna `weeks` javë para javës së sotme, që javët e programit të bien me ato të kalendarit.
  const today = new Date(`${day}T12:00:00`)
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - ((today.getDay() + 6) % 7) - 7 * weeks)
  const last = Math.round((new Date(today.getFullYear(), today.getMonth(), today.getDate()) - start) / 86_400_000)

  // Hapat e parë, si `routes/onboarding.tsx` me "Të miat" dhe Shortcut to Size.
  const TRAINING_DAYS = [1, 2, 4, 5]
  setClock(0, 12 * 60 + 20)
  await v.completeOnboarding(store, { weightKg: 88, trainingDays: TRAINING_DAYS, trainingTime: '18:00', wakeTime: '07:00', sleepTime: '23:00' }, () => new Date(clock), undefined, async () => {
    await v.saveTrainingProfile(store, { level: 'beginner', goal: 'mass', place: 'gym' })
    await v.saveSex(store, 'male')
    await v.saveTargetsProfile(store, { ...v.EMPTY_TARGETS_PROFILE, sex: 'male', birthYear: today.getFullYear() - 30, heightCm: 185, activity: 'sedentary', goal: 'gain' }, iso(clock))
    await v.savePlanBase(store, 'vrull')
    await v.saveFoodSetup(store, { meals: 4, logging: 'evening' }, iso(dateOf(-1)))
    await v.ensureSupplements(store)
  })
  await v.saveProfile(store, { name: 'Leka' })
  const creatine = (await v.supplementList(store)).find((item) => item.enabled)

  // Forca e vërtetë e një fillestari (1RM, kg; dumbbell: një dorë). Ushtrimi që mungon merr vlerën e pajisjes.
  const STRENGTH = {
    'Bench Press': 72, 'Incline Bench Press': 60, 'Incline Dumbbell Press': 27, 'Incline Dumbbell Flye': 17, 'Dumbbell Flye': 19, 'Triceps Pressdown': 42, 'Lying Triceps Extension': 36,
    'Dumbbell Overhead Triceps Extension': 27, 'Standing Calf Raise': 120, 'Seated Calf Raise': 75, 'Leg Press Calf Raise': 170, 'Dumbbell Bent-Over Row': 33, 'Wide-Grip Pulldown': 72, 'Behind-Neck Pulldown': 62,
    'Seated Cable Row': 75, 'Reverse-Grip Pulldown': 74, 'Barbell Curl': 42, 'Preacher Curl': 36, 'Dumbbell Incline Curl': 15, 'Dumbbell Shoulder Press': 26, 'Dumbbell Lateral Raise': 12, 'Bent-Over Lateral Raise': 13,
    'Smith Machine Upright Row': 48, 'Dumbbell Shrug': 42, 'Barbell Shrug': 105, Squat: 92, 'Front Squat': 72, 'One-Leg Leg Press': 95, 'Leg Extension': 70, 'Romanian Deadlift': 90, 'Lying Leg Curl': 52, 'Seated Leg Curl': 58,
  }
  const BY_EQUIPMENT = { barbell: 50, ez_bar: 32, dumbbell: 16, cable: 32, machine: 55, other: 20 }
  /** 10% më i fortë në gjashtë javë, me ditë më të mira dhe më të dobëta. */
  const strength = (exercise, offset) => (STRENGTH[exercise.name] ?? BY_EQUIPMENT[exercise.equipment] ?? 25) * (1 + (0.1 * offset) / 42) * (0.985 + random() * 0.03)

  async function train(offset) {
    setClock(offset, 18 * 60 + between(0, 20))
    const sessionId = await v.sessionForNext(store, iso(clock))
    const { plan, exercises } = await v.trainingSnapshot(store)
    const proposed = await v.workoutWeights(store, plan)
    const history = (await v.trainingHistory(store)).sets
    for (const slot of plan.slots) {
      const exercise = exercises[slot.exerciseId]
      const { target } = slot
      const step = v.weightStep(exercise.equipment, {})
      const max = target.max ?? target.min
      const rir = target.rir?.min ?? 0
      const oneRm = strength(exercise, offset)
      const repsWith = (kg) => Math.floor((oneRm / kg - 1) * 30) - rir
      // Pesha e propozuar nga app-i; herën e parë përdoruesi zgjedh me kujdes, dhe shton një hap kur seti do të ishte tepër i lehtë.
      let kg = proposed.get(slot.slotId)?.weightKg || Math.max(step, v.roundDown((oneRm * 0.92) / (1 + (max + rir) / 30), step))
      while (repsWith(kg + step) >= max) kg += step
      for (let setNumber = 1; setNumber <= slot.sets; setNumber++) {
        const technique = setNumber === slot.sets ? slot.technique.type : 'none'
        const set = { sessionId, slot, setNumber, rir: target.rir ? between(target.rir.min, target.rir.max) : null, technique }
        if (target.kind === 'timed') Object.assign(set, { seconds: target.seconds - 5 * between(0, 3) })
        else if (exercise.tracking === 'bodyweight_reps') Object.assign(set, { weightKg: 0, reps: Math.max(6, target.min + between(2, 4) - 2 * setNumber) })
        else Object.assign(set, { weightKg: kg, reps: Math.min(max + 1, Math.max(target.min - 2, 1, repsWith(kg) - Math.floor(setNumber / 2) - between(0, 1))) })
        if (technique === 'rest_pause' || technique === 'drop_set') {
          const dropped = technique === 'drop_set' ? (v.dropWeight(history, { exerciseId: slot.exerciseId, run: plan.run, blockPosition: plan.blockPosition }, kg, {}, step) ?? kg) : kg
          set.segments = [{ weightKg: exercise.tracking === 'weight_reps' ? dropped : null, reps: Math.max(1, Math.round(set.reps / 3)) }]
        }
        await v.saveSet(store, set)
        clock = new Date(clock.getTime() + (slot.restSeconds + between(30, 55)) * 1000)
      }
    }
    await v.finishWorkout(store, sessionId)
  }

  // Lista e Vrullit: një drekë dhe një darkë pa planin, si i shënon dikush që ha jashtë.
  const catalog = new Map((await v.loadCommon(v.catalogFiles)).map((food) => [food.id, food]))
  const OWN = {
    breakfast_1: [['usda-fdc-171287', 150], ['usda-fdc-325871', 60], ['usda-fdc-173420', 40]],
    lunch: [['vrull-dish-byrek-me-djathe', 250], ['usda-fdc-2259793', 200]],
    snack_pm: [['usda-fdc-173944', 120]],
    dinner: [['vrull-dish-qofte-te-pjekura', 200], ['usda-fdc-168878', 220]],
  }
  async function logOwn(date, meal) {
    for (const [id, grams] of OWN[meal]) {
      if (!catalog.has(id)) throw new Error(`Ushqimi ${id} mungon te Lista e Vrullit.`)
      await v.logFood(store, { date, meal, foodId: await v.saveCatalogFood(store, catalog.get(id), 'sq'), grams })
    }
  }

  // Ditët e ushqimit, nga dje pas: 6 nga 10 të shënuara; `half` vetëm deri në drekë, `light` pa zemrën, `own` me ushqime jashtë planit.
  const FOOD = ['own', 'none', 'full', 'half', 'none', 'light', 'none', 'half', 'full', 'none']
  const WATER = [6, 0, 9, 4, 0, 0, 7]
  // Dita e tretë e javës 3 të Fazës 1 kapërcehet me dorë ("Kapërce këtë stërvitje"), që programi të mbetet me kalendarin.
  const SKIPPED = 3 * 7 + 3
  let weighIn = 0

  for (let offset = 0; offset <= last; offset++) {
    const date = iso(dateOf(offset))
    const back = last - offset - 1
    if (offset > 0 && offset < last && (offset === weighIn || offset % 14 === 0)) {
      setClock(offset, 7 * 60 + 10)
      const grown = offset / 14
      const measured = offset % 14 === 0
      await store.put('body_measurements', {
        date,
        weight_kg: Math.round((88 + offset * 0.03 + (random() - 0.5) * 0.2) * 10) / 10,
        ...(measured && tape(grown)),
      })
    }
    if (offset === 0) {
      const [row] = await store.where('body_measurements', 'date', date)
      await store.put('body_measurements', { id: row.id, ...tape(0) })
    }
    if (offset === weighIn) weighIn += 3 + (offset % 2)
    if (offset === last) {
      // Sot deri në mesditë: mëngjesi, dy gota ujë dhe kreatina.
      setClock(offset, 7 * 60 + 40)
      await v.logTemplateMeal(store, date, 'breakfast_1')
      await v.setSupplementTaken(store, { date, supplementId: creatine.id, meal: creatine.timing[0] }, true)
      for (const at of [7 * 60 + 45, 10 * 60 + 30]) {
        setClock(offset, at)
        await v.addWater(store, date, store.now())
      }
      break
    }

    setClock(offset, 12 * 60 + 30)
    const kind = FOOD[back % FOOD.length]
    const planned = (await v.nutritionDay(store, date, store.now())).meals
    for (const { meal, minutes } of planned) {
      if (kind === 'none' || (offset === 0 && minutes < 12 * 60 + 30)) continue
      if (kind === 'half' && minutes > 14 * 60) continue
      if (kind === 'light' && meal === 'snack_pm') continue
      setClock(offset, minutes + between(0, 25))
      if (kind === 'own' && OWN[meal]) await logOwn(date, meal)
      else await v.logTemplateMeal(store, date, meal)
    }
    for (let glass = 0; glass < WATER[back % WATER.length]; glass++) {
      setClock(offset, 13 * 60 + glass * 65)
      await v.addWater(store, date, store.now())
    }
    if (back % 4 !== 2) {
      setClock(offset, 13 * 60 + 5)
      await v.setSupplementTaken(store, { date, supplementId: creatine.id, meal: creatine.timing[0] }, true)
    }
    if (!TRAINING_DAYS.includes(dateOf(offset).getDay() || 7) || (await v.programView(store)).pointer.completed) continue
    if (offset === SKIPPED) {
      setClock(offset, 21 * 60)
      await v.skipWorkout(store)
    } else await train(offset)
  }

  /** Perimetrat e një matjeje, `step` = sa herë dy javë kanë kaluar. */
  function tape(step) {
    const cm = (base, perStep) => Math.round((base + perStep * step) * 2) / 2
    return {
      neck_cm: cm(39.5, 0.1), shoulders_cm: cm(119, 0.6), chest_cm: cm(103, 0.7), waist_cm: cm(92, 0.3), hips_cm: cm(103, 0.2),
      arm_left_cm: cm(33.5, 0.3), arm_right_cm: cm(34, 0.3), thigh_left_cm: cm(59, 0.4), thigh_right_cm: cm(59.5, 0.4), calf_left_cm: cm(38, 0.2), calf_right_cm: cm(38, 0.2),
    }
  }

  // Përmbledhja nga leximet e app-it, që një mbushje bosh ose e pjesshme të duket menjëherë.
  clock = today
  const { plan } = await v.trainingSnapshot(store)
  const { sets } = await v.trainingHistory(store)
  const sessions = await store.all('workout_sessions')
  const ordered = [...sets].sort((a, b) => a.loggedAt.localeCompare(b.loggedAt))
  const summary = {
    start: iso(start),
    today: day,
    next: (await v.programView(store)).pointer.completed ? 'programi u përfundua' : `${plan.blockName} · Java ${plan.week} · ${plan.dayName}`,
    sessions: sessions.filter((row) => row.status === 'completed').length,
    skipped: sessions.filter((row) => row.status === 'skipped').length,
    sets: sets.length,
    records: ordered.filter((set, index) => v.personalRecords(set, ordered.slice(0, index)).e1rm).length,
    weighIns: (await store.all('body_measurements')).length,
    foodDays: new Set((await store.all('diary_entries')).map((row) => row.date)).size,
    waterDays: new Set((await store.all('water_logs')).map((row) => row.date)).size,
    days: last + 1,
  }
  db.close()
  return summary
}

if (await fetch(`http://127.0.0.1:${PORT}/`).then(() => true, () => false)) throw new Error(`Porta ${PORT} është e zënë; jep një LIVE_PORT tjetër ose ndalo serverin e saj (vetëm me pid).`)

// Build-i i prodhimit, si te build.sh por pa prekur serverat e të tjerëve; gjithnjë i ri, që baza dhe ekranet të jenë nga i njëjti kod.
await build({ root: REPO, base: '/', logLevel: 'error', build: { outDir: ROOT, emptyOutDir: true } })
await copyFile(join(HERE, 'mock.js'), join(ROOT, 'mock.js'))
const page = await readFile(join(ROOT, 'index.html'), 'utf8')
await writeFile(join(ROOT, 'index.html'), page.replace('<head>', '<head><script src="/mock.js"></script>'))

const SEED = join(ROOT, 'seed')
await build({
  root: REPO,
  base: '/seed/',
  logLevel: 'error',
  publicDir: false,
  plugins: [{ name: 'vrull-seed', resolveId: (id) => (id === 'vrull-seed' ? '\0vrull-seed' : null), load: (id) => (id === '\0vrull-seed' ? ENTRY : null) }],
  build: { outDir: SEED, emptyOutDir: true, rollupOptions: { input: 'vrull-seed', preserveEntrySignatures: 'strict', output: { entryFileNames: 'seed.js' } } },
})
await writeFile(join(SEED, 'index.html'), '<!doctype html><script src="/mock.js"></script>')

// Serveri i build-it, në të njëjtin proces: mbyllet vetë me skriptin.
await import('./serve.mjs')
const { open } = await import('./cdp.mjs')
try {
  let b = await open()
  let summary
  try {
    await b.go('/seed/index.html')
    summary = await b.evaluate(`(async () => (${fill})(await import('/seed/seed.js'), ${JSON.stringify({ day, weeks, restart: process.argv.includes('--rinis') })}))()`)
  } finally {
    await b.close()
    await b.sleep(1500)
  }
  // Chrome i ri me të njëjtin profil: të dhënat u ruajtën në disk dhe build-i i prodhimit i hap te Sot.
  b = await open({ now: `${day}T12:10` })
  try {
    await b.go('/')
    await b.waitFor(`!!document.querySelector('nav') && location.pathname === '/'`, 'Sot')
    // Sinkronizimi me Supabase të rremë mbaron dhe arritjet jepen, që hapja e parë e një prove të mos i gjejë në mes.
    await b.waitFor(
      `(async () => { const db = await new Promise((resolve, reject) => Object.assign(indexedDB.open('training-hub'), { onsuccess: (event) => resolve(event.target.result), onerror: reject })); const count = (table, dirty) => new Promise((resolve) => { const store = db.transaction(table).objectStore(table); (dirty ? store.index('_dirty').count(1) : store.count()).onsuccess = (event) => resolve(event.target.result) }); const tables = [...db.objectStoreNames].filter((name) => !name.startsWith('_')); let waiting = 0; for (const table of tables) waiting += await count(table, true); const awarded = await count('achievements'); db.close(); return awarded > 0 && waiting === 0 })()`,
      'sinkronizimi i parë',
      90000,
    )
    if (b.errors.length) throw new Error(`Sot u hap me gabime: ${b.errors.join(' | ')}`)
  } finally {
    await b.close()
    await b.sleep(1500)
  }
  console.log(summary)
} finally {
  await rm(SEED, { recursive: true, force: true })
}
console.log(`\nServeri:  LIVE_ROOT=${ROOT} LIVE_PORT=${PORT} node tools/live-check/serve.mjs\nProfili:  LIVE_PROFILE=${PROFILE} LIVE_PORT=${PORT}, me open({ now: '${day}T12:10' }) nga cdp.mjs`)
process.exit(0)
