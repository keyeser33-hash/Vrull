import { type FormEvent, useCallback, useEffect, useState } from 'react'
import { formatWeightNumber, weightUnit } from '@/lib/weight-unit'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { ScreenHeader } from '@/components/layout/screen-header'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { inputClass } from '@/components/ui/field-styles'
import { ProgressTrack } from '@/components/ui/progress-bar'
import { surfaceClass } from '@/components/ui/surface'
import { friendsRemote, store, useAuth } from '@/data/app-data'
import { type FriendsView, loadFriends } from '@/data/friends'
import { cleanName, initials, NAME_MAX, rankWeek } from '@/friends/card'
import { challengeScore, cheersFor, type FriendEvent, recentEvents } from '@/friends/challenge'
import { programDayName } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { localDate, shiftDate } from '@/lib/calendar'
import { cn } from '@/lib/cn'
import { challengeTitle } from './friend-format'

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
  const [view, setView] = useState<FriendsView | null>(null)
  const [busy, setBusy] = useState(false)
  const [restoreFailed, setRestoreFailed] = useState(false)

  const load = useCallback(
    async (name?: string) => {
      if (!userId) return
      setBusy(true)
      try {
        setView(await loadFriends(friendsRemote, store, userId, name))
      } finally {
        setBusy(false)
      }
    },
    [userId],
  )
  const restore = async (friendId: string) => {
    setRestoreFailed(false)
    setBusy(true)
    try {
      await friendsRemote.restoreFriend(friendId)
      setView(await loadFriends(friendsRemote, store, userId ?? ''))
    } catch {
      setRestoreFailed(true)
    } finally {
      setBusy(false)
    }
  }
  // Leximi i parë: pa `busy`, sepse ekrani tregon skeletin derisa të vijë pamja.
  useEffect(() => {
    if (!userId) return
    let alive = true
    void loadFriends(friendsRemote, store, userId).then((next) => {
      if (alive) setView(next)
    })
    return () => {
      alive = false
    }
  }, [userId])

  const monday = view?.monday ?? null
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
    return (
      <div className="flex flex-col gap-[18px]">
        {header}
        <section className={cn(surfaceClass, 'flex flex-col gap-3 rounded-xl p-4')}>
          <h2 className="type-display-s">{t('friends.offlineTitle')}</h2>
          <p className="type-body text-muted-foreground">{t('friends.offlineText')}</p>
          <Button variant="secondary" size="lg" disabled={busy} onClick={() => void load()}>
            {t('friends.retry')}
          </Button>
        </section>
        <p className="type-caption text-muted-foreground">{t('friends.privacy')}</p>
      </div>
    )
  }

  const { challenge } = view
  const target = challenge.target
  const unit = t(`friends.challenge.unit.${challenge.kind}`)
  const ranked = rankWeek(view.cards, view.monday, userId, (card) => challengeScore(card, challenge, view.monday))
  const events = recentEvents(view.cards)
  const cheer = async (event: FriendEvent, mine: boolean) => {
    // Shenja ndryshon menjëherë; rileximi e vërteton me serverin.
    setView((current) =>
      current && userId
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
  const daysLeft = Math.max(0, Math.round((Date.parse(`${shiftDate(view.monday, 6)}T12:00:00`) - Date.parse(`${today}T12:00:00`)) / 86_400_000))
  const sentence = [
    done >= target ? t('friends.challenge.done') : t('friends.challenge.toGo', { count: target - done }),
    leader ? t('friends.challenge.ahead', { name: leader.card.name, count: leader.count - done }) : null,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className="flex flex-col gap-[18px]">
      {header}
      {view.source === 'cached' ? (
        <p role="status" className="type-caption text-muted-foreground">
          {t('friends.cached')}
        </p>
      ) : null}

      {view.myName === null ? (
        <NameForm busy={busy} disabled={view.source !== 'live'} onSave={(name) => void load(name)} />
      ) : (
        <section aria-labelledby="friends-challenge" className={cn(surfaceClass, 'flex flex-col gap-3 rounded-xl p-4')}>
          <div className="flex items-baseline justify-between gap-3">
            <span className="type-label text-muted-foreground">{t('friends.challenge.label')}</span>
            <span className="type-caption text-muted-foreground tabular-nums">{daysLeft === 0 ? t('friends.challenge.lastDay') : t('friends.challenge.left', { count: daysLeft })}</span>
          </div>
          <h2 id="friends-challenge" className="type-display-s">
            {challengeTitle(t, challenge)}
          </h2>
          <div role="group" aria-label={t('friends.challenge.mineLabel', { done, target, unit })} className="flex flex-col gap-2">
            <div className="flex items-baseline justify-between gap-3">
              <span className="type-body-strong">{t('friends.you')}</span>
              <span className="type-display-s text-data tabular-nums">{t('friends.challenge.mine', { done, target })}</span>
            </div>
            <ProgressTrack ratio={done / target} />
          </div>
          <p className="type-body text-muted-foreground">{sentence}</p>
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
          {t('friends.rankingBy', { unit })}
        </h2>
        {ranked.length > 0 ? (
          <ol className={cn(surfaceClass, 'flex flex-col overflow-hidden rounded-xl')}>
            {ranked.map((row) => (
              <li key={row.card.userId} className="border-b border-subtle last:border-b-0">
                <Link
                  to={`/miqte/${row.card.userId}`}
                  aria-label={t('friends.rowScore', { rank: row.rank, name: row.me ? t('friends.you') : row.card.name, count: row.count, unit })}
                  className="flex min-h-[64px] items-center gap-3 px-3.5 py-2.5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground"
                >
                  <span className="w-5 shrink-0 text-center type-body-strong text-muted-foreground tabular-nums">{row.rank}</span>
                  <span aria-hidden className={cn('flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-bold', row.me ? 'bg-foreground text-background' : 'bg-surface-2 text-foreground')}>
                    {initials(row.card.name)}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate type-body-strong">{row.me ? t('friends.you') : row.card.name}</span>
                    <span className="type-caption text-muted-foreground tabular-nums">{row.card.streakWeeks > 0 ? t('friends.streak', { count: row.card.streakWeeks }) : t('friends.noStreak')}</span>
                  </span>
                  <span className="type-display-s tabular-nums">{row.count}</span>
                </Link>
              </li>
            ))}
          </ol>
        ) : null}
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
              const what = event.kind === 'session' ? programDayName(t, event.what) : event.what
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
                      {fmt.date(new Date(`${event.date}T12:00:00`))}
                      {own && cheers.count > 0 ? ` · ${t('friends.cheered', { count: cheers.count })}` : ''}
                    </span>
                  </span>
                  {own || view.source !== 'live' ? null : (
                    <Button variant={cheers.mine ? 'secondary' : 'outline'} aria-pressed={cheers.mine} aria-label={t('friends.cheerFor', { name: event.name, what })} className="shrink-0 normal-case" onClick={() => void cheer(event, cheers.mine)}>
                      {t('friends.cheer')}
                    </Button>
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
