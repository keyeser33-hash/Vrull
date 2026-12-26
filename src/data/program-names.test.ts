import { describe, expect, it } from 'vitest'
import { programBlockName, programDayName, programName, programWeekLabel } from '@/i18n/domain'
import { i18nFor, type T } from '@/i18n'
import { isTechniqueBlock, SHORTCUT_TO_SIZE } from '@/program/shortcut-to-size'
import { PROGRAM_TEMPLATES, type TemplateId } from '@/program/templates'
import { createDatabase } from './db'
import { templateOf } from './program-template'
import { addBlock, addDay, copyBlock, createBlankProgram, createFromTemplate, duplicateProgram, renameDay, renameProgram, type TemplateNames, updateBlock } from './program-editor'
import { createLocalStore } from './store'
import { ensureShortcutToSize } from './training'

// Emrat e programit në dy gjuhë (V224f): përkthehet vetëm një emër i vetë shabllonit që përdoruesi s'e ka shkruar.

const USER = '11111111-1111-4111-8111-111111111111'
const setup = () => createLocalStore(createDatabase(`names-${crypto.randomUUID()}`), { userId: () => USER })

const sq = i18nFor('sq').t
const en = i18nFor('en').t
const LANGS = [
  [sq, en],
  [en, sq],
]

/** Si `useTemplateNames` i ekraneve. */
function names(t: T): TemplateNames {
  const text = t as unknown as (key: string) => string
  const localized = PROGRAM_TEMPLATES.filter((template) => template.localized)
  const of = (kind: 'block' | 'day') =>
    Object.fromEntries(localized.flatMap(({ program }) => (kind === 'block' ? program.blocks : program.days).map(({ name }) => [name, text(`builder.template.${kind}.${name}`)])))
  return {
    program: Object.fromEntries(PROGRAM_TEMPLATES.map(({ id }) => [id, id === 'shortcut_to_size' ? SHORTCUT_TO_SIZE.name : text(`builder.template.name.${id}`)])) as Record<TemplateId, string>,
    block: of('block'),
    day: of('day'),
  }
}

/** Emrat e programit siç i tregojnë ekranet në gjuhën `t`, nga rreshtat e bazës. */
async function shown(store: ReturnType<typeof setup>, programId: string, t: T) {
  const row = (await store.get('programs', programId))!
  const template = templateOf(row)
  const list = async (table: 'program_blocks' | 'program_days') => (await store.where(table, 'program_id', programId)).sort((a, b) => Number(a.position) - Number(b.position))
  return {
    program: programName(t, String(row.name), template),
    blocks: (await list('program_blocks')).map((block) => programBlockName(t, String(block.name), template)),
    days: (await list('program_days')).map((day) => programDayName(t, String(day.name), template)),
  }
}

const first = async (store: ReturnType<typeof setup>, table: 'program_blocks' | 'program_days', programId: string) =>
  (await store.where(table, 'program_id', programId)).sort((a, b) => Number(a.position) - Number(b.position))[0]

