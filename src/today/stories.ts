import type { LocalStore } from '@/data/store'

// Rrathët e story-ve te Sot (V57, SPEC §0.3f), pa UI: radha dhe gjendja "e shikuar". Radha: "Si ndihesh?" (deri sa
// gjendja e ditës të plotësohet), pastaj të pashikuarat, pastaj të shikuarat; "Gati N%" e fundit pas plotësimit.
// Brenda tyre: "Viti yt" (V157), "Java jote", kuizi, "A e dije?", mentori (bordet "Sot · Stories" dhe "Sot · E diela");
// "A e dije?" dhe kuizi e marrin "të shikuar" nga tabela `learn_events` (sinkronizohet), jo nga telefoni.
// "E shikuar" ruhet vetëm në telefon, për ditën e ushqimit (V46): një ditë tjetër fillon me unaza të pashikuara. "Viti yt"
// del 19 ditë (20 dhjetor deri 7 janar), ndaj i shikuari i tij mbahet për vitin, jo për ditën (`readSeenYears`).

export type StoryKind = 'checkin' | 'year' | 'week' | 'quiz' | 'fact' | 'mentor' | 'ready'

export interface Story {
  kind: StoryKind
  /** Çelësi i qëndrueshëm për "e shikuar": lloji, me javën ose shënimin kur ka. */
  key: string
  seen: boolean
  /** Gatishmëria, për "Gati N%". */
  percent?: number
  /** Shënimi i mentorit. */
  noteId?: string
  /** E hëna e javës që përmbledh "Java jote", ose e kuizit. */
  monday?: string
  /** Viti i "Viti yt". */
  year?: number
}

export interface StoryInput {
  /** Gjendja e ditës është plotësuar. */
  checkedIn: boolean
  /** "Jo sot": unaza e "Si ndihesh?" del e shikuar, por rrethi mbetet (njësoj kur story mbyllet pa u plotësuar). */
  skipped: boolean
  percent: number | null
  /** Shënimi i mentorit i kësaj jave ose seance (V55); null kur nuk ka. */
  mentor: { id: string } | null
  /** E hëna e javës që përmbledh "Java jote" (e diela 20:00 deri të hënën në fund); null jashtë saj. */
  weekMonday: string | null
  /** "A e dije?" i ditës (§0.3e): i parë kur rreshti i ditës ekziston (sinkronizohet); null pa fakt ose me çelësin e fikur. */
  fact?: { date: string; seen: boolean } | null
  /** Kuizi i së dielës (§0.3e) kur java ka 5 fakte: i bërë = i shikuar; null jashtë dritares. */
  quiz?: { monday: string; done: boolean } | null
  /** "Viti yt" (V157): viti nga 20 dhjetori deri më 7 janar, kur ka seancë të mbyllur; i parë për gjithë vitin. */
  year?: { year: number; seen: boolean } | null
  seen: ReadonlySet<string>
}

export function storyRing(input: StoryInput): Story[] {
  const middle: Story[] = []
  if (input.year) middle.push({ kind: 'year', key: `year:${input.year.year}`, seen: input.year.seen, year: input.year.year })
  if (input.weekMonday) middle.push({ kind: 'week', key: `week:${input.weekMonday}`, seen: input.seen.has(`week:${input.weekMonday}`), monday: input.weekMonday })
  if (input.quiz) middle.push({ kind: 'quiz', key: `quiz:${input.quiz.monday}`, seen: input.quiz.done, monday: input.quiz.monday })
  if (input.fact) middle.push({ kind: 'fact', key: `fact:${input.fact.date}`, seen: input.fact.seen })
  if (input.mentor) middle.push({ kind: 'mentor', key: `mentor:${input.mentor.id}`, seen: input.seen.has(`mentor:${input.mentor.id}`), noteId: input.mentor.id })
  const ordered = [...middle.filter((story) => !story.seen), ...middle.filter((story) => story.seen)]
  const ring: Story[] = []
  if (!input.checkedIn) ring.push({ kind: 'checkin', key: 'checkin', seen: input.skipped || input.seen.has('checkin') })
  ring.push(...ordered)
  if (input.checkedIn && input.percent !== null) ring.push({ kind: 'ready', key: 'ready', seen: input.seen.has('ready'), percent: input.percent })
  return ring
}

// --- Të shikuarat në telefon ---

const SEEN_KEY = 'stories-seen'

interface Stored {
  date: string
  ids: string[]
}

/** Çelësat e story-ve të shikuara në datën e dhënë (dita e ushqimit); një ditë tjetër fillon bosh. */
export async function readSeenStories(store: LocalStore, date: string): Promise<Set<string>> {
  const value = (await store.readDevice(SEEN_KEY)) as Partial<Stored> | undefined
  const valid = !!value && value.date === date && Array.isArray(value.ids)
  return new Set(valid ? (value.ids as unknown[]).filter((id): id is string => typeof id === 'string') : [])
}

/** Shënon një story si të shikuar për ditën; dëgjuesit e store-it e marrin (`DEVICE_TABLE`). */
export async function markStorySeen(store: LocalStore, date: string, key: string): Promise<void> {
  const seen = await readSeenStories(store, date)
  if (seen.has(key)) return
  seen.add(key)
  await store.writeDevice(SEEN_KEY, { date, ids: [...seen] } satisfies Stored)
}

// --- "Viti yt": i parë për vitin ---

const YEARS_KEY = 'year-review-seen'

/** Vitet e "Viti yt" të para në këtë telefon. */
export async function readSeenYears(store: LocalStore): Promise<Set<number>> {
  const value = await store.readDevice(YEARS_KEY)
  return new Set(Array.isArray(value) ? value.filter((year): year is number => Number.isInteger(year)) : [])
}

/** Shënon "Viti yt" të parë për vitin (sa herë hapet, nga Sot ose nga Progresi). */
export async function markYearSeen(store: LocalStore, year: number): Promise<void> {
  const seen = await readSeenYears(store)
  if (seen.has(year)) return
  seen.add(year)
  await store.writeDevice(YEARS_KEY, [...seen].sort())
}
