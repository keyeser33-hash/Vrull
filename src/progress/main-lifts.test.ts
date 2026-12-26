import library from '@/program/library.json'
import { SHORTCUT_TO_SIZE } from '@/program/shortcut-to-size'
import { PROGRAM_TEMPLATES } from '@/program/templates'
import { muscleKeys } from '@/program/library'
import { advance, planSession } from '@/program/engine'
import { shiftDate } from '@/lib/calendar'
import { liftPattern, type LiftCandidate, mainLifts, strengthAverage } from './main-lifts'
import type { StrengthRow } from './strength'

const lib = (name: string) => {
  const found = library.exercises.find((item) => item.name === name)!
  return { name, primary: muscleKeys(found.primary), equipment: found.equipment }
}
const sts = SHORTCUT_TO_SIZE.exercises

const app = (name: string) => {
  const found = sts.find((item) => item.name === name)!
  return liftPattern({ name, primary: found.primary })
}

describe('liftPattern (V218c)', () => {
  it.each([
    ['Squat', 'squat'],
    ['Front Squat', 'squat'],
    ['Leg Press', 'squat'],
    ['Romanian Deadlift', 'hinge'],
    ['Bench Press', 'bench'],
    ['Incline Bench Press', 'bench'],
    ['Incline Dumbbell Press', 'bench'],
    ['Close-Grip Bench Press', 'bench'],
    ['Dumbbell Shoulder Press', 'overhead'],
    ['Dumbbell Bent-Over Row', 'row'],
    ['Seated Cable Row', 'row'],
    ['Wide-Grip Pulldown', 'pull'],
    ['Reverse-Grip Pulldown', 'pull'],
  ])('Shortcut to Size: %s → %s', (name, pattern) => expect(app(name)).toBe(pattern))

  it.each([
    'Leg Extension',
    'Barbell Shrug',
    'Dumbbell Upright Row',
    'Smith Machine Upright Row',
    'Standing Calf Raise',
    'Seated Calf Raise',
    'Leg Press Calf Raise',
    'Triceps Pressdown',
    'Lying Leg Curl',
    'Straight-Arm Pulldown',
    'Dumbbell Flye',
    'Cable Crossover',
    'Barbell Curl',
    'Lying Triceps Extension',
    // Hip thrust-i i barkut, jo ai i vitheve.
    'Hip Thrust',
    'Smith Machine Hip Thrust',
  ])('Shortcut to Size: %s nuk është kryesor', (name) => expect(app(name)).toBeNull())

  it.each([
    ['Barbell Squat', 'squat'],
    ['Hack Squat', 'squat'],
    ['Front Squat (Clean Grip)', 'squat'],
    ['Barbell Deadlift', 'hinge'],
    ['Good Morning', 'hinge'],
    ['Barbell Hip Thrust', 'hinge'],
    ['Machine Bench Press', 'bench'],
    ['Cable Chest Press', 'bench'],
    ['Decline Dumbbell Bench Press', 'bench'],
    ['Standing Military Press', 'overhead'],
    ['Arnold Dumbbell Press', 'overhead'],
    ['Bent Over Barbell Row', 'row'],
    ['Wide-Grip Lat Pulldown', 'pull'],
  ])('biblioteka: %s → %s', (name, pattern) => expect(liftPattern(lib(name))).toBe(pattern))

  // Matet vetëm pesha shtesë: 2,5 kg më shumë do të dilnin "+50%".
  it.each(['Weighted Pull Ups', 'Chin-Up', 'Gironda Sternum Chins', 'Mixed Grip Chin', 'One Arm Chin-Up', 'Side To Side Chins', 'Inverted Row', 'Suspended Row', 'Weighted Sissy Squat'])(
    'biblioteka: %s nuk është kryesor',
    (name) => expect(liftPattern(lib(name))).toBeNull(),
  )

  it('biblioteka: asnjë izolim, pulpë, shrug, upright row apo ndihmë', () => {
    const wrong = library.exercises
      .filter((item) => liftPattern({ name: item.name, primary: muscleKeys(item.primary) }) !== null)
      .map((item) => item.name)
      .filter((name) => /curl|raise|extension|fly|flye|shrug|upright|calf|pushdown|kickback|pullover|crossover|crunch|assist|rear[- ]delt|straight[- ]arm|skull|jump|clean and|push[- ]?up/i.test(name))
    expect(wrong).toEqual([])
  })

  it('programet e gatshme: secili ka të paktën katër lëvizje', () => {
    for (const template of PROGRAM_TEMPLATES) {
      const exercises =
        template.source.kind === 'defs'
          ? template.source.exercises.map((item) => ({ name: item.name, primary: item.primary }))
          : [...new Set(template.program.slots.map((slot) => slot.exerciseId))].map((id) => {
              const entry = library.exercises.find((item) => item.id === id)!
              return { name: entry.name, primary: muscleKeys(entry.primary) }
            })
      const found = new Set(exercises.map(liftPattern))
      found.delete(null)
      expect([template.id, found.size >= 4]).toEqual([template.id, true])
    }
  })
})

