import type { HistorySet } from '@/program/loads'
import { AGE_GROUPS, BAND_EDGES, DECILES, LIFTS, liftOf, NORMS, normBand, normGroup, strengthNorms } from './strength-norms'

// Forca kundrejt garuesve (V121): tabelat e decileve nga van den Hoek et al. 2024 (Tabela 3 gratë,
// Tabela 4 burrat; docs/research/strength-norms.md), brezi dhe grupi i krahasimit.

describe('tabelat e garuesve', () => {
  it('çdo gjini, grup moshe dhe ushtrim ka nëntë decile që rriten', () => {
    for (const sex of ['male', 'female'] as const) {
      for (const { id } of AGE_GROUPS) {
        for (const lift of LIFTS) {
          const values = NORMS[sex][id][lift]
          expect(values, `${sex} ${id} ${lift}`).toHaveLength(DECILES.length)
          for (let index = 1; index < values.length; index++) expect(values[index], `${sex} ${id} ${lift}`).toBeGreaterThan(values[index - 1])
        }
      }
    }
  })

  it('vlerat e kontrolluara me burimin: 90-ja e abstraktit dhe disa qeliza të tabelave', () => {
    // Abstrakti: 18–35, përqindja e 90-të (bench press i burrave: tabela 1.96, abstrakti 1.95).
    expect(NORMS.male['18-35'].squat.at(-1)).toBe(2.83)
    expect(NORMS.female['18-35'].squat.at(-1)).toBe(2.26)
    expect(NORMS.male['18-35'].bench.at(-1)).toBe(1.96)
    expect(NORMS.female['18-35'].bench.at(-1)).toBe(1.35)
    expect(NORMS.male['18-35'].deadlift.at(-1)).toBe(3.25)
    expect(NORMS.female['18-35'].deadlift.at(-1)).toBe(2.66)
    // Abstrakti: 80+.
    expect([NORMS.male['80+'].squat.at(-1), NORMS.female['80+'].squat.at(-1)]).toEqual([1.72, 1.01])
    expect([NORMS.male['80+'].bench.at(-1), NORMS.female['80+'].bench.at(-1)]).toEqual([1.31, 0.92])
    expect([NORMS.male['80+'].deadlift.at(-1), NORMS.female['80+'].deadlift.at(-1)]).toEqual([2.3, 1.68])
    // Rreshta të plotë të tabelave.
    expect(NORMS.male['36-59'].bench).toEqual([1.13, 1.26, 1.36, 1.44, 1.51, 1.59, 1.67, 1.77, 1.92])
    expect(NORMS.female['60-79'].deadlift).toEqual([1.11, 1.27, 1.39, 1.49, 1.6, 1.71, 1.85, 1.98, 2.19])
  })

  it('kufijtë e brezave janë decile që ka burimi', () => {
    for (const edge of BAND_EDGES) expect(DECILES).toContain(edge)
  })
})

describe('ushtrimi sipas library_id', () => {
  it('Squat, Bench Press dhe Deadlift me shufër; të tjerët jo', () => {
    expect(liftOf('Barbell_Squat')).toBe('squat')
    expect(liftOf('Barbell_Full_Squat')).toBe('squat')
    expect(liftOf('Barbell_Bench_Press_-_Medium_Grip')).toBe('bench')
    expect(liftOf('Barbell_Deadlift')).toBe('deadlift')
    expect(liftOf('Sumo_Deadlift')).toBe('deadlift')
    expect(liftOf('Barbell_Incline_Bench_Press_-_Medium_Grip')).toBeNull()
    expect(liftOf('Romanian_Deadlift')).toBeNull()
    expect(liftOf(null)).toBeNull()
    expect(liftOf(undefined)).toBeNull()
  })
})

