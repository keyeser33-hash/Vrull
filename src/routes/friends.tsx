import { type FormEvent, useCallback, useState } from 'react'
import { formatWeightNumber, weightUnit } from '@/lib/weight-unit'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { ScreenHeader } from '@/components/layout/screen-header'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Avatar } from '@/components/ui/avatar'
import { inputClass } from '@/components/ui/field-styles'
import { ProgressTrack } from '@/components/ui/progress-bar'
import { surfaceClass } from '@/components/ui/surface'
import { friendsRemote, store, useAuth, useLocalQuery } from '@/data/app-data'
import { weekGoalsView } from '@/data/weekly-goals'
import { cardTemplate, cleanName, NAME_MAX, rankWeek } from '@/friends/card'
import { challengeScore, cheersFor, type FriendEvent, recentEvents } from '@/friends/challenge'
import { programDayName } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { localDate, shiftDate } from '@/lib/calendar'
import { cn } from '@/lib/cn'
import { isTiredDay } from '@/lib/day-mode'
import { useOnline } from '@/lib/use-online'
import { mondayOf } from '@/progress/weekly-goals'
import { CheerSparks } from './cheer-sparks'
import { challengeTitle } from './friend-format'
import { RaceLane } from './friend-race'
import { FriendsAgain, FriendsCopyNote } from './friends-copy'
import { useFriends } from './use-friends'
import { useRaceStart } from './use-race-start'
import { capitalize } from './week-format'

// Miqtë: java bashkë (V85–V88, V89–V93; bordi "17 · Miqtë: java bashkë" te kanavaca "Vrull - Propozimi UX"). Sfida e
// javës (pa zgjedhje, "4 stërvitje këtë javë"), renditja e grupit sipas saj, "Së fundi" me "Bravo" dhe hyrja te
// profili i secilit.
// Ekrani lexon nga serveri sa herë hapet (dhe shkruan kartën time); pa internet tregon kopjen e fundit. Pa emër
// përdoruesi nuk del te renditja, ndaj emri kërkohet këtu (V88). "Fto një mik" e sheh vetëm pronari (V84).

const NAME_PARAM = 'emri'

