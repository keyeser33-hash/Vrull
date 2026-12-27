import { upcomingDates, workoutMinutes } from './week-plan'

// Java e programit në kalendar (bordi "Programi"): sa zgjat një stërvitje dhe kur bie secila nga
// stërvitjet që vijnë, sipas ditëve të stërvitjes. Radha ecën sipas stërvitjeve, jo sipas kalendarit
// (Q3): datat janë vetëm parashikim.

const day = (iso: string) => new Date(`${iso}T09:00:00`)
const isoDay = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

describe('kohëzgjatja e stërvitjes', () => {
  it('Stërvitja 1 e Javës 2: 30 sete, pushimi 90 s dhe 60 s te pulpat, del ~65 min', () => {
    const slots = [
      ...Array.from({ length: 7 }, (_, index) => ({ sets: index === 0 ? 4 : 3, restSeconds: 90 })),
      { sets: 4, restSeconds: 60 },
      { sets: 4, restSeconds: 60 },
    ]
    expect(slots.reduce((total, slot) => total + slot.sets, 0)).toBe(30)
    expect(workoutMinutes(slots)).toBe(65)
  })

  it('Java 0 me më pak sete del më e shkurtër: ~45 min', () => {
    expect(workoutMinutes([{ sets: 3, restSeconds: 90 }, ...Array(6).fill({ sets: 2, restSeconds: 90 }), { sets: 3, restSeconds: 60 }, { sets: 3, restSeconds: 60 }])).toBe(45)
  })

  it('rrumbullakohet te 5 minutat, të paktën 5', () => {
    expect(workoutMinutes([{ sets: 1, restSeconds: 0 }])).toBe(5)
    expect(workoutMinutes([])).toBe(0)
    expect(workoutMinutes([{ sets: 10, restSeconds: 90 }])).toBe(25)
  })

  it('te superset-i pushimi numërohet vetëm pas raundit, jo mes ushtrimeve (V110)', () => {
    const alone = [
      { position: 0, sets: 3, restSeconds: 90 },
      { position: 1, sets: 3, restSeconds: 90 },
    ]
    const superset = alone.map((slot) => ({ ...slot, supersetGroup: 1 }))
    // Vetëm: 6 × (45 + 90) = 810 s ≈ 15 min; superset: 6 × 45 + 3 × 90 = 540 s = 10 min.
    expect(workoutMinutes(alone)).toBe(15)
    expect(workoutMinutes(superset)).toBe(10)
  })

  it('kur një ushtrim i grupit ka më pak sete, raundet e fundit janë pa të', () => {
    const slots = [
      { position: 0, sets: 4, restSeconds: 60, supersetGroup: 2 },
      { position: 1, sets: 2, restSeconds: 60, supersetGroup: 2 },
    ]
    // 6 × 45 + 4 raunde × 60 = 510 s ≈ 10 min.
    expect(workoutMinutes(slots)).toBe(10)
  })

  it('ushtrimet jashtë grupit mbajnë pushimin e tyre', () => {
    const slots = [
      { position: 0, sets: 3, restSeconds: 90 },
      { position: 1, sets: 3, restSeconds: 90, supersetGroup: 1 },
      { position: 2, sets: 3, restSeconds: 90, supersetGroup: 1 },
    ]
    expect(workoutMinutes(slots)).toBe(15)
  })
})

describe('datat e stërvitjeve që vijnë', () => {
  // Të dhënat e mostrës: ditët e stërvitjes e diel, e hënë, e martë, e enjte; sot e diel 8 nëntor.
  const trainingDays = [7, 1, 2, 4]

  it('stërvitja e radhës bie sot kur sot është ditë stërvitjeje, pastaj ditët e stërvitjes me radhë', () => {
    const dates = upcomingDates({ count: 5, trainingDays, today: day('2026-11-08'), trainedToday: false })
    expect(dates.map(isoDay)).toEqual(['2026-11-08', '2026-11-09', '2026-11-10', '2026-11-12', '2026-11-15'])
  })

  it('pas një stërvitjeje sot, e radha shkon te dita tjetër e stërvitjes', () => {
    const dates = upcomingDates({ count: 2, trainingDays, today: day('2026-11-08'), trainedToday: true })
    expect(dates.map(isoDay)).toEqual(['2026-11-09', '2026-11-10'])
  })

  it('në një ditë pushimi, e radha bie në ditën e parë të stërvitjes që vjen', () => {
    const dates = upcomingDates({ count: 2, trainingDays, today: day('2026-11-11'), trainedToday: false })
    expect(dates.map(isoDay)).toEqual(['2026-11-12', '2026-11-15'])
  })

  it('pa ditë stërvitjeje nuk ka data', () => {
    expect(upcomingDates({ count: 3, trainingDays: [], today: day('2026-11-08'), trainedToday: false })).toEqual([])
  })
})

describe('llojet e ditëve të zgjedhura me dorë (V214)', () => {
  // E premte 13 nëntor 2026; ditët e hënë, e martë, e enjte, e premte.
  const dates = (dayTypes: Record<string, string>) =>
    upcomingDates({ count: 3, trainingDays: [1, 2, 4, 5], today: new Date(2026, 10, 13, 10), trainedToday: false, dayTypes }).map((date) => date.getDate())

  it('pushimi e heq datën, stërvitja e shton', () => {
    expect(dates({})).toEqual([13, 16, 17])
    expect(dates({ '2026-11-13': 'rest', '2026-11-14': 'training' })).toEqual([14, 16, 17])
    expect(dates({ '2026-11-16': 'rest' })).toEqual([13, 17, 19])
  })
})

describe('datat gjatë pauzës (V233)', () => {
  const pause = (from: string, to: string | null) => ({ from, to, reason: 'travel' as const, at: null, endedBy: null })
  const dates = (pauses: ReturnType<typeof pause>[], count = 3) =>
    upcomingDates({ count, trainingDays: [1, 2, 4, 5], today: new Date(2026, 11, 28, 10), trainedToday: false, pauses }).map((date) => `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`)

  it('radha nis pas kthimit, edhe kur viti ndërrohet', () => {
    expect(dates([pause('2026-12-28', '2027-01-04')])).toEqual(['2027-1-5', '2027-1-7', '2027-1-8'])
  })

  it('një pauzë pa datë kthimi nuk ka data që vijnë; ato para saj mbeten', () => {
    expect(dates([pause('2026-12-28', null)], 60)).toEqual([])
    expect(dates([pause('2026-12-31', null)], 60)).toEqual(['2026-12-28', '2026-12-29'])
  })

  it('një ditë e zgjedhur me dorë brenda pauzës nuk hyn', () => {
    const list = upcomingDates({ count: 1, trainingDays: [1], today: new Date(2026, 11, 28, 10), trainedToday: false, dayTypes: { '2026-12-29': 'training' }, pauses: [pause('2026-12-28', '2026-12-30')] })
    expect(list.map((date) => date.getDate())).toEqual([4])
  })
})
