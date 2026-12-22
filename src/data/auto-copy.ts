import { localDate } from '@/lib/calendar'
import type { ExportFile } from './export'

// Kopja automatike (V165, SPEC §0.3w): eksporti i §8 te Documents/Vrull, një skedar në ditë. Kopja e re merr gjithmonë emër të ri
// (data dhe ora) dhe ajo e mëparshmja e ditës fshihet vetëm pas saj: një shkrim i ndërprerë nuk e prek kopjen e mirë. Logjikë pa Capacitor:
// skedarët, eksporti, ora, përdoruesi dhe vlerat e telefonit jepen nga jashtë (auto-copy-hook.ts, lib/copy-files.ts).
// Një dështim vetëm ruhet te gjendja: kopja nuk hedh kurrë gabim dhe nuk ndal veprimin që e nisi.

/** Vlerat e telefonit (`writeDevice`): gjendja e kopjes së fundit dhe çelësi i fikur (parazgjedhja: ndezur). */
export const AUTO_COPY_KEY = 'auto-copy'
export const AUTO_COPY_OFF_KEY = 'auto-copy-off'

export const DAYS_KEPT = 7
export const MONTHS_KEPT = 12
/** Sigurimi kundër boshatisjes vlen vetëm kur kopja e madhe kishte më shumë se kaq rreshta. */
const SHRINK_MIN_ROWS = 50

/** Skedarët e dosjes së kopjeve, me emrin e skedarit. */
export interface CopyFiles {
  supported(): Promise<boolean>
  list(): Promise<string[]>
  write(name: string, data: string): Promise<void>
  remove(name: string): Promise<void>
}

export type CopyReason = 'space' | 'access' | 'unknown'

export interface CopyState {
  /** Kopja e fundit e suksesshme; mungojnë kur asnjë nuk ka dalë ende. */
  at?: string
  name?: string
  rows?: number
  /** Kopjet që shkroi kjo llogari në këtë instalim: vetëm këto fshihen kur vjetrohen, kurrë ato të një llogarie tjetër. */
  names?: string[]
  /** Skedari që po shkruhej: mbetet këtu vetëm kur app-i u vra në mes, dhe fshihet pas kopjes së radhës. */
  pending?: string
  userId: string
  failedAt?: string
  reason?: CopyReason
  /** Kopja e madhe para një boshatisjeje: nuk mbishkruhet dhe nuk fshihet derisa rreshtat të kthehen. */
  guard?: { name: string; rows: number }
}

export interface AutoCopySetting {
  off: boolean
  last: CopyState | null
}

export type CopyOutcome = 'saved' | 'skipped' | 'failed'

export interface AutoCopyDeps {
  files: CopyFiles
  build: () => Promise<ExportFile>
  now: () => Date
  userId: () => string | null
  setting: () => Promise<AutoCopySetting>
  remember: (state: CopyState) => Promise<void>
}

const pad = (value: number) => String(value).padStart(2, '0')

/** `vrull-kopja-2026-12-22-1842.json`; me sekonda kur minuta e ka tashmë një kopje. */
export function copyName(date: Date, withSeconds = false) {
  const time = [date.getHours(), date.getMinutes(), ...(withSeconds ? [date.getSeconds()] : [])].map(pad).join('')
  return `vrull-kopja-${localDate(date)}-${time}.json`
}

const OURS = /^vrull-kopja-(\d{4}-\d{2}-\d{2})-\d{4,6}\.json$/
const dateOf = (name: string) => OURS.exec(name)?.[1]

/**
 * Kopjet që fshihen: mbeten 7 ditët e fundit me kopje dhe dita e fundit e çdo muaji të mëparshëm (deri në 12). Skedarët
 * e një dite mbahen ose fshihen bashkë; një emër që nuk e ka formën tonë nuk preket.
 */
export function staleCopies(names: string[], today: string): string[] {
  const ours = names.flatMap((name) => {
    const date = dateOf(name)
    return date ? [{ name, date }] : []
  })
  const dates = [...new Set(ours.map((copy) => copy.date))].sort().reverse()
  const kept = new Set(dates.slice(0, DAYS_KEPT))
  const months = new Set<string>()
  for (const date of dates) {
    const month = date.slice(0, 7)
    if (month >= today.slice(0, 7) || months.has(month)) continue
    if (months.size === MONTHS_KEPT) break
    months.add(month)
    kept.add(date)
  }
  return ours.filter((copy) => !kept.has(copy.date)).map((copy) => copy.name)
}

