import { dishRecipeId, isDishFood, isRemovedFood } from './dish-source'
import { CLEAN, type LocalRow, PENDING, type Row, type TableName } from './tables'

// Bashkimi në nivel fushe (SPEC V119 (1)). Çdo shkrim lokal shënon te `_changed` fushat që ndryshoi, dhe te `_base` vlerën
// që kishin para ndryshimit të parë (vlera e fundit e njohur e serverit; mungon te një rresht i ri). Të dyja jetojnë vetëm në
// telefon dhe grumbullohen sa kohë rreshti pret dërgimin. Kur vjen një version i serverit për një rresht të tillë, rreshti bëhet
// versioni i serverit dhe sipër tij fushat e veta të ndryshuara:
// - një fushë që serveri nuk e preku (vlera e tij = `_base`) mbetet e telefonit;
// - një fushë që e ndryshuan të dy: fiton ndryshimi i bërë më vonë (V249a). Telefoni mban te `_at` kur e ndryshoi secilën
//   fushë; serveri s'mban kohë për fushë, ndaj për të vlen updated_at i rreshtit;
// - rreshti i fshirë në njërin dhe i ndryshuar në tjetrin: fiton më i riu (një ndryshim më i ri e kthen rreshtin). Përjashtim
//   stërvitja dhe programi (me blloqet, ditët, vendet): fshirja fiton, se fëmijët e fshirë s'do të ktheheshin me ta;
// - rreshti i bashkuar merr datën 1 ms pas më të riut nga të dy, kurrë orën e sinkronizimit (V249a): përndryshe një
//   ndryshim i vjetër do të dukej më i ri se ai që telefoni tjetër bëri pas tij dhe s'e ka dërguar ende;
// - data, ora e nisjes dhe e mbylljes së një seance janë të telefonit që e mbylli, jo të atij që ia rinisi orën ose e anuloi;
// - një fushë që ka të njëjtën vlerë në të dy nuk është më ndryshim; po ashtu ajo që u kthye te vlera e mëparshme, përveç
//   kur kthimi është më i ri se rreshti i serverit (atëherë është ndryshimi i fundit).
// Te `reminders`, `meal_plan` dhe `weight_steps` të `user_settings` fusha është çelësi i nivelit të parë (`reminders.plan_base`).
// Disa çelësa të `reminders` mbajnë një listë të tërë (`MERGED_MAPS`): kur të dy e ndryshuan, bashkohet zë për zë (V262g).
// `_at` mban për to edhe kohën e çdo zëri të prekur (`reminders.gym/maxDumbbellKg`), që një kthim te vlera e mëparshme të
// jetë ndryshim si çdo tjetër (V249a).

/** Kolonat jsonb ku ndryshimi shënohet sipas çelësit të nivelit të parë. */
export const KEYED_JSON: Partial<Record<TableName, readonly string[]>> = { user_settings: ['reminders', 'meal_plan', 'weight_steps'] }

/** Fushat që mbajnë një listë zërash me emër: "Mos e propozo", të hequrat, ndërrimet e mbajtura mend, pajisjet. */
const MERGED_MAPS: Partial<Record<TableName, readonly string[]>> = {
  user_settings: ['reminders.hidden_exercises', 'reminders.removed_exercises', 'reminders.swap_log', 'reminders.swap_keep', 'reminders.gym'],
}

const isMergedMap = (table: TableName | undefined, key: string) => !!table && (MERGED_MAPS[table]?.includes(key) ?? false)

/** Kohët e zërave te `_at`, vetëm të fushave që plotësojnë `keep`. */
const entryTimes = (at: Record<string, string> | undefined, keep: (field: string) => boolean = () => true) =>
  Object.fromEntries(Object.entries(at ?? {}).filter(([key]) => key.includes('/') && keep(key.slice(0, key.indexOf('/')))))

/** Ndërrimet e fundit që mbahen për një slot (`swap_log`). */
export const SWAP_LOG_LIMIT = 20

