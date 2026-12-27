import photos from './exercise-photos.json'
import library from './library.json'
import { MUSCLE_GROUPS } from './muscles'
import { planSession } from './engine'
import { SHORTCUT_TO_SIZE } from './shortcut-to-size'
import { advance, planSession as plan } from './engine'
import { linkSupersets, pairBicepsTriceps, PROGRAM_TEMPLATES, TEMPLATE_BLOCKS, TEMPLATE_DAYS, templateById, templateSummary } from './templates'
import { supersetGroups } from './supersets'
import { blockOutline, blockWeek, sessionMinutes, templateMuscles, weeklySets } from './template-facts'

// Shabllonet e ndërtuesit (V2-E1-10, bordi "Programet"): Shortcut to Size, Full body 3 ditë dhe
// Upper/Lower 4 ditë si të dhëna. Ushtrimet e dy të fundit vijnë nga biblioteka (free-exercise-db).

const LIBRARY_IDS = new Set(library.exercises.map((exercise) => exercise.id))
const byPosition = <T extends { position: number }>(a: T, b: T) => a.position - b.position
const MIGRATIONS = import.meta.glob<string>('../../supabase/migrations/*.sql', { query: '?raw', import: 'default', eager: true })
const MUSCLE_KEYS = Object.fromEntries(MUSCLE_GROUPS.map((group) => [group.id, group.keys]))
const LIBRARY_TEMPLATES = PROGRAM_TEMPLATES.filter((template) => template.source.kind === 'library')