describe('grupi i krahasimit', () => {
  it('mosha sipas klasave të artikullit (OKB): 12–17, 18–35, 36–59, 60–79, 80+', () => {
    const group = (age: number) => normGroup({ sex: 'female', age }).age
    expect([group(12), group(17), group(18), group(35), group(36), group(39), group(59), group(60), group(79), group(80), group(95)]).toEqual([
      '12-17',
      '12-17',
      '18-35',
      '18-35',
      '36-59',
      '36-59',
      '36-59',
      '60-79',
      '60-79',
      '80+',
      '80+',
    ])
    expect(normGroup({ sex: 'female', age: 40 })).toEqual({ sex: 'female', age: '36-59', assumedSex: false, assumedAge: false })
  })

  it('pa gjini ose pa moshë: burrat 18–35, dhe grupi thotë çfarë u supozua', () => {
    expect(normGroup({ sex: null, age: null })).toEqual({ sex: 'male', age: '18-35', assumedSex: true, assumedAge: true })
    expect(normGroup({ sex: null, age: 45 })).toEqual({ sex: 'male', age: '36-59', assumedSex: true, assumedAge: false })
    expect(normGroup({ sex: 'female', age: null })).toEqual({ sex: 'female', age: '18-35', assumedSex: false, assumedAge: true })
    // Një vit lindjeje i pamundshëm (nën 12 vjeç) nuk ka tabelë: si pa moshë.
    expect(normGroup({ sex: 'male', age: 8 })).toEqual({ sex: 'male', age: '18-35', assumedSex: false, assumedAge: true })
    expect(normGroup({ sex: 'other', age: 30 })).toMatchObject({ sex: 'male', assumedSex: true })
  })
})

describe('brezi', () => {
  const man = { sex: 'male', age: 30 } as const
  // Burrat 18–35, Squat: 10 = 1.75, 30 = 2.06, 50 = 2.28, 70 = 2.50, 90 = 2.83.
  it('nën 10, mes kufijve dhe mbi 90; kufiri vetë hyn te brezi i sipërm', () => {
    const band = (ratio: number) => {
      const { index, from, to } = normBand('squat', ratio, man)
      return [index, from, to]
    }
    expect(band(1.2)).toEqual([0, null, 10])
    expect(band(1.74)).toEqual([0, null, 10])
    expect(band(1.75)).toEqual([1, 10, 30])
    expect(band(2.05)).toEqual([1, 10, 30])
    expect(band(2.06)).toEqual([2, 30, 50])
    expect(band(2.28)).toEqual([3, 50, 70])
    expect(band(2.6)).toEqual([4, 70, 90])
    expect(band(2.83)).toEqual([5, 90, null])
    expect(band(3.4)).toEqual([5, 90, null])
  })

  it('tabela ndryshon sipas gjinisë dhe moshës', () => {
    // 1,0 × pesha në bench: gruaja 18–35 mes 50 (0.96) dhe 70 (1.10); burri 18–35 nën 10 (1.19).
    expect(normBand('bench', 1, { sex: 'female', age: 25 })).toMatchObject({ index: 3, group: { sex: 'female', age: '18-35' } })
    expect(normBand('bench', 1, { sex: 'male', age: 25 }).index).toBe(0)
    // Burri 65 vjeç: 60–79, 10 = 0.88, 30 = 1.09.
    expect(normBand('bench', 1, { sex: 'male', age: 65 })).toMatchObject({ index: 1, group: { age: '60-79' } })
  })
})