/** Fushat që kanë kuptim vetëm bashkë: orët e vakteve ndahen te `times` dhe `byDay` (V208) dhe merren nga e njëjta anë. */
const JOINT: Partial<Record<TableName, readonly (readonly string[])[]>> = {
  user_settings: [['meal_plan.times', 'meal_plan.byDay']],
  // Treguesi i programit: blloku nga njëra anë dhe dita nga tjetra do të jepnin një stërvitje që s'e zgjodhi askush.
  program_state: [['run', 'block_id', 'week', 'day_id', 'completed_at']],
  // Seti: pesha nga njëri telefon dhe përsëritjet nga tjetri do të jepnin një set që s'e bëri askush.
  set_logs: [['weight_kg', 'reps', 'rir']],
  // Ushqimi (V259g): vlerat për 100 g dhe porcioni vijnë nga një telefon. Te një gatim me to shkon edhe `source_id` (receta).
  foods: [['kcal', 'protein_g', 'carbs_g', 'fat_g', 'fiber_g', 'serving_g', 'serving_label']],
}

/**
 * Prindërit e një fshirjeje me shumë rreshta (`deleteSession`, `deleteProgram`, `removeDay`…): një ndryshim më i ri i
 * prindit s'i kthen fëmijët, ndaj rreshti do të kthehej bosh. Fshirja fiton; vetëm "Zhbëj" e kthen.
 */
const DELETION_WINS = new Set<TableName>(['workout_sessions', 'programs', 'program_blocks', 'program_days', 'program_slots'])

/** Kolonat që një fshirje i pastron te rreshti (`store.remove` me `scrub`); `cycle.test.ts` e krahason me `SCRUBBED` te `cycle.ts`. */
export const SCRUBBED_ON_DELETE: Partial<Record<TableName, readonly string[]>> = { cycle_logs: ['start_date', 'end_date'] }

/** Dita dhe ora e nisjes së një seance: rinisen vetëm sa kohë seanca është e hapur kudo. */
const SESSION_CLOCK = new Set(['date', 'started_at'])
/** Kur njëra anë e mbylli seancën, edhe `ended_at` është i saj: tjetra vetëm e anuloi a e shtyu (V251). */
const CLOSED_CLOCK = new Set([...SESSION_CLOCK, 'ended_at'])

/** Kolonat e sinkronizimit: nuk shënohen si ndryshim. */
const NOT_TRACKED = new Set(['id', 'user_id', 'created_at', 'updated_at', 'server_updated_at'])

const tracked = (key: string) => !key.startsWith('_') && !NOT_TRACKED.has(key)
const instant = (value: unknown) => Date.parse(String(value))

/**
 * Koha e një ndryshimi: ora e tanishme, por gjithmonë pas ndryshimit të mëparshëm të rreshtit.
 * Sinkronizimi e njeh një ndryshim gjatë dërgimit nga updated_at (sync.ts, `acceptPushed`); dy shkrime
 * në të njëjtën milisekondë, ose ora e telefonit që kthehet mbrapa, do ta humbnin pa këtë.
 */
