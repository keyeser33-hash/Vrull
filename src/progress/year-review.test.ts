import type { HistorySet } from '@/program/loads'
import { describe, expect, it } from 'vitest'
import type { TrainingWeek } from './weekly-goals'
import { hoursOf, isReviewYear, liftedAmount, longestStreak, reviewYear, type YearReviewInput, type YearSession, yearReview } from './year-review'

// Viti yt në Vrull (V157, SPEC §0.3v), pa UI dhe pa bazë. Viti 2026, sot e diela 20 dhjetor 2026 (dita e ushqimit).
// Seancat: 2025-12-15 (para vitit), 2026-01-12, 2026-03-02, 2026-03-04, 2026-10-05, 2026-10-07, 2026-10-09 dhe
// 2027-01-04 (pas vitit, vetëm te prova e vitit të kaluar). Squat 60 → 80 kg, Bench 50 → 52,5 kg.

let counter = 0
const session = (date: string, minutes = 60): YearSession => ({
  id: `s-${date}`,
  date,
  startedAt: `${date}T18:00:00.000Z`,
  endedAt: new Date(Date.parse(`${date}T18:00:00.000Z`) + minutes * 60_000).toISOString(),
})

function set(sessionId: string, exerciseId: string, weightKg: number | null, reps: number | null, options: { warmup?: boolean; at?: string } = {}): HistorySet {
  counter += 1
  const date = sessionId.slice(2)
  return {
    id: `set-${counter}`,
    exerciseId,
    sessionId,
    run: 1,
    blockPosition: 0,
    blockName: 'Faza 1',
    blockWeeks: 3,
    week: 1,
    setNumber: counter,
    weightKg,
    reps,
    rir: 0,
    isWarmup: options.warmup ?? false,
    loggedAt: options.at ?? `${date}T18:${String(10 + (counter % 40)).padStart(2, '0')}:00.000Z`,
  }
}

const week = (monday: string, met: boolean | null, closed = true): TrainingWeek => ({
  monday,
  trainingDates: [],
  target: met === null ? 0 : 3,
  done: met ? 3 : 0,
  pausedDays: 0,
  block: 'P1',
  closed,
  spare: null,
  met,
})

const SESSIONS = ['2025-12-15', '2026-01-12', '2026-03-02', '2026-03-04', '2026-10-05', '2026-10-07', '2026-10-09'].map((date) => session(date))

function sets(): HistorySet[] {
  return [
    // Viti i kaluar: Squat 60 × 10 jep bazën e rekordeve.
    set('s-2025-12-15', 'squat', 60, 10),
    // Janar: Squat 60 × 12 (rekord kundrejt dhjetorit), me një ngrohje 40 × 10 që nuk numërohet.
    set('s-2026-01-12', 'squat', 40, 10, { warmup: true }),
    set('s-2026-01-12', 'squat', 60, 12),
    set('s-2026-01-12', 'bench', 50, 10),
    // Mars: Squat 70 × 10 (rekord), Bench 50 × 10 (jo rekord), plank pa peshë.
    set('s-2026-03-02', 'squat', 70, 10),
    set('s-2026-03-02', 'bench', 50, 10),
    set('s-2026-03-04', 'plank', null, 1),
    // Tetor: Squat 80 × 10 (rekord), Bench 52,5 × 10 (rekord).
    set('s-2026-10-05', 'squat', 80, 10),
    set('s-2026-10-07', 'bench', 52.5, 10),
    set('s-2026-10-09', 'squat', 75, 10),
  ]
}

const NAMES = new Map([
  ['squat', 'Squat'],
  ['bench', 'Bench Press'],
  ['plank', 'Plank'],
])

function input(overrides: Partial<YearReviewInput> = {}): YearReviewInput {
  return { year: 2026, today: '2026-12-20', sessions: SESSIONS, sets: sets(), names: NAMES, weeks: [], ...overrides }
}

describe('reviewYear', () => {
  it('del nga 20 dhjetori deri më 7 janar, me vitin e kaluar në janar', () => {
    expect(reviewYear('2026-12-19')).toBeNull()
    expect(reviewYear('2026-12-20')).toBe(2026)
    expect(reviewYear('2026-12-31')).toBe(2026)
    expect(reviewYear('2027-01-01')).toBe(2026)
    expect(reviewYear('2027-01-07')).toBe(2026)
    expect(reviewYear('2027-01-08')).toBeNull()
    expect(reviewYear('2026-06-15')).toBeNull()
  })

  it('pranon vetëm një vit me katër shifra', () => {
    expect(isReviewYear('2026')).toBe(true)
    expect(isReviewYear('26')).toBe(false)
    expect(isReviewYear('viti')).toBe(false)
    expect(isReviewYear('1999')).toBe(false)
  })
})

