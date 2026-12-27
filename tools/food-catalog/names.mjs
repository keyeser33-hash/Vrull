// Emrat shqip të pjesës tjetër të Listës (V257): `names/sq.json`, { id: emri }, për ushqimet jashtë të zakonshmeve, që ata
// e kanë emrin te `common/*.json`. Hyjnë te skedari i app-it me `name_sq_checked` 0, si të zakonshmet para Adminit.
//
// Përdorimi (pa shkarkuar burimet, mbi skedarët që janë te app-i):
//   node tools/food-catalog/names.mjs src/catalog/data [names/sq.json]
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

export const DEFAULT_NAMES = join(dirname(fileURLToPath(import.meta.url)), 'names', 'sq.json')
export const MAX_LENGTH = 70

export const loadNames = (path = DEFAULT_NAMES) => (existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {})

/** Shenja e emrave: telefoni e rilexon pjesën e madhe kur ndryshon, edhe pa version të ri të Listës (versioni i takon Adminit, V134). */
export const namesMark = (names) => (Object.keys(names).length === 0 ? null : createHash('sha256').update(JSON.stringify(Object.entries(names).sort())).digest('hex').slice(0, 12))

const plain = (name) => name.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/**
 * Gabimet e emrave kundrejt rreshtave ({ id, name_sq, common_rank }): ID që mungon ose që e ka emrin te të zakonshmet, emër
 * bosh, i gjatë ose me hapësira të tepërta, dhe i njëjti emër për dy ushqime.
 */
export function validateNames(names, rows) {
  const byId = new Map(rows.map((row) => [row.id, row]))
  const taken = new Map(rows.filter((row) => row.common_rank != null && row.name_sq).map((row) => [plain(row.name_sq), row.id]))
  const errors = []
  for (const [id, name] of Object.entries(names)) {
    const row = byId.get(id)
    if (!row) errors.push(`${id}: nuk është te Lista`)
    else if (row.common_rank != null) errors.push(`${id}: e ka emrin te të zakonshmet`)
    if (typeof name !== 'string' || name.trim() === '' || name !== name.trim() || /\s{2,}|[\t\n]/.test(name)) errors.push(`${id}: emër i pavlefshëm`)
    else if (name.length > MAX_LENGTH) errors.push(`${id}: emër mbi ${MAX_LENGTH} shkronja`)
    else {
      const other = taken.get(plain(name))
      if (other) errors.push(`${id}: "${name}" e ka edhe ${other}`)
      taken.set(plain(name), id)
    }
  }
  return errors
}

/** Rreshtat e ndërtimit me emrat e tyre shqip. */
export function withNames(rows, names) {
  const errors = validateNames(names, rows)
  if (errors.length) throw new Error(`Emrat shqip nuk kalojnë kontrollin:\n${errors.join('\n')}`)
  return rows.map((row) => (names[row.id] ? { ...row, name_sq: names[row.id], name_sq_checked: false } : row))
}

/** Vendos emrat mbi skedarin e gatshëm `foods-rest.json` (tuple); kthen skedarin e ri dhe sa emra ka. */
export function nameFile(file, common, names) {
  const at = (name) => file.fields.indexOf(name)
  const row = (tuple) => ({ id: file.idPrefixes[tuple[at('source')]] + tuple[at('source_id')], name_sq: tuple[at('name_sq')] ?? null, common_rank: tuple[at('common_rank')] ?? null })
  const errors = validateNames(names, [...common.rows, ...file.rows].map(row))
  if (errors.length) throw new Error(`Emrat shqip nuk kalojnë kontrollin:\n${errors.join('\n')}`)
  const rows = file.rows.map((tuple) => {
    const name = names[row(tuple).id]
    // Pa emër, bishti shkurtohet si te `encodeRow`; me emër, fushat para tij plotësohen me null.
    const base = tuple.slice(0, at('name_sq'))
    if (!name) {
      while (base.length > 0 && (base.at(-1) == null || (Array.isArray(base.at(-1)) && base.at(-1).length === 0))) base.pop()
      return base
    }
    while (base.length < at('name_sq')) base.push(base.length === at('portions') ? [] : null)
    return [...base, name, 0]
  })
  return { ...file, names: namesMark(names), rows }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [dir, path] = process.argv.slice(2)
  if (!dir) {
    console.error('Përdorimi: node tools/food-catalog/names.mjs <dosja e skedarëve të app-it> [names/sq.json]')
    process.exit(2)
  }
  const read = (name) => JSON.parse(readFileSync(join(dir, name), 'utf8'))
  const names = loadNames(path)
  const text = JSON.stringify(nameFile(read('foods-rest.json'), read('foods-common.json'), names))
  const meta = read('foods-meta.json')
  meta.rest = { ...meta.rest, bytes: Buffer.byteLength(text), gzipBytes: gzipSync(text).length }
  meta.names = { mark: namesMark(names), count: Object.keys(names).length }
  writeFileSync(join(dir, 'foods-rest.json'), text)
  writeFileSync(join(dir, 'foods-meta.json'), `${JSON.stringify(meta, null, 2)}\n`)
  console.log(`${meta.names.count} emra shqip, pjesa tjetër ${(meta.rest.bytes / 1024).toFixed(0)} kB (gzip ${(meta.rest.gzipBytes / 1024).toFixed(0)} kB)`)
}