function reasonOf(error: unknown): CopyReason {
  const message = error instanceof Error ? error.message : String((error as { message?: unknown } | null)?.message ?? error)
  if (/ENOSPC|no space|storage (is )?full/i.test(message)) return 'space'
  if (/EACCES|EPERM|permission|denied/i.test(message)) return 'access'
  return 'unknown'
}

export function createAutoCopy({ files, build, now, userId, setting, remember }: AutoCopyDeps) {
  let running: Promise<CopyOutcome> | null = null
  let queued: Promise<CopyOutcome> | null = null
  // Një thirrje me dorë e shkruan kopjen edhe me çelësin fikur; `reading`: leximi i bazës ka nisur.
  let manual = false
  let reading = false
  let queuedManual = false

  async function run(): Promise<CopyOutcome> {
    let last: CopyState | null = null
    let user: string | null = null
    try {
      if (!(await files.supported()) || !userId()) return 'skipped'
      const current = await setting()
      user = userId()
      if (!user || (current.off && !manual)) return 'skipped'
      last = current.last?.userId === user ? current.last : null
      reading = true
      const file = await build()
      if (file.user_id !== user || !file.tables.user_settings.some((row) => Boolean(row.onboarded_at))) return 'skipped'

      const at = now()
      const rows = Object.values(file.tables).reduce((sum, table) => sum + table.length, 0)
      const halved = (before: number) => before > SHRINK_MIN_ROWS && rows * 2 < before
      const guard = last?.guard && halved(last.guard.rows) ? last.guard : last?.name && halved(last.rows ?? 0) ? { name: last.name, rows: last.rows ?? 0 } : undefined
      const data = JSON.stringify(file)
      const listed = await files.list().catch(() => null)
      const mine = (last?.names ?? []).filter((written) => !listed || listed.includes(written))
      let name = copyName(at)
      if (mine.includes(name) || listed?.includes(name)) name = copyName(at, true)
      const write = async () => {
        await remember({ ...last, userId: user!, pending: name })
        await files.write(name, data)
      }
      try {
        await write()
      } catch (error) {
        // P.sh. një skedar i një instalimi të mëparshëm me të njëjtin emër, që Android 11+ as nuk e liston, as nuk na lë ta prekim.
        const fallback = copyName(at, true)
        if (fallback === name) throw error
        name = fallback
        await write()
      }
      const names = [...new Set([...mine, name])]
      await remember({ at: at.toISOString(), name, rows, names, userId: user, ...(guard ? { guard } : {}) })
      if (last?.pending && !names.includes(last.pending)) await files.remove(last.pending).catch(() => {})
      await prune(at, names, [name, guard?.name])
      return 'saved'
    } catch (error) {
      if (user) await remember({ ...last, userId: user, failedAt: now().toISOString(), reason: reasonOf(error) }).catch(() => {})
      return 'failed'
    }
  }

  /** Fshin kopjet e vjetra dhe ato të mëparshmet e së njëjtës ditë; gabimi i fshirjes nuk e bën kopjen të dështuar. */
  async function prune(at: Date, names: string[], kept: (string | undefined)[]) {
    const today = localDate(at)
    const old = new Set([...staleCopies(names, today), ...names.filter((name) => dateOf(name) === today)])
    for (const name of old) {
      if (!kept.includes(name)) await files.remove(name).catch(() => {})
    }
  }

  function start(): Promise<CopyOutcome> {
    reading = false
    const current: Promise<CopyOutcome> = run().finally(() => {
      manual = false
      if (running === current) running = null
    })
    running = current
    return current
  }

  return {
    /**
     * Shkruan kopjen. Thirrjet që vijnë para leximit të bazës marrin të njëjtin shkrim; ato që vijnë pas tij presin
     * dhe bëjnë së bashku edhe një shkrim, që ndryshimi i tyre të mos mbetet jashtë.
     */
    copy(options: { manual?: boolean } = {}): Promise<CopyOutcome> {
      if (queued) {
        if (options.manual) queuedManual = true
        return queued
      }
      if (!running) {
        manual = options.manual ?? false
        return start()
      }
      if (!reading) {
        if (options.manual) manual = true
        return running
      }
      queuedManual = options.manual ?? false
      queued = running.then(() => {
        queued = null
        manual = queuedManual
        return start()
      })
      return queued
    },
  }
}