describe('emrat e programit', () => {
  it.each(PROGRAM_TEMPLATES.map((template) => template.id))('%s: i krijuar në njërën gjuhë del i tëri në tjetrën, edhe kopja', async (id) => {
    const template = PROGRAM_TEMPLATES.find((candidate) => candidate.id === id)!
    for (const [from, to] of LANGS) {
      const store = setup()
      const programId = await createFromTemplate(store, id, names(from))
      const expected = template.localized
        ? {
            program: names(to).program[id],
            blocks: template.program.blocks.map((block) => names(to).block[block.name]),
            days: template.program.days.map((day) => names(to).day[day.name]),
          }
        : {
            program: SHORTCUT_TO_SIZE.name,
            blocks: template.program.blocks.map((block) => programBlockName(to, block.name, id)),
            days: template.program.days.map((day) => programDayName(to, day.name, id)),
          }
      expect(await shown(store, programId, to)).toEqual(expected)
      const copy = await duplicateProgram(store, programId, 'Kopja')
      expect(await shown(store, copy, to)).toEqual({ ...expected, program: 'Kopja' })
    }
  })

  it.each([
    ['full_body_3', ['Glutes', 'Deload', 'Push', 'Upper A', 'Mass', 'Faza 1', 'Këmbë, bark']],
    ['glutes_legs_5', ['Glutes', 'Vithet', 'Deload', 'Faza 1']],
    ['shortcut_to_size', ['Glutes', 'Deload', 'Faza 2', 'Week 0', 'Këmbë, bark']],
    [null, ['Glutes', 'Deload', 'Faza 1', 'Java 0', 'Këmbë, bark']],
  ] as const)('%s: emri që shkruan përdoruesi mbetet siç u shkrua, në të dyja gjuhët', async (id, typed) => {
    const store = setup()
    const programId = id ? await createFromTemplate(store, id, names(sq)) : await createBlankProgram(store, { program: 'Imi', block: 'Blloku 1', day: 'Dita 1' })
    const day = await first(store, 'program_days', programId)
    const block = await first(store, 'program_blocks', programId)
    for (const name of typed) {
      await renameDay(store, day.id, ` ${name} `)
      await updateBlock(store, block.id, { name })
      await renameProgram(store, programId, name)
      for (const t of [sq, en]) {
        const view = await shown(store, programId, t)
        expect([view.program, view.blocks[0], view.days[0]]).toEqual([name, name, name])
      }
    }
  })

  it('Shortcut to Size i vjetër (pa template, me source) përkthehet, dhe kopja e tij e merr shabllonin', async () => {
    const store = setup()
    const old = await ensureShortcutToSize(store)
    expect((await store.get('programs', old.id))!.template ?? null).toBeNull()
    expect((await shown(store, old.id, en)).blocks).toEqual(['Week 0', 'Phase 1', 'Phase 2', 'Phase 3'])
    const copy = await duplicateProgram(store, old.id, 'Kopja')
    expect((await shown(store, copy, en)).days).toEqual((await shown(store, old.id, en)).days)
    expect((await store.get('programs', copy))!.source).toBe('custom')
  })

  it('blloku i teknikës i riemëruar dhe i kthyer te "Java 0" mbetet blloku i teknikës', async () => {
    const store = setup()
    const programId = await createFromTemplate(store, 'shortcut_to_size', names(sq))
    const block = await first(store, 'program_blocks', programId)
    await updateBlock(store, block.id, { name: 'Java 0' })
    const saved = String((await store.get('program_blocks', block.id))!.name)
    expect(isTechniqueBlock(saved)).toBe(true)
    expect(programWeekLabel(en, { blockName: saved, blockWeeks: 1, week: 1, run: 1 }, 'shortcut_to_size')).toBe('Java 0')
  })

  it('kopja mban progresin e zgjuar dhe përshkrimin e programit', async () => {
    const store = setup()
    const programId = await createFromTemplate(store, 'glutes_legs_5', names(sq))
    await store.put('programs', { id: programId, description: 'Plani im' })
    const copy = await duplicateProgram(store, programId, 'Kopja')
    expect(await store.get('programs', copy)).toMatchObject({ template: 'glutes_legs_5', progression: { minRir: 2, incrementKg: 2.5 }, description: 'Plani im', source: 'custom' })
  })

  it('kopja e bllokut merr emrin që i jep ekrani', async () => {
    const store = setup()
    const programId = await createBlankProgram(store, { program: 'Imi', block: 'Blloku 1', day: 'Dita 1' })
    await addBlock(store, programId, { name: 'Tjetri', weeks: 2 })
    await addDay(store, programId, 'Dita 2')
    const block = await first(store, 'program_blocks', programId)
    const copy = await copyBlock(store, block.id, 'Block 1 (copy)')
    expect((await store.get('program_blocks', copy))!.name).toBe('Block 1 (copy)')
  })
})
