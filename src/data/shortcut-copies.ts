import { SHORTCUT_TO_SIZE } from '@/program/shortcut-to-size'
import { templateOf } from './program-template'
import type { LocalStore } from './store'

// Kopjet e vjetra të Shortcut to Size (V253i), të bëra para se kopja ta mbante `programs.template`: njihen nga
// përmbajtja (të katër ditët dhe çdo bllok me emrat e vetë shabllonit) dhe marrin vetëm shabllonin, që emrat të dalin
// në gjuhën e app-it. Asgjë tjetër nuk ndryshon.

const DAYS = new Set(SHORTCUT_TO_SIZE.program.days.map((day) => day.name))
const BLOCKS = new Set(SHORTCUT_TO_SIZE.program.blocks.map((block) => block.name))

export async function markShortcutCopies(store: LocalStore) {
  const [programs, blocks, days] = await Promise.all([store.all('programs'), store.all('program_blocks'), store.all('program_days')])
  for (const program of programs) {
    if (templateOf(program) !== null || program.source !== 'custom') continue
    const names = (rows: typeof blocks) => rows.filter((row) => row.program_id === program.id).map((row) => String(row.name).trim())
    const ownDays = names(days)
    const ownBlocks = names(blocks)
    const same = ownDays.length === DAYS.size && new Set(ownDays).size === DAYS.size && ownDays.every((name) => DAYS.has(name)) && ownBlocks.length > 1 && ownBlocks.every((name) => BLOCKS.has(name))
    if (same) await store.put('programs', { id: program.id, template: 'shortcut_to_size' })
  }
}