describe('yearReview', () => {
  it('numëron vetëm seancat e mbyllura të vitit, me minutat dhe të parën', () => {
    const review = yearReview(input({ sessions: [...SESSIONS.slice(0, 6), session('2026-10-09', 90)] }))!
    expect(review).toMatchObject({ year: 2026, first: '2026-01-01', until: '2026-12-20', current: true, sessions: 6, firstSession: '2026-01-12' })
    expect(review.minutes).toBe(5 * 60 + 90)
  })

  it('një vit i kaluar mbaron më 31 dhjetor', () => {
    const review = yearReview(input({ today: '2027-01-05', sessions: [...SESSIONS, session('2027-01-04')] }))!
    expect(review).toMatchObject({ until: '2026-12-31', current: false, sessions: 6 })
  })

  it('null pa seancë të mbyllur në vit, dhe për një vit që s’ka ardhur', () => {
    expect(yearReview(input({ sessions: [session('2025-12-15')] }))).toBeNull()
    expect(yearReview(input({ year: 2027 }))).toBeNull()
  })

  it('kilogramët e ngritur: pesha × përsëritjet e seteve të punës, pa ngrohjet dhe pa vitin tjetër', () => {
    const review = yearReview(input())!
    // 60×12 + 50×10 + 70×10 + 50×10 + 80×10 + 52,5×10 + 75×10; plank pa peshë jep 0.
    expect(review.volumeKg).toBe(720 + 500 + 700 + 500 + 800 + 525 + 750)
    expect(review.workSets).toBe(8)
  })

  it('rekordet e vitit maten kundrejt gjithë historisë, edhe vitit të kaluar', () => {
    // Squat janar, mars, tetor; Bench tetor. Squat 75 × 10 i 9 tetorit nuk e kalon 80-ën.
    expect(yearReview(input())!.records).toBe(4)
  })

  it('rritja më e madhe: e1RM-ja e parë e vitit kundrejt më të mirës së vitit', () => {
    const review = yearReview(input())!
    // Squat: 60 × 12 = 84 → 80 × 10 = 106,67; Bench: 50 × 10 = 66,67 → 52,5 × 10 = 70.
    expect(review.topGain).toMatchObject({ exerciseId: 'squat', name: 'Squat' })
    expect(review.topGain!.fromKg).toBeCloseTo(84, 2)
    expect(review.topGain!.toKg).toBeCloseTo(106.67, 2)
  })

  it('pa rritje (një seancë për ushtrim, ose më keq), rritja mungon', () => {
    const review = yearReview(input({ sessions: [session('2026-01-12')], sets: [set('s-2026-01-12', 'squat', 60, 12)] }))!
    expect(review.topGain).toBeNull()
  })

  it('muaji me më shumë seanca; në barazim, i pari', () => {
    expect(yearReview(input())!.bestMonth).toEqual({ month: '2026-10', sessions: 3 })
    const tie = yearReview(input({ sessions: SESSIONS.slice(1, 3) }))!
    expect(tie.bestMonth).toEqual({ month: '2026-01', sessions: 1 })
  })

  it('vargu më i gjatë merr vetëm javët e vitit', () => {
    const weeks = [week('2025-12-22', true), week('2025-12-29', true), week('2026-01-05', true), week('2026-01-12', false), week('2026-01-19', true)]
    // Java e 29 dhjetorit ka të enjten 1 janar 2026: hyn te 2026 (si java ISO). Java e 22 dhjetorit jo.
    expect(yearReview(input({ weeks }))!.bestStreak).toBe(2)
  })
})

describe('longestStreak', () => {
  it('java pa ditë stërvitjeje nuk e ndërpret; java e mbyllur pa qëllim po', () => {
    const weeks = [week('2026-03-02', true), week('2026-03-09', null), week('2026-03-16', true), week('2026-03-23', false), week('2026-03-30', true)]
    expect(longestStreak(weeks, 2026)).toBe(2)
  })

  it('java e hapur numërohet kur e ka arritur qëllimin, përndryshe nuk ndërpret', () => {
    expect(longestStreak([week('2026-12-07', true), week('2026-12-14', true, false)], 2026)).toBe(2)
    expect(longestStreak([week('2026-12-07', true), week('2026-12-14', false, false)], 2026)).toBe(1)
  })

  it('java që e mbajti një stërvitje e lirë nuk e ndërpret vargun (V231c)', () => {
    const held: TrainingWeek = { ...week('2026-03-09', false), done: 2, free: 1 }
    expect(longestStreak([week('2026-03-02', true), held, week('2026-03-16', true)], 2026)).toBe(3)
    expect(longestStreak([week('2026-03-02', true), { ...held, free: 0 }, week('2026-03-16', true)], 2026)).toBe(1)
  })

  it('pa javë me qëllim, 0', () => {
    expect(longestStreak([week('2026-03-02', false)], 2026)).toBe(0)
    expect(longestStreak([], 2026)).toBe(0)
  })
})

describe('liftedAmount', () => {
  it('nën një ton në kg, pastaj në ton me një shifër', () => {
    expect(liftedAmount(850.4, 'kg')).toEqual({ value: 850, unit: 'kg' })
    expect(liftedAmount(999.6, 'kg')).toEqual({ value: 1, unit: 't' })
    expect(liftedAmount(48_640, 'kg')).toEqual({ value: 48.6, unit: 't' })
  })

  it('në lb mbetet në lb', () => {
    expect(liftedAmount(1000, 'lb')).toEqual({ value: 2205, unit: 'lb' })
  })
})

describe('hoursOf', () => {
  it('nën 10 orë me një shifër, pastaj të plota', () => {
    expect(hoursOf(90)).toBe(1.5)
    expect(hoursOf(0)).toBe(0)
    expect(hoursOf(11_160)).toBe(186)
    expect(hoursOf(590)).toBe(9.8)
  })
})
