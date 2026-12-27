import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { parseProgramFile, programFileName } from '@/files/program-file'
import { createDatabase } from './db'
import { addProgramFile, buildProgramFile } from './program-file'
import { createFromTemplate, type TemplateNames } from './program-editor'
import { createLocalStore } from './store'

// Programi si skedar (V236c): nga një telefon te tjetri pa humbur planin dhe pa të dhënat e përdoruesit, dhe
// skedarët e gabuar ose më të rinj.

const NAMES = { program: { full_body_3: 'Full body 3', shortcut_to_size: 'Shortcut to Size' }, block: {}, day: {} } as unknown as TemplateNames
const phone = () => createLocalStore(createDatabase(`file-${crypto.randomUUID()}`), { userId: () => crypto.randomUUID() })

describe('programi si skedar', () => {
  it.each(['full_body_3', 'shortcut_to_size'] as const)('%s: i njëjti plan te telefoni tjetër, pa id a shënime', async (template) => {
    const a = phone()
    const programId = await createFromTemplate(a, template, NAMES)
    const [exercise] = await a.all('exercises')
    await a.put('exercises', { id: exercise.id, notes: 'sekret', video_url: 'https://example.com/v' })
    const file = (await buildProgramFile(a, programId))!
    const text = JSON.stringify(file)
    expect(text).not.toContain('sekret')
    expect(text).not.toContain('example.com')
    for (const row of [...(await a.all('program_slots')), ...(await a.all('exercises'))]) expect(text).not.toContain(row.id)

    const parsed = parseProgramFile(text)
    expect(parsed).toEqual({ ok: true, file })
    const b = phone()
    const copy = await addProgramFile(b, file)
    expect(await b.get('programs', copy)).toMatchObject({ name: file.name, draft: true, template, source: 'custom' })
    expect(await buildProgramFile(b, copy)).toEqual(file)
    expect(file.slots.length).toBeGreaterThan(8)
  })

  it('një ushtrim i panjohur shtohet si i vet, me muskujt e tij; i njohuri nuk dyfishohet', async () => {
    const file = {
      format: 'vrull-program',
      version: 1,
      name: 'Imi',
      blocks: [{ name: 'Blloku 1', weeks: 4 }],
      days: [{ name: 'Dita 1' }],
      exercises: [{ libraryId: null, name: 'Zzyzx Press', equipment: 'cable', tracking: 'weight_reps', primaryMuscles: ['triceps_brachii', 'sekret'], secondaryMuscles: [] }],
      slots: [{ day: 0, exercise: 0, sets: 3, restSeconds: 90, superset: null }],
      rules: [],
      sets_done: [{ weight_kg: 100 }],
    }
    const parsed = parseProgramFile(JSON.stringify(file))
    if (!parsed.ok) throw new Error(parsed.problem)
    const store = phone()
    await addProgramFile(store, parsed.file)
    await addProgramFile(store, parsed.file)
    const exercises = await store.all('exercises')
    expect(exercises.map((row) => [row.name, row.primary_muscles])).toEqual([['Zzyzx Press', ['triceps_brachii']]])
    expect(await store.all('set_logs')).toEqual([])
    expect(await store.all('programs')).toHaveLength(2)
  })

  it('thotë pse një skedar nuk hapet', () => {
    const base = { format: 'vrull-program', version: 1, name: 'x', blocks: [{ name: 'b', weeks: 1 }], days: [{ name: 'd' }], exercises: [], slots: [], rules: [] }
    const problem = (value: unknown) => {
      const result = parseProgramFile(typeof value === 'string' ? value : JSON.stringify(value))
      return result.ok ? 'ok' : result.problem
    }
    expect(problem(base)).toBe('ok')
    expect(problem('jo json')).toBe('not_json')
    expect(problem({ app: 'Vrull', tables: {} })).toBe('not_program')
    expect(problem([1])).toBe('not_program')
    expect(problem({ ...base, version: 2 })).toBe('newer')
    expect(problem({ ...base, blocks: [] })).toBe('broken')
    expect(problem({ ...base, blocks: [{ name: 'b', weeks: 99 }] })).toBe('broken')
    expect(problem({ ...base, slots: [{ day: 0, exercise: 0, sets: 3, restSeconds: 90 }] })).toBe('broken')
    const slot = { ...base, exercises: [{ name: 'e', equipment: 'other', tracking: 'weight_reps' }], slots: [{ day: 0, exercise: 0, sets: 3, restSeconds: 90 }] }
    expect(problem(slot)).toBe('ok')
    expect(problem({ ...slot, rules: [{ slot: 0, prescription: { type: 'rep_ladder', ladder: [] } }] })).toBe('broken')
    expect(problem({ ...slot, rules: [{ slot: 0 }, { slot: 0 }] })).toBe('broken')
    expect(problem('x'.repeat(3 * 1024 * 1024))).toBe('too_big')
  })

  it('emri i skedarit', () => {
    expect(programFileName('Push / Pull: 3?')).toBe('Push Pull 3.vrull.json')
    expect(programFileName('  ')).toBe('programi.vrull.json')
  })
})
