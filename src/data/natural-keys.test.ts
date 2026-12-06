import { FOREIGN_KEYS, isNaturalTable, NATURAL_KEYS, type NaturalTable, naturalRowId, sameUniqueKey, UNIQUE_FOREIGN_KEYS, UNIQUE_KEYS, type UniqueTable, uniqueKey } from './natural-keys'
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

function uniqueIndexes(table: string) {
  const statements = [...sql.matchAll(new RegExp(`create unique index \\w+ on public\\.${table}\\b([\\s\\S]*?);`, 'g'))]
  return statements.map((statement) => {
    const { inside, rest } = balanced(statement[1], 0)
    const columns = topLevelParts(inside).map((part) => part.match(/^coalesce\((\w+)/)?.[1] ?? part)
    return { columns, where: rest.trim() }
  })
}

function uniqueIndex(table: string) {
  const indexes = uniqueIndexes(table)
  expect(indexes, `një indeks unik për ${table}`).toHaveLength(1)
  return indexes[0]
}

const unique = Object.keys(UNIQUE_KEYS) as UniqueTable[]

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

  it('tabelat e tjera me indeks unik: çelësat dhe kushtet përputhen me migrimet, dhe asnjë tabelë e përdoruesit s\'mbetet jashtë', () => {
    for (const table of unique) {
      const indexes = uniqueIndexes(table)
      expect(indexes.map((index) => index.columns), table).toEqual(UNIQUE_KEYS[table].map((key) => [...key.columns]))
      UNIQUE_KEYS[table].forEach((key, position) => {
        for (const [column, value] of Object.entries(key.when ?? {})) expect(indexes[position].where, table).toContain(`${column} = '${value}'`)
      })
    }
    // Çdo indeks unik i një tabele të sinkronizuar ka hyrjen e vet (përveç tabelave që shkruan vetëm serveri ose mentori).
    const serverOnly = ['ai_limits', 'mentor_notes', 'food_products']
    const indexed = [...sql.matchAll(/create unique index \w+ on public\.(\w+)/g)].map(([, table]) => table)
    for (const table of new Set(indexed)) {
      if (!TABLES.includes(table as never) || serverOnly.includes(table)) continue
      expect(unique, table).toContain(table)
    }
  })

  it('learn_events: çelësi sipas llojit; rreshti i fshirë ose pa vlerë s\'ka çelës', () => {
    const fact = { user_id: 'u', date: '2026-12-01', place: 'sot', kind: 'fact', deleted_at: null }
    expect(uniqueKey('learn_events', fact)).toEqual({ kind: 'fact', user_id: 'u', date: '2026-12-01', place: 'sot' })
    expect(uniqueKey('learn_events', { ...fact, kind: 'quiz' })).toEqual({ kind: 'quiz', user_id: 'u', date: '2026-12-01' })
    expect(sameUniqueKey('learn_events', fact, { ...fact, kind: 'quiz' })).toBe(false)
    expect(uniqueKey('learn_events', { ...fact, deleted_at: '2026-12-01T08:00:00Z' })).toBeNull()
    expect(uniqueKey('week_weights', { slot_id: 's', run: 1, block_id: null, week: 2 })).toBeNull()
    expect(uniqueKey('foods', { user_id: 'u', source: 'own', source_id: null })).toBeNull()
  })

  it('cycle_logs: id e rastit, jo nga çelësi (user_id-të i njohin miqtë: id-ja e llogaritur do t\'i tregonte datat), por çelësi unik bashkon dy telefona', async () => {
    const row = { user_id: '11111111-1111-4111-8111-111111111111', start_date: '2026-12-01', deleted_at: null }
    expect(isNaturalTable('cycle_logs')).toBe(false)
    expect(await naturalRowId('cycle_logs', row)).toBeNull()
    expect(UNIQUE_KEYS.cycle_logs).toEqual([{ columns: ['user_id', 'start_date'] }])
    expect(UNIQUE_FOREIGN_KEYS.cycle_logs).toEqual([])
    expect(uniqueKey('cycle_logs', row)).toEqual({ user_id: row.user_id, start_date: '2026-12-01' })
  })

  it('çelësat e huaj që tregojnë këto tabela përputhen me migrimet', () => {
    const found: string[] = []
    for (const [, child, body] of sql.matchAll(/create table public\.(\w+) \(([\s\S]*?)\n\);/g)) {
      if (!TABLES.includes(child as never)) continue
      for (const [, column, parent] of body.matchAll(/^\s*(\w+) uuid[^\n]*references public\.(\w+)/gm)) {
        if (unique.includes(parent as UniqueTable)) found.push(`${parent} ← ${child}.${column}`)
      }
    }
    for (const [, child, column, parent] of sql.matchAll(/alter table public\.(\w+)\s+add column (\w+) uuid[^;]*?references public\.(\w+)/g)) {
      if (unique.includes(parent as UniqueTable)) found.push(`${parent} ← ${child}.${column}`)
    }
    const declared = unique.flatMap((parent) => UNIQUE_FOREIGN_KEYS[parent].map(({ table, column }) => `${parent} ← ${table}.${column}`))
    expect(declared.sort()).toEqual(found.sort())
    for (const parent of natural) expect(UNIQUE_FOREIGN_KEYS[parent]).toEqual(FOREIGN_KEYS[parent])
  })
})
