import { type FormEvent, useEffect, useId, useMemo, useRef, useState } from 'react'
import { formatWeight, useWeightUnit } from '@/lib/weight-unit'
import { useLocation, useNavigate } from 'react-router'
import { commonFoods, fullIndex } from '@/catalog/use-catalog'
import { portionLabel } from '@/components/food/food-labels'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icons'
import { surfaceClass } from '@/components/ui/surface'
import {
  type BoxContext,
  type BoxDraft,
  type BoxError,
  type BoxExercise,
  type BoxFood,
  type BoxSupplement,
  type LocalDraft,
  acceptExtra,
  boxContext,
  boxedToast,
  chooseOption,
  draftRows,
  draftTotals,
  findsFood,
  hasRows,
  isUnderstood,
  localDraft,
  logBoxDraft,
  mergeAnswer,
  moveToday,
  notLogged,
  pendingExtra,
  placeFoods,
  removeRow,
  resolveDraft,
  setGrams,
  setMeal,
} from '@/data/ai-box'
import { AI_MONTHLY_LIMIT_EUR, aiMonth } from '@/data/ai-usage'
import { boxRemote, store, useLocalQuery } from '@/data/app-data'
import { currentFoodDate, type NutritionDay, nutritionDay } from '@/data/nutrition'
import type { MonthSpend } from '@/data/pdf-import'
import type { CoachAnswer, ParseRequest, ParseTurn } from '../../supabase/functions/log-parse/shared'
import type { I18n } from '@/i18n'
import { mealName, nameInSentence } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { euro, euroLimit } from './ai-format'
import { boxText } from '@/lib/box-text'
import { cn } from '@/lib/cn'
import { useOnline } from '@/lib/use-online'
import { useServerDown } from '@/data/server-state'
import { ServerNote } from '@/components/layout/server-note'
import { useSheetParam } from '@/components/layout/use-sheet-param'
import { answerGrams, foodQueries, waitsForServer } from '@/nutrition/free-text'
import { addFoodPath, mealNow } from '@/nutrition/food-route'
import type { MealKey } from '@/nutrition/meals'

// Kutia e AI-së (V40, V2-E2-13; bordet V22-Kutia-*): shkrimi ose zëri i tastierës, pyetja kur mungon një
// sasi, përmbledhja ku çdo rresht ndryshohet ose hiqet, dhe "Regjistro të gjitha". Asgjë nuk shkruhet
// para konfirmimit. Ushqimi, uji dhe suplementet lexohen së pari në telefon, pa AI dhe pa internet (V177); te AI-ja
// shkojnë setet, pyetjet, fotoja dhe çdo tekst që telefoni nuk e kupton të tërin.

/** Foto e pjatës si e dërgon fleta e vaktit (meal-quick.tsx). */
type BoxPhoto = NonNullable<ParseRequest['image']>

/** Pse nuk doli një lexim: gabimi i AI-së, ose pa rrjet një tekst që telefoni nuk e kupton. */
type Problem = BoxError | 'offline'

type Phase = { kind: 'compose'; error: Problem | null; month?: MonthSpend } | { kind: 'reading'; text: string } | { kind: 'review'; review: Review }

type NoteKey = 'box.note.phone' | 'box.note.limit' | 'box.note.answer' | 'box.error.offline' | 'box.error.failed' | 'server.noAnswer'

interface Review {
  draft: BoxDraft
  /** Mesazhet e përdoruesit dhe pyetjet, për një përgjigje të lirë. */
  history: ParseTurn[]
  /** Kush e lexoi: telefoni (V177, pa kosto) ose AI-ja. */
  source: 'phone' | 'ai'
  /** Çfarë duhet ditur për këtë lexim: AI-ja nuk u përgjigj, ose përgjigjja e fundit nuk u lexua. */
  note?: NoteKey
  costEur: number
  /** Dita e ushqimit kur u dërgua mesazhi (V46): "sot" te përmbledhja, edhe kur rreshti i parë është i djeshëm. */
  foodDate: string
}

/** Foto nga fleta e vaktit (V2-E2-16): vakti dhe dita e fletës, që fotoja të mos varet nga fjalët. */
interface PhotoTarget {
  date: string
  meal: MealKey
}

/** Mesazhet e përdoruesit me radhë: i pari dhe përgjigjet pas tij. */
const saidIn = (review: Review) => review.history.filter((turn) => turn.role === 'user').map((turn) => turn.text)

/** Sasia e një rreshti: porcioni me fjalë dhe gramët, ose porcionet te makrot e shpejta, që s'kanë gramë. */
const amountText = (i18n: I18n, row: BoxFood) =>
  row.quick ? portionLabel(i18n, { grams: null, servings: (row.grams ?? 0) / 100, servingG: null, servingLabel: null }) : [row.portion, i18n.fmt.unit(row.grams ?? 0, 'g')].filter(Boolean).join(' · ')

const firstPending = (draft: BoxDraft) => draft.foods.find((row) => row.grams === null) ?? null