const candidate = (exerciseId: string, name: string, dates: string[], rest: Partial<LiftCandidate> = {}): LiftCandidate => ({ exerciseId, name, primary: [], equipment: 'barbell', tracking: 'weight_reps', dates, ...rest })

describe('mainLifts', () => {
  const today = '2026-12-25'
  it('një për lëvizje: më shumë ditë në 8 javët e plota', () => {
    const list = [
      candidate('incline', 'Incline Bench Press', ['2026-12-01', '2026-12-08', '2026-12-24']),
      candidate('bench', 'Bench Press', ['2026-12-01', '2026-12-08', '2026-12-15', '2026-12-22']),
      // Java e hapur nuk numërohet kur lëvizja ka ditë në javët e plota.
      candidate('press', 'Leg Press', ['2026-12-21', '2026-12-22', '2026-12-23']),
      candidate('squat', 'Squat', ['2026-12-16']),
      candidate('rowB', 'Seated Cable Row', ['2026-12-19'], { equipment: 'cable' }),
      candidate('rowA', 'Barbell Row', ['2026-12-18']),
      // Jashtë 8 javëve, me shumë ditë dikur.
      candidate('dead', 'Deadlift', ['2026-08-01', '2026-08-08']),
      candidate('curl', 'Barbell Curl', ['2026-12-24']),
    ]
    expect(mainLifts(list, today)).toEqual(['squat', 'bench', 'rowA'])
  })

  it('barazim: shufra, pastaj dy këmbë, pastaj ai që bëhet më herët, pastaj emri', () => {
    const dates = ['2026-12-15']
    const places = (place: number) => new Map([['2026-12-15', place]])
    const pick = (...list: LiftCandidate[]) => mainLifts(list, today)
    expect(pick(candidate('one', 'One-Leg Leg Press', dates, { equipment: 'machine', places: places(0) }), candidate('squat', 'Squat', dates, { places: places(3) }))).toEqual(['squat'])
    expect(pick(candidate('one', 'One-Leg Leg Press', dates, { equipment: 'machine', places: places(0) }), candidate('two', 'Leg Press', dates, { equipment: 'machine', places: places(1) }))).toEqual(['two'])
    expect(pick(candidate('standing', 'Standing Pulldown', dates, { equipment: 'cable', places: places(2) }), candidate('wide', 'Wide-Grip Pulldown', dates, { equipment: 'cable', places: places(0) }))).toEqual(['wide'])
    expect(pick(candidate('b', 'Seated Cable Row', dates), candidate('a', 'Barbell Row', dates))).toEqual(['a'])
  })

  it('java e hapur vlen kur lëvizja s’ka asgjë tjetër', () => {
    expect(mainLifts([candidate('squat', 'Squat', ['2026-12-22'])], today)).toEqual(['squat'])
  })

  it('me kohë ose pa peshë nuk hyn', () => {
    expect(mainLifts([candidate('pull', 'Pullups', ['2026-12-20'], { tracking: 'bodyweight_reps' })], today)).toEqual([])
  })
})

const row = (exerciseId: string, latest: number, from: number | null, date = '2026-12-22'): StrengthRow => ({
  exerciseId,
  name: exerciseId,
  latest: { date, value: latest },
  change: from === null ? null : { from: { date: '2026-11-24', value: from }, delta: Math.round((latest - from) * 10) / 10 },
  points: 2,
  first: '2026-11-01',
})

