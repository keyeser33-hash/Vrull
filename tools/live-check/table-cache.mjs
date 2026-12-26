// Tabelat në kujtesë (V195) te Chrome i vërtetë. fake-indexeddb i `npm test` i thërret dëgjuesit në një radhë tjetër dhe i
// ekzekuton transaksionet pak më ndryshe, ndaj dy gabime dolën vetëm këtu: një shkrim që e lexonte përsëri tërë tabelën, dhe
// një kopje që mbante një rresht të fshirë kur dy shkrime prisnin njëri-tjetrin.
//
// Përdorimi: node tools/live-check/table-cache.mjs   (Chrome: google-chrome, si te cdp.mjs). Del me 1 kur diçka nuk përputhet.
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const ENTRY = '\0table-cache-check'
const PAGE = `
import { createDatabase } from '@/data/db'
import { createLocalStore } from '@/data/store'
import { CLEAN } from '@/data/tables'

const USER = '11111111-1111-4111-8111-111111111111'
const row = (id, values = {}) => ({ id, user_id: USER, created_at: '2026-12-01T08:00:00.000Z', updated_at: '2026-12-01T08:00:00.000Z', deleted_at: null, _dirty: CLEAN, ...values })
let whole = 0
for (const method of ['getAll', 'openCursor']) {
  const original = IDBObjectStore.prototype[method]
  IDBObjectStore.prototype[method] = function (...args) {
    if (this.name === 'set_logs') whole += 1
    return original.apply(this, args)
  }
}
const setup = async () => {
  const db = createDatabase('check-' + crypto.randomUUID())
  await db.open()
  return { db, store: createLocalStore(db, { userId: () => USER }) }
}
const text = (rows) => JSON.stringify(rows.filter((entry) => entry.deleted_at === null))
const pause = (ms) => new Promise((done) => setTimeout(done, ms))

/** Një set i ruajtur dhe leximi pas tij: asnjë lexim i tërë tabelës. */
async function writes() {
  const { db, store } = await setup()
  await db.set_logs.bulkAdd(Array.from({ length: 5000 }, (_, index) => row('r' + String(index).padStart(5, '0'), { session_id: 's' + (index % 40), reps: 8 })))
  await store.all('set_logs')
  whole = 0
  const start = performance.now()
  for (let index = 0; index < 10; index++) {
    await store.put('set_logs', { session_id: 's1', reps: index })
    await store.all('set_logs')
  }
  const result = { reads: whole, ms: Math.round((performance.now() - start) / 10), same: text(await store.all('set_logs')) === text(await db.set_logs.toArray()) }
  await db.delete()
  return result
}

/** Një shkrim që lexon para se të shkruajë (sinkronizimi), një pastrim që pret pas tij (dalja), dhe një lexim i ekranit. */
async function overlap(ticks, gets) {
  const { db, store } = await setup()
  await db.exercises.bulkPut([row('r1', { name: 'A' }), row('r2', { name: 'B' })])
  await store.all('exercises')
  const merge = db.transaction('rw', db.exercises, async () => {
    const saved = await db.exercises.get('r1')
    for (let index = 0; index < gets; index++) await db.exercises.get('r2')
    await db.exercises.put({ ...(saved ?? row('r1')), name: 'C' })
  })
  for (let index = 0; index < ticks; index++) await Promise.resolve()
  const clear = db.exercises.clear()
  await Promise.resolve()
  const reading = store.all('exercises')
  await Promise.all([merge, clear, reading])
  await pause(5)
  const same = text(await store.all('exercises')) === text(await db.exercises.toArray())
  await db.delete()
  return same
}

/** Leximi i parë i një tabele, \`ticks\` hapa pas një shkrimi: Dexie mund ta nisë shkrimin brenda vetë leximit. */
async function first(ticks) {
  const { db, store } = await setup()
  await db.open()
  const writing = store.put('set_logs', { session_id: 's1', reps: 8 })
  for (let index = 0; index < ticks; index++) await Promise.resolve()
  await Promise.all([store.where('set_logs', 'session_id', 's1'), writing])
  await pause(5)
  const same = text(await store.all('set_logs')) === text(await db.set_logs.toArray())
  await db.delete()
  return same
}

async function mixed(seed) {
  const { db, store } = await setup()
  const random = (max) => ((seed = (seed * 1103515245 + 12345) % 2147483648), seed % max)
  const id = () => 'r' + String(random(12)).padStart(2, '0')
  const actions = [
    () => store.put('set_logs', { id: id(), session_id: 's' + random(3), reps: random(20) }, { revive: random(2) === 0 }),
    () => store.remove('set_logs', id()),
    () => db.set_logs.bulkPut([row(id(), { session_id: 's1', reps: random(20) })]),
    () => db.set_logs.update(id(), { reps: random(20) }),
    () => db.set_logs.delete(id()),
    () => (random(6) ? store.all('set_logs') : db.set_logs.clear()),
    () => db.transaction('rw', db.set_logs, async () => {
      const saved = await db.set_logs.get(id())
      await db.set_logs.put(row(saved?.id ?? id(), { session_id: 's0', reps: 500 }))
      if (random(3) === 0) throw new Error('ndal')
    }).catch(() => {}),
    () => store.all('set_logs'),
    () => store.where('set_logs', 'session_id', 's' + random(3)),
  ]
  let wrong = 0
  for (let step = 0; step < 60; step++) {
    await Promise.all(Array.from({ length: 1 + random(5) }, () => actions[random(actions.length)]()))
    if (text(await store.all('set_logs')) !== text(await db.set_logs.toArray())) wrong += 1
  }
  await db.delete()
  return wrong
}

window.check = async () => {
  const overlaps = []
  for (let ticks = 0; ticks < 12; ticks++) for (let gets = 0; gets < 4; gets++) overlaps.push(await overlap(ticks, gets))
  const firsts = []
  for (let ticks = 0; ticks < 16; ticks++) firsts.push(await first(ticks))
  let wrong = 0
  for (let seed = 1; seed <= 40; seed++) wrong += await mixed(seed * 7919)
  return JSON.stringify({ writes: await writes(), overlaps, firsts, mixedWrong: wrong })
}
`