describe('forca kundrejt garuesve nga setet', () => {
  const NOW = new Date('2026-12-06T12:00:00')
  let id = 0
  const set = (exerciseId: string, loggedAt: string, weightKg: number, reps: number, extra: Partial<HistorySet> = {}): HistorySet => ({
    id: `s${++id}`,
    exerciseId,
    sessionId: 'w1',
    run: 1,
    blockPosition: 1,
    blockName: 'Faza 1',
    blockWeeks: 3,
    week: 1,
    setNumber: 1,
    weightKg,
    reps,
    rir: 0,
    isWarmup: false,
    loggedAt,
    ...extra,
  })
  const exercises = [
    { id: 'sq', name: 'Barbell Squat', libraryId: 'Barbell_Squat' },
    { id: 'fsq', name: 'Barbell Full Squat', libraryId: 'Barbell_Full_Squat' },
    { id: 'bp', name: 'Barbell Bench Press - Medium Grip', libraryId: 'Barbell_Bench_Press_-_Medium_Grip' },
    { id: 'dl', name: 'Sumo Deadlift', libraryId: 'Sumo_Deadlift' },
    { id: 'row', name: 'Bent Over Barbell Row', libraryId: 'Bent_Over_Barbell_Row' },
    { id: 'mine', name: 'Squat i im', libraryId: null },
  ]
  const base = { exercises, bodyWeightKg: 80, sex: 'male', birthYear: 1996, now: NOW }

  it('e1RM më i mirë i 8 javëve për çdo ushtrim, ÷ pesha e trupit, me brezin', () => {
    const sets = [
      // Squat: dy ushtrime me të njëjtin lift; fiton më i miri (Full Squat 145 × 3 → e1RM 159,5).
      set('sq', '2026-11-20T18:00:00', 130, 5), // 151,7
      set('fsq', '2026-12-01T18:00:00', 145, 3), // 159,5
      set('sq', '2026-12-01T18:05:00', 60, 10, { isWarmup: true }),
      // Bench: jashtë 8 javëve (para 10 tetorit) nuk numërohet.
      set('bp', '2026-10-01T18:00:00', 120, 5),
      set('bp', '2026-11-30T18:00:00', 100, 5), // 116,7
      set('row', '2026-12-01T18:00:00', 100, 8),
      set('mine', '2026-12-01T18:00:00', 200, 5),
    ]
    const result = strengthNorms({ ...base, sets })!
    expect(result.group).toEqual({ sex: 'male', age: '18-35', assumedSex: false, assumedAge: false })
    expect(result.bodyWeightKg).toBe(80)
    expect(result.rows.map(({ lift, exerciseId, name, e1rmKg, ratio, band }) => [lift, exerciseId, name, e1rmKg, ratio, band.index])).toEqual([
      // 159,5 / 80 = 1,994: mes 10 (1.75) dhe 30 (2.06).
      ['squat', 'fsq', 'Barbell Full Squat', 159.5, 1.99, 1],
      // 116,7 / 80 = 1,459: mes 30 (1.40) dhe 50 (1.56).
      ['bench', 'bp', 'Barbell Bench Press - Medium Grip', 116.7, 1.46, 2],
    ])
  })

  it('8 javët: 56 ditë deri sot; sot hyn, dita e 57-të jo', () => {
    const sets = [set('dl', '2026-10-11T09:00:00', 200, 1), set('dl', '2026-10-12T09:00:00', 150, 1)]
    expect(strengthNorms({ ...base, sets })!.rows).toEqual([expect.objectContaining({ lift: 'deadlift', e1rmKg: 155, date: '2026-10-12' })])
  })

  it('raporti rrumbullakoset në dy shifra, si tabela, para brezit', () => {
    // 120 kg × 5 (e1RM 140) / 80,03 kg = 1,7493 → 1,75: te burrat 18–35 squat 10 = 1.75, pra brezi 10–30.
    const result = strengthNorms({ ...base, bodyWeightKg: 80.03, sets: [set('sq', '2026-12-05T18:00:00', 120, 5)] })!
    expect(result.rows[0]).toMatchObject({ e1rmKg: 140, ratio: 1.75, band: { index: 1 } })
  })

  it('mosha nga viti i lindjes; pa gjini dhe pa vit: burrat 18–35', () => {
    const sets = [set('bp', '2026-12-05T18:00:00', 60, 5)]
    expect(strengthNorms({ ...base, sets, sex: 'female', birthYear: 1966 })!.group).toEqual({ sex: 'female', age: '60-79', assumedSex: false, assumedAge: false })
    expect(strengthNorms({ ...base, sets, sex: null, birthYear: null })!.group).toEqual({ sex: 'male', age: '18-35', assumedSex: true, assumedAge: true })
  })

  it('pa peshë trupi ose pa asnjë nga tri ushtrimet: asgjë', () => {
    const sets = [set('sq', '2026-12-05T18:00:00', 100, 5)]
    expect(strengthNorms({ ...base, sets, bodyWeightKg: null })).toBeNull()
    expect(strengthNorms({ ...base, sets: [set('row', '2026-12-05T18:00:00', 100, 5)] })).toBeNull()
    expect(strengthNorms({ ...base, sets: [] })).toBeNull()
  })
})
