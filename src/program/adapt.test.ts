import { describe, expect, it } from 'vitest'
import { adaptWorkout, type AdaptExercise, type AdaptOptions, type AdaptSlot, needsPlace, timeChoices } from './adapt'
import { planSession } from './engine'
import { jointLoad, JOINTS, loadsAny } from './joint-load'
import bundledLibrary from './library.json'
import type { LibraryExercise } from './library'
import { primaryGroups } from './alternatives'
import { SHORTCUT_TO_SIZE } from './shortcut-to-size'
import { workoutMinutes } from './week-plan'

const library = bundledLibrary.exercises as LibraryExercise[]
const program = SHORTCUT_TO_SIZE.program
const exercises: Record<string, AdaptExercise> = Object.fromEntries(SHORTCUT_TO_SIZE.exercises.map((item) => [item.id, item]))

/** Stërvitja e një dite të një bloku dhe jave të Shortcut to Size. */
function day(number: number, { block = 'faza-1', week = 1 }: { block?: string; week?: number } = {}): AdaptSlot[] {
  const pointer = { run: 1, blockId: block, week, dayId: `dita-${number}`, completed: false }
  return planSession(program, pointer).slots.map((slot) => ({ ...slot, done: 0 }))
}

const none: AdaptOptions = { minutes: null, place: 'plan', avoid: [] }
const adapt = (slots: AdaptSlot[], options: Partial<AdaptOptions>, homeProfile = false) =>
  adaptWorkout({ slots, exercises, library, options: { ...none, ...options }, homeProfile })
const nameOf = (slot: { exerciseId: string; swap: LibraryExercise | null }) => slot.swap?.name ?? exercises[slot.exerciseId].name
const kept = (result: ReturnType<typeof adapt>) => result.slots.filter((slot) => slot.sets > 0)

describe('jointLoad', () => {
  const load = (name: string) => {
    const exercise = exercises[name]
    return [...jointLoad({ name, groups: primaryGroups(exercise, library) })]
  }

  it('njeh ngarkesën e ushtrimeve kryesore të programit', () => {
    expect(load('Bench Press')).toEqual(['shoulder'])
    expect(load('Squat')).toEqual(['back', 'hip', 'knee'])
    expect(load('Romanian Deadlift')).toEqual(['back', 'hip'])
    expect(load('Leg Extension')).toEqual(['knee'])
    expect(load('Barbell Curl')).toEqual(['elbow', 'wrist'])
    expect(load('Triceps Pressdown')).toEqual(['elbow'])
    expect(load('Hanging Leg Raise')).toEqual(['shoulder', 'back', 'hip'])
  })

  it('ushtrimet që mbeten kur një vend dhemb', () => {
    expect(load('Lying Leg Curl')).toEqual([])
    expect(load('Seated Cable Row')).toEqual([])
    expect(load('Standing Calf Raise')).toEqual([])
    expect(load('Leg Press Calf Raise')).toEqual([])
    expect(load('High Cable Rear Delt Fly')).toEqual([])
    expect(load('Plank')).toEqual([])
    const entry = (id: string) => {
      const item = library.find((candidate) => candidate.id === id)!
      return [...jointLoad({ name: item.name, groups: item.primary })]
    }
    expect(entry('Dumbbell_Floor_Press')).toEqual([])
    expect(entry('Hammer_Curls')).toEqual([])
    expect(entry('Dead_Bug')).toEqual([])
    expect(entry('Dumbbell_Squat_To_A_Bench')).not.toContain('knee')
  })

  it('pa vend që dhemb asgjë nuk shmanget', () => {
    expect(loadsAny({ name: 'Squat', groups: ['quadriceps'] }, [])).toBe(false)
    expect(loadsAny({ name: 'Squat', groups: ['quadriceps'] }, ['knee'])).toBe(true)
  })
})

