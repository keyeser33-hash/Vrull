import { FOREIGN_KEYS, NATURAL_KEYS, type NaturalTable } from './natural-keys'
import { TABLES } from './tables'

// Çelësat natyrorë (V119) dhe çelësat e huaj që tregojnë rreshtat e tyre duhet të jenë ata të migrimeve: një indeks unik
// ose një `references` i ri pa hyrjen e vet këtu do të linte një rresht të refuzuar përgjithmonë, ose një set që tregon një ushtrim të fshirë.
const migrations = import.meta.glob<string>('../../supabase/migrations/*.sql', {
  query: '?raw',
  import: 'default',
  eager: true,
})
const sql = Object.keys(migrations)
  .sort()
  .map((file) => migrations[file])
  .join('\n')

const natural = Object.keys(NATURAL_KEYS) as NaturalTable[]

/** Grupi i parë me kllapa të balancuara pas `start`, dhe teksti pas tij. */
function balanced(text: string, start: number) {
  const open = text.indexOf('(', start)
  let depth = 0
  for (let index = open; index < text.length; index++) {
    if (text[index] === '(') depth += 1
    if (text[index] === ')') depth -= 1
    if (depth === 0) return { inside: text.slice(open + 1, index), rest: text.slice(index + 1) }
  }
  throw new Error('Kllapa pa mbyllje')
}

/** Ndan sipas presjeve të nivelit të parë (jo brenda coalesce(...)). */
function topLevelParts(text: string) {
  const parts: string[] = []
  let depth = 0
  let current = ''
  for (const char of text) {
    if (char === '(') depth += 1
    if (char === ')') depth -= 1
    if (char === ',' && depth === 0) {
      parts.push(current)
      current = ''
    } else current += char
  }
  return [...parts, current].map((part) => part.trim())
}

function uniqueIndex(table: string) {
  const statements = [...sql.matchAll(new RegExp(`create unique index \\w+ on public\\.${table}\\b([\\s\\S]*?);`, 'g'))]
  expect(statements, `një indeks unik për ${table}`).toHaveLength(1)
  const { inside, rest } = balanced(statements[0][1], 0)
  const columns = topLevelParts(inside).map((part) => part.match(/^coalesce\((\w+)/)?.[1] ?? part)
  return { columns, where: rest.trim() }
}

describe('çelësat natyrorë (V119)', () => {
  it('përputhen me indekset unike të migrimeve, dhe rreshti i fshirë nuk e zë çelësin', () => {
    for (const table of natural) {
      const index = uniqueIndex(table)
      expect(index.columns, table).toEqual([...NATURAL_KEYS[table].columns])
      expect(index.where, table).toContain('deleted_at is null')
    }
    // Ushtrimet e përdoruesit (pa library_id) nuk kanë çelës.
    expect(uniqueIndex('exercises').where).toContain('library_id is not null')
    expect(NATURAL_KEYS.exercises.nullable ?? []).not.toContain('library_id')
  })

  it('çelësat e huaj që tregojnë këto tabela përputhen me migrimet', () => {
    const found: string[] = []
    for (const [, child, body] of sql.matchAll(/create table public\.(\w+) \(([\s\S]*?)\n\);/g)) {
      if (!TABLES.includes(child as never)) continue
      for (const [, column, parent] of body.matchAll(/^\s*(\w+) uuid[^\n]*references public\.(\w+)/gm)) {
        if (natural.includes(parent as NaturalTable)) found.push(`${parent} ← ${child}.${column}`)
      }
    }
    for (const [, child, column, parent] of sql.matchAll(/alter table public\.(\w+)\s+add column (\w+) uuid[^;]*?references public\.(\w+)/g)) {
      if (natural.includes(parent as NaturalTable)) found.push(`${parent} ← ${child}.${column}`)
    }
    const declared = natural.flatMap((parent) => FOREIGN_KEYS[parent].map(({ table, column }) => `${parent} ← ${table}.${column}`))
    expect(declared.sort()).toEqual(found.sort())
  })
})
