import { describe, expect, it } from 'vitest'
import { clampTempo, liftsFirst, rhythmAt, type Rhythm, retime, RHYTHM, startRhythm } from './rhythm'

// Ritmi i setit (V228): fazat sipas kohës së vërtetë, numërimi dhe ndalimi në mes të një përsëritjeje.

const T0 = 1_000_000
const at = (rhythm: Rhythm, seconds: number) => rhythmAt(rhythm, T0 + seconds * 1000)
const press = startRhythm({ downS: 2, upS: 1 }, false, T0)

describe('ritmi i setit', () => {
  it('3, 2, 1 para përsëritjes së parë', () => {
    expect(at(press, 0)).toEqual({ phase: 'prep', left: 3, reps: 0, turn: 0 })
    expect(at(press, 1.2)).toMatchObject({ phase: 'prep', left: 2 })
    expect(at(press, 2.999)).toMatchObject({ phase: 'prep', left: 1 })
  })

  it('shtypja nis me uljen: rrethi zbrazet, pastaj mbushet me ngritjen', () => {
    expect(at(press, 3)).toEqual({ phase: 'down', level: 1, reps: 0, turn: 1 })
    expect(at(press, 4)).toMatchObject({ phase: 'down', level: 0.5 })
    expect(at(press, 5)).toEqual({ phase: 'up', level: 0, reps: 0, turn: 2 })
    expect(at(press, 6)).toEqual({ phase: 'down', level: 1, reps: 1, turn: 3 })
    expect(at(press, 12)).toMatchObject({ reps: 3 })
  })

  it('curl-i nis me ngritjen', () => {
    const curl = startRhythm({ downS: 2, upS: 1 }, true, T0)
    expect(at(curl, 3)).toEqual({ phase: 'up', level: 0, reps: 0, turn: 1 })
    expect(at(curl, 4)).toMatchObject({ phase: 'down', level: 1, reps: 0 })
    expect(at(curl, 6)).toMatchObject({ phase: 'up', reps: 1 })
  })

  it('përsëritja e papërfunduar nuk numërohet', () => {
    expect(at(press, 3 + 3 * 4 + 2.9)?.reps).toBe(4)
  })

  it('ora e kthyer prapa nuk jep numra negativë', () => {
    expect(at(press, -10)).toMatchObject({ phase: 'prep', left: 3, reps: 0 })
  })

  it('mbaron vetë pas kufirit të sipërm me një rezervë, ose pas tavanit kur s\'ka kufi', () => {
    const eight = startRhythm({ downS: 2, upS: 1 }, false, T0, 8)
    const last = 8 + RHYTHM.extraReps
    expect(at(eight, 3 + 3 * last - 0.1)).toMatchObject({ reps: last - 1 })
    expect(at(eight, 3 + 3 * last)).toBeNull()
    expect(at(press, 3 + 3 * RHYTHM.openReps - 0.1)).not.toBeNull()
    expect(at(press, 3 + 3 * RHYTHM.openReps)).toBeNull()
    expect(rhythmAt(retime(eight, { downS: 1, upS: 1 }, T0 + 100_000), T0 + 100_000)).toBeNull()
  })

  it('tempo e re vlen që tani, me përsëritjet e bëra dhe pa 3, 2, 1', () => {
    const next = retime(press, { downS: 3, upS: 2 }, T0 + 10_000)
    expect(rhythmAt(next, T0 + 10_000)).toEqual({ phase: 'down', level: 1, reps: 2, turn: expect.any(Number) })
    expect(rhythmAt(next, T0 + 15_000)?.reps).toBe(3)
  })

  it('tempo mbetet 1–5 s, numra të plotë', () => {
    expect(clampTempo({ downS: 6, upS: 0 })).toEqual({ downS: 5, upS: 1 })
    expect(clampTempo({ downS: 2.4, upS: 3 })).toEqual({ downS: 2, upS: 3 })
  })
})

describe('me çfarë nis ushtrimi', () => {
  it.each([
    'Barbell Curl', 'Seated Cable Row', 'Wide-Grip Lat Pulldown', 'Dumbbell Side Lateral Raise', 'Deadlift', 'Leg Extensions',
    'Triceps Pushdown', 'Pull-Up', 'Chin-Up', 'Lying Leg Curls', 'Face Pull', 'Barbell Shrug', 'Hip Thrust', 'Cable Crunch', 'Cable Crossover',
    'Standing Calf Raises', 'One-Legged Cable Kickback', 'Upright Row',
  ])('%s: me ngritjen', (name) => expect(liftsFirst(name)).toBe(true))

  it.each([
    'Lying Triceps Extension', 'Cable Lying Triceps Extension', 'Cable Rope Overhead Triceps Extension', 'Triceps Overhead Extension with Rope',
    'Incline Barbell Triceps Extension', 'Decline Dumbbell Triceps Extension', 'Standing Dumbbell Triceps Extension', 'Dumbbell One-Arm Triceps Extension',
    'EZ-Bar Skullcrusher', 'French Press', 'Hyperextensions (Back Extensions)', 'Hyperextensions With No Hyperextension Bench',
  ])('%s: nga krahët ose trupi i shtrirë, me uljen', (name) => expect(liftsFirst(name)).toBe(false))

  it.each(['Leg Extensions', 'Single-Leg Leg Extension', 'Triceps Pushdown', 'Machine Triceps Extension', 'Reverse Hyperextension'])('%s: ende me ngritjen', (name) =>
    expect(liftsFirst(name)).toBe(true),
  )

  it.each([
    'Bench Press', 'Barbell Squat', 'Dumbbell Lunges', 'Dips - Chest Version', 'Pushups', 'Push-Up', 'Romanian Deadlift', 'Stiff-Legged Barbell Deadlift',
    'Leg Press', 'Dumbbell Flyes', 'Pullover', 'Ushtrimi im', 'Narrow Stance Squat',
  ])('%s: me uljen', (name) => expect(liftsFirst(name)).toBe(false))
})
