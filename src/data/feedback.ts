// Sugjerimet dhe problemet (V117): përdoruesi dërgon nga "Ndihmë dhe sugjerime", admini i lexon te Admini ›
// "Sugjerimet". Tabela `feedback` nuk sinkronizohet me telefonin: dërgimi është një insert direkt, vetëm me internet.
// Versioni i app-it dhe gjendja e fundit e sinkronizimit shtohen vetë si `diagnostics`. Teksti që po shkruhet ruhet në
// telefon (V225i), derisa të dërgohet; dalja nga llogaria e fshin.
import { safeStorage } from '@/lib/safe-storage'

export type FeedbackKind = 'idea' | 'problem'

export const FEEDBACK_KINDS: FeedbackKind[] = ['idea', 'problem']
export const FEEDBACK_MIN = 10
export const FEEDBACK_MAX = 1000

/** Pjesa e serverit; `app-data.ts` e lidh me Supabase-in, provat me një kopje në kujtesë. */
export interface FeedbackRemote {
  send(entry: { kind: FeedbackKind; body: string; app_version: string; diagnostics: Record<string, unknown> }): Promise<void>
  /** Rreshtat e `feedback` (RLS: vetëm admini i sheh), të papastruar. */
  list(): Promise<unknown[]>
  markRead(id: string, at: string): Promise<void>
}

export interface FeedbackEnv {
  online: boolean
  version: string
  /** Sinkronizimi i fundit: gjendja dhe koha (ISO); null kur s'ka patur ende. */
  lastSync: { status: string; at: string } | null
}

type DraftStorage = typeof safeStorage

export const FEEDBACK_DRAFT_KEY = 'vrull.feedback.draft'

export interface FeedbackDraft {
  kind: FeedbackKind
  body: string
}

export function readDraft(storage: DraftStorage = safeStorage): FeedbackDraft {
  try {
    const raw = JSON.parse(storage.getItem(FEEDBACK_DRAFT_KEY) ?? 'null') as Partial<FeedbackDraft> | null
    return { kind: raw?.kind === 'problem' ? 'problem' : 'idea', body: typeof raw?.body === 'string' ? raw.body.slice(0, FEEDBACK_MAX) : '' }
  } catch {
    return { kind: 'idea', body: '' }
  }
}

export function saveDraft(draft: FeedbackDraft, storage: DraftStorage = safeStorage) {
  try {
    if (draft.body === '') storage.removeItem(FEEDBACK_DRAFT_KEY)
    else storage.setItem(FEEDBACK_DRAFT_KEY, JSON.stringify(draft))
  } catch {
    // Pa vend në telefon: teksti mbetet te fleta sa është e hapur.
  }
}

/** Pas dërgimit: hiqet vetëm teksti që shkoi, jo një tjetër i shkruar ndërkohë. */
export function clearSentDraft(body: string, storage: DraftStorage = safeStorage) {
  if (readDraft(storage).body === body) storage.removeItem(FEEDBACK_DRAFT_KEY)
}

export type SendProblem = 'offline' | 'unreachable' | 'signed_out' | 'too_short' | 'too_long' | 'failed'
export type SendResult = { ok: true } | { ok: false; problem: SendProblem }

/** Teksti i pastruar: pa hapësira anash (si kontrolli i serverit, `btrim`). */
export const feedbackText = (value: string) => value.trim()

export async function sendFeedback(remote: FeedbackRemote, input: { kind: FeedbackKind; body: string }, env: FeedbackEnv): Promise<SendResult> {
  if (!env.online) return { ok: false, problem: 'offline' }
  const body = feedbackText(input.body)
  if (body.length < FEEDBACK_MIN) return { ok: false, problem: 'too_short' }
  if (body.length > FEEDBACK_MAX) return { ok: false, problem: 'too_long' }
  try {
    await remote.send({
      kind: input.kind === 'problem' ? 'problem' : 'idea',
      body,
      app_version: env.version.slice(0, 20),
      diagnostics: { sync: env.lastSync ? { status: env.lastSync.status, at: env.lastSync.at } : null },
    })
    return { ok: true }
  } catch (error) {
    const reason = error instanceof Error ? error.message : ''
    return { ok: false, problem: reason === 'unreachable' || reason === 'signed_out' ? reason : 'failed' }
  }
}

export interface FeedbackItem {
  id: string
  kind: FeedbackKind
  body: string
  appVersion: string
  /** Gjendja e fundit e sinkronizimit që dërgoi telefoni; null kur mungon. */
  sync: { status: string; at: string } | null
  createdAt: string
  readAt: string | null
}

/** Një rresht nga serveri si sugjerim; null kur s'ka id, tekst ose datë. Të dhëna të pabesuara: fushat priten. */
export function parseFeedback(row: unknown): FeedbackItem | null {
  if (typeof row !== 'object' || row === null) return null
  const raw = row as Record<string, unknown>
  if (typeof raw.id !== 'string' || raw.id === '' || typeof raw.body !== 'string' || typeof raw.created_at !== 'string') return null
  const diagnostics = (typeof raw.diagnostics === 'object' && raw.diagnostics !== null ? raw.diagnostics : {}) as Record<string, unknown>
  const sync = (typeof diagnostics.sync === 'object' && diagnostics.sync !== null ? diagnostics.sync : null) as Record<string, unknown> | null
  return {
    id: raw.id,
    kind: raw.kind === 'problem' ? 'problem' : 'idea',
    body: raw.body.slice(0, FEEDBACK_MAX),
    appVersion: typeof raw.app_version === 'string' ? raw.app_version.slice(0, 20) : '',
    sync: sync && typeof sync.status === 'string' && typeof sync.at === 'string' ? { status: sync.status.slice(0, 20), at: sync.at } : null,
    createdAt: raw.created_at,
    readAt: typeof raw.read_at === 'string' ? raw.read_at : null,
  }
}

export type ListResult = { ok: true; items: FeedbackItem[] } | { ok: false; error: 'offline' | 'forbidden' | 'failed' }

/** Lista për adminin: më të rejat të parat. */
export async function listFeedback(remote: FeedbackRemote, online = true): Promise<ListResult> {
  if (!online) return { ok: false, error: 'offline' }
  try {
    const rows = await remote.list()
    const items = rows.flatMap((row) => parseFeedback(row) ?? []).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    return { ok: true, items }
  } catch (error) {
    return { ok: false, error: error instanceof Error && error.message === '42501' ? 'forbidden' : 'failed' }
  }
}

/** "Shëno si të lexuar"; true kur serveri e pranoi. */
export async function markRead(remote: FeedbackRemote, id: string, now: Date): Promise<boolean> {
  try {
    await remote.markRead(id, now.toISOString())
    return true
  } catch {
    return false
  }
}