describe('adaptWorkout', () => {
  it('pa zgjedhje plani mbetet si është', () => {
    const slots = day(1)
    const result = adapt(slots, {})
    expect(result.changed).toBe(false)
    expect(result.slots.map((slot) => slot.sets)).toEqual(slots.map((slot) => slot.sets))
    expect(result.minutesAfter).toBe(workoutMinutes(slots))
    expect(result.minutesBefore).toBe(workoutMinutes(slots))
  })

  it('koha: hyn në minutat e zgjedhura dhe mban ushtrimin e parë të çdo muskuli', () => {
    for (const number of [1, 2, 3, 4]) {
      for (const minutes of [20, 30, 45]) {
        const result = adapt(day(number), { minutes })
        expect(result.minutesAfter).toBeLessThanOrEqual(minutes)
        expect(result.minutesAfter).toBeGreaterThanOrEqual(minutes - 10)
        expect(kept(result)[0].exerciseId).toBe(day(number)[0].exerciseId)
        expect(kept(result).every((slot) => slot.sets >= 2)).toBe(true)
        expect(result.slots.every((slot) => slot.swap === null)).toBe(true)
      }
    }
  })

  it('koha: 30 minuta të ditës së gjoksit mbajnë gjoksin, tricepsin dhe pulpat', () => {
    const result = adapt(day(1), { minutes: 30 })
    const groups = new Set(kept(result).map((slot) => primaryGroups(exercises[slot.exerciseId], library)[0]))
    expect(groups).toEqual(new Set(['chest', 'triceps', 'calves']))
    // Ushtrimi i parë mban të gjitha setet e veta.
    expect(kept(result)[0]).toMatchObject({ exerciseId: 'Bench Press', sets: 4 })
    expect(result.slots.some((slot) => slot.sets === 0 && slot.reason === 'time')).toBe(true)
  })

  it('koha që mjafton nuk ndryshon asgjë', () => {
    const slots = day(1)
    expect(adapt(slots, { minutes: workoutMinutes(slots) }).changed).toBe(false)
  })

  it('koha: një superset shkurtohet dhe hiqet i tëri', () => {
    const slots = day(1).map((slot, index) => (index === 3 || index === 4 ? { ...slot, supersetGroup: 1 } : slot))
    const result = adapt(slots, { minutes: 20 })
    expect(result.slots[3].sets === 0).toBe(result.slots[4].sets === 0)
  })

  it('shtëpia: çdo ushtrim bëhet me dumbbell ose me trupin, pa përsëritje', () => {
    for (const number of [1, 2, 3, 4]) {
      for (const block of ['faza-1', 'faza-2', 'faza-3']) {
        for (const week of [1, 2, 3, 4]) {
          const result = adapt(day(number, { block, week }), { place: 'home' })
          const names = kept(result).map(nameOf)
          expect(new Set(names).size).toBe(names.length)
          expect(names.length).toBeGreaterThanOrEqual(4)
          for (const slot of kept(result)) {
            const equipment = slot.swap?.equipment ?? exercises[slot.exerciseId].equipment
            expect(['dumbbell', 'bodyweight', 'band', 'kettlebell']).toContain(equipment)
            expect(nameOf(slot)).not.toMatch(/hanging|pull-?up|chin/i)
          }
        }
      }
    }
  })

  it('shtëpia: shtypja merr shtypje me dumbbell dhe setet mbeten', () => {
    const result = adapt(day(1), { place: 'home' })
    expect(result.slots[0]).toMatchObject({ exerciseId: 'Bench Press', sets: 4, reason: 'place' })
    expect(result.slots[0].swap?.id).toBe('Dumbbell_Bench_Press')
    expect(result.slots[1].swap?.id).toBe('Incline_Dumbbell_Press')
    // Ushtrimi që bëhet edhe në shtëpi mbetet.
    expect(result.slots[2]).toMatchObject({ exerciseId: 'Incline Dumbbell Flye', swap: null, reason: null })
  })

  it('shtëpia në javën e rëndë: përsëritje më të larta dhe pa drop set, vetëm te ushtrimi i ndërruar', () => {
    const result = adapt(day(1, { week: 4 }), { place: 'home' })
    expect(result.slots[0].light).toBe('place')
    expect(result.slots[2].light).toBe(null)
    // Java 1 (12–15) mban intervalin e programit.
    expect(adapt(day(1, { week: 1 }), { place: 'home' }).slots[0].light).toBe(null)
  })

  it('pa pajisje: vetëm pesha e trupit, pa shufër; dita e gjoksit mbetet stërvitje', () => {
    const result = adapt(day(1), { place: 'none' })
    expect(kept(result).map(nameOf)[0]).toBe('Pushups')
    for (const number of [1, 2, 3, 4]) {
      const rest = kept(adapt(day(number), { place: 'none' }))
      expect(rest.length).toBeGreaterThan(0)
      for (const slot of rest) expect(slot.swap?.equipment ?? exercises[slot.exerciseId].equipment).toBe('bodyweight')
    }
  })

  it('dhimbja: asnjë ushtrim i mbetur nuk e ngarkon vendin që dhemb', () => {
    for (const joint of JOINTS) {
      for (const number of [1, 2, 3, 4]) {
        const result = adapt(day(number), { avoid: [joint] })
        for (const slot of kept(result)) {
          const exercise = slot.swap ? { name: slot.swap.name, groups: slot.swap.primary } : { name: slot.exerciseId, groups: primaryGroups(exercises[slot.exerciseId], library) }
          expect(jointLoad(exercise).has(joint), `${joint}: ${exercise.name}`).toBe(false)
        }
        for (const slot of result.slots) if (slot.swap || slot.sets === 0) expect(slot.reason).toBe('joint')
      }
    }
  })

  it('dhimbja te gjuri: squat-i merr leg press, shtrirja hiqet ose ndërrohet, biceps femoris mbetet', () => {
    const result = adapt(day(4), { avoid: ['knee'] })
    expect(result.slots[0].swap?.id).toBe('Leg_Press')
    expect(result.slots.find((slot) => slot.exerciseId === 'Lying Leg Curl')).toMatchObject({ swap: null, sets: 3, reason: null })
  })

  it('ushtrimi i nisur nuk ndërrohet: mbyllet me setet e bëra', () => {
    const slots = day(1).map((slot, index) => (index === 0 ? { ...slot, done: 2 } : slot))
    const home = adapt(slots, { place: 'home' })
    expect(home.slots[0]).toMatchObject({ swap: null, sets: 2, reason: 'place' })
    const sore = adapt(slots, { avoid: ['shoulder'] })
    expect(sore.slots[0]).toMatchObject({ swap: null, sets: 2, reason: 'joint' })
  })

  it('koha gjatë seancës numëron vetëm setet që mbeten dhe nuk heq asnjë set të bërë', () => {
    const slots = day(1).map((slot, index) => (index < 3 ? { ...slot, done: slot.sets } : slot))
    const result = adapt(slots, { minutes: 20 })
    expect(result.minutesBefore).toBe(workoutMinutes(slots.map((slot) => ({ ...slot, sets: slot.sets - slot.done }))))
    expect(result.minutesAfter).toBeLessThanOrEqual(20)
    result.slots.forEach((slot, index) => expect(slot.sets).toBeGreaterThanOrEqual(slots[index].done))
    // Tricepsi, që s'është prekur ende, mban ushtrimin e parë; gjoksi është bërë.
    expect(result.slots[4].sets).toBeGreaterThanOrEqual(2)
  })

  it('të tria bashkë: vendi, dhimbja dhe koha', () => {
    const result = adapt(day(4), { place: 'home', avoid: ['back'], minutes: 30 })
    expect(result.minutesAfter).toBeLessThanOrEqual(30)
    for (const slot of kept(result)) {
      const item = slot.swap ?? { name: slot.exerciseId, primary: [] }
      expect(jointLoad({ name: item.name, groups: item.primary }).has('back')).toBe(false)
    }
    expect(kept(result).length).toBeGreaterThanOrEqual(2)
  })

  it('koha pas ndërrimit numëron muskulin e planit: vozitja e shpinës mbetet, zgjatja e mesit në vend të saj hiqet', () => {
    const names = kept(adapt(day(2), { minutes: 30, place: 'home', avoid: ['shoulder'] })).map(nameOf)
    expect(names).toContain('One-Arm Dumbbell Row')
    expect(names).not.toContain('Hyperextensions With No Hyperextension Bench')
  })

  it('e njëjta hyrje jep të njëjtin plan', () => {
    const options: Partial<AdaptOptions> = { place: 'home', avoid: ['shoulder'], minutes: 30 }
    expect(adapt(day(3), options)).toEqual(adapt(day(3), options))
  })
})

describe('zgjedhjet e fletës', () => {
  it('koha ofron vetëm vlerat nën planin', () => {
    expect(timeChoices(50)).toEqual([20, 30, 45])
    expect(timeChoices(45)).toEqual([20, 30])
    expect(timeChoices(20)).toEqual([])
    expect(timeChoices(75)).toEqual([20, 30, 45, 60])
  })

  it('vendi ofrohet vetëm kur ndryshon diçka', () => {
    expect(needsPlace(day(1), exercises)).toEqual({ home: true, none: true })
    const bodyweight = [{ ...day(2)[0], exerciseId: 'Crunch' }]
    expect(needsPlace(bodyweight, exercises)).toEqual({ home: false, none: false })
    const dumbbells = [{ ...day(1)[0], exerciseId: 'Dumbbell Flye' }]
    expect(needsPlace(dumbbells, exercises)).toEqual({ home: false, none: true })
  })
})
