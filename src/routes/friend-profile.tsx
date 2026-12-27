import { useState } from 'react'
import { formatWeight, formatWeightNumber, useWeightUnit } from '@/lib/weight-unit'
import { useNavigate, useParams } from 'react-router'
import { BackHeader } from '@/components/layout/page'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { Avatar } from '@/components/ui/avatar'
import { surfaceClass } from '@/components/ui/surface'
import { useSheetParam } from '@/components/layout/use-sheet-param'
import { friendsRemote, useAuth } from '@/data/app-data'
import { forgetFriend } from '@/data/friends'
import { cardTemplate, shownDayName, weekCount } from '@/friends/card'
import { programDayName, programName, programWeekLabel } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { useOnline } from '@/lib/use-online'
import { FriendsAgain, FriendsCopyNote } from './friends-copy'
import { useFriends } from './use-friends'

// Profili i mikut (V86; bordet "20 · Profili i mikut" dhe "21 · Çfarë shohin miqtë" te kanavaca "Vrull - Propozimi
// UX"): tri numra (stërvitjet e javës, vargu, rekordet), stërvitjet dhe rekordet e fundit, dhe çfarë mbetet
// private. Profili im hapet njësoj, që të shoh si më shohin të tjerët.

export function FriendProfilePage() {
  const { t, fmt } = useI18n()
  const weightUnit = useWeightUnit()
  const { userId, admin } = useAuth()
  const navigate = useNavigate()
  const { friendId } = useParams()
  const { view, read, reload } = useFriends(userId)
  const online = useOnline()
  const [confirming, confirm, dismiss] = useSheetParam('hiq')
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)

  const card = view?.cards.find((entry) => entry.userId === friendId) ?? null
  const parts = card?.programme
  // Kartat e vjetra kanë vetëm vargun `program`, siç e shkroi telefoni i mikut.
  const programme = parts ? `${programName(t, parts.name, parts.template)} · ${programWeekLabel(t, parts, cardTemplate(parts.template))}` : card?.program
  const back = <BackHeader title={card?.name ?? t('tab.friends')} subtitle={programme || undefined} fallback="/miqte" back={t('friends.profile.back')} />
  // Karta që s'është te kopja pret leximin: "nuk u gjet" thuhet vetëm pasi serveri u përgjigj (V180).
  if (!view || (!card && !read)) {
    return (
      <div className="flex flex-col gap-4" aria-busy>
        {back}
        <div aria-hidden className="h-24 rounded-xl bg-surface" />
        <div aria-hidden className="h-40 rounded-xl bg-surface" />
      </div>
    )
  }
  if (!card) {
    return (
      <div className="flex flex-col gap-4">
        {back}
        <p className="type-body text-muted-foreground">{t(view.source === 'live' ? 'friends.profile.missing' : !online ? 'friends.offlineText' : view.signedOut ? 'server.friends.signedOut' : 'server.friends.text')}</p>
        {view.source === 'live' ? null : <FriendsAgain size="lg" signedOut={view.signedOut} onRetry={() => void reload()} />}
      </div>
    )
  }
  const mine = card.userId === userId
  const remove = async () => {
    setBusy(true)
    setFailed(false)
    try {
      await friendsRemote.removeFriend(card.userId)
      forgetFriend(card.userId)
      // Hyrja e pyetjes hiqet e para, që "mbrapa" nga Miqtë të mos kthejë te profili i hequr.
      await dismiss()
      navigate('/miqte', { replace: true })
    } catch {
      setFailed(true)
      setBusy(false)
    }
  }
  const week = weekCount(card, view.monday)
  const stats: [string, number, string][] = [
    [t('friends.profile.week'), week, t('friends.profile.weekUnit', { count: week })],
    [t('friends.profile.streak'), card.streakWeeks, t('friends.profile.streakUnit', { count: card.streakWeeks })],
    [t('friends.profile.records'), card.recordsTotal, t('friends.profile.recordsUnit')],
  ]
  const day = (date: string) => fmt.date(new Date(`${date}T12:00:00`))
  return (
    <div className="flex flex-col gap-[18px]">
      {back}
      <FriendsCopyNote view={view} read={read} onRetry={() => void reload()} />
      <div className="flex items-center gap-3">
        <Avatar name={card.name} src={card.avatar} className="size-14 text-lg" />
        <dl className="grid flex-1 grid-cols-3 gap-2">
          {stats.map(([label, value, unit]) => (
            <div key={label} className={cn(surfaceClass, 'flex flex-col rounded-lg px-2.5 py-2')}>
              <dt className="type-caption text-muted-foreground">{label}</dt>
              <dd className="flex flex-col">
                <span className="type-display-s tabular-nums">{value}</span>
                <span className="type-caption text-muted-foreground">{unit}</span>
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <section aria-labelledby="friend-sessions" className="flex flex-col gap-2">
        <h2 id="friend-sessions" className="type-label text-muted-foreground">
          {t('friends.profile.sessions')}
        </h2>
        {card.sessions.length === 0 ? (
          <p className="type-body text-muted-foreground">{t('friends.profile.noSessions')}</p>
        ) : (
          <ul className={cn(surfaceClass, 'flex flex-col overflow-hidden rounded-xl')}>
            {card.sessions.slice(0, 5).map((session, index) => (
              <li key={`${session.date}-${index}`} className="flex flex-col border-b border-subtle px-3.5 py-2.5 last:border-b-0">
                <span className="type-body-strong">{programDayName(t, shownDayName(session), cardTemplate(session.template))}</span>
                <span className="type-caption text-muted-foreground tabular-nums">
                  {day(session.date)} · {session.minutes === null ? t('friends.profile.sessionNoTime', { sets: session.sets }) : t('friends.profile.session', { minutes: session.minutes, sets: session.sets })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {card.records.length > 0 ? (
        <section aria-labelledby="friend-records" className="flex flex-col gap-2">
          <h2 id="friend-records" className="type-label text-muted-foreground">
            {t('friends.profile.lastRecords')}
          </h2>
          <ul className={cn(surfaceClass, 'flex flex-col overflow-hidden rounded-xl')}>
            {card.records.map((record, index) => (
              <li key={`${record.exercise}-${index}`} className="flex items-center justify-between gap-3 border-b border-subtle px-3.5 py-2.5 last:border-b-0">
                <span className="flex min-w-0 flex-col">
                  <span className="truncate type-body-strong">{record.exercise}</span>
                  <span className="type-caption text-muted-foreground tabular-nums">{t('friends.profile.record', { weight: formatWeightNumber(fmt, record.weightKg, weightUnit), reps: record.reps, e1rm: formatWeight(fmt, record.e1rmKg, weightUnit) })}</span>
                </span>
                <span className="shrink-0 type-caption text-muted-foreground">{day(record.date)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="friend-private" className="flex flex-col gap-1">
        <h2 id="friend-private" className="type-label text-muted-foreground">
          {t('friends.profile.private')}
        </h2>
        <p className="type-body text-muted-foreground">{mine ? t('friends.profile.privateMine') : t('friends.profile.privateText', { name: card.name })}</p>
      </section>

      {admin && !mine ? (
        <Button variant="outline" size="lg" className="w-full text-danger" onClick={() => confirm()}>
          {t('friends.remove.button')}
        </Button>
      ) : null}
      {confirming ? (
        <Sheet
          title={t('friends.remove.title', { name: card.name })}
          description={t('friends.remove.text', { name: card.name })}
          onClose={() => void dismiss()}
          footer={
            <div className="flex flex-col gap-2">
              {failed ? (
                <p role="alert" className="type-caption text-muted-foreground">
                  {t('friends.removed.failed')}
                </p>
              ) : null}
              <Button variant="outline" size="lg" className="w-full border-transparent bg-danger text-background" disabled={busy} onClick={() => void remove()}>
                {t('friends.remove.confirm', { name: card.name })}
              </Button>
              <Button variant="ghost" size="lg" className="w-full" onClick={() => void dismiss()}>
                {t('friends.remove.cancel')}
              </Button>
            </div>
          }
        />
      ) : null}
    </div>
  )
}
