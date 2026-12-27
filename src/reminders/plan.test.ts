import { i18nFor } from '@/i18n'
import type { MealKey } from '@/nutrition/meals'
import { SUPPLEMENTS } from '@/nutrition/supplements'
import { planReminders, type ReminderInput, reminderRoute, staleKeys } from './plan'

const sq = i18nFor('sq')
const en = i18nFor('en')

const base = (overrides: Partial<ReminderInput> = {}): ReminderInput => ({
  from: new Date('2026-12-09T06:00:00'),
  days: 1,
  wakeTime: '07:00',
  sleepTime: '23:00',
  trainingTime: '18:00',
  trainingDays: [1, 2, 4, 5],
  toggles: { meals: true, supplements: true, training: true, measurements: true },
  measurementDay: 7,
  nextWorkout: { blockName: 'Faza 1', blockWeeks: 4, week: 2, run: 1, dayNumber: 3, template: 'shortcut_to_size' },
  supplements: SUPPLEMENTS.map((supplement, index) => ({ ...supplement, id: `s${index}`, enabled: true })),
  dayTypes: {},
  ...overrides,
})

const hhmm = (date: Date) => `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
const lines = (input: ReminderInput, texts = sq) => planReminders(input, texts).map((item) => `${hhmm(item.at)} ${item.title}: ${item.body}`)

describe('rikujtuesit (§13)', () => {
  it('ditë pushimi: shtatë vaktet me artikujt e planit dhe suplementet', () => {
    expect(lines(base())).toEqual([
      '07:00 Mëngjesi 1: Pluhur proteine, pjepër · me pluhur proteine',
      '07:45 Mëngjesi 2: Vezë, e bardhë veze, vaj ulliri, djathë amerikan me pak yndyrë, tërshërë e gatuar',
      '10:30 Snack paradite: Gjizë me pak yndyrë, ananas, Clif Bar',
      '13:00 Dreka: Ton albacore në ujë, bukë integrale, majonezë light, mollë · me multivitaminë',
      '15:30 Snack pasdite: Pluhur proteine, gjalpë kikiriku, reçel, bukë integrale · me pluhur proteine',
      '18:30 Darka: Salmon, brokoli, sallatë jeshile e përzier, salcë me vaj ulliri dhe uthull',
      '22:30 Para gjumit: Pluhur proteine, gjalpë kikiriku · me pluhur proteine, ZMA',
    ])
  })

  it('ora e stërvitjes vetëm për sot (V76): rikujtuesi dhe vaktet e stërvitjes e ndjekin', () => {
    const plan = { removed: [], times: {}, from: null, previous: null, day: null, skipped: {}, logging: null, training: { date: '2026-12-07', time: '20:30' } }
    const items = lines(base({ from: new Date('2026-12-07T06:00:00'), mealPlan: plan }))
    expect(items.some((line) => line.endsWith('Stërvitja 20:30'))).toBe(true)
    expect(items.some((line) => line.startsWith('20:15 Para stërvitjes'))).toBe(true)
    // Të martën (ditë tjetër stërvitjeje) vlen ora e zakonshme.
    expect(lines(base({ from: new Date('2026-12-08T06:00:00'), mealPlan: plan })).some((line) => line.endsWith('Stërvitja 18:00'))).toBe(true)
  })

  it('ditë stërvitjeje: në mëngjes stërvitja e radhës; vaktet para dhe pas', () => {
    const items = lines(base({ from: new Date('2026-12-07T06:00:00') }))
    expect(items).toContain('07:30 Sot: Faza 1 · Java 2 · Stërvitja 3: Stërvitja 18:00')
    expect(items.filter((item) => item.startsWith('17:45') || item.startsWith('19:15'))).toEqual([
      '17:45 Para stërvitjes: Mollë, pluhur proteine · me pluhur proteine, kreatinë, beta-alaninë, betainë, BCAA',
      '19:15 Pas stërvitjes: Karamele të buta · me kreatinë, beta-alaninë, betainë, BCAA, karnitinë, glutaminë, dekstrozë ose karamele',
    ])
  })

  it('rikujtuesi me "Si ndihesh?" ka çelës që hap story-n e gjendjes; pa pyetje s\'ka çelës (V57)', () => {
    const monday = base({ from: new Date('2026-12-07T06:00:00'), days: 1, toggles: { ...base().toggles, training: true } })
    const keyOf = (input: ReminderInput) => planReminders(input, sq).find((item) => item.kind === 'training')?.key
    expect(keyOf({ ...monday, checkedIn: [] })).toBe('checkin|2026-12-07|')
    expect(keyOf({ ...monday, checkedIn: ['2026-12-07'] })).toBeUndefined()
  })

  it('rikujtuesi i stërvitjes shton "Si ndihesh?" vetëm kur dita s\'ka check-in (V50)', () => {
    const monday = base({ from: new Date('2026-12-07T06:00:00') })
    const workout = (input: ReminderInput, texts = sq) => lines(input, texts).filter((item) => item.startsWith('07:30'))
    expect(workout({ ...monday, checkedIn: [] })).toEqual(['07:30 Sot: Faza 1 · Java 2 · Stërvitja 3: Stërvitja 18:00. Si ndihesh?'])
    expect(workout({ ...monday, checkedIn: ['2026-12-07'] })).toEqual(['07:30 Sot: Faza 1 · Java 2 · Stërvitja 3: Stërvitja 18:00'])
    expect(workout({ ...monday, checkedIn: ['2026-12-06'] })).toEqual(['07:30 Sot: Faza 1 · Java 2 · Stërvitja 3: Stërvitja 18:00. Si ndihesh?'])
    // Pa listën (thirrës të vjetër) teksti mbetet si më parë.
    expect(workout(monday)).toEqual(['07:30 Sot: Faza 1 · Java 2 · Stërvitja 3: Stërvitja 18:00'])
    expect(workout({ ...monday, checkedIn: [] }, en)).toEqual(['07:30 Today: Phase 1 · Week 2 · Workout 3: Workout at 18:00. How are you feeling?'])
    // Ditë pushimi: asnjë rikujtues stërvitjeje, pra asnjë pyetje.
    expect(lines(base({ checkedIn: [] })).some((item) => item.includes('Si ndihesh?'))).toBe(false)
  })

  it('në anglisht: vaktet, ushqimet, suplementet dhe stërvitja në gjuhën e app-it', () => {
    const items = lines(base({ from: new Date('2026-12-07T06:00:00'), days: 7 }), en)
    expect(items).toContain('07:30 Today: Phase 1 · Week 2 · Workout 3: Workout at 18:00')
    expect(items).toContain('07:00 Breakfast 1: Protein powder, cantaloupe · with protein powder')
    expect(items).toContain('19:15 Post-workout: Gummy sweets · with creatine, beta-alanine, betaine, BCAA, carnitine, glutamine, dextrose or gummies')
    expect(items).toContain('07:30 Workout today: Workout at 18:00')
    expect(items).toContain('07:00 Weekly measurement: Weight before breakfast, measurements and photos.')
    const supplementsOnly = lines(base({ from: new Date('2026-12-09T13:10:00'), toggles: { meals: false, supplements: true, training: true, measurements: true } }), en)
    expect(supplementsOnly).toEqual(['15:30 Supplements · Afternoon snack: Protein powder', '22:30 Supplements · Before bed: Protein powder, ZMA'])
  })

  it('pa rikujtues vaktesh: vetëm suplementet; ato që kanë kaluar nuk planifikohen', () => {
    const items = lines(base({ from: new Date('2026-12-09T13:10:00'), toggles: { meals: false, supplements: true, training: true, measurements: true } }))
    expect(items).toEqual(['15:30 Suplementet · Snack pasdite: Pluhur proteine', '22:30 Suplementet · Para gjumit: Pluhur proteine, ZMA'])
  })

  it('një suplement me emër tjetër mbetet siç është', () => {
    const supplements = [{ ...SUPPLEMENTS[9], name: 'Magnez', id: 'm', enabled: true }]
    const items = lines(base({ from: new Date('2026-12-09T13:10:00'), supplements, toggles: { meals: false, supplements: true, training: false, measurements: false } }), en)
    expect(items).toEqual(['22:30 Supplements · Before bed: Magnez'])
  })

  it('java: matja të dielën në zgjim, stërvitjet pas së parës pa emër, id të ndryshme', () => {
    const all = planReminders(base({ days: 7 }), sq)
    const sunday = all.filter((item) => item.at.getDay() === 0 && item.kind === 'measurement')
    expect(sunday.map((item) => `${hhmm(item.at)} ${item.title}`)).toEqual(['07:00 Matja e javës'])
    expect(all.filter((item) => item.kind === 'training').map((item) => item.title)).toEqual([
      'Sot: Faza 1 · Java 2 · Stërvitja 3',
      'Sot ke stërvitje',
      'Sot ke stërvitje',
      'Sot ke stërvitje',
    ])
    expect(new Set(all.map((item) => item.id)).size).toBe(all.length)
    expect(all.every((item) => item.id >= 5000 && item.id < 5200)).toBe(true)
  })

  // V225k (f9): emri shkon te njoftimi i parë që tregohet vërtet, jo te një i kaluar ose te një ditë e bërë.
  const mornings = (input: ReminderInput) => planReminders(input, sq).filter((item) => item.kind === 'training' && hhmm(item.at) === '07:30').map((item) => `${item.at.getDate()} ${item.title}`)
  const NAMED = 'Sot: Faza 1 · Java 2 · Stërvitja 3'
  const PLAIN = 'Sot ke stërvitje'

  it('stërvitur sot, nesër stërvitje: emri shkon te njoftimi i nesërm', () => {
    // E hënë 7 dhjetor në 21:45, pas stërvitjes; e marta është ditë stërvitjeje.
    expect(mornings(base({ from: new Date('2026-12-07T21:45:00'), days: 5, sessionDates: ['2026-12-07'] }))).toEqual([`8 ${NAMED}`, `10 ${PLAIN}`, `11 ${PLAIN}`])
  })

  it('ora ende s\'ka ardhur: emri te njoftimi i sotëm; ora e kaluar: te i nesërmi', () => {
    expect(mornings(base({ from: new Date('2026-12-07T06:00:00'), days: 2 }))).toEqual([`7 ${NAMED}`, `8 ${PLAIN}`])
    expect(mornings(base({ from: new Date('2026-12-07T12:00:00'), days: 2 }))).toEqual([`8 ${NAMED}`])
  })

  it('stërvitur sot para se të vijë njoftimi: sot pa emër, emri te i nesërmi', () => {
    expect(mornings(base({ from: new Date('2026-12-07T06:00:00'), days: 2, sessionDates: ['2026-12-07'] }))).toEqual([`7 ${PLAIN}`, `8 ${NAMED}`])
  })

  it('dita e shtyrë (e mbyllur) nuk e merr emrin: ai shkon te dita tjetër', () => {
    expect(mornings(base({ from: new Date('2026-12-07T06:00:00'), days: 2, closedDates: ['2026-12-07'] }))).toEqual([`8 ${NAMED}`])
  })

  it('orët e qeta që e shtyjnë njoftimin më vonë e mbajnë emrin te ai', () => {
    const smart = { lead: 0, water: 'behind' as const, quiet: { from: '07:00', to: '13:00' }, muted: {}, logged: { meals: [], supplements: [], water: {} }, waterTargets: {}, plan: {} }
    const items = planReminders(base({ from: new Date('2026-12-07T12:00:00'), days: 2, smart: smart as unknown as ReminderInput['smart'] }), sq)
    expect(items.filter((item) => item.kind === 'training').map((item) => `${item.at.getDate()} ${hhmm(item.at)} ${item.title}`)).toEqual([`7 13:00 ${NAMED}`, `8 13:00 ${PLAIN}`])
  })

  it('bllok me një javë: vetëm emri i bllokut; pa stërvitje të radhës, pa emër', () => {
    const week0 = { blockName: 'Java 0', blockWeeks: 1, week: 1, run: 1, dayNumber: 1, template: 'shortcut_to_size' }
    expect(lines(base({ dayTypes: { '2026-12-09': 'training' }, nextWorkout: week0 }), en)).toContain('07:30 Today: Week 0 · Workout 1: Workout at 18:00')
    expect(lines(base({ dayTypes: { '2026-12-09': 'training' }, nextWorkout: null }))).toContain('07:30 Sot ke stërvitje: Stërvitja 18:00')
  })

  it('dita e ndryshuar me dorë ndjek llojin e ri; çdo gjë e fikur nuk planifikon asgjë', () => {
    expect(lines(base({ dayTypes: { '2026-12-09': 'training' } }))).toContain('07:30 Sot: Faza 1 · Java 2 · Stërvitja 3: Stërvitja 18:00')
    expect(planReminders(base({ toggles: { meals: false, supplements: false, training: false, measurements: false, week: false }, days: 7 }), sq)).toEqual([])
  })

  it('gjumi pas mesnate: vakti para gjumit del pas mesnate, në ditën e nesërme', () => {
    const [last] = planReminders(base({ sleepTime: '00:30' }), sq).slice(-1)
    expect([last.title, last.at.getDate(), hhmm(last.at)]).toEqual(['Para gjumit', 10, '00:00'])
  })
  it('planifikimi pas mesnate nuk e humb vaktin para gjumit të ditës që mbaron', () => {
    const items = planReminders(base({ from: new Date('2026-12-10T00:10:00'), wakeTime: '08:20', sleepTime: '01:00' }), sq)
    expect(items[0]).toMatchObject({ title: 'Para gjumit', at: new Date('2026-12-10T00:30:00') })
    expect(items.filter((item) => item.kind === 'training' || item.kind === 'measurement').every((item) => item.at.getDate() === 10)).toBe(true)
  })
  // V46: vaktet pas mesnate bien të nesërmen kalendarike, edhe kur gjumi është pas orës 04:00.
  it('gjumi pas mesnate: vakti para gjumit të nesërmen në orën e duhur', () => {
    const late = planReminders(base({ wakeTime: '08:20', sleepTime: '01:00' }), sq).filter((item) => item.kind === 'meal')
    expect(late.at(-1)).toMatchObject({ title: 'Para gjumit', at: new Date('2026-12-10T00:30:00') })
    const night = planReminders(base({ wakeTime: '12:00', sleepTime: '05:00' }), sq).filter((item) => item.kind === 'meal')
    expect(night.at(-1)).toMatchObject({ title: 'Para gjumit', at: new Date('2026-12-10T04:30:00') })
  })
})

describe('dita e humbur (V38)', () => {
  // E marta 8 dhjetor është ditë stërvitjeje; e mërkura 9 është pushim.
  const missed = (overrides: Partial<ReminderInput> = {}) => lines(base({ startedOn: '2026-12-01', sessionDates: ['2026-12-07'], ...overrides })).filter((item) => item.includes('Dje') || item.includes('yesterday'))

  it('e mërkurë pas një të marte pa seancë: njoftimi i mëngjesit me stërvitjen e radhës', () => {
    expect(missed()).toEqual(['07:30 Dje nuk u stërvite: Stërvitja 3 sot? Hap app-in për ta sjellë.'])
    expect(lines(base({ startedOn: '2026-12-01', sessionDates: [] }), en)).toContain('07:30 You didn’t train yesterday: Workout 3 today? Open the app to bring it over.')
  })

  it('pa njoftim kur dje kishte seancë, kur sot u zgjodh, para fillimit, ose pa program me stërvitje', () => {
    expect(missed({ nextWorkout: null })).toEqual([])
    expect(missed({ sessionDates: ['2026-12-08'] })).toEqual([])
    expect(missed({ dayTypes: { '2026-12-09': 'rest' } })).toEqual([])
    expect(missed({ startedOn: '2026-12-09' })).toEqual([])
    expect(lines(base({ sessionDates: [] })).some((item) => item.includes('Dje'))).toBe(false)
  })

  it('e marta që vjen: njoftimi i së mërkurës planifikohet dhe ikën kur e marta ka seancë', () => {
    const from = new Date('2026-12-08T06:00:00')
    expect(missed({ from, days: 2 })).toEqual(['07:30 Dje nuk u stërvite: Stërvitja 3 sot? Hap app-in për ta sjellë.'])
    expect(missed({ from, days: 2, sessionDates: ['2026-12-07', '2026-12-08'] })).toEqual([])
    // Pas disa ditësh stërvitjeje, stërvitja e radhës nuk dihet: pa numër.
    expect(missed({ from: new Date('2026-12-07T06:00:00'), days: 7 })).toEqual([
      '07:30 Dje nuk u stërvite: Stërvitja 3 sot? Hap app-in për ta sjellë.',
      '07:30 Dje nuk u stërvite: E bën sot stërvitjen e radhës? Hap app-in për ta sjellë.',
    ])
  })
})

describe('rikujtuesit e zgjuar (V37)', () => {
  const smart = (overrides: Partial<NonNullable<ReminderInput['smart']>> = {}): NonNullable<ReminderInput['smart']> => ({
    maxDaily: 4,
    logged: { meals: [], supplements: [], water: {} },
    quiet: null,
    muted: {},
    waterTargets: {},
    plan: {},
    ...overrides,
  })
  const MONDAY = new Date('2026-12-07T06:00:00')
  const kinds = (items: ReturnType<typeof planReminders>, kind: string) => items.filter((item) => item.kind === kind)
  const food = (items: ReturnType<typeof planReminders>) => items.filter((item) => item.kind === 'meal' || item.kind === 'supplements').map((item) => `${hhmm(item.at)} ${item.title}`)

  it('data 1 në 09:00 (V120): "Raporti i muajit është gati" për muajin e kaluar, jashtë kufirit ditor; prekja hap muajin', () => {
    const items = planReminders(base({ from: new Date('2026-11-28T06:00:00'), days: 7, smart: smart() }), sq)
    expect(kinds(items, 'month')).toEqual([
      expect.objectContaining({
        title: 'Raporti i muajit është gati',
        body: 'Nëntori: stërvitja, trupi dhe ushqimi në një vështrim.',
        key: 'month|2026-11|',
        data: { date: '2026-11-01' },
        at: new Date('2026-12-01T09:00:00'),
      }),
    ])
    expect(kinds(items, 'month')[0].actions).toBeUndefined()
    // E marta 1 dhjetor është ditë stërvitjeje: kufiri mbetet katër vakte, raporti vjen veç tyre.
    expect(items.filter((item) => (item.kind === 'meal' || item.kind === 'supplements') && item.at.getDate() === 1)).toHaveLength(4)
    // Janari: muaji i kaluar është dhjetori i vitit që mbaron; në gjuhën e app-it.
    expect(kinds(planReminders(base({ from: new Date('2026-12-30T06:00:00'), days: 7 }), en), 'month')).toEqual([
      expect.objectContaining({ title: 'Your monthly report is ready', body: 'December: training, body and food at a glance.', key: 'month|2026-12|', at: new Date('2027-01-01T09:00:00') }),
    ])
    // Orët e qeta e shtyjnë; i fikur nuk vjen; pas 09:00 të datës 1 nuk vjen më, as në ditët pa datën 1.
    const quiet = planReminders(base({ from: new Date('2026-11-28T06:00:00'), days: 7, smart: smart({ quiet: { from: '08:30', to: '10:00' } }) }), sq)
    expect(kinds(quiet, 'month').map((item) => item.at)).toEqual([new Date('2026-12-01T10:00:00')])
    expect(kinds(planReminders(base({ from: new Date('2026-11-28T06:00:00'), days: 7, toggles: { ...base().toggles, month: false } }), sq), 'month')).toEqual([])
    expect(kinds(planReminders(base({ from: new Date('2026-12-01T09:30:00'), days: 7 }), sq), 'month')).toEqual([])
    expect(kinds(planReminders(base({ from: MONDAY, days: 7 }), sq), 'month')).toEqual([])
    expect(planReminders(base({ from: new Date('2026-11-28T06:00:00'), days: 7 }), sq).every((item) => item.id >= 5000 && item.id < 5200)).toBe(true)
  })

  it('kufiri: ditë stërvitjeje me nëntë vakte, katër njoftime sipas përparësisë; stërvitja nuk numërohet', () => {
    const items = planReminders(base({ from: MONDAY, smart: smart() }), sq)
    expect(food(items)).toEqual(['13:00 Dreka', '17:45 Para stërvitjes', '19:15 Pas stërvitjes', '22:30 Para gjumit'])
    expect(kinds(items, 'training')).toHaveLength(1)
  })

  it('e diela 20:00 (V43): "Java jote është gati" një herë në javë, jashtë kufirit ditor, me orët e qeta; prekja hap përmbledhjen', () => {
    const items = planReminders(base({ from: MONDAY, days: 7, smart: smart() }), sq)
    expect(kinds(items, 'week')).toEqual([
      expect.objectContaining({ title: 'Java jote është gati', body: 'Qëllimet, rekordet dhe java tjetër.', key: 'week|2026-12-07|', data: { date: '2026-12-07' }, at: new Date('2026-12-13T20:00:00') }),
    ])
    expect(kinds(items, 'week')[0].actions).toBeUndefined()
    // E diela është pushim me shtatë vakte: kufiri mbetet katër vakte, njoftimi i javës vjen veç tyre.
    expect(items.filter((item) => (item.kind === 'meal' || item.kind === 'supplements') && item.at.getDate() === 13)).toHaveLength(4)
    const quiet = planReminders(base({ from: MONDAY, days: 7, smart: smart({ quiet: { from: '19:30', to: '21:00' } }) }), sq)
    expect(kinds(quiet, 'week').map((item) => item.at)).toEqual([new Date('2026-12-13T21:00:00')])
    expect(kinds(planReminders(base({ from: MONDAY, days: 7, toggles: { meals: true, supplements: true, training: true, measurements: true, week: false } }), sq), 'week')).toEqual([])
    // Pas 20:00 të së dielës nuk vjen më; java tjetër është jashtë 7 ditëve.
    expect(kinds(planReminders(base({ from: new Date('2026-12-13T20:30:00'), days: 7 }), sq), 'week')).toEqual([])
    expect(kinds(planReminders(base({ from: MONDAY, days: 7 }), en), 'week')[0]).toMatchObject({ title: 'Your week is ready', body: 'Your goals, records and next week.' })
    expect(reminderRoute('week|2026-12-07|')).toBe('/progresi/java/2026-12-07')
    expect(reminderRoute('month|2026-11|')).toBe('/progresi/muaji/2026-11')
    expect(reminderRoute('checkin|2026-12-07|')).toBe('/?fleta=gjendja')
    expect(reminderRoute('meal|2026-12-07|lunch', '2026-12-07')).toBe('/ushqimi?vakti=lunch')
    expect(reminderRoute(null)).toBeNull()
  })

  it('vakti i regjistruar nuk vjen, suplementet e tij vijnë më vete; kur janë marrë edhe ato, vjen i radhës', () => {
    const logged = { meals: ['2026-12-07|lunch'], supplements: [], water: {} }
    expect(food(planReminders(base({ from: MONDAY, smart: smart({ logged }) }), sq))).toEqual([
      '13:00 Suplementet · Dreka',
      '17:45 Para stërvitjes',
      '19:15 Pas stërvitjes',
      '22:30 Para gjumit',
    ])
    const lunchSupplements = SUPPLEMENTS.flatMap((supplement, index) => (supplement.timing.includes('lunch') ? [`2026-12-07|lunch|s${index}`] : []))
    const both = { ...logged, supplements: lunchSupplements }
    expect(food(planReminders(base({ from: MONDAY, smart: smart({ logged: both }) }), sq))).toEqual([
      '17:45 Para stërvitjes',
      '19:15 Pas stërvitjes',
      '20:15 Darka',
      '22:30 Para gjumit',
    ])
  })

  it('butonat, çelësi dhe teksti pas veprimit; trupi nga Plani im', () => {
    const plan = { rest: { lunch: { items: [{ name: 'Gjoks pule', sourceId: null }, { name: 'Bukë integrale', sourceId: 'jim:wheat_bread' }], kcal: 404, proteinG: 25.4 } } }
    const lunch = planReminders(base({ smart: smart({ plan }) }), sq).find((item) => item.title === 'Dreka')!
    expect(lunch).toMatchObject({
      kind: 'meal',
      body: 'Gjoks pule, bukë integrale · me multivitaminë',
      key: 'meal|2026-12-09|lunch',
      actions: [
        { id: 'ate', title: 'Hëngra si në plan' },
        { id: 'snooze', title: 'Shty 30 min' },
      ],
      data: { date: '2026-12-09', meal: 'lunch' },
      done: { ate: { title: 'Dreka u regjistrua', body: '404 kcal · 25 g proteina, si në plan' } },
    })
    expect(lunch.data?.supplementIds).toHaveLength(1)
    const en_ = planReminders(base({ smart: smart({ plan }) }), en).find((item) => item.title === 'Lunch')!
    expect(en_.actions?.map((action) => action.title)).toEqual(['Ate as planned', 'Snooze 30 min'])
  })

  it('uji: një rikujtues kur je prapa ritmit të ditës', () => {
    const drunk = (ml: number, time = '09:00') => ({ '2026-12-09': [{ ml, at: new Date(`2026-12-09T${time}:00`).getTime() }] })
    const at = (waterMl: number) =>
      kinds(planReminders(base({ from: new Date('2026-12-09T13:10:00'), smart: smart({ waterTargets: { '2026-12-09': 3000 }, logged: { meals: [], supplements: [], water: drunk(waterMl) } }) }), sq), 'water')
    // Të dy kontrollet (V247): telefoni tregon vetëm njërin (`check.water.once`).
    expect(at(500).map((item) => `${hhmm(item.at)} ${item.title}: ${item.body}`)).toEqual(['15:00', '19:00'].map((time) => `${time} Uji: 0,5 nga 3,0 L: Për këtë orë je pak prapa. Një gotë tani?`))
    expect(at(500)[0]).toMatchObject({ actions: [{ id: 'drank', title: 'Piva një gotë' }], data: { date: '2026-12-09', ml: 250 }, done: { drank: { title: 'U shtua një gotë', body: '0,75 nga 3,0 L' } } })
    expect(at(1500).map((item) => hhmm(item.at))).toEqual(['19:00'])
    expect(at(2500)).toEqual([])
  })

  it('uji: një herë në ditë; pas pikës së parë ku ishe prapa, as e dyta nuk vjen', () => {
    const drunk = (entries: [number, string][]) => ({ '2026-12-09': entries.map(([ml, time]) => ({ ml, at: new Date(`2026-12-09T${time}:00`).getTime() })) })
    const at16 = (entries: [number, string][]) =>
      kinds(planReminders(base({ from: new Date('2026-12-09T16:00:00'), smart: smart({ waterTargets: { '2026-12-09': 3000 }, logged: { meals: [], supplements: [], water: drunk(entries) } }) }), sq), 'water')
    // Te 15:00 ishe prapa (0,5 L): rikujtuesi i ditës erdhi atëherë, 19:00 nuk vjen.
    expect(at16([[500, '09:00']])).toEqual([])
    expect(at16([[500, '09:00'], [500, '15:30']])).toEqual([])
    // Te 15:00 ishe në ritëm; te 19:00 je prapa: ky është i vetmi i ditës.
    expect(at16([[1400, '14:00']]).map((item) => hhmm(item.at))).toEqual(['19:00'])
  })

  it('orët e qeta: rikujtuesi bie në fund të intervalit; i heshturi nuk vjen', () => {
    const lunch = planReminders(base({ smart: smart({ quiet: { from: '12:30', to: '14:00' } }) }), sq).find((item) => item.title === 'Dreka')!
    expect(hhmm(lunch.at)).toBe('14:00')
    const muted = planReminders(base({ smart: smart({ muted: { meal: true } }) }), sq)
    expect(kinds(muted, 'meal')).toEqual([])
    expect(kinds(muted, 'supplements').length).toBeGreaterThan(0)
    expect(planReminders(base({ smart: smart({ muted: { meal: true, supplements: true } }) }), sq).filter((item) => item.kind !== 'measurement')).toEqual([])
  })

  it('dita e humbur: "Po, sot" dhe "Jo, të enjten" te njoftimi', () => {
    const items = planReminders(base({ startedOn: '2026-12-01', sessionDates: ['2026-12-07'], nextWorkout: { blockName: 'Faza 1', blockWeeks: 4, week: 2, run: 1, dayNumber: 3, dayName: 'Shpinë, biceps, bark', template: 'shortcut_to_size' }, smart: smart() }), sq)
    expect(kinds(items, 'missed')[0]).toMatchObject({
      title: 'Dje nuk u stërvite',
      body: 'Stërvitja 3, shpinë, biceps, bark, sot në 18:00?',
      actions: [
        { id: 'yes', title: 'Po, sot' },
        { id: 'no', title: 'Jo, të enjten' },
      ],
      data: { date: '2026-12-09' },
      done: { yes: { title: 'Sot është ditë stërvitjeje' }, no: { title: 'Sot mbetet ditë pushimi', body: 'Stërvitja e radhës: e enjte.' } },
    })
  })

  it('njoftimet e regjistruara ndërkohë hiqen nga paneli, ato që vijnë jo', () => {
    const logged = { meals: ['2026-12-09|lunch'], supplements: ['2026-12-09|bedtime|s9'], water: { '2026-12-09': [{ ml: 1500, at: new Date('2026-12-09T11:00:00').getTime() }], '2026-12-10': [] } }
    const input = smart({ logged, waterTargets: { '2026-12-09': 3000 } })
    const reminders = planReminders(base({ from: new Date('2026-12-09T13:10:00'), smart: input }), sq)
    // Çelësi i "Mbyll ditën" (V82) hiqet bashkë me të, sepse plani i ri nuk e ka.
    const stale = staleKeys(input, reminders, new Date('2026-12-09T14:00:00'))
    expect(stale.filter((key) => !key.startsWith('comeback|')).sort()).toEqual(['close|2026-12-09|', 'meal|2026-12-09|lunch', 'supplements|2026-12-09|bedtime'].sort())
    // Kujtesa e kthimit që ka dalë (sot ose më herët) hiqet nga paneli sapo hapet app-i; ato që vijnë mbeten.
    expect(stale).toContain('comeback|2026-12-09|')
    expect(stale).toContain('comeback|2026-11-20|')
    expect(stale.some((key) => key > 'comeback|2026-12-09|' && key.startsWith('comeback|'))).toBe(false)
  })
})

describe('vala 3: koha përpara, uji, mbyllja e ditës (V79–V82)', () => {
  const smart = (overrides: Partial<NonNullable<ReminderInput['smart']>> = {}): NonNullable<ReminderInput['smart']> => ({ maxDaily: 5, logged: { meals: [], supplements: [], water: {} }, quiet: null, muted: {}, waterTargets: {}, plan: {}, ...overrides })
  // E mërkurë 09.12.2026, ditë pushimi: dreka në 13:00, gjumi 23:00.
  const day = (overrides: Partial<NonNullable<ReminderInput['smart']>>, input: Partial<ReminderInput> = {}) => planReminders(base({ ...input, smart: smart(overrides) }), sq)
  const line = (item: ReturnType<typeof planReminders>[number]) => `${hhmm(item.at)} ${item.title}`

  it('V79: njoftimi i vaktit vjen 30 minuta më parë dhe titulli mban orën e vaktit', () => {
    const items = day({ lead: 30 })
    expect(items.filter((item) => item.kind === 'meal').map(line)).toContain('12:30 Dreka në 13:00')
    expect(day({}).filter((item) => item.kind === 'meal').map(line)).toContain('13:00 Dreka')
  })

  it('V80: stërvitja ka një njoftim të dytë para orës, edhe kur ora është vetëm për sot; pa të kur dita ka seancë', () => {
    const monday = { from: new Date('2026-12-07T06:00:00') }
    expect(day({ lead: 30 }, monday).filter((item) => item.kind === 'training').map(line).slice(1)).toEqual(['17:30 Stërvitja pas 30 min'])
    const plan = { removed: [], times: {}, from: null, previous: null, training: { date: '2026-12-07', time: '20:30' } }
    expect(day({ lead: 15 }, { ...monday, mealPlan: plan }).filter((item) => item.kind === 'training').map(line)).toContain('20:15 Stërvitja pas 15 min')
    expect(day({ lead: 30 }, { ...monday, sessionDates: ['2026-12-07'], startedOn: '2026-12-01' }).filter((item) => item.kind === 'training')).toHaveLength(1)
    expect(day({}, monday).filter((item) => item.kind === 'training')).toHaveLength(1)
  })

  it('V81: "me çdo vakt" e shton ujin te njoftimi i vaktit, pa zile më vete, derisa mbyllet objektivi', () => {
    const waterTargets = { '2026-12-09': 2800 }
    const meals = day({ water: 'meals', waterTargets })
    expect(meals.filter((item) => item.kind === 'water')).toHaveLength(0)
    expect(meals.filter((item) => item.kind === 'meal').every((item) => item.body.endsWith(' · dhe një gotë ujë'))).toBe(true)
    const full = day({ water: 'meals', waterTargets, logged: { meals: [], supplements: [], water: { '2026-12-09': [{ ml: 2800, at: Date.parse('2026-12-09T05:00:00') }] } } })
    expect(full.filter((item) => item.kind === 'meal').some((item) => item.body.includes('gotë ujë'))).toBe(false)
  })

  it('V81: "çdo 2 orë" nga zgjimi deri një orë para gjumit; hesht kur objektivi mbyllet', () => {
    const waterTargets = { '2026-12-09': 2800 }
    const water = day({ water: 'hours', waterTargets }).filter((item) => item.kind === 'water')
    expect(water.map((item) => hhmm(item.at))).toEqual(['09:00', '11:00', '13:00', '15:00', '17:00', '19:00', '21:00'])
    expect(water.every((item) => item.key === 'water|2026-12-09|' && item.actions?.[0].id === 'drank')).toBe(true)
    const full = day({ water: 'hours', waterTargets, logged: { meals: [], supplements: [], water: { '2026-12-09': [{ ml: 2800, at: Date.parse('2026-12-09T05:00:00') }] } } })
    expect(full.filter((item) => item.kind === 'water')).toHaveLength(0)
  })

  it('V82: "Mbyll ditën" 90 minuta para gjumit kur ka vakte pa shënuar; prekja hap ekranin e asaj dite', () => {
    const close = day({ closeDay: { only: false } }).filter((item) => item.kind === 'close')
    expect(close.map((item) => `${line(item)}: ${item.body}`)).toEqual(['21:30 Mbyll ditën: 6 vakte pa shënuar. Mbylli me nga një prekje.'])
    expect(reminderRoute(close[0].key ?? null)).toBe('/ushqimi/mbyll?data=2026-12-09')
    // Të gjitha të shënuara ose të kapërcyera: pa njoftim.
    const all = ['breakfast_1', 'breakfast_2', 'snack_am', 'lunch', 'snack_pm', 'dinner', 'bedtime'].map((meal) => `2026-12-09|${meal}`)
    expect(day({ closeDay: { only: false }, logged: { meals: all, supplements: [], water: {} } }).filter((item) => item.kind === 'close')).toHaveLength(0)
    // V96b: vakti para gjumit (pas orës së njoftimit) nuk numërohet; kur mbetet vetëm ai, teksti pa numër.
    const noBedtime = all.filter((key) => !key.endsWith('|bedtime'))
    const rest = day({ closeDay: { only: false }, logged: { meals: noBedtime, supplements: [], water: {} } }).filter((item) => item.kind === 'close')
    expect(rest.map((item) => item.body)).toEqual(['Shëno çfarë ngrëve sot dhe mbylle ditën me një prekje.'])
    expect(rest[0].body).not.toContain('pa shënuar')
    // "Në mbrëmje" (V69): vaktet e ditës heshtin, mbetet vetëm mbyllja.
    const evening = day({ closeDay: { only: true } })
    expect(evening.filter((item) => item.kind === 'meal')).toHaveLength(0)
    expect(evening.filter((item) => item.kind === 'close')).toHaveLength(1)
  })
})

describe('"Mbyll ditën" me "Krejt si në plan" (V172c, V176c)', () => {
  const smart = (over: Partial<NonNullable<ReminderInput['smart']>> = {}): NonNullable<ReminderInput['smart']> => ({
    maxDaily: 5,
    logged: { meals: [], supplements: [], water: {} },
    quiet: null,
    muted: {},
    closeDay: { only: false },
    waterTargets: {},
    plan: {},
    ...over,
  })
  const close = (input: ReminderInput, texts = sq) => planReminders(input, texts).find((item) => item.kind === 'close')

  it('butoni merr vaktet e hapura që u ka ardhur ora dhe kanë ushqime; edhe në anglisht', () => {
    const item = close(base({ smart: smart({ logged: { meals: ['2026-12-09|lunch'], supplements: [], water: {} } }) }))!
    expect(item.actions).toEqual([{ id: 'plan', title: 'Krejt si në plan' }])
    // "Para gjumit" (22:30) s'ka ardhur ende në 21:30, dreka është shënuar.
    expect(item.data).toEqual({ date: '2026-12-09', meals: ['breakfast_1', 'breakfast_2', 'snack_am', 'snack_pm', 'dinner'] })
    expect(item.done?.plan?.title).toBe('5 vakte u regjistruan')
    expect(close(base({ smart: smart() }), en)!.actions).toEqual([{ id: 'plan', title: 'All as planned' }])
  })

  it('pa vakte me ushqime në plan nuk ka buton', () => {
    const empty = { items: [], kcal: 0, proteinG: 0 }
    const plan = { rest: Object.fromEntries(['breakfast_1', 'breakfast_2', 'snack_am', 'lunch', 'snack_pm', 'dinner', 'bedtime'].map((meal) => [meal, empty])) }
    const item = close(base({ smart: smart({ plan }) }))!
    expect(item.actions).toBeUndefined()
    expect(item.data).toEqual({ date: '2026-12-09' })
  })

  it('heshtja e rikujtuesve të vakteve nuk e prek; çelësi i vakteve po', () => {
    expect(close(base({ smart: smart({ muted: { meal: true } }) }))).toBeDefined()
    expect(close(base({ smart: smart(), toggles: { ...base().toggles, meals: false } }))).toBeUndefined()
  })
})

describe('kujtesat e kthimit (V176b)', () => {
  const input = (over: Partial<ReminderInput> = {}) =>
    base({ comeback: true, nextWorkout: { blockName: 'Faza 1', blockWeeks: 4, week: 2, run: 1, dayNumber: 3, dayName: 'Shpinë, biceps, bark', template: 'shortcut_to_size' }, trainingTimes: { 4: '19:30' }, ...over })
  const comebacks = (value: ReminderInput, texts = sq) => planReminders(value, texts).filter((item) => item.kind === 'comeback')
  const day = (date: Date) => `${date.getMonth() + 1}-${date.getDate()} ${hhmm(date)}`

  it('ditët 8, 15 dhe 29 nga hapja, në orën e stërvitjes, me stërvitjen e radhës', () => {
    const items = comebacks(input())
    // 17, 24 dhjetor dhe 7 janar janë të enjte: ora e asaj dite (19:30).
    expect(items.map((item) => [item.id, day(item.at), item.key])).toEqual([
      [5160, '12-17 19:30', 'comeback|2026-12-17|'],
      [5161, '12-24 19:30', 'comeback|2026-12-24|'],
      [5162, '1-7 19:30', 'comeback|2027-01-07|'],
    ])
    expect(items[0].title).toBe('Shpinë, biceps, bark të pret')
    expect(items[1].body).toBe('E radhës: Shpinë, biceps, bark. Një stërvitje e shkurtër mjafton për t’u kthyer.')
    expect(comebacks(input(), en)[2].body).toBe('When you want to restart, begin with Back, biceps, abs. This is the last reminder.')
  })

  it('orët e qeta i shtyjnë; plani i ri i zhvendos përpara', () => {
    const smart = { maxDaily: 5, logged: { meals: [], supplements: [], water: {} }, quiet: { from: '19:00', to: '20:00' }, muted: {}, waterTargets: {}, plan: {} }
    expect(comebacks(input({ smart })).map((item) => hhmm(item.at))).toEqual(['20:00', '20:00', '20:00'])
    const later = comebacks(input({ from: new Date('2026-12-12T06:00:00'), trainingTimes: {} }))
    expect(later.map((item) => day(item.at))).toEqual(['12-20 18:00', '12-27 18:00', '1-10 18:00'])
  })

  it('pa çelësin e stërvitjes, pa stërvitje të radhës ose pa kërkesë nuk vijnë', () => {
    expect(comebacks(input({ toggles: { ...base().toggles, training: false } }))).toEqual([])
    expect(comebacks(input({ nextWorkout: null }))).toEqual([])
    expect(comebacks(input({ comeback: false }))).toEqual([])
  })
})

describe('rruga e çdo njoftimi (V176a)', () => {
  it.each([
    ['meal|2026-12-09|lunch', '/ushqimi?vakti=lunch'],
    ['supplements|2026-12-09|bedtime', '/ushqimi?vakti=bedtime'],
    ['meal|2026-12-08|dinner', '/ushqimi?data=2026-12-08&vakti=dinner'],
    ['water|2026-12-09|', '/ushqimi'],
    ['water|2026-12-08|', '/ushqimi?data=2026-12-08'],
    ['measurement|2026-12-09|', '/progresi/matja'],
    ['close|2026-12-08|', '/ushqimi/mbyll?data=2026-12-08'],
    ['week|2026-12-07|', '/progresi/java/2026-12-07'],
    ['month|2026-11|', '/progresi/muaji/2026-11'],
    ['checkin|2026-12-09|', '/?fleta=gjendja'],
    ['missed|2026-12-09|', null],
    ['comeback|2026-12-17|', null],
    ['training|5003', null],
    ['measurement|5000', null],
    ['', null],
  ])('%s → %s', (key, route) => expect(reminderRoute(key, '2026-12-09')).toBe(route))
})

describe('orët e suplementeve jashtë vakteve (V198)', () => {
  const removed = { removed: ['breakfast_2', 'snack_am', 'pre_workout', 'post_workout', 'bedtime'] as MealKey[], times: {}, from: null, previous: null }
  const whey = (timing: MealKey[]) => [{ ...SUPPLEMENTS[0], name: 'Whey Gold', id: 'w', enabled: true, custom: true, timing }]
  const only = { meals: false, supplements: true, training: false, measurements: false, week: false, month: false }
  const monday = (overrides: Partial<ReminderInput>) => base({ from: new Date('2026-12-07T06:00:00'), mealPlan: removed, toggles: only, ...overrides })

  it('njoftim në orën e kohës së hequr; prekja hap Ushqimin e asaj dite', () => {
    const input = monday({ supplements: whey(['post_workout']) })
    expect(lines(input)).toEqual(['19:15 Suplementet · Pas stërvitjes: Whey Gold'])
    const smart = { maxDaily: 5, logged: { meals: [], supplements: [], water: {} }, quiet: null, muted: {}, waterTargets: {}, plan: {} }
    const [item] = planReminders({ ...input, smart }, sq)
    expect(item.data).toEqual({ date: '2026-12-07', meal: 'post_workout', supplementIds: ['w'] })
    expect(item.actions?.map((action) => action.id)).toEqual(['took', 'snooze'])
    expect(reminderRoute(item.key!, '2026-12-07')).toBe('/ushqimi?vakti=post_workout')
    expect(planReminders({ ...input, smart: { ...smart, logged: { ...smart.logged, supplements: ['2026-12-07|post_workout|w'] } } }, sq)).toEqual([])
    expect(planReminders({ ...input, smart: { ...smart, muted: { supplements: true as const } } }, sq)).toEqual([])
    expect(planReminders({ ...input, smart: { ...smart, maxDaily: 0 } }, sq)).toEqual([])
  })

  it('pa ushqim dhe pa "Mbyll ditën" të re; me vaktet ndezur njoftimet e vakteve mbeten', () => {
    const items = lines(monday({ supplements: whey(['post_workout']), toggles: { ...only, meals: true } }))
    expect(items.filter((item) => item.startsWith('19:15'))).toEqual(['19:15 Suplementet · Pas stërvitjes: Whey Gold'])
  })

  it('ditë pushimi dhe suplement i listës me një kohë te plani: asgjë shtesë', () => {
    expect(lines(monday({ from: new Date('2026-12-09T06:00:00'), supplements: whey(['post_workout']) }))).toEqual([])
    const protein = [{ ...SUPPLEMENTS[0], id: 'p', enabled: true }]
    expect(lines(monday({ supplements: protein })).map((line) => line.slice(0, 5))).toEqual(['07:00', '15:30'])
  })

  it('kufiri i ditës: orët vetëm me listën e planit vijnë pas vakteve; ora me suplementin e përdoruesit para tyre', () => {
    const smart = { maxDaily: 5, logged: { meals: [], supplements: [], water: {} }, quiet: null, muted: {}, waterTargets: {}, plan: {} }
    const list = SUPPLEMENTS.map((supplement) => ({ ...supplement, id: supplement.key, enabled: true }))
    const toggles = { ...only, meals: true }
    const without = planReminders(monday({ supplements: [], toggles, smart }), sq).map((item) => item.data?.meal)
    expect(without).toHaveLength(4)
    const planned = planReminders(monday({ supplements: list, toggles, smart }), sq).map((item) => item.data?.meal)
    expect(planned).toHaveLength(5)
    expect(planned).toEqual(expect.arrayContaining(without))
    const own = planReminders(monday({ supplements: [...list, ...whey(['bedtime', 'post_workout'])], toggles, smart }), sq).map((item) => item.data?.meal)
    expect(own).toEqual(expect.arrayContaining(['post_workout', 'bedtime']))
  })

  it('pas mesnate: ora bie të nesërmen kalendarike; prapashtesa "Sa më parë" vlen njësoj', () => {
    const smart = { maxDaily: 5, lead: 15, logged: { meals: [], supplements: [], water: {} }, quiet: null, muted: {}, waterTargets: {}, plan: {} }
    const [item] = planReminders(monday({ trainingTime: '23:30', supplements: whey(['post_workout']), smart }), sq)
    expect([item.at.getDate(), hhmm(item.at)]).toEqual([8, '00:30'])
  })
})

describe('rikujtuesit që thonë atë që bëjnë (V209)', () => {
  const smart = (overrides: Partial<NonNullable<ReminderInput['smart']>> = {}): NonNullable<ReminderInput['smart']> => ({ maxDaily: 5, logged: { meals: [], supplements: [], water: {} }, quiet: null, muted: {}, waterTargets: {}, plan: {}, ...overrides })
  const rows = (items: ReturnType<typeof planReminders>, kind: string) => items.filter((item) => item.kind === kind).map((item) => `${hhmm(item.at)} ${item.title}`)

  it('asnjë njoftim vakti nuk bie para zgjimit, me 30 min dhe me 1 orë; titulli mban orën e vaktit', () => {
    for (const lead of [30, 60]) {
      const items = planReminders(base({ smart: smart({ lead }) }), sq).filter((item) => item.kind === 'meal' || item.kind === 'supplements')
      expect(items.every((item) => hhmm(item.at) >= '07:00')).toBe(true)
      expect(`${hhmm(items[0].at)} ${items[0].title}`).toBe('07:00 Mëngjesi 1 në 07:00')
    }
  })

  it('një vakt që vetë bie para zgjimit njoftohet në orën e tij: parakoha s\'e çon më herët (V209)', () => {
    const meals = (overrides: Partial<ReminderInput>) => rows(planReminders(base({ from: new Date('2026-12-07T05:00:00'), smart: smart({ lead: 30, maxDaily: 20 }), ...overrides }), sq), 'meal')
    // Para stërvitjes, me stërvitje 07:10.
    expect(meals({ trainingTime: '07:10' })).toContain('06:55 Para stërvitjes në 06:55')
    // Mëngjesi i lëvizur me dorë para zgjimit.
    expect(meals({ mealPlan: { removed: [], times: { breakfast_1: '06:30' }, from: null, previous: null } })).toContain('06:30 Mëngjesi 1 në 06:30')
  })

  it('stërvitja herët: njoftimi i dytë vjen në zgjim me minutat që mbeten, dhe hiqet kur stërvitja s\'i le asnjë', () => {
    const monday = (trainingTime: string) => planReminders(base({ from: new Date('2026-12-07T05:00:00'), trainingTime, smart: smart({ lead: 30 }) }), sq)
    expect(rows(monday('07:15'), 'training')).toContain('07:00 Stërvitja pas 15 min')
    expect(rows(monday('06:30'), 'training').filter((line) => line.includes('pas'))).toEqual([])
  })

  it('"në mbrëmje": uji me çdo vakt vjen si "kur jam prapa"; pa "në mbrëmje" mbetet brenda vakteve', () => {
    const waterTargets = { '2026-12-09': 2800 }
    const evening = planReminders(base({ smart: smart({ water: 'meals', waterTargets, closeDay: { only: true } }) }), sq)
    expect(evening.filter((item) => item.kind === 'meal')).toEqual([])
    expect(rows(evening, 'water')).toEqual(['15:00 Uji: 0,0 nga 2,8 L', '19:00 Uji: 0,0 nga 2,8 L'])
    expect(rows(planReminders(base({ smart: smart({ water: 'meals', waterTargets, closeDay: { only: false } }) }), sq), 'water')).toEqual([])
  })

  it('"çdo 2 orë": asnjë total i vjetër, as te njoftimi, as pas "Piva një gotë"; edhe në anglisht', () => {
    const input = base({ smart: smart({ water: 'hours', waterTargets: { '2026-12-09': 2800 } }) })
    const water = planReminders(input, sq).filter((item) => item.kind === 'water')
    expect(water[0]).toMatchObject({ title: 'Koha për ujë', body: 'Një gotë tani?', done: { drank: { title: 'U shtua një gotë', body: 'Objektivi i ditës: 2,8 L' } } })
    expect(new Set(water.map((item) => item.title)).size).toBe(1)
    expect(planReminders(input, en).find((item) => item.kind === 'water')).toMatchObject({ title: 'Time for water', done: { drank: { body: 'Today’s target: 2.8 L' } } })
  })
})

describe('çfarë shikon telefoni kur përgjigjet s’kanë hyrë ende në app (V247)', () => {
  const noLog = { meals: [], supplements: [], water: {} }
  const smart = (overrides: Partial<NonNullable<ReminderInput['smart']>> = {}): NonNullable<ReminderInput['smart']> => ({
    maxDaily: 5,
    logged: noLog,
    quiet: null,
    muted: {},
    waterTargets: { '2026-12-09': 3000 },
    plan: {},
    ...overrides,
  })
  const range = { from: new Date('2026-12-09T03:00:00').getTime(), until: new Date('2026-12-10T03:00:00').getTime() }
  const water = (input: ReminderInput) => planReminders(input, sq).filter((item) => item.kind === 'water')

  it('uji kur je prapa: sa ml mjaftojnë që të mos dalë, dhe teksti pa numra', () => {
    const [item] = water(base({ smart: smart({ logged: { ...noLog, water: { '2026-12-09': [{ ml: 250, at: range.from + 1 }] } } }) }))
    // Gjysma e ditës: prapa nën 1500 − 250 ml; 250 u pinë, mbeten 1000.
    expect(item.check?.water).toMatchObject({ enoughMl: 1000 })
    expect(item.check?.water!.from).toBeLessThan(item.at.getTime())
    expect(item.check?.water!.until).toBeGreaterThan(item.at.getTime())
    expect(item.check?.alt).toMatchObject({ title: 'Koha për ujë', done: { drank: { body: 'Objektivi i ditës: 3,0 L' } } })
    expect(`${item.check?.alt?.title} ${item.check?.alt?.body}`).not.toMatch(/\d/)
    const english = planReminders(base({ smart: smart() }), en).find((entry) => entry.kind === 'water')!
    expect(english.check?.alt?.title).toBe('Time for water')
  })

  it('uji çdo 2 orë: mjafton mbyllja e objektivit; teksti s’ka numra, ndaj pa tekst të dytë', () => {
    const items = water(base({ smart: smart({ water: 'hours' }) }))
    expect(items.length).toBeGreaterThan(1)
    expect(items[0].check?.water?.enoughMl).toBe(3000)
    expect(items[0].check?.alt).toBeUndefined()
  })

  it('"Mbyll ditën": vaktet e numëruara dhe teksti i dytë pa numra, edhe në anglisht', () => {
    const plan = { training: {}, rest: { lunch: { items: [{ name: 'Ton', sourceId: null }], kcal: 500, proteinG: 40 } } }
    const input = base({ smart: smart({ plan, closeDay: { only: false } }) })
    const item = planReminders(input, sq).find((entry) => entry.kind === 'close')!
    expect(item.check?.meals).toContain('lunch')
    expect(item.body).toContain(String(item.check!.meals!.length))
    expect(item.check?.alt).toMatchObject({ title: 'Mbyll ditën', body: 'Ke ende vakte pa shënuar. Mbylle ditën tani.', done: { plan: { title: 'Vaktet u regjistruan' } } })
    const english = planReminders(input, en).find((entry) => entry.kind === 'close')!
    expect(english.check?.alt?.body).toBe('Some meals are still not logged. Close the day now.')
  })
})

describe('pas rishikimit të V247: çfarë i duhet telefonit kur app-i nuk hapet', () => {
  const noLog = { meals: [], supplements: [], water: {} }
  const smart = (overrides: Partial<NonNullable<ReminderInput['smart']>> = {}): NonNullable<ReminderInput['smart']> => ({
    maxDaily: 5,
    logged: noLog,
    quiet: null,
    muted: {},
    waterTargets: { '2026-12-09': 3000 },
    plan: {},
    ...overrides,
  })

  it('uji "kur jam prapa": planifikohen të dy kontrollet, secili me pragun e vet, dhe telefoni tregon vetëm një', () => {
    const items = planReminders(base({ smart: smart() }), sq).filter((item) => item.kind === 'water')
    expect(items.map((item) => hhmm(item.at))).toEqual(['15:00', '19:00'])
    // Gjysma e ditës nën 1500 − 250; tri të katërtat nën 2250 − 250.
    expect(items.map((item) => item.check?.water?.enoughMl)).toEqual([1250, 2000])
    expect(items.every((item) => item.check?.water?.once && item.key === 'water|2026-12-09|')).toBe(true)
    // "Çdo 2 orë" vjen disa herë: aty s'ka "vetëm një".
    const hours = planReminders(base({ smart: smart({ water: 'hours' }) }), sq).filter((item) => item.kind === 'water')
    expect(hours.some((item) => item.check?.water?.once)).toBe(false)
  })

  it('"Mbyll ditën": vakti që s’ka ardhur ende jepet veç, me tekstin pa numër, që telefoni të mos heshtë', () => {
    const item = planReminders(base({ smart: smart({ closeDay: { only: false } }) }), sq).find((entry) => entry.kind === 'close')!
    expect(item.check?.meals).not.toContain('bedtime')
    expect(item.check?.later).toEqual({ meals: ['bedtime'], title: 'Mbyll ditën', body: 'Shëno çfarë ngrëve sot dhe mbylle ditën me një prekje.' })
    const english = planReminders(base({ smart: smart({ closeDay: { only: false } }) }), en).find((entry) => entry.kind === 'close')!
    expect(english.check?.later?.body).not.toContain('Shëno')
    // Pa vakt më vonë (i shënuar tashmë), kur s'mbetet asgjë njoftimi hesht.
    const logged = planReminders(base({ smart: smart({ closeDay: { only: false }, logged: { ...noLog, meals: ['2026-12-09|bedtime'] } }) }), sq)
    expect(logged.find((entry) => entry.kind === 'close')!.check?.later).toBeUndefined()
  })
})

// V258c: pauza me datë kthimi e njofton ditën e kthimit, edhe përtej 7 ditëve të planit. 9 dhjetor është e mërkurë;
// stërvitje e hënë, e martë, e enjte, e premte.
describe('dita e kthimit nga pauza (V258c)', () => {
  const pause = (from: string, to: string | null, endedBy: string | null = null) => ({ from, to, endedBy, reason: 'travel' as const, at: null })
  const next = { ...base().nextWorkout!, dayName: 'Gjoks, triceps, pulpa' }
  const paused = (to: string | null, overrides: Partial<ReminderInput> = {}) => base({ days: 7, nextWorkout: next, pauses: [pause('2026-12-09', to)], ...overrides })
  const returns = (input: ReminderInput, texts = sq) =>
    planReminders(input, texts)
      .filter((item) => /Programi vazhdon sot|Your programme carries on today/.test(item.title))
      .map((item) => `${item.at.getDate()}.${item.at.getMonth() + 1} ${hhmm(item.at)} ${item.title}: ${item.body}`)

  it('një njoftim në ditën e kthimit, në orën e rikujtuesit të stërvitjes, me id brenda kufirit', () => {
    expect(returns(paused('2026-12-28'))).toEqual(['29.12 07:30 Programi vazhdon sot: gjoks, triceps, pulpa: Stërvitja 18:00'])
    expect(returns(paused('2026-12-28'), en)[0]).toMatch(/^29\.12 07:30 Your programme carries on today: chest, triceps, calves: Workout at 18:00$/)
    const item = planReminders(paused('2026-12-28'), sq).find((entry) => entry.title.startsWith('Programi vazhdon'))!
    expect(item.kind).toBe('training')
    expect(item.id).toBeGreaterThanOrEqual(5000)
    expect(item.id).toBeLessThanOrEqual(5199)
    const ids = planReminders(paused('2026-12-28'), sq).map((entry) => entry.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  it('brenda 7 ditëve zë vendin e "Sot ke stërvitje", jo krahas tij', () => {
    const items = planReminders(paused('2026-12-13'), sq).filter((item) => item.kind === 'training' && item.at.getDate() === 14)
    expect(items.map((item) => `${hhmm(item.at)} ${item.title}`)).toEqual(['07:30 Programi vazhdon sot: gjoks, triceps, pulpa'])
    // Ditën e nesërme njoftimi është i zakonshmi, pa emrin e përsëritur.
    expect(lines(paused('2026-12-13'))).toContain('07:30 Sot ke stërvitje: Stërvitja 18:00')
  })

  it('kur dita e kthimit është pushim, nuk del: as atë ditë, as ditën e parë të stërvitjes pas saj', () => {
    // Kthimi të shtunën 26 dhjetor; e hëna 28 ka vetëm "Sot ke stërvitje" të zakonshëm.
    expect(returns(paused('2026-12-25'))).toEqual([])
    expect(returns(paused('2026-12-25', { from: new Date('2026-12-27T06:00:00') }))).toEqual([])
    expect(returns(paused('2026-12-28', { trainingDays: [] }))).toEqual([])
  })

  it('pa datë, me rikujtuesin e stërvitjes të fikur, pa stërvitje të radhës ose me pauzë të mbyllur nga stërvitja: asgjë', () => {
    expect(returns(paused(null))).toEqual([])
    expect(returns(paused('2026-12-28', { toggles: { ...base().toggles, training: false } }))).toEqual([])
    expect(returns(paused('2026-12-28', { nextWorkout: null }))).toEqual([])
    expect(returns(base({ days: 7, nextWorkout: next, pauses: [pause('2026-12-01', '2026-12-07', '2026-12-08')] }))).toEqual([])
    // Një pauzë pa datë që nis brenda asaj me datë e mban programin të ndalur.
    expect(returns(paused('2026-12-28', { pauses: [pause('2026-12-09', '2026-12-28'), pause('2026-12-20', null)] }))).toEqual([])
  })

  it('pauza e ndryshuar e lëviz; "Kthehu tani" e sjell te dita e sotme kur ajo ka stërvitje', () => {
    expect(returns(paused('2027-01-03'))[0]).toMatch(/^4\.1 /)
    // E mbyllur dje, sot e enjte.
    const back = base({ days: 7, nextWorkout: next, from: new Date('2026-12-10T06:00:00'), pauses: [pause('2026-12-01', '2026-12-09')] })
    expect(returns(back)).toEqual(['10.12 07:30 Programi vazhdon sot: gjoks, triceps, pulpa: Stërvitja 18:00'])
    // U stërvit atë ditë: s'ka më çfarë të thuhet. Një stërvitje e lirë nuk hyn te `closedDates`, ndaj programi ende pret.
    expect(returns({ ...back, closedDates: ['2026-12-10'] })).toEqual([])
    expect(returns({ ...back, sessionDates: ['2026-12-10'] })).toHaveLength(1)
    // Dita e kthimit e mërkurë, pushim.
    expect(returns(base({ days: 7, nextWorkout: next, pauses: [pause('2026-12-01', '2026-12-08')] }))).toEqual([])
    // Një kthim i vjetër nuk kujtohet më.
    expect(returns(base({ days: 7, nextWorkout: next, pauses: [pause('2026-11-01', '2026-11-20')] }))).toEqual([])
  })

  it('kthimi i humbur nuk përsëritet një ditë tjetër stërvitjeje', () => {
    // Kthimi të hënën 4 janar, pa stërvitje; app-i hapet të martën në 06:00.
    expect(returns(paused('2027-01-03', { from: new Date('2027-01-05T06:00:00') }))).toEqual([])
  })

  it('ditën e kthimit, pas orës së njoftimit, nuk përsëritet', () => {
    expect(returns(paused('2026-12-28', { from: new Date('2026-12-29T08:00:00') }))).toEqual([])
    expect(returns(paused('2026-12-28', { from: new Date('2026-12-29T06:00:00') }))).toHaveLength(1)
  })

  it('orët e qeta e shtyjnë dhe kujtesa e kthimit të së njëjtës ditë hiqet', () => {
    const quiet = { quiet: { from: '07:00', to: '09:00' }, logged: { meals: [], supplements: [], water: {} }, muted: {}, waterTargets: {}, plan: { training: {}, rest: {} }, maxDaily: 5 }
    expect(returns(paused('2026-12-28', { smart: quiet }))[0]).toMatch(/^29\.12 09:00 /)
    // Kthimi pikërisht 8 ditë pas hapjes: një njoftim atë ditë, jo dy.
    const items = planReminders(paused('2026-12-16', { comeback: true }), sq).filter((item) => item.at.getDate() === 17)
    expect(items.map((item) => item.kind)).toEqual(['training'])
  })
})

describe('V267d: zgjatja e stërvitjes së bërë vlen vetëm për ditën e saj', () => {
  it('nesër darka ndjek stërvitjen që vjen', () => {
    const dinners = (overrides: Partial<ReminderInput>) =>
      planReminders(base({ from: new Date('2026-12-07T06:00:00'), days: 2, ...overrides }), sq)
        .filter((item) => item.title === 'Darka')
        .map((item) => hhmm(item.at))
    const [today, tomorrow] = [dinners({ workoutMinutes: 30 })[0], dinners({ workoutMinutes: 90 })[1]]
    expect(dinners({ workoutMinutes: 90, doneWorkout: { date: '2026-12-07', minutes: 30 } })).toEqual([today, tomorrow])
    expect(dinners({ workoutMinutes: 90 })[0]).not.toBe(today)
  })
})
