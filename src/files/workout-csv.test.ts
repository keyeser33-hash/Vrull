import { describe, expect, it } from 'vitest'
import { parseCsv, writeCsv } from './csv'
import { parseDate, parseDuration, type ParsedWorkouts, parseWorkoutCsv } from './workout-csv'

const parsed = (text: string, unit: 'kg' | 'lb' | null = null) => {
  const result = parseWorkoutCsv(text, unit)
  if (!result.ok) throw new Error(result.problem)
  return result
}
const sets = (result: ParsedWorkouts, workout = 0, exercise = 0) => result.workouts[workout].exercises[exercise].sets

const HEVY = `"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"
"Push Day","26 Oct 2026, 07:30","26 Oct 2026, 08:35","Felt ""strong""","Bench Press (Barbell)","","Bar to chest",0,"warmup",40,10,,,
"Push Day","26 Oct 2026, 07:30","26 Oct 2026, 08:35","Felt ""strong""","Bench Press (Barbell)","","Bar to chest",1,"normal",80,8,,,8
"Push Day","26 Oct 2026, 07:30","26 Oct 2026, 08:35","Felt ""strong""","Bench Press (Barbell)","","Bar to chest",2,"dropset",60,12,,,
"Push Day","26 Oct 2026, 07:30","26 Oct 2026, 08:35","Felt ""strong""","Plank","","",0,"normal",,,,60,
"Push Day","26 Oct 2026, 07:30","26 Oct 2026, 08:35","Felt ""strong""","Treadmill","","",0,"normal",,,5,1500,
"Legs","24 Oct 2026, 18:00","24 Oct 2026, 19:00","","Squat (Barbell)","","",0,"failure",100,5,,,10
`

const STRONG = [
  'Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE',
  '2026-01-05 07:30:00,Push Day,1h 5m,Bench Press (Barbell),W,40,10,0,0,,"Felt strong, slept well",',
  '2026-01-05 07:30:00,Push Day,1h 5m,Bench Press (Barbell),1,80,5,0,0,"Paused reps,\r\ntwo second pause",,8',
  '2026-01-05 07:30:00,Push Day,1h 5m,Bench Press (Barbell),Rest Timer,0,0,0,90,,,',
  '2026-01-05 07:30:00,Push Day,1h 5m,Bench Press (Barbell),D,60,8,0,0,,,',
  '2026-01-05 07:30:00,Push Day,1h 5m,Pull Up (Assisted),1,-40,8,0,0,,,',
  '2026-01-05 07:30:00,Push Day,1h 5m,Viking Press,F,70,0,0,0,,,',
].join('\r\n')

describe('Hevy', () => {
  it('lexon seancat nga më e vjetra, me llojet e seteve dhe shënimet', () => {
    const result = parsed(HEVY)
    expect(result).toMatchObject({ source: 'hevy', skipped: 0, unitUnknown: false })
    expect(result.workouts.map((workout) => workout.startedAt)).toEqual([new Date(2026, 9, 24, 18, 0), new Date(2026, 9, 26, 7, 30)])
    const push = result.workouts[1]
    expect(push.endedAt).toEqual(new Date(2026, 9, 26, 8, 35))
    expect(push.notes).toBe('Felt "strong"')
    expect(push.exercises.map((exercise) => exercise.name)).toEqual(['Bench Press (Barbell)', 'Plank', 'Treadmill'])
    expect(sets(result, 1).map((set) => [set.kind, set.weightKg, set.reps, set.rpe, set.note])).toEqual([
      ['warmup', 40, 10, null, 'Bar to chest'],
      ['normal', 80, 8, 8, null],
      ['drop', 60, 12, null, null],
    ])
    expect(sets(result, 1, 1)[0]).toMatchObject({ reps: null, seconds: 60, weightKg: null })
    expect(sets(result, 1, 2)[0]).toMatchObject({ seconds: 1500, note: '5 km' })
    expect(sets(result)[0]).toMatchObject({ kind: 'failure', rpe: 10 })
  })

  it('kthen paundët në kg dhe lexon datat ISO', () => {
    const result = parsed('title,start_time,end_time,exercise_title,set_index,set_type,weight_lbs,reps\nA,2026-02-10 10:00:00,2026-02-10 11:15:00,Bench Press,0,normal,225,5\n')
    expect(sets(result)[0].weightKg).toBe(102.06)
    expect(result.workouts[0].startedAt).toEqual(new Date(2026, 1, 10, 10, 0))
  })
})