export function nextTimestamp(now: string, previous: string | undefined): string {
  if (!previous) return now
  const after = Date.parse(previous) + 1
  return Date.parse(now) >= after ? now : new Date(after).toISOString()
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/
const TIME = /^\d{2}:\d{2}(:\d{2})?$/

/**
 * E njëjta vlerë, edhe kur vjen në një format tjetër nga serveri: null dhe mungesa, koha me `Z` ose `+00:00`,
 * ora `07:00` ose `07:00:00`, objektet jsonb me çelësat në një radhë tjetër.
 */
export function sameValue(a: unknown, b: unknown): boolean {
  if (a === undefined || a === null || b === undefined || b === null) return (a ?? null) === (b ?? null)
  if (typeof a === 'string' && typeof b === 'string') {
    if (a === b) return true
    if (TIMESTAMP.test(a) && TIMESTAMP.test(b)) return Date.parse(a) === Date.parse(b)
    if (TIME.test(a) && TIME.test(b)) return a.padEnd(8, ':00') === b.padEnd(8, ':00')
    return false
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((item, index) => sameValue(item, b[index]))
  }
  if (isObject(a) && isObject(b)) return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((key) => sameValue(a[key], b[key]))
  return a === b
}

/** Dy lista ndërrimesh të të njëjtit slot: të gjitha, me ato të telefonit më të ri në fund. */
export function mergeSwapLists(older: readonly unknown[], newer: readonly unknown[]): unknown[] {
  const rest = older.filter((entry) => !newer.some((other) => sameValue(entry, other)))
  return [...rest, ...newer].slice(-SWAP_LOG_LIMIT)
}

/**
 * Bashkim në tri anë i dy listave me emër, zë për zë, kundrejt vlerës `base` para ndryshimeve: merret zëri që ndryshoi ky
 * telefon, përndryshe i serverit; kur e ndryshuan të dy, më i riu (listat e `swap_log` bashkohen). Një zë që mungon por
 * ishte te `base` është hequr.
 */
function mergeEntries(base: unknown, mine: unknown, theirs: unknown, entryNewer: (entry: string) => boolean | undefined, fieldNewer: boolean, lists: boolean): Record<string, unknown> {
  const [was, here, there] = [base, mine, theirs].map((value) => (isObject(value) ? value : {}))
  const merged: Record<string, unknown> = {}
  for (const entry of new Set([...Object.keys(there), ...Object.keys(here)])) {
    const changedHere = !sameValue(was[entry], here[entry])
    const changedThere = !sameValue(was[entry], there[entry])
    const [a, b] = [here[entry], there[entry]]
    const mineNewer = entryNewer(entry) ?? fieldNewer
    // U prek këtu dhe u kthye te vlera e mëparshme, pas rreshtit të serverit: ndryshimi i fundit (V249a).
    const reverted = !changedHere && entryNewer(entry) === true
    let value: unknown
    if (reverted) value = a
    else if (!changedHere) value = b === undefined && !changedThere ? a : b
    else if (!changedThere) value = a
    else if (lists && Array.isArray(a) && Array.isArray(b)) value = mineNewer ? mergeSwapLists(b, a) : mergeSwapLists(a, b)
    else value = mineNewer ? a : b
    if (value !== undefined) merged[entry] = value
  }
  return merged
}

/** `reminders.plan_base` → kolona dhe çelësi; `weight_kg` → vetëm kolona. */
function split(key: string): [string, string | null] {
  const dot = key.indexOf('.')
  return dot < 0 ? [key, null] : [key.slice(0, dot), key.slice(dot + 1)]
}

function read(row: Record<string, unknown>, key: string): unknown {
  const [column, sub] = split(key)
  const value = row[column]
  if (sub === null) return value
  return isObject(value) ? value[sub] : undefined
}

/** Vendos vlerën e një fushe në një kopje të objektit jsonb; `undefined` e heq çelësin. */
function write(row: Record<string, unknown>, key: string, value: unknown) {
  const [column, sub] = split(key)
  if (sub === null) {
    row[column] = value
    return
  }
  const object = isObject(row[column]) ? { ...(row[column] as Record<string, unknown>) } : {}
  if (value === undefined) delete object[sub]
  else object[sub] = value
  row[column] = object
}

function withoutLocal(row: Row | LocalRow): Row {
  return Object.fromEntries(Object.entries(row).filter(([key]) => !key.startsWith('_'))) as Row
}

/**
 * Rreshti pas një shkrimi lokal, me `_changed` dhe `_base` të përditësuar. `before`: rreshti para shkrimit (mungon te
 * një rresht i ri, ku shënohen të gjitha fushat). Një rresht që pret dërgimin pa `_changed` (shkruar para V119) mbetet
 * pa të: dërgohet i tëri dhe vlen rregulli i rreshtit.
 */
export function trackChanges(table: TableName, before: LocalRow | undefined, after: LocalRow): LocalRow {
  const { _changed: _ignoredChanged, _base: _ignoredBase, _at: _ignoredAt, ...row } = after
  const next = row as LocalRow
  if (before && before._dirty !== CLEAN && !before._changed) return next
  const carried = before && before._dirty !== CLEAN
  const changed = carried ? [...(before._changed ?? [])] : []
  const base: Record<string, unknown> = carried ? { ...before._base } : {}
  // Kur u bë ndryshimi i fundit i çdo fushe; një rresht që priste pa këto kohë i ka në datën e vet.
  const at: Record<string, string> = Object.fromEntries(changed.map((key) => [key, before!._at?.[key] ?? before!.updated_at]))
  if (carried) Object.assign(at, entryTimes(before._at))
  const mark = (key: string, previous: unknown) => {
    at[key] = next.updated_at
    if (changed.includes(key)) return
    changed.push(key)
    base[key] = previous
  }

  if (!before) {
    for (const key of Object.keys(next)) if (tracked(key)) mark(key, undefined)
    return { ...next, _changed: changed, _base: base, _at: at }
  }

  for (const column of new Set([...Object.keys(before), ...Object.keys(next)])) {
    if (!tracked(column)) continue
    const was = before[column]
    const now = next[column]
    const keyed = KEYED_JSON[table]?.includes(column) ?? false
    if (keyed && isObject(was) && isObject(now) && !changed.includes(column)) {
      for (const sub of new Set([...Object.keys(was), ...Object.keys(now)])) {
        const key = `${column}.${sub}`
        if (sameValue(was[sub], now[sub])) continue
        mark(key, was[sub])
        if (!isMergedMap(table, key)) continue
        const [old, fresh] = [was[sub], now[sub]].map((value) => (isObject(value) ? value : {}))
        for (const entry of new Set([...Object.keys(old), ...Object.keys(fresh)])) if (!sameValue(old[entry], fresh[entry])) at[`${key}/${entry}`] = next.updated_at
      }
      continue
    }
    if (sameValue(was, now)) continue
    // Kolona e tërë (p.sh. jsonb që bëhet null): vlera bazë është objekti para ndryshimeve të çelësave të shënuar më parë.
    const subs = changed.filter((key) => key.startsWith(`${column}.`))
    if (subs.length > 0) {
      const original: Record<string, unknown> = { [column]: isObject(was) ? { ...was } : {} }
      for (const key of subs) {
        write(original, key, base[key])
        changed.splice(changed.indexOf(key), 1)
        delete base[key]
        delete at[key]
      }
      mark(column, original[column])
      continue
    }
    mark(column, was)
  }
  return { ...next, _changed: changed, _base: base, _at: at }
}

/**
 * Rreshti i kopjes që fiton te rikthimi, me zërat e telefonit që i shtohen (V262f). Si ndryshime shënohen edhe fushat ku
 * ai ndryshon nga telefoni (në datën e kopjes, që një server më i ri t'i mbajë të vetat) dhe shtesat mbi rreshtin e
 * skedarit (në datën e rikthimit). Te listat me emër baza janë zërat që i kanë të dy, që asnjë anë të mos humbë të vetët.
 */
export function trackRestore(table: TableName, phone: LocalRow, file: Row, next: LocalRow): LocalRow {
  const whole = trackChanges(table, phone, next)
  const added = trackChanges(table, { ...file, _dirty: CLEAN }, next)
  // Rresht që pret dërgimin pa `_changed` (para V119): dërgohet i tëri.
  if (!whole._changed) return whole
  const changed = [...new Set([...whole._changed, ...(added._changed ?? [])])]
  const base: Record<string, unknown> = { ...whole._base }
  const at: Record<string, string> = { ...whole._at, ...added._at }
  for (const key of changed) {
    if (!added._changed?.includes(key)) at[key] = whole._at?.[key] === next.updated_at ? file.updated_at : (whole._at?.[key] ?? file.updated_at)
    else if (!whole._changed.includes(key)) base[key] = added._base?.[key]
    if (!isMergedMap(table, key)) continue
    const [mine, theirs] = [read(phone, key), read(file, key)].map((value) => (isObject(value) ? value : {}))
    base[key] = Object.fromEntries(Object.entries(mine).filter(([entry]) => entry in theirs))
  }
  return { ...next, _changed: changed, _base: base, _at: at }
}

/** Të gjitha fushat e rreshtit si të ndryshuara, pa vlerë bazë (një rresht pa `_changed` që bashkohet pas 23505). */
export function allChanged(row: LocalRow): LocalRow {
  return { ...row, _changed: Object.keys(row).filter(tracked), _base: {}, _at: {} }
}

/** Versioni i serverit + fushat e ndryshuara të telefonit që mbeten; pa asnjë të tillë, rreshti i serverit i sinkronizuar. */
export function mergeServerRow(local: LocalRow, server: Row | LocalRow, table?: TableName): LocalRow {
  const base = local._base ?? {}
  const changed = local._changed ?? []
  const changedAt = (key: string) => local._at?.[key] ?? local.updated_at
  const newer = (key: string) => instant(changedAt(key)) > instant(server.updated_at)
  // Ndryshimi i fundit i këtij telefoni në këtë rresht (updated_at mund të mbajë orën e një bashkimi të mëparshëm).
  const latest = changed.map(changedAt).reduce((top, at) => (instant(at) > instant(top) ? at : top), changed.length ? changedAt(changed[0]) : local.updated_at)
  // Seanca u mbyll në njërin telefon ndërsa tjetri, me seancën ende të hapur, ia rinisi orën (`startWorkout`, V97a): vlejnë dita
  // dhe ora e mbylljes. Përndryshe stërvitja e djeshme do të kalonte te sot, ose serveri do ta refuzonte (`ended_at >= started_at`).
  const session = table === 'workout_sessions'
  // Një seancë që ky telefon e rihapi ("Ktheje"), ndërsa serveri ka ende atë që ishte para rihapjes, nuk u mbyll gjetkë:
  // data dhe ora e re mbeten.
  const reopenedHere = !!local._changed?.includes('status') && base.status !== undefined && base.status !== 'in_progress' && server.status === base.status
  const closedThere = session && local.status === 'in_progress' && server.status !== 'in_progress' && !reopenedHere
  const closedHere = session && local.status !== 'in_progress' && server.status === 'in_progress'
  const dish = table === 'foods' && (isDishFood(server.source_id) || isDishFood(local.source_id))
  const jointOf = (key: string): readonly string[] => {
    const groups = (table && JOINT[table]) || []
    const joined = dish ? groups.map((keys) => ['source_id', ...keys]) : groups
    return joined.find((keys) => keys.includes(key)) ?? [key]
  }
  const deletionWins = !!table && DELETION_WINS.has(table)
  // Fshirë këtu, por ndryshuar më vonë në server: fshirja bie, bashkë me pastrimin që bëri (datat e ciklit).
  const overruled =
    !deletionWins &&
    changed.includes('deleted_at') && (local.deleted_at ?? null) !== null && (server.deleted_at ?? null) === null && instant(server.updated_at) > instant(changedAt('deleted_at'))
  const undone = overruled ? ['deleted_at', ...((table && SCRUBBED_ON_DELETE[table]) || [])] : []
  // Gatimi (V259g): një rillogaritje pas ndryshimit të një përbërësi është vlerë e nxjerrë nga receta e vjetër. Kur vetëm
  // njëra anë ruajti recetë tjetër, ajo anë fiton, sado vonë të jetë bërë rillogaritja.
  const recipeSide = (): boolean | null => {
    if (table !== 'foods' || !isDishFood(server.source_id)) return null
    // Vetëm receta: "Hiqe" ndryshon `source_id` por jo recetën.
    const before = dishRecipeId(changed.includes('source_id') ? base.source_id : local.source_id)
    const mine = changed.includes('source_id') && dishRecipeId(local.source_id) !== before
    const theirs = dishRecipeId(server.source_id) !== before
    return mine === theirs ? null : mine
  }
  const recipe = recipeSide()
  const maps = new Map<string, unknown>(
    changed
      .filter((key) => isMergedMap(table, key))
      .map((key) => {
        const entryNewer = (entry: string) => {
          const time = local._at?.[`${key}/${entry}`]
          return time === undefined ? undefined : instant(time) > instant(server.updated_at)
        }
        return [key, mergeEntries(base[key], read(local, key), read(server, key), entryNewer, newer(key), key === 'reminders.swap_log')]
      }),
  )
  const kept = changed.filter((key) => {
    if (undone.includes(key)) return false
    if (maps.has(key)) return !sameValue(maps.get(key), read(server, key))
    if (recipe !== null && jointOf(key).includes('source_id')) return recipe && !sameValue(read(local, key), read(server, key))
    if (closedThere && CLOSED_CLOCK.has(key)) return false
    const keys = jointOf(key)
    const mine = keys.map((part) => read(local, part))
    // Një pjesë e paprekur këtu e ka vlerën bazë te vetë telefoni.
    const was = keys.map((part) => (changed.includes(part) ? base[part] : read(local, part)))
    // U kthye te vlera e mëparshme (ose null te një rresht i ri, pa vlerë bazë): s'ka ndryshim për të mbajtur, veç kur
    // kthimi u bë pas rreshtit të serverit.
    if (sameValue(mine, was) && !keys.some((part) => changed.includes(part) && base[part] !== undefined && newer(part))) return false
    const theirs = keys.map((part) => read(server, part))
    if (sameValue(theirs, mine)) return false
    // Serveri s'e preku: mbetet e telefonit. Përndryshe e ndryshuan të dy: fiton më e reja.
    if (sameValue(theirs, was)) return true
    return keys.some((part) => changed.includes(part) && newer(part))
  })
  for (const key of [...kept]) for (const part of jointOf(key)) if (!kept.includes(part)) kept.push(part)
  // "Hiqe" (V204) është shenjë te `source_id`: kur e vuri njëri nga dy telefonat, mbetet, cilado anë të jetë më e re.
  if (table === 'foods') {
    const before = changed.includes('source_id') ? base.source_id : local.source_id
    const at = kept.indexOf('source_id')
    if (isRemovedFood(server.source_id) && !isRemovedFood(before)) {
      if (at >= 0) kept.splice(at, 1)
    } else if (at < 0 && isRemovedFood(local.source_id) && !isRemovedFood(before) && !isRemovedFood(server.source_id)) kept.push('source_id')
  }
  // Një telefon e anuloi seancën (V251), tjetri që s'e dinte ia rinisi orën: vlen nisja e re. Përndryshe serveri do ta
  // refuzonte rreshtin (`ended_at >= started_at`).
  if (session) {
    const merged = (key: string) => (kept.includes(key) ? read(local, key) : read(server, key))
    if (merged('status') === 'in_progress' && instant(merged('ended_at')) < instant(merged('started_at'))) {
      local = { ...local, ended_at: null }
      if (!kept.includes('ended_at')) kept.push('ended_at')
    }
  }
  if (closedHere && kept.includes('status')) {
    for (const key of CLOSED_CLOCK) if (!kept.includes(key) && !sameValue(read(local, key), read(server, key))) kept.push(key)
  }
  // Rreshti u fshi në server ndërsa telefoni e ndryshonte: fiton më i riu. Një ndryshim më i ri e kthen rreshtin
  // (deleted_at mbetet i telefonit); një fshirje më e re i hedh ndryshimet e telefonit.
  const deletedThere = (server.deleted_at ?? null) !== null && (local.deleted_at ?? null) === null
  if (deletedThere && kept.length > 0) {
    // "Zhbëj" këtu i një fshirjeje që dihej: kthim i shprehur, jo një ndryshim që s'e pa fshirjen.
    const restoredHere = changed.includes('deleted_at') && (base.deleted_at ?? null) !== null
    if (instant(latest) > instant(server.updated_at) && (!deletionWins || restoredHere)) {
      // Rreshti kthehet i plotë (V147): kolonat që fshirja i pastroi te serveri (datat e ciklit) marrin vlerat e telefonit, që
      // rreshti i kthyer të mos bjerë te CHECK-u. Vetëm ato: një fushë tjetër e serverit mund të jetë ndryshim i telefonit tjetër.
      for (const key of (table && SCRUBBED_ON_DELETE[table]) || []) {
        if (kept.includes(key)) continue
        if (!sameValue(read(local, key), read(server, key))) kept.push(key)
      }
      if (!kept.includes('deleted_at')) kept.push('deleted_at')
    } else kept.length = 0
  }
  const merged = withoutLocal(server) as LocalRow
  if (kept.length === 0) return { ...merged, _dirty: CLEAN }
  for (const key of kept) write(merged, key, maps.has(key) ? maps.get(key) : read(local, key))
  const later = instant(local.updated_at) >= instant(server.updated_at) ? local.updated_at : server.updated_at
  return {
    ...merged,
    updated_at: nextTimestamp(later, later),
    _dirty: PENDING,
    _changed: kept,
    _base: Object.fromEntries(kept.map((key) => [key, read(server, key)])),
    _at: { ...entryTimes(local._at, (field) => kept.includes(field)), ...Object.fromEntries(kept.map((key) => [key, local._at?.[key] ?? latest])) },
  }
}