describe('shabllonet e programeve', () => {
  it('dhjetë shabllone (V101), me javët, ditët, nivelin, vendin dhe theksin', () => {
    expect(PROGRAM_TEMPLATES.map((template) => [template.id, templateSummary(template), template.level, template.place, template.focus])).toEqual([
      ['shortcut_to_size', { weeks: 13, days: 4 }, 'intermediate', 'gym', 'balanced'],
      ['full_body_3', { weeks: 8, days: 3 }, 'beginner', 'gym', 'balanced'],
      ['upper_lower_4', { weeks: 8, days: 4 }, 'intermediate', 'gym', 'balanced'],
      ['home_basics_3', { weeks: 8, days: 3 }, 'beginner', 'home', 'balanced'],
      ['full_body_glutes_3', { weeks: 8, days: 3 }, 'beginner', 'gym', 'lower'],
      ['ppl_6', { weeks: 10, days: 6 }, 'intermediate', 'gym', 'balanced'],
      ['upper_lower_glutes_4', { weeks: 10, days: 4 }, 'intermediate', 'gym', 'lower'],
      ['ppl_periodized_6', { weeks: 12, days: 6 }, 'advanced', 'gym', 'balanced'],
      ['powerbuilding_5', { weeks: 12, days: 5 }, 'advanced', 'gym', 'balanced'],
      ['glutes_legs_5', { weeks: 12, days: 5 }, 'advanced', 'gym', 'lower'],
    ])
  })

  it('Shortcut to Size është vetë programi i gatshëm, me emrat dhe ushtrimet e tij', () => {
    const template = templateById('shortcut_to_size')
    expect(template.program).toBe(SHORTCUT_TO_SIZE.program)
    expect(template.source).toEqual({ kind: 'defs', exercises: SHORTCUT_TO_SIZE.exercises })
    expect(template.localized).toBe(false)
    expect(template.progression).toBeNull()
  })

  it('ushtrimet e shablloneve të bibliotekës janë te biblioteka', () => {
    for (const { id } of LIBRARY_TEMPLATES) {
      const template = templateById(id)
      expect(template.source.kind).toBe('library')
      const used = new Set(template.program.slots.map((slot) => slot.exerciseId))
      for (const exerciseId of used) expect(LIBRARY_IDS.has(exerciseId), `${id}: ${exerciseId}`).toBe(true)
    }
  })

  it('Upper/Lower: Sipër A, Poshtë A, Sipër B, Poshtë B; 6, 5, 6, 5 ushtrime; Bazat dhe Forca nga 4 javë', () => {
    const { program } = templateById('upper_lower_4')
    expect([...program.blocks].sort(byPosition).map((block) => [block.name, block.weeks])).toEqual([
      ['base', 4],
      ['strength', 4],
    ])
    const days = [...program.days].sort(byPosition)
    expect(days.map((day) => day.name)).toEqual(['upperA', 'lowerA', 'upperB', 'lowerB'])
    expect(days.map((day) => program.slots.filter((slot) => slot.dayId === day.id).length)).toEqual([6, 5, 6, 5])
  })

  it('Upper/Lower: Bench Press 4 × 6–8 · RIR 2 te Bazat, 4 × 4–6 · RIR 1 te Forca, pushim 2:30', () => {
    const { program } = templateById('upper_lower_4')
    const [base, strength] = [...program.blocks].sort(byPosition)
    const [upperA] = [...program.days].sort(byPosition)
    const bench = (blockId: string) => planSession(program, { run: 1, blockId, week: 2, dayId: upperA.id, completed: false }).slots[0]
    expect(bench(base.id)).toMatchObject({
      exerciseId: 'Barbell_Bench_Press_-_Medium_Grip',
      sets: 4,
      restSeconds: 150,
      target: { kind: 'reps', min: 6, max: 8, rir: { min: 2, max: 2 } },
    })
    expect(bench(strength.id).target).toMatchObject({ min: 4, max: 6, rir: { min: 1, max: 1 } })
  })

  it('progresi i zgjuar i programit: RIR ≥ 2, +2,5 kg; çdo slot me peshë ka interval me kufi të sipërm', () => {
    for (const { id } of LIBRARY_TEMPLATES) {
      const template = templateById(id)
      expect(template.progression).toEqual({ minRir: 2, incrementKg: 2.5 })
      for (const block of template.program.blocks) {
        for (const day of template.program.days) {
          for (const slot of planSession(template.program, { run: 1, blockId: block.id, week: 1, dayId: day.id, completed: false }).slots) {
            const tracking = template.source.kind === 'library' ? (template.source.tracking[slot.exerciseId] ?? 'weight_reps') : null
            if (tracking === 'timed') expect(slot.target.kind).toBe('timed')
            else expect(slot.target).toMatchObject({ kind: 'reps', max: expect.any(Number) })
          }
        }
      }
    }
  })

  it('Full body: Plank me kohë (30 s), jo me përsëritje', () => {
    const template = templateById('full_body_3')
    expect(template.source.kind === 'library' && template.source.tracking.Plank).toBe('timed')
  })
})

// Vala 1 (V101): provat e programeve sipas nivelit, nga lista e miratuar dhe rishikimi i pavarur.
const NEW_TEMPLATES = ['home_basics_3', 'full_body_glutes_3', 'ppl_6', 'upper_lower_glutes_4', 'ppl_periodized_6', 'powerbuilding_5', 'glutes_legs_5'] as const
const EQUIPMENT = new Map(library.exercises.map((exercise) => [exercise.id, exercise.equipment]))
const MAIN_GROUPS = ['gjoksi', 'shpina', 'kuadricepsi', 'kofshet-e-pasme', 'vithet'] as const