export function AiBoxPage() {
  const i18n = useI18n()
  const { t } = i18n
  const navigate = useNavigate()
  const location = useLocation()
  const online = useOnline()
  // Teksti nga fusha "Çfarë hëngre?" te Ushqimi (`state.text` pa foto) e mbush fushën, dhe me `state.send` lexohet menjëherë (V206).
  const [text, setText] = useState(() => {
    const state = location.state as { photo?: BoxPhoto; text?: string } | null
    return state?.text && !state.photo ? state.text : boxText.get()
  })
  const [phase, setPhase] = useState<Phase>({ kind: 'compose', error: null })
  // Dita e Ushqimit nga e cila u shkrua teksti, kur nuk është sot (V167a); `state` fshihet më poshtë, ndaj lexohet një herë.
  const [askedDate] = useState(() => (location.state as { date?: string } | null)?.date)
  // Faqja nga u hap kutia: atje shkon njoftimi me "Zhbëj".
  const [from] = useState(() => (location.state as { from?: string } | null)?.from)
  const close = () => (location.key === 'default' ? navigate('/', { replace: true }) : navigate(-1))

  // Foto e pjatës nga fleta e vaktit (V2-E2-16): dërgohet menjëherë, një herë, pa prekur tekstin e ruajtur. Teksti me
  // `send` njësoj (V206): `state` fshihet, që kthimi mbrapa të mos e dërgojë përsëri.
  const sent = useRef(false)
  useEffect(() => {
    const state = location.state as { photo?: BoxPhoto; text?: string; send?: boolean; target?: PhotoTarget } | null
    if (state?.text && !state.photo) {
      boxText.set(state.text)
      navigate(location.pathname, { replace: true, state: null })
      if (state.send && !sent.current) {
        sent.current = true
        void send(state.text.trim(), null)
      }
      return
    }
    if (!state?.photo || sent.current) return
    sent.current = true
    navigate(location.pathname, { replace: true, state: null })
    void send(state.text ?? '', null, { image: state.photo, target: state.target })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const changeText = (value: string) => {
    setText(value)
    boxText.set(value)
  }

  /**
   * Lexon mesazhin (ose përgjigjen te pyetja) dhe e bashkon me draftin që ekziston. Telefoni provon i pari (V177); AI-ja
   * thirret kur ai nuk e kupton të tërin, kur ka foto ose kur kërkohet me "Lexoje me AI" (`reread`: leximi që ajo zëvendëson).
   * Kur AI-ja nuk përgjigjet, mbetet leximi i telefonit me çfarë kuptoi. Vaktet e ruajtura (V178e) i njeh vetëm telefoni:
   * rreshtat e tyre mbeten, dhe te AI-ja shkon teksti pa to.
   */
  async function send(message: string, previous: Review | null, { image, target, reread }: { image?: BoxPhoto; target?: PhotoTarget; reread?: Review } = {}) {
    const now = new Date()
    const pendingFood = previous ? firstPending(previous.draft) : null
    const back = (problem: Problem, month?: MonthSpend) =>
      setPhase(
        previous
          ? { kind: 'review', review: { ...previous, note: pendingFood ? 'box.note.answer' : problem !== 'offline' ? 'box.error.failed' : navigator.onLine ? 'server.noAnswer' : 'box.error.offline' } }
          : reread
            ? { kind: 'review', review: { ...reread, note: problem === 'limit' ? 'box.note.limit' : 'box.note.phone' } }
            : { kind: 'compose', error: problem, month },
      )
    const amount = pendingFood ? answerGrams(message, pendingFood.options) : null
    if (previous && pendingFood && amount) {
      const draft = chooseOption(previous.draft, pendingFood.key, { label: amount.portion, grams: amount.grams })
      setPhase({ kind: 'review', review: { ...previous, note: undefined, draft, history: nextTurns(previous.history, message, draft) } })
      return
    }
    setPhase({ kind: 'reading', text: message })
    let box: BoxContext
    let local: LocalDraft | null
    try {
      box = await boxContext(store, now, i18n)
      local = image ? null : await localDraft(store, message, box, await commonFoods(), now, i18n)
    } catch {
      back('ai_failed')
      return
    }
    const review = (parsed: BoxDraft, source: Review['source'], extra: Partial<Review> = {}, answer?: CoachAnswer | null): Phase => {
      const resolved = target ? placeFoods(parsed, target) : askedDate ? moveToday(parsed, box.request.date, askedDate) : parsed
      const draft = previous ? mergeAnswer(previous.draft, resolved) : resolved
      return {
        kind: 'review',
        review: { draft, history: nextTurns(previous?.history ?? [], message, draft, answer), source: previous?.source === 'ai' ? 'ai' : source, costEur: previous?.costEur ?? 0, foodDate: previous?.foodDate ?? box.request.date, ...extra },
      }
    }
    if (local && !reread && (isUnderstood(local) || (!navigator.onLine && hasRows(local)))) {
      setPhase(review(local, 'phone'))
      return
    }
    if (!navigator.onLine) {
      back('offline')
      return
    }
    // Me "Lexoje me AI" rreshtat e vakteve merren nga leximi që sheh përdoruesi, me ndryshimet e tij.
    const own = (reread?.draft ?? local)?.foods.filter((row) => row.own) ?? []
    const rest = own.length > 0 ? (local?.forAi ?? null) : null
    const result = await boxRemote.parse({ ...box.request, text: rest ?? message, history: previous?.history ?? [], ...(image ? { image } : {}) }).catch(() => ({ ok: false as const, error: 'ai_failed' as const }))
    if (!result.ok) {
      if (local && !reread && hasRows(local)) setPhase(review(local, 'phone', { note: result.error === 'limit' ? 'box.note.limit' : 'box.note.phone' }))
      else back(result.error, 'month' in result ? result.month : undefined)
      return
    }
    const parsed = await resolveDraft(store, result.draft, box, now)
    setPhase(review({ ...parsed, foods: rest === null ? parsed.foods : [...own, ...parsed.foods] }, 'ai', { source: 'ai', costEur: (previous?.costEur ?? 0) + result.costEur }, result.draft.answer))
  }

  /** Biseda me mesazhin e ri dhe me pyetjen ose përgjigjen e trajnerit që del pas tij. */
  function nextTurns(history: ParseTurn[], message: string, draft: BoxDraft, answer?: CoachAnswer | null): ParseTurn[] {
    const pending = firstPending(draft)
    const turns: ParseTurn[] = [...history, { role: 'user', text: message }]
    if (pending) turns.push({ role: 'assistant', text: t('box.question.amount', { food: nameInSentence(pending.name, i18n.lang) }) })
    else if (answer) turns.push({ role: 'assistant', text: [answer.headline, answer.text].filter(Boolean).join('. ') })
    return turns
  }

  async function logAll(draft: BoxDraft, source: Review['source']) {
    const { written } = await logBoxDraft(store, draft)
    const boxed = await boxedToast(store, draft, written)
    // Çfarë telefoni nuk e kuptoi mbetet te kutia, që AI-ja ta lexojë kur të ketë rrjet.
    changeText(source === 'phone' ? notLogged(draft).parts.join(', ') : '')
    if (location.key === 'default') await navigate('/', { replace: true, state: boxed ? { boxed } : null })
    else {
      // Kthimi si "Mbyll", pastaj e njëjta faqe merr njoftimin te `state`, pa shtuar hyrje në histori.
      await navigate(-1)
      if (boxed && from) {
        // Faqja e kthyer vizatohet para zëvendësimit: ndryshe të dyja bashkohen dhe vendi i saj humbet (V225d).
        await new Promise((resolve) => setTimeout(resolve, 50))
        await navigate(from, { replace: true, state: { boxed } })
      }
    }
  }

  /** "Kërko te ushqimet" kur kutia nuk e lexoi: kërkimi i vaktit të radhës me emrin nga i njëjti tekst, te dita e hapur (V167a). */
  async function searchFoods() {
    const now = new Date()
    const day = await nutritionDay(store, askedDate ?? (await currentFoodDate(store, now)), now)
    // Emri i plotë, ana e parë, fjala e parë: i pari që gjen diçka, që ekrani të mos dalë bosh.
    const queries = foodQueries(text)
    const index = await fullIndex()
    let query = queries[0] ?? text.trim()
    for (const candidate of queries) {
      if (await findsFood(store, candidate, index, t)) {
        query = candidate
        break
      }
    }
    void navigate(addFoodPath(mealNow(day) ?? 'lunch', day, { q: query }), { replace: true })
  }

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col bg-background pt-[var(--safe-top)] text-foreground">
      <header className="flex h-14 shrink-0 items-center gap-1 border-b border-border px-2">
        <Button variant="ghost" size="icon" aria-label={t('box.close')} className="rounded-pill" onClick={close}>
          <Icon name="mbyll-vrull" size={22} />
        </Button>
        <h1 className="min-w-0 flex-1 type-title">{t('box.title')}</h1>
      </header>
      {phase.kind === 'review' ? (
        <ReviewView
          review={phase.review}
          askedDate={askedDate}
          online={online}
          onChange={(draft) => setPhase({ kind: 'review', review: { ...phase.review, draft } })}
          onAnswer={(answer) => void send(answer, phase.review)}
          onReadWithAi={() => void send(saidIn(phase.review).join('\n'), null, { reread: phase.review })}
          onLog={(draft) => void logAll(draft, phase.review.source)}
        />
      ) : (
        <ComposeView
          text={text}
          online={online}
          reading={phase.kind === 'reading'}
          error={phase.kind === 'compose' ? phase.error : null}
          month={phase.kind === 'compose' ? phase.month : undefined}
          onChange={changeText}
          onSend={() => void send(text.trim(), null)}
          onSearch={() => void searchFoods()}
        />
      )}
    </div>
  )
}

function errorText({ t, fmt }: I18n, error: Problem, text: string, month?: MonthSpend): string {
  // Një set ose pyetje pret serverin; një ushqim i palexuar merr këshillën e sasisë (V206).
  if (error === 'offline' && waitsForServer(text)) return t(navigator.onLine ? 'box.error.serverWaits' : 'box.error.waits')
  if (error === 'offline') return t(navigator.onLine ? 'server.boxFailed' : 'box.error.offline')
  if (error === 'limit') return t('box.error.limit', { spent: euro(fmt, month?.spentEur ?? 0), limit: euro(fmt, month?.limitEur ?? AI_MONTHLY_LIMIT_EUR) })
  if (error === 'too_long') return t('box.error.tooLong')
  if (error === 'unauthorized') return t('box.error.unauthorized')
  return t('box.error.failed')
}

/** Typical cost of one box message with Haiku (docs/MESIMET.md › AI-ja: 0,001 € the first message, less after). */
const MESSAGE_COST_EUR = 0.001
const EXAMPLES = ['box.example.1', 'box.example.2', 'box.example.3', 'box.example.4'] as const
/** Pa serverin ose pa internet, vetëm shembuj që i lexon telefoni (V206). */
const PHONE_EXAMPLES = ['box.example.1', 'box.example.2', 'box.example.phone.1', 'box.example.phone.2'] as const

/**
 * Kutia bosh (V2-E3-30; bordi "Kutia e AI-së · bosh"): "Shkruaj si i thua një shoku", një rresht se çfarë
 * kupton, katër shembuj që preken dhe e mbushin fushën, dhe kostoja e mesazhit me shumën e muajit.
 */
function EmptyIntro({ showExamples, failed, onPick }: { showExamples: boolean; failed: boolean; onPick: (example: string) => void }) {
  const { t, fmt } = useI18n()
  const down = useServerDown()
  const online = useOnline()
  const month = useLocalQuery(() => aiMonth(store), [])
  return (
    <>
      <div className="flex flex-col gap-2">
        <h2 className="m-0 type-display-m">{t('box.empty.title')}</h2>
        <p className="m-0 type-body text-muted-foreground">{t('box.empty.text')}</p>
      </div>
      {showExamples ? (
        <ul aria-label={t('box.examples')} className="m-0 flex list-none flex-col gap-2 p-0">
          {(down || !online ? PHONE_EXAMPLES : EXAMPLES).map((key) => (
            <li key={key}>
              <button
                type="button"
                onClick={() => onPick(t(key))}
                className={cn(surfaceClass, 'flex min-h-touch w-full items-center rounded-lg px-3.5 py-2.5 text-left type-body focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground')}
              >
                {t(key)}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {/* Gabimi i dërgimit e thotë vetë që serveri nuk përgjigjet: dy herë do të ishte tepër. */}
      {down ? (
        failed ? null : <ServerNote>{t('server.box')}</ServerNote>
      ) : month ? (
        <p className="m-0 type-caption text-muted-foreground tabular-nums">
          {t('box.empty.cost', { cost: euro(fmt, MESSAGE_COST_EUR, 3), spent: euro(fmt, month.spentEur), limit: euroLimit(fmt, month.limitEur) })}
        </p>
      ) : null}
    </>
  )
}

function ComposeView({
  text,
  online,
  reading,
  error,
  month,
  onChange,
  onSend,
  onSearch,
}: {
  text: string
  online: boolean
  reading: boolean
  error: Problem | null
  month?: MonthSpend
  onChange: (text: string) => void
  onSend: () => void
  onSearch: () => void
}) {
  const i18n = useI18n()
  const { t } = i18n
  const id = useId()
  const field = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    field.current?.focus()
  }, [])
  /** Shembulli që preket e mbush fushën (pa e dërguar) dhe e fokuson, që përdoruesi ta ndryshojë ose ta dërgojë. */
  const pick = (example: string) => {
    onChange(example)
    field.current?.focus()
  }
  const canSend = !reading && text.trim().length > 0
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (canSend) onSend()
  }
  return (
    <form onSubmit={submit} aria-label={t('box.title')} className="flex flex-1 flex-col">
      <div className="flex flex-1 flex-col gap-3.5 px-4 pt-4">
        {reading ? (
          <>
            <p className="m-0 max-w-[300px] self-end rounded-[16px_16px_4px_16px] border border-border bg-surface-2 px-3.5 py-3 type-body-l">{text}</p>
            <p role="status" className="m-0 flex items-center gap-2 type-label text-data">
              <Icon name="shkendija" size={16} className="animate-pulse" />
              {t('box.reading')}
            </p>
          </>
        ) : (
          <EmptyIntro showExamples={text.trim() === ''} failed={error !== null} onPick={pick} />
        )}
        {error && !reading ? (
          <p role="alert" className={cn(surfaceClass, 'm-0 rounded-lg p-3.5 type-body')}>
            {errorText(i18n, error, text, month)}
          </p>
        ) : null}
        {error && error !== 'too_long' && !reading && text.trim() && !waitsForServer(text) ? (
          <Button variant="secondary" className="shrink-0 self-start" onClick={onSearch}>
            {t('box.search')}
          </Button>
        ) : null}
      </div>
      <div className="sticky bottom-0 flex shrink-0 flex-col gap-2.5 border-t border-border bg-background px-4 pt-3 pb-[calc(var(--safe-bottom)+16px)]">
        {online ? null : (
          <div role="status" className="flex gap-2.5 rounded-lg border border-subtle bg-surface p-3.5">
            <Icon name="pa-internet" size={20} className="mt-0.5 shrink-0" />
            <span className="flex flex-col gap-0.5">
              <span className="type-body-strong">{t('box.offline.title')}</span>
              <span className="type-caption text-muted-foreground">{t('box.offline.text')}</span>
            </span>
          </div>
        )}
        <div className="flex items-end gap-2">
          <label htmlFor={id} className="sr-only">
            {t('box.input')}
          </label>
          <textarea
            id={id}
            ref={field}
            rows={3}
            value={text}
            placeholder={t('box.input')}
            readOnly={reading}
            onChange={(event) => onChange(event.target.value)}
            className="min-h-[72px] min-w-0 flex-1 resize-none rounded-lg border border-subtle bg-surface px-3.5 py-3 type-body-l text-foreground placeholder:text-muted-foreground"
          />
          <Button
            type="submit"
            variant={canSend ? 'primary' : 'secondary'}
            size="icon"
            ground="page"
            aria-label={t('box.send')}
            disabled={!canSend}
            className="size-[52px] rounded-lg"
          >
            <Icon name="dergo" size={22} />
          </Button>
        </div>
        <p className="m-0 type-caption text-muted-foreground">{t('box.dock.hint')}</p>
      </div>
    </form>
  )
}

function ReviewView({
  review,
  online,
  askedDate,
  onChange,
  onAnswer,
  onReadWithAi,
  onLog,
}: {
  review: Review
  askedDate?: string
  online: boolean
  onChange: (draft: BoxDraft) => void
  onAnswer: (answer: string) => void
  onReadWithAi: () => void
  onLog: (draft: BoxDraft) => void
}) {
  const down = useServerDown()
  const pending = firstPending(review.draft)
  const said = saidIn(review)
  // Leximi i telefonit mund t'i jepet edhe AI-së, përveç kur ajo sapo nuk u përgjigj ose serveri është i ndalur.
  const readWithAi = review.source === 'phone' && online && !down && review.note !== 'box.note.phone' && review.note !== 'box.note.limit' ? onReadWithAi : null
  if (pending) return <QuestionView date={review.foodDate} draft={review.draft} pending={pending} said={said} note={review.note} readWithAi={readWithAi} onChange={onChange} onAnswer={onAnswer} />
  // Vetëm një pyetje për trajnerin, pa asgjë për të regjistruar: përgjigja dhe kutia për mesazhin e radhës.
  if (review.draft.answer && draftRows(review.draft) === 0 && !pendingExtra(review.draft)) return <CoachView answer={review.draft.answer} said={said} note={review.note} onAnswer={onAnswer} />
  return <SummaryView review={review} askedDate={askedDate} said={said} readWithAi={readWithAi} onChange={onChange} onLog={onLog} />
}

function Note({ note }: { note?: NoteKey }) {
  const { t } = useI18n()
  return note ? (
    <p role="alert" className={cn(surfaceClass, 'm-0 rounded-lg p-3.5 type-body')}>
      {t(note)}
    </p>
  ) : null
}

/** Leximi i telefonit nuk u pëlqye: të njëjtat mesazhe te AI-ja, që njeh edhe ushqime jashtë Listës (V177). */
function ReadWithAi({ onRead }: { onRead: (() => void) | null }) {
  const { t } = useI18n()
  return onRead ? (
    <Button variant="ghost" className="h-touch gap-2 self-start rounded-md px-0 font-text text-base font-semibold normal-case tracking-normal text-data" onClick={onRead}>
      <Icon name="shkendija" size={18} />
      {t('box.phone.withAi')}
    </Button>
  ) : null
}

function Said({ texts }: { texts: string[] }) {
  return (
    <>
      {texts.map((text, index) => (
        <p key={index} className="m-0 max-w-[300px] self-end rounded-[16px_16px_4px_16px] border border-border bg-surface-2 px-3.5 py-3 type-body-l whitespace-pre-line">
          {text}
        </p>
      ))}
    </>
  )
}

function QuestionView({
  date,
  draft,
  pending,
  said,
  note,
  readWithAi,
  onChange,
  onAnswer,
}: {
  date: string
  draft: BoxDraft
  pending: BoxFood
  said: string[]
  note?: NoteKey
  readWithAi: (() => void) | null
  onChange: (draft: BoxDraft) => void
  onAnswer: (answer: string) => void
}) {
  const { t, fmt, lang } = useI18n()
  const headingId = useId()
  const answerId = useId()
  const [answer, setAnswer] = useState('')
  const food = nameInSentence(pending.name, lang)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (answer.trim()) onAnswer(answer.trim())
  }
  return (
    <div className="flex flex-1 flex-col">
      <div className="flex flex-1 flex-col gap-4 px-4 pt-4 pb-4">
        <Said texts={said} />
        {/* `key`: pyetja tjetër ka butonat e vet, edhe me të njëjtat masa; prekja e dytë nuk i përgjigjet. */}
        <section key={pending.key} aria-labelledby={headingId} className="flex flex-col gap-3">
          <span className="flex items-center gap-2 type-label text-data">
            <Icon name="shkendija" size={16} />
            {t('box.question.label')}
          </span>
          <h2 id={headingId} className="m-0 type-display-s">
            {t('box.question.amount', { food })}
          </h2>
          <p className="m-0 type-body text-muted-foreground">{t('box.question.why')}</p>
          <div role="group" aria-label={t('box.question.options', { food })} className="flex flex-wrap gap-2">
            {pending.options.map((option) => (
              <Button key={`${option.label}${option.grams}`} variant="secondary" ground="page" className="h-12 rounded-md font-text text-base font-semibold normal-case tracking-normal" onClick={() => onChange(chooseOption(draft, pending.key, option))}>
                {[option.label, fmt.unit(option.grams, 'g')].filter(Boolean).join(' · ')}
              </Button>
            ))}
            <Button variant="ghost" className="h-auto min-h-12 max-w-full whitespace-normal rounded-md py-2 font-text text-base font-semibold normal-case tracking-normal text-muted-foreground" onClick={() => onChange(removeRow(draft, pending.key))}>
              {t('box.question.leave', { food })}
            </Button>
          </div>
        </section>
        <Note note={note} />
        <Understood draft={draft} date={date} />
        <ReadWithAi onRead={readWithAi} />
      </div>
      <form onSubmit={submit} className="sticky bottom-0 flex items-end gap-2 border-t border-border bg-background px-4 pt-2.5 pb-[calc(var(--safe-bottom)+16px)]">
        <label htmlFor={answerId} className="sr-only">
          {t('box.answer.label')}
        </label>
        <textarea
          id={answerId}
          rows={1}
          value={answer}
          placeholder={t('box.answer.label')}
          onChange={(event) => setAnswer(event.target.value)}
          className="min-h-[52px] min-w-0 flex-1 resize-none rounded-lg border border-subtle bg-surface p-3.5 type-body-l text-foreground placeholder:text-muted-foreground"
        />
        <Button type="submit" variant="secondary" ground="page" size="icon" aria-label={t('box.send')} disabled={!answer.trim()} className="size-[52px] rounded-lg">
          <Icon name="dergo" size={22} />
        </Button>
      </form>
    </div>
  )
}

/** "Çfarë kuptova": çdo rresht me vaktin e vet; ai që pret sasinë ka "sa?". */
function Understood({ draft, date }: { draft: BoxDraft; date: string }) {
  // Vaktet me emrat e planit (V145, V248).
  const plan = useLocalQuery(() => nutritionDay(store, date, new Date()), [date])?.meals
  const i18n = useI18n()
  const { t, fmt } = i18n
  const headingId = useId()
  const rows = [
    ...draft.foods.map((row) => ({ key: row.key, meal: row.meal, text: row.grams === null ? row.name : `${row.name}, ${(!row.quick && row.portion) || amountText(i18n, row)}`, pending: row.grams === null })),
    ...draft.supplements.map((row) => ({ key: row.key, meal: row.meal, text: row.name, pending: false })),
    ...draft.water.map((row) => ({ key: row.key, meal: null, text: `${t('box.summary.water')}, ${fmt.unit(row.ml, 'ml')}`, pending: false })),
  ]
  return (
    <section aria-labelledby={headingId} className={cn(surfaceClass, 'flex flex-col rounded-lg px-3.5 py-1')}>
      <h2 id={headingId} className="m-0 pt-2.5 pb-1.5 type-label text-muted-foreground">
        {t('box.question.understood')}
      </h2>
      <ul className="m-0 list-none p-0">
        {rows.map((row) => (
          <li key={row.key} className="flex min-h-touch items-center gap-3 border-t border-border type-body">
            <span className="w-[112px] shrink-0 text-muted-foreground">{row.meal ? mealName(t, row.meal, plan) : '—'}</span>
            <span className="min-w-0 flex-1">{row.text}</span>
            {row.pending ? <span className="shrink-0 rounded-sm border border-data px-2 py-0.5 type-caption text-data">{t('box.question.missing')}</span> : null}
          </li>
        ))}
      </ul>
    </section>
  )
}

function SummaryView({ review, askedDate, said, readWithAi, onChange, onLog }: { review: Review; askedDate?: string; said: string[]; readWithAi: (() => void) | null; onChange: (draft: BoxDraft) => void; onLog: (draft: BoxDraft) => void }) {
  const i18n = useI18n()
  const { t, fmt } = i18n
  const { draft } = review
  const [editing, setEditing, closeEditing] = useSheetParam('rreshti')
  const [saving, setSaving] = useState(false)
  const date = review.foodDate
  const today = useLocalQuery(() => nutritionDay(store, date, new Date()), [date])
  // Kur asnjë ushqim s'shkon te sot (kutia nga një ditë tjetër, V167a), totali poshtë është i ditës së tyre.
  const totalsDate = askedDate && !draft.foods.some((row) => row.date === date) ? askedDate : date
  const totals = useLocalQuery(() => nutritionDay(store, totalsDate, new Date()), [totalsDate])
  const slotTime = useMemo(() => new Map([...(today?.meals ?? []), ...(today?.supplementHours ?? [])].map((slot) => [slot.meal, slot.time])), [today])
  const groups = useMemo(() => {
    const order = new Map((today?.meals ?? []).map((slot, index) => [slot.meal, index]))
    const byGroup = new Map<string, BoxFood[]>()
    for (const row of draft.foods) {
      const key = `${row.date}|${row.meal}`
      byGroup.set(key, [...(byGroup.get(key) ?? []), row])
    }
    return [...byGroup.entries()].sort(([a], [b]) => {
      const [dateA, mealA] = a.split('|')
      const [dateB, mealB] = b.split('|')
      return dateA === dateB ? (order.get(mealA as MealKey) ?? 99) - (order.get(mealB as MealKey) ?? 99) : dateA.localeCompare(dateB)
    })
  }, [draft.foods, today])
  const rows = draftRows(draft)
  const extra = pendingExtra(draft)
  const empty = rows === 0 && !extra && !draft.answer
  const skipped = notLogged(draft)
  const added = draftTotals({ ...draft, foods: draft.foods.filter((row) => row.date === totals?.date) })
  const edited = draft.foods.find((row) => row.key === editing) ?? null
  const editedSupplement = draft.supplements.find((row) => row.key === editing) ?? null
  const mealKeys = (today?.meals ?? []).map((slot) => slot.meal)
  const cost = Math.max(0.001, Math.round(review.costEur * 1000) / 1000)
  const header = (row: { date: string; meal: MealKey }) => {
    const meal = mealName(t, row.meal, today?.meals)
    // Çdo ditë tjetër thuhet me datë, edhe "dje" (V248): pas mesnate "Dje" e Ushqimit është ditë tjetër.
    if (row.date !== date) return t('box.summary.onDate', { meal, date: fmt.date(new Date(`${row.date}T12:00:00`), { weekday: false }) })
    const time = slotTime.get(row.meal)
    return time ? t('box.summary.mealAt', { meal, time }) : meal
  }

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex flex-1 flex-col gap-3.5 px-4 pt-4 pb-4">
        <Said texts={said} />
        {draft.answer ? <CoachCard answer={draft.answer} /> : null}
        <h2 className="m-0 type-display-s">{t('box.summary.title')}</h2>
        <Note note={review.note} />
        {empty ? <p className="m-0 type-body-l text-muted-foreground">{t(skipped.photoWithoutFood ? 'box.summary.photoEmpty' : 'box.summary.empty')}</p> : null}
        {draft.exercises.map((row) => (
          <ExerciseCard key={row.key} row={row} onExtra={(accept) => onChange(acceptExtra(draft, row.key, accept))} onRemove={() => onChange(removeRow(draft, row.key))} />
        ))}
        {groups.map(([key, rows]) => (
          <section key={key} aria-label={header(rows[0])} className={cn(surfaceClass, 'flex flex-col rounded-lg px-3.5 py-1')}>
            <h3 className="m-0 pt-2.5 pb-1.5 type-label text-muted-foreground">{header(rows[0])}</h3>
            <ul className="m-0 list-none p-0">
              {rows.map((row) => (
                <li key={row.key} className="border-t border-border">
                  <button
                    type="button"
                    aria-label={t('box.summary.edit', { name: row.name })}
                    onClick={() => setEditing(row.key)}
                    className="flex min-h-row w-full items-center gap-3 py-2 text-left"
                  >
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="type-body-strong">{row.name}</span>
                      <span className="type-caption text-muted-foreground tabular-nums">
                        {amountText(i18n, row)}
                        {row.estimated || row.isNew ? ` · ${t('box.summary.estimate')}` : ''}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-0.5 tabular-nums">
                      <span className="type-body-strong">{fmt.unit(Math.round(row.macros.kcal), 'kcal')}</span>
                      <span className="type-caption text-muted-foreground">{fmt.unit(Math.round(row.macros.proteinG), 'g')}</span>
                    </span>
                    <Icon name="laps" size={18} className="shrink-0 text-muted-foreground" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {draft.supplements.length ? (
          <section aria-label={t('box.summary.supplements')} className={cn(surfaceClass, 'flex flex-col rounded-lg px-3.5 py-1')}>
            <h3 className="m-0 pt-2.5 pb-1.5 type-label text-muted-foreground">{t('box.summary.supplements')}</h3>
            <ul className="m-0 list-none p-0">
              {draft.supplements.map((row) => (
                <li key={row.key} className="border-t border-border">
                  {/* Vakti i suplementit vendos ku numërohet proteina (V39): ndryshohet si te ushqimi. */}
                  <button type="button" aria-label={t('box.summary.edit', { name: row.name })} onClick={() => setEditing(row.key)} className="flex min-h-row w-full items-center gap-3 py-2 text-left">
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="type-body-strong">{row.name}</span>
                      <span className="type-caption text-muted-foreground">{`${header(row)} · ${t('box.summary.doses', { count: row.amount })}`}</span>
                    </span>
                    <Icon name="laps" size={18} className="shrink-0 text-muted-foreground" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {draft.water.length ? (
          <section aria-label={t('box.summary.water')} className={cn(surfaceClass, 'flex flex-col rounded-lg px-3.5 py-1')}>
            <h3 className="m-0 pt-2.5 pb-1.5 type-label text-muted-foreground">{t('box.summary.water')}</h3>
            <ul className="m-0 list-none p-0">
              {draft.water.map((row) => (
                <li key={row.key} className="flex min-h-row items-center gap-3 border-t border-border">
                  <span className="min-w-0 flex-1 type-body-strong tabular-nums">{[fmt.unit(row.ml, 'ml'), row.date === date ? null : fmt.date(new Date(`${row.date}T12:00:00`), { weekday: false }), row.time].filter(Boolean).join(' · ')}</span>
                  <Button variant="ghost" size="icon" aria-label={t('box.edit.remove')} onClick={() => onChange(removeRow(draft, row.key))} className="text-muted-foreground">
                    <Icon name="mbyll-vrull" size={18} />
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {skipped.photoWithoutFood && !empty ? <p className="m-0 type-caption text-muted-foreground">{t('box.summary.photoEmpty')}</p> : null}
        {skipped.parts.length ? <p className="m-0 type-caption text-muted-foreground">{t(review.source === 'phone' ? 'box.phone.notUnderstood' : 'box.summary.notUnderstood', { text: skipped.parts.join('; ') })}</p> : null}
        <ReadWithAi onRead={readWithAi} />
      </div>
      <div className="sticky bottom-0 flex shrink-0 flex-col gap-2 bg-background px-4 pt-2.5 pb-[calc(var(--safe-bottom)+20px)]">
        {totals?.targets && draft.foods.length ? (
          <p className="m-0 flex items-baseline justify-between gap-3 border-t border-border pt-2.5 tabular-nums">
            <span className="type-caption text-muted-foreground">{t(totalsDate === date ? 'box.summary.after' : 'box.summary.afterDay')}</span>
            <span className="flex flex-col items-end">
              <span className="type-body-strong">{t('box.summary.kcal', { eaten: Math.round(totals.totals.kcal + added.kcal), target: Math.round(totals.targets.kcal) })}</span>
              <span className="type-caption text-muted-foreground">
                {t('box.summary.protein', { eaten: Math.round(totals.totals.proteinG + added.proteinG), target: Math.round(totals.targets.proteinG) })}
              </span>
            </span>
          </p>
        ) : null}
        <Button
          variant="primary"
          size="xl"
          disabled={rows === 0 || saving}
          onClick={() => {
            setSaving(true)
            onLog(draft)
          }}
        >
          {t('box.summary.log')}
        </Button>
        <span className="text-center type-caption text-muted-foreground tabular-nums">
          {[extra ? t('box.sets.waiting', { exercise: extra.exerciseName }) : null, review.source === 'phone' ? t('box.phone.source') : t('box.summary.cost', { cost: euro(fmt, cost, 3) })].filter(Boolean).join(' · ')}
        </span>
      </div>
      {editedSupplement ? (
        <EditSupplementSheet
          row={editedSupplement}
          meals={supplementMealKeys(today, editedSupplement.supplementId)}
          onClose={() => void closeEditing()}
          onMeal={(meal) => onChange(setMeal(draft, editedSupplement.key, meal))}
          onRemove={() => {
            void closeEditing()
            onChange(removeRow(draft, editedSupplement.key))
          }}
        />
      ) : null}
      {edited ? (
        <EditFoodSheet
          row={edited}
          meals={mealKeys}
          onClose={() => void closeEditing()}
          onGrams={(grams) => onChange(setGrams(draft, edited.key, grams))}
          onMeal={(meal) => onChange(setMeal(draft, edited.key, meal))}
          onRemove={() => {
            void closeEditing()
            onChange(removeRow(draft, edited.key))
          }}
        />
      ) : null}
    </div>
  )
}

/** Hapi i −/+ në gramë; makrot e shpejta ndryshohen me gjysmë porcioni (100 "gramë" janë një porcion). */
const GRAM_STEP = 10
const SERVING_G = 100

function EditFoodSheet({
  row,
  meals,
  onClose,
  onGrams,
  onMeal,
  onRemove,
}: {
  row: BoxFood
  meals: MealKey[]
  onClose: () => void
  onGrams: (grams: number) => void
  onMeal: (meal: MealKey) => void
  onRemove: () => void
}) {
  const { t, fmt } = useI18n()
  const gramsId = useId()
  const grams = row.grams ?? 0
  const step = row.quick ? SERVING_G / 2 : GRAM_STEP
  const commit = (value: number) => {
    if (Number.isFinite(value) && value >= 1 && value <= 3000) onGrams(Math.round(value))
  }
  return (
    <Sheet
      title={row.name}
      description={`${fmt.unit(Math.round(row.macros.kcal), 'kcal')} · ${fmt.unit(Math.round(row.macros.proteinG), 'g')}`}
      onClose={onClose}
      footer={
        <Button variant="primary" size="xl" onClick={onClose}>
          {t('box.edit.done')}
        </Button>
      }
    >
      <label htmlFor={gramsId} className="type-label text-muted-foreground">
        {t(row.quick ? 'box.edit.servings' : 'box.edit.grams')}
      </label>
      <div className="flex shrink-0 items-center gap-2">
        <Button variant="secondary" size="icon" aria-label={t('box.edit.less')} className="size-[52px] rounded-md" onClick={() => commit(grams - step)}>
          <span aria-hidden className="text-2xl">−</span>
        </Button>
        {/* Fusha rifillon nga gramët e rinj pas −/+ (key), pa efekt që e sinkronizon. */}
        <AmountInput key={grams} id={gramsId} text={row.quick ? fmt.number(grams / SERVING_G) : String(grams)} onCommit={(value) => commit(row.quick ? value * SERVING_G : value)} />
        <Button variant="secondary" size="icon" aria-label={t('box.edit.more')} className="size-[52px] rounded-md" onClick={() => commit(grams + step)}>
          <Icon name="plus" size={22} />
        </Button>
      </div>
      <MealPicker meals={meals} value={row.meal} onChange={onMeal} />
      <RemoveRow onRemove={onRemove} />
    </Sheet>
  )
}

/** Suplementi te përmbledhja: vakti me një prekje, ose hiqet nga lista. */
function EditSupplementSheet({ row, meals, onClose, onMeal, onRemove }: { row: BoxSupplement; meals: MealKey[]; onClose: () => void; onMeal: (meal: MealKey) => void; onRemove: () => void }) {
  const { t } = useI18n()
  return (
    <Sheet
      title={row.name}
      description={t('box.summary.doses', { count: row.amount })}
      onClose={onClose}
      footer={
        <Button variant="primary" size="xl" onClick={onClose}>
          {t('box.edit.done')}
        </Button>
      }
    >
      <MealPicker meals={meals} value={row.meal} onChange={onMeal} />
      <RemoveRow onRemove={onRemove} />
    </Sheet>
  )
}

function MealPicker({ meals, value, onChange }: { meals: MealKey[]; value: MealKey; onChange: (meal: MealKey) => void }) {
  const { t } = useI18n()
  return (
    <>
      <span className="type-label text-muted-foreground">{t('box.edit.meal')}</span>
      <div role="group" aria-label={t('box.edit.meal')} className="flex flex-wrap gap-2">
        {meals.map((meal) => (
          <button
            key={meal}
            type="button"
            aria-pressed={meal === value}
            onClick={() => onChange(meal)}
            className={cn('h-touch rounded-md border px-3 type-body', meal === value ? 'border-foreground bg-foreground text-background' : 'border-border text-foreground')}
          >
            {mealName(t, meal, meals)}
          </button>
        ))}
      </div>
    </>
  )
}

/** Vaktet e ditës dhe orët jashtë tyre ku del ky suplement (V198), sipas orës. */
function supplementMealKeys(day: NutritionDay | undefined, supplementId: string): MealKey[] {
  if (!day) return []
  const hours = day.supplementHours.filter((hour) => hour.supplements.some((item) => item.id === supplementId))
  return [...day.meals, ...hours].sort((a, b) => a.minutes - b.minutes).map((slot) => slot.meal)
}

function RemoveRow({ onRemove }: { onRemove: () => void }) {
  const { t } = useI18n()
  return (
    <Button variant="outline" className="mt-1 h-touch shrink-0 rounded-md font-text text-base font-semibold normal-case tracking-normal" onClick={onRemove}>
      {t('box.edit.remove')}
    </Button>
  )
}

function AmountInput({ id, text, onCommit }: { id: string; text: string; onCommit: (amount: number) => void }) {
  const [typed, setTyped] = useState(text)
  return (
    <input
      id={id}
      inputMode="decimal"
      value={typed}
      onChange={(event) => setTyped(event.target.value)}
      onBlur={() => onCommit(Number(typed.replace(',', '.')))}
      className="h-[52px] min-w-0 flex-1 rounded-md border border-subtle bg-background text-center font-display text-3xl font-extrabold tabular-nums text-foreground"
    />
  )
}

/** Përgjigja e trajnerit (V41; bordi V22-Trajneri): numri ose fakti kryesor, pastaj fjalitë. */
function CoachCard({ answer }: { answer: CoachAnswer }) {
  const { t } = useI18n()
  const id = useId()
  return (
    <article aria-labelledby={id} className="flex flex-col gap-2.5">
      <span className="flex items-center gap-2 type-label text-data">
        <Icon name="shkendija" size={16} />
        {t('box.coach.label')}
      </span>
      <h2 id={id} className="m-0 type-display-s tabular-nums">
        {answer.headline || t('box.coach.label')}
      </h2>
      {answer.text ? <p className="m-0 type-body-l">{answer.text}</p> : null}
      <span className="type-caption text-muted-foreground">{t('box.coach.source')}</span>
    </article>
  )
}

function CoachView({ answer, said, note, onAnswer }: { answer: CoachAnswer; said: string[]; note?: NoteKey; onAnswer: (message: string) => void }) {
  const { t } = useI18n()
  const fieldId = useId()
  const [message, setMessage] = useState('')
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (message.trim()) onAnswer(message.trim())
  }
  return (
    <div className="flex flex-1 flex-col">
      <div className="flex flex-1 flex-col gap-4 px-4 pt-4 pb-4">
        <Said texts={said} />
        <CoachCard answer={answer} />
        <Note note={note} />
      </div>
      <form onSubmit={submit} className="sticky bottom-0 flex flex-col gap-2 border-t border-border bg-background px-4 pt-2.5 pb-[calc(var(--safe-bottom)+16px)]">
        <div className="flex items-end gap-2">
          <label htmlFor={fieldId} className="sr-only">
            {t('box.coach.ask')}
          </label>
          <textarea
            id={fieldId}
            rows={1}
            value={message}
            placeholder={t('box.coach.ask')}
            onChange={(event) => setMessage(event.target.value)}
            className="min-h-[52px] min-w-0 flex-1 resize-none rounded-lg border border-subtle bg-surface p-3.5 type-body-l text-foreground placeholder:text-muted-foreground"
          />
          <Button type="submit" variant="secondary" ground="page" size="icon" aria-label={t('box.send')} disabled={!message.trim()} className="size-[52px] rounded-lg">
            <Icon name="dergo" size={22} />
          </Button>
        </div>
        <span className="type-caption text-muted-foreground">{t('box.coach.note')}</span>
      </form>
    </div>
  )
}

const capitalize = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1)

/** Setet e një ushtrimi (bordi V22-Kutia-Setet): seanca, tabela, e1RM-ja me rekordin, ose pyetja për shtesën. */
function ExerciseCard({ row, onExtra, onRemove }: { row: BoxExercise; onExtra: (accept: boolean) => void; onRemove: () => void }) {
  const { t, fmt } = useI18n()
  const weightUnit = useWeightUnit()
  const id = useId()
  const workout = t('box.sets.header', { date: capitalize(fmt.date(new Date(`${row.date}T12:00:00`))), workout: row.workoutLabel })
  const kg = (value: number) => formatWeight(fmt, value, weightUnit, { minDigits: 1, maxDigits: 1 })
  const waiting = !row.slot && !row.extra
  return (
    <section aria-labelledby={id} className={cn(surfaceClass, 'flex flex-col gap-2.5 rounded-lg px-3.5 py-3', waiting && 'border-data')}>
      <div className="flex items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="type-caption text-muted-foreground">{workout}</span>
          <h3 id={id} className="m-0 type-title">
            {row.exerciseName}
          </h3>
        </div>
        <Button variant="ghost" size="icon" aria-label={t('box.edit.remove')} onClick={onRemove} className="-mr-2 text-muted-foreground">
          <Icon name="mbyll-vrull" size={18} />
        </Button>
      </div>
      <table className="w-full border-collapse type-body tabular-nums">
        <caption className="sr-only">{t('box.sets.caption', { exercise: row.exerciseName })}</caption>
        <thead>
          <tr className="text-left type-caption text-muted-foreground">
            <th scope="col" className="pb-1.5 font-normal">{t('box.sets.set')}</th>
            <th scope="col" className="pb-1.5 font-normal">{t('box.sets.weight')}</th>
            <th scope="col" className="pb-1.5 font-normal">{t('box.sets.reps')}</th>
            <th scope="col" className="pb-1.5 font-normal">{t('box.sets.rir')}</th>
          </tr>
        </thead>
        <tbody>
          {row.sets.map((set, index) => (
            <tr key={index} className="border-t border-border">
              <td className="h-touch">{index + 1}</td>
              <td>{set.weightKg === null ? t('box.sets.bodyweight') : formatWeight(fmt, set.weightKg, weightUnit)}</td>
              <td>{set.reps}</td>
              <td className={set.rir === null ? 'text-muted-foreground' : undefined}>{set.rir ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {row.e1rmKg !== null ? (
        <div className="flex flex-col gap-1 border-t border-border pt-2.5">
          <span className="flex items-baseline gap-2">
            <span className="font-display text-2xl font-extrabold tabular-nums">{t('box.sets.e1rm', { value: kg(row.e1rmKg) })}</span>
            {row.record ? <span className="rounded-sm border border-ember-text px-1.5 type-caption text-ember-text">{t('box.sets.record')}</span> : null}
          </span>
          {row.previousBestKg !== null || row.sets.some((set) => set.rir === null) ? (
            <span className="type-caption text-muted-foreground tabular-nums">
              {[row.previousBestKg !== null ? t('box.sets.was', { value: kg(row.previousBestKg) }) : null, row.sets.some((set) => set.rir === null) ? t('box.sets.noRir') : null].filter(Boolean).join(' ')}
            </span>
          ) : null}
        </div>
      ) : null}
      {waiting ? (
        <div className="flex flex-col gap-2.5 border-t border-border pt-2.5">
          <span className="flex items-center gap-2 type-label text-data">
            <Icon name="shkendija" size={16} />
            {t('box.sets.extraLabel')}
          </span>
          <p className="m-0 type-body-strong">{t('box.sets.extraQuestion', { exercise: row.exerciseName, workout: row.workoutLabel })}</p>
          <div className="flex gap-2">
            <Button variant="secondary" className="h-12 flex-1 rounded-md font-text text-base font-semibold normal-case tracking-normal" onClick={() => onExtra(true)}>
              {t('box.sets.extraYes')}
            </Button>
            <Button variant="outline" className="h-12 flex-1 rounded-md font-text text-base font-semibold normal-case tracking-normal" onClick={() => onExtra(false)}>
              {t('box.sets.extraNo')}
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  )
}