const root = fileURLToPath(new URL('../..', import.meta.url))
const output = await build({
  root,
  configFile: false,
  logLevel: 'error',
  resolve: { alias: { '@': join(root, 'src') } },
  plugins: [{ name: 'table-cache-check', resolveId: (id) => (id === ENTRY ? id : null), load: (id) => (id === ENTRY ? PAGE : null) }],
  build: { write: false, minify: false, rollupOptions: { input: ENTRY, output: { codeSplitting: false } } },
})
const { code } = [output].flat()[0].output.find((entry) => entry.type === 'chunk')
const server = createServer((request, response) => {
  const script = request.url === '/check.js'
  response.setHeader('content-type', script ? 'text/javascript' : 'text/html')
  response.end(script ? code : '<!doctype html><script type="module" src="/check.js"></script>')
})
await new Promise((done) => server.listen(0, '127.0.0.1', done))
const profile = mkdtempSync(join(tmpdir(), 'table-cache-'))
process.env.LIVE_PROFILE = profile
process.env.LIVE_PORT = String(server.address().port)
const { open } = await import('./cdp.mjs')
const browser = await open()
let failed = true
try {
  await browser.go('/')
  await browser.waitFor(`typeof window.check === 'function'`, 'faqja e provës')
  const result = JSON.parse(await browser.evaluate('window.check().catch((error) => { throw new Error(`${error.name}: ${error.message} ${error.stack}`) })'))
  const { writes, overlaps, firsts, mixedWrong } = result
  failed = writes.reads > 0 || !writes.same || overlaps.includes(false) || firsts.includes(false) || mixedWrong > 0
  console.log(`10 shkrime me nga një lexim (5 000 sete): ${writes.reads} lexime të tërë tabelës, ${writes.ms} ms secili${writes.same ? '' : ', KOPJA NDRYSHON NGA BAZA'}`)
  console.log(`Shkrime që presin njëri-tjetrin: ${overlaps.filter(Boolean).length} nga ${overlaps.length} të sakta`)
  console.log(`Leximi i parë pranë një shkrimi: ${firsts.filter(Boolean).length} nga ${firsts.length} të sakta`)
  console.log(`Shkrime dhe lexime të përziera: ${mixedWrong} mospërputhje në 2 400 hapa`)
  if (browser.errors.length) console.log(browser.errors.join('\n'))
} finally {
  await browser.close()
  server.close()
  rmSync(profile, { recursive: true, force: true, maxRetries: 5 })
}
process.exit(failed ? 1 : 0)