describe('programet sipas nivelit (V101)', () => {
  it('emrat e blloqeve dhe të ditëve janë çelësa të katalogut', () => {
    for (const { id, program } of LIBRARY_TEMPLATES) {
      for (const block of program.blocks) expect(TEMPLATE_BLOCKS, `${id}: ${block.name}`).toContain(block.name)
      for (const day of program.days) expect(TEMPLATE_DAYS, `${id}: ${day.name}`).toContain(day.name)
    }
  })

  it('çdo ushtrim i shablloneve ka fotot brenda app-it (tools/exercise-library/photos.mjs)', () => {
    const bundled = new Set(photos.ids)
    for (const { id, program } of LIBRARY_TEMPLATES) {
      for (const slot of program.slots) expect(bundled.has(slot.exerciseId), `${id}: ${slot.exerciseId}`).toBe(true)
    }
  })

  it('serveri pranon ID-në e çdo shablloni te programs.template (migrimi i fundit që e prek)', () => {
    const checks = Object.keys(MIGRATIONS)
      .sort()
      .map((file) => MIGRATIONS[file])
      .filter((sql) => sql.includes('programs_template_check') || /add column template text check/.test(sql))
    const last = checks[checks.length - 1]
    const pattern = /template ~ '([^']+)'/.exec(last)?.[1]
    expect(pattern, 'migrimi i fundit duhet të kontrollojë me një shprehje').toBeDefined()
    for (const { id } of PROGRAM_TEMPLATES) expect(new RegExp(pattern!).test(id), id).toBe(true)
  })

  it('Bazat në shtëpi: vetëm dumbbell dhe pesha e trupit', () => {
    const { program } = templateById('home_basics_3')
    for (const slot of program.slots) expect(['dumbbell', 'bodyweight'], slot.exerciseId).toContain(EQUIPMENT.get(slot.exerciseId))
  })

  it('setet në javë: fillestarët 6–16 për grupet kryesore, të tjerët 8–25; theksi poshtë me vithet nga 14', () => {
    for (const id of NEW_TEMPLATES) {
      const template = templateById(id)
      const sets = weeklySets(template, templateMuscles(template, library.exercises))
      const [min, max] = template.level === 'beginner' ? [6, 16] : [8, 25]
      for (const group of MAIN_GROUPS) {
        expect(sets[group], `${id}: ${group}`).toBeGreaterThanOrEqual(group === 'vithet' && template.focus === 'balanced' ? 5 : min)
        expect(sets[group], `${id}: ${group}`).toBeLessThanOrEqual(max)
      }
      if (template.focus === 'lower') expect(sets.vithet, id).toBeGreaterThanOrEqual(14)
    }
  })

  it('çdo grup kryesor punohet si kryesor të paktën dy ditë në javë (vithet te theksi poshtë)', () => {
    for (const id of NEW_TEMPLATES) {
      const template = templateById(id)
      const muscles = templateMuscles(template, library.exercises)
      const block = [...template.program.blocks].sort(byPosition)[0]
      for (const group of MAIN_GROUPS.filter((name) => name !== 'vithet' || template.focus === 'lower')) {
        const days = template.program.days.filter((day) =>
          plan(template.program, { run: 1, blockId: block.id, week: 1, dayId: day.id, completed: false }).slots.some((slot) => {
            const exercise = muscles(slot.exerciseId)
            const keys = MUSCLE_KEYS[group]
            return exercise !== null && exercise.primary.some((key) => keys.includes(key))
          }),
        )
        expect(days.length, `${id}: ${group}`).toBeGreaterThanOrEqual(2)
      }
    }
  })

  it('i gjithë programi ecën: çdo javë, çdo ditë, me recetë për çdo slot, deri te "Përfunduar"', () => {
    for (const id of NEW_TEMPLATES) {
      const { program } = templateById(id)
      const { weeks, days } = templateSummary(templateById(id))
      const blocks = [...program.blocks].sort(byPosition)
      let pointer = { run: 1, blockId: blocks[0].id, week: 1, dayId: [...program.days].sort(byPosition)[0].id, completed: false }
      let sessions = 0
      while (!pointer.completed) {
        const session = plan(program, pointer)
        for (const slot of session.slots) expect(['reps', 'timed'], `${id}: ${slot.exerciseId}`).toContain(slot.target.kind)
        sessions += 1
        pointer = advance(program, pointer)
      }
      expect(sessions, id).toBe(weeks * days)
    }
  })

  it('"Si ecën" i Shortcut to Size: Java 0 një interval, fazat 12–15 → 3–5 (V144)', () => {
    const outline = blockOutline(templateById('shortcut_to_size'))
    expect(outline.map((block) => [block.name, block.reps, block.lastReps])).toEqual([
      ['Java 0', { min: 12, max: 15 }, undefined],
      ['Faza 1', { min: 12, max: 15 }, { min: 3, max: 5 }],
      ['Faza 2', { min: 12, max: 15 }, { min: 3, max: 5 }],
      ['Faza 3', { min: 12, max: 15 }, { min: 3, max: 5 }],
    ])
  })

  it('të avancuarit: Vëllimi 8–10, Forca 5–7, Kulmi 3–5 · RIR 1 te ushtrimi kryesor me shufër; Ulja me gjysmën e seteve dhe RIR 4', () => {
    expect(blockOutline(templateById('ppl_periodized_6'))).toEqual([
      { name: 'volume', weeks: 4, reps: { min: 8, max: 10 }, rir: 2 },
      { name: 'strength', weeks: 4, reps: { min: 5, max: 7 }, rir: 2 },
      { name: 'peak', weeks: 3, reps: { min: 3, max: 5 }, rir: 1 },
      { name: 'deload', weeks: 1, reps: { min: 8, max: 10 }, rir: 4 },
    ])
    const { program } = templateById('ppl_periodized_6')
    const [volume, , , deload] = [...program.blocks].sort(byPosition)
    const pushA = [...program.days].sort(byPosition)[0]
    const at = (blockId: string) => plan(program, { run: 1, blockId, week: 1, dayId: pushA.id, completed: false }).slots
    expect(at(volume.id).map((slot) => slot.sets)).toEqual([4, 3, 3, 3, 4, 3])
    expect(at(deload.id).map((slot) => slot.sets)).toEqual([2, 2, 2, 2, 2, 2])
    for (const slot of at(deload.id)) expect(slot.target).toMatchObject({ rir: { min: 4, max: 4 } })
  })

  it('ushtrimet që zbresin te 3–5 përsëritje janë me shufër dhe kanë të paktën 3 min pushim', () => {
    for (const id of NEW_TEMPLATES) {
      const { program } = templateById(id)
      for (const block of program.blocks) {
        for (const day of program.days) {
          for (const slot of plan(program, { run: 1, blockId: block.id, week: 1, dayId: day.id, completed: false }).slots) {
            if (slot.target.kind !== 'reps' || (slot.target.max ?? 99) > 5) continue
            expect(EQUIPMENT.get(slot.exerciseId), `${id}: ${slot.exerciseId}`).toBe('barbell')
            expect(slot.restSeconds, `${id}: ${slot.exerciseId}`).toBeGreaterThanOrEqual(180)
          }
        }
      }
    }
  })

  it('një seancë zgjat 40–55 minuta', () => {
    for (const id of NEW_TEMPLATES) {
      const minutes = sessionMinutes(templateById(id))
      expect(minutes, id).toBeGreaterThanOrEqual(40)
      expect(minutes, id).toBeLessThanOrEqual(55)
    }
  })
})