export function FriendsPage() {
  const { t, fmt } = useI18n()
  const { userId, admin } = useAuth()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const { view, read, reload, change } = useFriends(userId)
  const online = useOnline()
  const [busy, setBusy] = useState(false)
  const [restoreFailed, setRestoreFailed] = useState(false)

  const load = async (name?: string) => {
    setBusy(true)
    try {
      await reload(name)
    } finally {
      setBusy(false)
    }
  }
  const restore = async (friendId: string) => {
    setRestoreFailed(false)
    setBusy(true)
    try {
      await friendsRemote.restoreFriend(friendId)
      await reload()
    } catch {
      setRestoreFailed(true)
    } finally {
      setBusy(false)
    }
  }
  const monday = view?.monday ?? null
  // Renditja llogaritet para kthimeve të hershme, se gara e lexon telefonin me një hook (V238).
  const ranked = view ? rankWeek(view.cards, view.monday, userId, (card) => challengeScore(card, view.challenge, view.monday)) : []
  const raceFrom = useRaceStart(
    view ? `${view.monday}|${view.challenge.kind}` : '',
    ranked.map((row) => ({ userId: row.card.userId, count: row.count })),
    view?.source === 'live' && !view.removedSelf,
  )
  const goals = useLocalQuery(() => weekGoalsView(store), [])
  const header = (
    <ScreenHeader
      title={t('tab.friends')}
      subtitle={monday ? t('friends.week', { from: fmt.date(new Date(`${monday}T12:00:00`), { weekday: false }), to: fmt.date(new Date(`${shiftDate(monday, 6)}T12:00:00`), { weekday: false }) }) : undefined}
    />
  )

  if (!view) {
    return (
      <div className="flex flex-col gap-[18px]" aria-busy>
        {header}
        <p className="sr-only" role="status">
          {t('friends.loading')}
        </p>
        <div aria-hidden className="h-36 rounded-xl bg-surface" />
        <div aria-hidden className="h-48 rounded-xl bg-surface" />
      </div>
    )
  }

  if (view.removedSelf) {
    return (
      <div className="flex flex-col gap-[18px]">
        {header}
        <section className={cn(surfaceClass, 'flex flex-col gap-3 rounded-xl p-4')}>
          <h2 className="type-display-s">{t('friends.removed.title')}</h2>
          <p className="type-body text-muted-foreground">{t('friends.removed.text')}</p>
        </section>
      </div>
    )
  }

  if (view.source === 'empty') {
    const signedOut = online && view.signedOut
    return (
      <div className="flex flex-col gap-[18px]">
        {header}
        <section className={cn(surfaceClass, 'flex flex-col gap-3 rounded-xl p-4')}>
          <h2 className="type-display-s">{t(!online ? 'friends.offlineTitle' : signedOut ? 'sync.signedOutTitle' : 'server.friends.title')}</h2>
          <p className="type-body text-muted-foreground">{t(!online ? 'friends.offlineText' : signedOut ? 'server.friends.signedOut' : 'server.friends.text')}</p>
          <FriendsAgain size="lg" signedOut={view.signedOut} busy={busy} onRetry={() => void load()} />
        </section>
        <p className="type-caption text-muted-foreground">{t('friends.privacy')}</p>
      </div>
    )
  }

  const { challenge } = view
  const target = challenge.target
  const unitFor = (count: number) => t(`friends.challenge.unit.${challenge.kind}`, { count })
  // Me një person të vetëm s'ka garë: mbetet rreshti i zakonshëm.
  const race = ranked.length > 1
  const events = recentEvents(view.cards)
  const cheer = async (event: FriendEvent, mine: boolean) => {
    // Shenja ndryshon menjëherë; rileximi e vërteton me serverin.
    change((current) =>
      userId
        ? { ...current, cheers: mine ? current.cheers.filter((row) => !(row.fromUser === userId && row.toUser === event.userId && row.subject === event.subject)) : [...current.cheers, { fromUser: userId, toUser: event.userId, subject: event.subject }] }
        : current,
    )
    try {
      await (mine ? friendsRemote.uncheer(event.userId, event.subject) : friendsRemote.cheer(event.userId, event.subject))
    } catch {
      void load()
    }
  }
  const mine = ranked.find((row) => row.me) ?? null
  const done = mine?.count ?? 0
  const leader = ranked.find((row) => !row.me && row.count > done) ?? null
  const today = localDate(store.now())
  // Kopja e një jave të kaluar (V180): java ka mbaruar, ndaj s'ka as ditë të mbetura, as "edhe 2 dhe e mbyll".
  const over = view.monday < mondayOf(today)
  // Grupi numëron edhe stërvitjet e lira, "Kjo javë" jo kur java është e programit: rreshti im e thotë ndryshimin (V262d).
  const free = challenge.kind === 'training' && !over && mine && goals && mine.count > goals.training.done ? Math.min(goals.training.free ?? 0, mine.count - goals.training.done) : 0
  const daysLeft = Math.max(0, Math.round((Date.parse(`${shiftDate(view.monday, 6)}T12:00:00`) - Date.parse(`${today}T12:00:00`)) / 86_400_000))
  const sentence = [
    done >= target ? t('friends.challenge.done') : over ? null : t('friends.challenge.toGo', { count: target - done }),
    leader ? t('friends.challenge.ahead', { name: leader.card.name, count: leader.count - done }) : null,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className="flex flex-col gap-[18px]">
      {header}
      <FriendsCopyNote view={view} read={read} onRetry={() => void reload()} />

      {view.myName === null ? (
        <NameForm busy={busy} disabled={view.source !== 'live'} onSave={(name) => void load(name)} />
      ) : (
        <section aria-labelledby="friends-challenge" className={cn(surfaceClass, 'flex flex-col gap-3 rounded-xl p-4')}>
          <div className="flex items-baseline justify-between gap-3">
            <span className="type-label text-muted-foreground">{t('friends.challenge.label')}</span>
            {over ? null : <span className="type-caption text-muted-foreground tabular-nums">{daysLeft === 0 ? t('friends.challenge.lastDay') : t('friends.challenge.left', { count: daysLeft })}</span>}
          </div>
          <h2 id="friends-challenge" className="type-display-s">
            {challengeTitle(t, challenge)}
          </h2>
          <div role="group" aria-label={t('friends.challenge.mineLabel', { done, target, unit: unitFor(target) })} className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-3">
              <span className="type-body-strong">{t('friends.you')}</span>
              <span className="type-display-s text-data tabular-nums">{t('friends.challenge.mine', { done, target })}</span>
            </div>
            <ProgressTrack ratio={done / target} />
          </div>
          {sentence ? <p className="type-body text-muted-foreground">{sentence}</p> : null}
          {view.next ? <p className="type-caption text-muted-foreground">{t('friends.challenge.next', { title: challengeTitle(t, view.next) })}</p> : null}
          {view.source === 'live' ? (
            <Link to="/miqte/sfida" className="min-h-touch content-center self-start text-sm font-medium text-muted-foreground underline underline-offset-4">
              {t('friends.challenge.change')}
            </Link>
          ) : null}
        </section>
      )}

      <section aria-labelledby="friends-ranking" className="flex flex-col gap-2">
        <h2 id="friends-ranking" className="type-label text-muted-foreground">
          {t(race ? 'race.title' : 'friends.rankingBy', { unit: unitFor(2) })}
        </h2>
        {ranked.length > 0 ? (
          <ol className={cn(surfaceClass, 'flex flex-col overflow-hidden rounded-xl')}>
            {ranked.map((row) => {
              const extra = row.me && free > 0 ? t('friends.withFree', { count: free }) : null
              const score = { rank: row.rank, name: row.me ? t('friends.you') : row.card.name, count: row.count, unit: unitFor(row.count) }
              const streak = row.card.streakWeeks > 0 ? t('friends.streak', { count: row.card.streakWeeks }) : t('friends.noStreak')
              return (
                <li key={row.card.userId} className="border-b border-subtle last:border-b-0">
                  <Link
                    to={`/miqte/${row.card.userId}`}
                    aria-label={extra ? t('friends.rowScoreFree', { ...score, free: extra }) : t('friends.rowScore', score)}
                    className="flex min-h-[64px] items-center gap-3 px-3.5 py-2.5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground"
                  >
                    <span className="w-5 shrink-0 text-center type-body-strong text-muted-foreground tabular-nums">{row.rank}</span>
                    {race ? null : <Avatar name={row.card.name} src={row.card.avatar} tone={row.me ? 'strong' : 'neutral'} className="size-10 text-sm" />}
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate type-body-strong">{row.me ? t('friends.you') : row.card.name}</span>
                      {race ? <RaceLane name={row.card.name} avatar={row.card.avatar} me={row.me} count={row.count} target={target} from={raceFrom?.(row.card.userId, row.count)} /> : null}
                      <span className="type-caption text-muted-foreground tabular-nums">{extra ? `${streak} · ${extra}` : streak}</span>
                    </span>
                    <span className="type-display-s tabular-nums">{row.count}</span>
                  </Link>
                </li>
              )
            })}
          </ol>
        ) : null}
        {race ? <p className="type-caption text-muted-foreground tabular-nums">{t(`race.goal.${challenge.kind}`, { count: target })}</p> : null}
        {ranked.filter((row) => !row.me).length === 0 ? <p className="type-body text-muted-foreground">{t(admin ? 'friends.alone' : 'friends.aloneFriend')}</p> : null}
      </section>

      {events.length > 0 ? (
        <section aria-labelledby="friends-recent" className="flex flex-col gap-2">
          <h2 id="friends-recent" className="type-label text-muted-foreground">
            {t('friends.recent')}
          </h2>
          <ul className={cn(surfaceClass, 'flex flex-col overflow-hidden rounded-xl')}>
            {events.map((event) => {
              const own = event.userId === userId
              const what = event.kind === 'session' ? programDayName(t, event.what, cardTemplate(event.template)) : event.what
              const line =
                event.kind === 'session'
                  ? t(own ? 'friends.recent.mineSession' : 'friends.recent.session', { name: event.name, what })
                  : t(own ? 'friends.recent.mineRecord' : 'friends.recent.record', { name: event.name, what, weight: formatWeightNumber(fmt, event.weightKg ?? 0, weightUnit.get()), reps: event.reps ?? 0 })
              const cheers = cheersFor(view.cheers, event, userId)
              return (
                <li key={`${event.userId}|${event.subject}`} className="flex items-center gap-3 border-b border-subtle px-3.5 py-2.5 last:border-b-0">
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="type-body">{line}</span>
                    <span className="type-caption text-muted-foreground tabular-nums">
                      {capitalize(fmt.date(new Date(`${event.date}T12:00:00`)))}
                      {own && cheers.count > 0 ? ` · ${t('friends.cheered', { count: cheers.count })}` : ''}
                    </span>
                  </span>
                  {own || view.source !== 'live' ? null : (
                    <CheerButton pressed={cheers.mine} label={t('friends.cheerFor', { name: event.name, what })} onPress={() => void cheer(event, cheers.mine)} />
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      ) : null}

      {admin && view.removedCards.length > 0 ? (
        <section aria-labelledby="friends-removed" className="flex flex-col gap-2">
          <h2 id="friends-removed" className="type-label text-muted-foreground">
            {t('friends.removed.section')}
          </h2>
          <ul className={cn(surfaceClass, 'flex flex-col overflow-hidden rounded-xl')}>
            {view.removedCards.map((card) => (
              <li key={card.userId} className="flex items-center gap-3 border-b border-subtle px-3.5 py-2 last:border-b-0">
                <span className="min-w-0 flex-1 truncate type-body-strong">{card.name}</span>
                <Button variant="secondary" aria-label={t('friends.removed.restoreFor', { name: card.name })} disabled={busy || view.source !== 'live'} className="shrink-0 normal-case" onClick={() => void restore(card.userId)}>
                  {t('friends.removed.restore')}
                </Button>
              </li>
            ))}
          </ul>
          {restoreFailed ? (
            <p role="alert" className="type-caption text-muted-foreground">
              {t('friends.removed.failed')}
            </p>
          ) : null}
        </section>
      ) : null}

      {admin ? (
        <Link to="/miqte/fto" className={cn(buttonVariants({ variant: 'secondary', size: 'lg' }), 'w-full')}>
          {t('friends.invite')}
        </Link>
      ) : null}

      {view.myName !== null ? (
        <button
          type="button"
          aria-label={t('friends.name.change', { name: view.myName })}
          disabled={view.source !== 'live'}
          onClick={() => setParams({ [NAME_PARAM]: '1' })}
          className={cn(surfaceClass, 'flex min-h-touch items-center justify-between gap-3 rounded-xl px-3.5 py-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground disabled:opacity-60')}
        >
          <span className="type-body">{t('friends.name.row')}</span>
          <span className="type-body-strong">{view.myName}</span>
        </button>
      ) : null}
      <p className="type-caption text-muted-foreground">{t('friends.privacy')}</p>

      {params.get(NAME_PARAM) === '1' && view.myName !== null ? (
        <Sheet title={t('friends.name.title')} description={t('friends.name.intro')} onClose={() => navigate(-1)}>
          <NameForm
            bare
            initial={view.myName}
            busy={busy}
            onSave={(name) => {
              void load(name).then(() => navigate(-1))
            }}
          />
        </Sheet>
      ) : null}
    </div>
  )
}

/** "Bravo" (V92); kur jepet, shkëndijat e rekordit dalin nga butoni (V238), përveç ditëve të lodhura. */
function CheerButton({ pressed, label, onPress }: { pressed: boolean; label: string; onPress: () => void }) {
  const { t } = useI18n()
  const [burst, setBurst] = useState(0)
  const done = useCallback(() => setBurst(0), [])
  return (
    <span className="relative shrink-0">
      <Button
        variant="outline"
        aria-pressed={pressed}
        aria-label={label}
        className={cn('normal-case', pressed && 'border-foreground bg-foreground text-background')}
        onClick={() => {
          if (!pressed && !isTiredDay()) setBurst((current) => current + 1)
          onPress()
        }}
      >
        {t('friends.cheer')}
      </Button>
      {burst ? <CheerSparks key={burst} onDone={done} /> : null}
    </span>
  )
}

/** Emri te miqtë (V88): 1 deri në 24 shenja. */
function NameForm({ initial = '', busy, disabled, bare, onSave }: { initial?: string; busy: boolean; disabled?: boolean; bare?: boolean; onSave: (name: string) => void }) {
  const { t } = useI18n()
  const [name, setName] = useState(initial)
  const clean = cleanName(name)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (clean !== '') onSave(clean)
  }
  return (
    <form onSubmit={submit} className={cn('flex shrink-0 flex-col gap-3', bare ? null : cn(surfaceClass, 'rounded-xl p-4'))}>
      {bare ? null : (
        <>
          <h2 className="type-display-s">{t('friends.name.title')}</h2>
          <p className="type-body text-muted-foreground">{t('friends.name.intro')}</p>
        </>
      )}
      <label className="flex flex-col gap-2">
        <span className="type-label text-muted-foreground">{t('friends.name.label')}</span>
        <input value={name} maxLength={NAME_MAX} autoComplete="given-name" enterKeyHint="done" onChange={(event) => setName(event.target.value)} className={cn(inputClass, 'h-button text-[17px]')} />
      </label>
      <Button type="submit" variant="primary" size="lg" disabled={busy || disabled || clean === ''}>
        {t('friends.name.save')}
      </Button>
    </form>
  )
}