describe('Strong', () => {
  it('lexon W, D dhe shënimet me rresht të ri; kapërcen pushimet dhe setet bosh', () => {
    const result = parsed(STRONG, 'kg')
    expect(result).toMatchObject({ source: 'strong', unitUnknown: true, skipped: 1 })
    const [workout] = result.workouts
    expect(workout.endedAt.getTime() - workout.startedAt.getTime()).toBe(65 * 60_000)
    expect(workout.notes).toBe('Felt strong, slept well')
    expect(workout.exercises.map((exercise) => exercise.name)).toEqual(['Bench Press (Barbell)', 'Pull Up (Assisted)'])
    expect(sets(result).map((set) => [set.kind, set.weightKg, set.reps])).toEqual([['warmup', 40, 10], ['normal', 80, 5], ['drop', 60, 8]])
    expect(sets(result)[1].note).toBe('Paused reps,\r\ntwo second pause')
    // Ndihma e tërheqjeve është peshë negative: nuk është peshë e shtuar.
    expect(sets(result, 0, 1)[0].weightKg).toBeNull()
  })

  it('pa njësi te skedari merr atë të zgjedhur', () => {
    expect(sets(parsed(STRONG, 'lb'))[1].weightKg).toBe(36.29)
  })

  it('lexon formën me pikëpresje dhe kolonë njësie', () => {
    const result = parsed(
      'Date;Workout Name;Exercise Name;Set Order;Weight;Weight Unit;Reps;RPE;Distance;Distance Unit;Seconds;Notes;Workout Notes;Workout Duration\n' +
        '2021-05-01 10:00:00;"Full body";"Deadlift (Barbell)";1;225;lbs;5;;;;0;"";"";1h 2m\n' +
        '2021-05-01 10:00:00;"Full body";"Running";1;0;lbs;0;;5;km;1500;"";"";1h 2m\n',
    )
    expect(result.unitUnknown).toBe(false)
    expect(sets(result)[0].weightKg).toBe(102.06)
    expect(sets(result, 0, 1)[0]).toMatchObject({ seconds: 1500, reps: null, note: '5 km' })
  })

  it('lexon formën e re, me njësinë te kreu dhe zgjatjen në sekonda', () => {
    const result = parsed(
      '"Workout #";"Date";"Workout Name";"Duration (sec)";"Exercise Name";"Set Order";"Weight (kg)";"Reps";"RPE";"Distance (meters)";"Seconds";"Notes";"Workout Notes"\n' +
        '"1";"2025-04-29 12:00:00";"Chest";"600";"Bench Press (Barbell)";"1";"100,5";"10";"";"";"";"";""\n',
    )
    expect(result.unitUnknown).toBe(false)
    expect(sets(result)[0].weightKg).toBe(100.5)
    expect(result.workouts[0].endedAt.getTime() - result.workouts[0].startedAt.getTime()).toBe(600_000)
  })

  it('pa kolona jo të detyrueshme lexon çfarë ka; zgjatja e pamundur bëhet zero', () => {
    const result = parsed('Date,Exercise Name,Set Order,Reps,Duration\n2025-06-03 20:23:00,Pull Up,1,8,264h 1m\n')
    expect(sets(result)[0]).toMatchObject({ weightKg: null, reps: 8 })
    expect(result.workouts[0].endedAt.getTime() - result.workouts[0].startedAt.getTime()).toBe(24 * 3_600_000)
    expect(result.unitUnknown).toBe(false)
  })
})