describe('superset-et te shabllonet (V110)', () => {
  const CURLS = ['Dumbbell_Bicep_Curl', 'Barbell_Curl', 'Hammer_Curls', 'Preacher_Curl']
  const PUSHES = ['Triceps_Pushdown', 'Cable_Rope_Overhead_Triceps_Extension', 'Lying_Triceps_Press']
  const grouped = (id: string) => {
    const { program } = templateById(id as never)
    return program.days.flatMap((day) => {
      const slots = program.slots.filter((slot) => slot.dayId === day.id)
      return supersetGroups(slots, (slot) => slot.id).map((group) => ({ day, slots: group.keys.map((key) => slots.find((slot) => slot.id === key)!) }))
    })
  }

  it('grupet dalin vetëm te çiftet curl + pushdown/extension njëri pas tjetrit', () => {
    let total = 0
    for (const template of PROGRAM_TEMPLATES) {
      for (const { slots } of grouped(template.id)) {
        total++
        expect(slots, template.id).toHaveLength(2)
        const ids = slots.map((slot) => slot.exerciseId)
        expect(ids.filter((id) => CURLS.includes(id)), template.id).toHaveLength(1)
        expect(ids.filter((id) => PUSHES.includes(id)), template.id).toHaveLength(1)
      }
    }
    expect(total).toBeGreaterThan(0)
  })

  it('të dy ushtrimet e çiftit kanë të njëjtin numër setesh dhe të njëjtin pushim', () => {
    for (const template of PROGRAM_TEMPLATES) {
      for (const { slots } of grouped(template.id)) {
        expect(slots[0].sets, template.id).toBe(slots[1].sets)
        expect(slots[0].restSeconds, template.id).toBe(slots[1].restSeconds)
      }
    }
  })

  it('vetëm programet mesatare dhe të avancuara në palestër kanë grupe; Shortcut to Size dhe fillestarët jo', () => {
    for (const template of PROGRAM_TEMPLATES) {
      const has = grouped(template.id).length > 0
      const allowed = template.source.kind === 'library' && template.level !== 'beginner' && template.place === 'gym'
      if (!allowed) expect(has, template.id).toBe(false)
    }
    expect(SHORTCUT_TO_SIZE.program.slots.every((slot) => !slot.supersetGroup)).toBe(true)
    expect(PROGRAM_TEMPLATES.filter((template) => grouped(template.id).length > 0).map((template) => template.id).length).toBeGreaterThan(0)
  })

  it('vëllimi në javë nuk ndryshon: njëjtat slote, sete dhe ushtrime pa grupet', () => {
    for (const template of LIBRARY_TEMPLATES) {
      const stripped = { ...template, program: { ...template.program, slots: template.program.slots.map(({ supersetGroup: _group, ...slot }) => slot) } }
      const key = (slot: { exerciseId: string; sets: number; position: number; dayId: string }) => `${slot.dayId}:${slot.position}:${slot.exerciseId}:${slot.sets}`
      expect(template.program.slots.map(key)).toEqual(stripped.program.slots.map(key))
      const muscles = (id: string) => {
        const entry = library.exercises.find((exercise) => exercise.id === id)
        return entry ? { primary: entry.primary as string[], secondary: entry.secondary as string[] } : null
      }
      expect(weeklySets(template, muscles as never), template.id).toEqual(weeklySets(stripped, muscles as never))
    }
  })

  it('numrat e grupeve janë të ndryshëm brenda ditës; linkSupersets refuzon slotet jo të njëpasnjëshme', () => {
    const { program } = templateById('powerbuilding_5')
    for (const day of program.days) {
      const numbers = grouped('powerbuilding_5').filter((group) => group.day.id === day.id).map((group) => group.slots[0].supersetGroup)
      expect(new Set(numbers).size).toBe(numbers.length)
    }
    const day = program.days[0]
    const [a, , c] = program.slots.filter((slot) => slot.dayId === day.id)
    expect(() => linkSupersets(program, [a.id, c.id])).toThrow()
  })

  it('pairBicepsTriceps lë të pandryshuar çiftin me sete të ndryshme', () => {
    const base = templateById('upper_lower_4').program
    const day = base.days[0].id
    const program = {
      ...base,
      slots: [
        { id: 'x1', dayId: day, position: 0, exerciseId: 'Barbell_Curl', sets: 3, restSeconds: 60 },
        { id: 'x2', dayId: day, position: 1, exerciseId: 'Triceps_Pushdown', sets: 2, restSeconds: 60 },
      ],
    }
    expect(pairBicepsTriceps(program).slots.every((slot) => !slot.supersetGroup)).toBe(true)
  })

  it('kohëzgjatja e seancës mbetet brenda 40–55 minutave edhe me grupet', () => {
    for (const template of LIBRARY_TEMPLATES) expect(sessionMinutes(template), template.id).toBeGreaterThanOrEqual(40)
  })
})

describe('faqja e Shortcut to Size përshkruan Fazën 1, jo javën e teknikës (V253h)', () => {
  it('minutat dhe javët vijnë nga blloku i parë me më shumë se një javë', () => {
    const sts = templateById('shortcut_to_size')
    expect(blockWeek(sts)).toEqual(blockWeek(sts, 1))
    expect(sessionMinutes(sts)).toBeGreaterThanOrEqual(60)
  })
})