describe('strengthAverage (V218b)', () => {
  const today = '2026-12-25'
  const average = (rows: StrengthRow[]) => strengthAverage(rows, rows.map((item) => item.exerciseId), today)

  it('mesatarja e thjeshtë e përqindjeve; "u rrit" nga +1%', () => {
    expect(average([row('a', 110, 100), row('b', 100.5, 100), row('c', 102, 100)])).toEqual({ percent: 4, up: 2, total: 3 })
  })
  it('rënia', () => expect(average([row('a', 95, 100), row('b', 99, 100)])).toEqual({ percent: -3, up: 0, total: 2 }))
  it('pa ndryshim dhe pa sete në 28 ditë nuk hyjnë; nën dy, null', () => {
    expect(average([row('a', 110, 100), row('b', 100, null)])).toBeNull()
    expect(average([row('a', 110, 100), row('b', 120, 100, '2026-11-20')])).toBeNull()
  })
  it('vetëm ushtrimet kryesore', () => expect(strengthAverage([row('a', 110, 100), row('b', 110, 100)], ['a'], today)).toBeNull())
})

/** Dhjetë javë të një programi të gatshëm, një stërvitje çdo ditë radhazi brenda javës; ditët me setet e tyre. */
function followed(template: (typeof PROGRAM_TEMPLATES)[number]) {
  const info = (id: string) => {
    if (template.source.kind === 'defs') {
      const found = template.source.exercises.find((item) => item.id === id)!
      return { name: found.name, primary: found.primary, equipment: found.equipment, tracking: found.tracking }
    }
    const found = library.exercises.find((item) => item.id === id)!
    return { name: found.name, primary: muscleKeys(found.primary), equipment: found.equipment as LiftCandidate['equipment'], tracking: template.source.tracking[id] ?? ('weight_reps' as const) }
  }
  const { program } = template
  const blocks = [...program.blocks].sort((a, b) => a.position - b.position)
  const days = [...program.days].sort((a, b) => a.position - b.position)
  const done: { date: string; exercises: string[] }[] = []
  let pointer = { run: 1, blockId: blocks[0].id, week: 1, dayId: days[0].id, completed: false }
  for (let week = 0; week < 10 && !pointer.completed; week++) {
    for (let index = 0; index < days.length && !pointer.completed; index++) {
      done.push({ date: shiftDate('2026-09-07', week * 7 + index), exercises: [...new Set(planSession(program, pointer).slots.map((slot) => slot.exerciseId))] })
      pointer = advance(program, pointer)
    }
  }
  const at = (today: string): LiftCandidate[] => {
    const before = done.filter((session) => session.date <= today)
    return [...new Set(before.flatMap((session) => session.exercises))].map((id) => {
      const own = before.filter((session) => session.exercises.includes(id))
      return { exerciseId: id, ...info(id), dates: own.map((session) => session.date), places: new Map(own.map((session) => [session.date, session.exercises.indexOf(id)])) }
    })
  }
  return { at, names: (ids: string[]) => ids.map((id) => info(id).name) }
}

describe('lista e qëndrueshme mbi shabllonet (V218c)', () => {
  it.each(PROGRAM_TEMPLATES.map((template) => [template.id, template] as const))('%s: e njëjta çdo ditë të javës, nga java e dytë', (_, template) => {
    const program = followed(template)
    for (let week = 1; week < 9; week++) {
      const lists = Array.from({ length: 7 }, (_, day) => program.names(mainLifts(program.at(shiftDate('2026-09-07', week * 7 + day)), shiftDate('2026-09-07', week * 7 + day))))
      for (const list of lists) expect([week, list]).toEqual([week, lists[0]])
    }
  })

  it('Shortcut to Size: Squat është te lista nga Java 0', () => {
    const program = followed(PROGRAM_TEMPLATES[0])
    for (let day = 0; day < 70; day++) {
      const today = shiftDate('2026-09-07', day)
      const list = program.names(mainLifts(program.at(today), today))
      if (day >= 3) expect([today, list.includes('Squat')]).toEqual([today, true])
    }
  })
})