describe('ndreqjet e rishikimit', () => {
  it('te ushtrimet "(Assisted)" kilogramët janë ndihmë: s’janë peshë e ngritur, mbeten te shënimi', () => {
    const hevy = parsed('title,start_time,end_time,exercise_title,set_index,set_type,weight_kg,reps\nA,2026-02-10 10:00:00,2026-02-10 11:00:00,Pull Up (Assisted),0,normal,40,8\n')
    expect(sets(hevy)[0]).toMatchObject({ weightKg: null, reps: 8, note: '−40 kg' })
    const strong = parsed('Date,Exercise Name,Set Order,Weight,Reps,Notes\n2025-06-03 20:23:00,Triceps Dip (Assisted),1,-35,8,ngadalë\n')
    expect(sets(strong)[0]).toMatchObject({ weightKg: null, note: 'ngadalë · −35 kg' })
  })

  it('koha mbi një orë pritet te kufiri dhe e vërteta mbetet te shënimi; mbi 200 përsëritje numërohen veç', () => {
    const result = parsed(
      'title,start_time,end_time,exercise_title,set_index,set_type,weight_kg,reps,duration_seconds\n' +
        'A,2026-02-10 10:00:00,2026-02-10 12:00:00,Treadmill,0,normal,,,4500\n' +
        'A,2026-02-10 10:00:00,2026-02-10 12:00:00,Jump Rope,0,normal,,500,\n' +
        'A,2026-02-10 10:00:00,2026-02-10 12:00:00,Jump Rope,1,normal,,,\n',
    )
    expect(sets(result)[0]).toMatchObject({ seconds: 3600, note: '75 min' })
    expect(result).toMatchObject({ skipped: 1, tooManyReps: 1 })
  })
})

describe('skedarë që nuk janë asnjëra', () => {
  it.each([
    ['', 'empty'],
    ['a,b,c\n1,2,3\n', 'unknown'],
    ['%PDF-1.7\n\u0000\u0001', 'unknown'],
    ['{"app":"Vrull"}', 'unknown'],
    ['title,start_time,exercise_title\n', 'empty'],
    ['Date,Exercise Name,Set Order,Reps\nsot,Bench,1,5\n', 'empty'],
  ])('%s', (text, problem) => {
    expect(parseWorkoutCsv(text)).toEqual({ ok: false, problem })
  })
})

describe('datat dhe zgjatjet', () => {
  it('lexon format e të dy app-eve dhe refuzon datat e pamundura', () => {
    expect(parseDate('8 Jun 2026, 20:13')).toEqual(new Date(2026, 5, 8, 20, 13))
    expect(parseDate('Jun 8, 2026, 8:13 PM')).toEqual(new Date(2026, 5, 8, 20, 13))
    expect(parseDate('2026-12-03T17:15:00Z')).toEqual(new Date(Date.UTC(2026, 11, 3, 17, 15)))
    expect(parseDate('31 Feb 2026, 10:00')).toBeNull()
    expect(parseDate('nesër')).toBeNull()
    expect([parseDuration('1h 5m'), parseDuration('48m'), parseDuration('46s'), parseDuration('600'), parseDuration('01:02:00'), parseDuration('')]).toEqual([3_900_000, 2_880_000, 46_000, 600_000, 3_720_000, 0])
  })
})

describe('CSV', () => {
  it('shkruan me thonjëza vetëm ku duhet dhe lexohet njësoj', () => {
    const rows = [['a,b', 'thotë "po"', 'dy\nrreshta', ' buzë ', null, 2.5]]
    const text = writeCsv(['x', 'y', 'z', 'w', 'v', 'n'], rows)
    expect(text.startsWith('\uFEFFx,y,z,w,v,n\r\n')).toBe(true)
    expect(parseCsv(text)[1]).toEqual(['a,b', 'thotë "po"', 'dy\nrreshta', ' buzë ', '', '2.5'])
  })
})
