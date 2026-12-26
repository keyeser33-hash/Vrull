import { type FormEvent, useState } from 'react'
import { useNavigate } from 'react-router'
import { BackHeader } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { inputClass } from '@/components/ui/field-styles'
import { surfaceClass } from '@/components/ui/surface'
import { friendsRemote, store, useAuth } from '@/data/app-data'
import { cachedFriends, chooseChallenge } from '@/data/friends'
import { type Challenge, CHALLENGE_KINDS, type ChallengeKind, PRESETS, TITLE_MAX } from '@/friends/challenge'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { useOnline } from '@/lib/use-online'
import { challengeTitle } from './friend-format'
import { FriendsAgain } from './friends-copy'
import { useFriends } from './use-friends'

// Sfidat javore (V89–V91; bordi "19 · Sfidat javore" te kanavaca "Vrull - Propozimi UX"): pesë të gatshme dhe
// "Krijo tënden" (emri, çfarë numërohet, sa herë). Një sfidë në javë për gjithë grupin: zgjedhja e parë e javës
// mbetet, e dyta vlen nga e hëna. Çdo anëtar mund të zgjedhë.

const same = (a: Challenge | null, b: Challenge) => a !== null && a.kind === b.kind && a.target === b.target && a.title === b.title

/** Çipi i zgjedhur (V225a): i errët mbi të çelët. */
const chosenChip = 'border-foreground bg-foreground text-background'

export function FriendChallengesPage() {
  const { t } = useI18n()
  const { userId } = useAuth()
  const navigate = useNavigate()
  const friends = useFriends(userId)
  const { read, reload } = friends
  const online = useOnline()
  // Sfidat duken menjëherë edhe pa kopje; zgjedhja pret serverin, sepse një sfidë vlen për gjithë grupin (V180).
  const view = friends.view ?? (userId ? cachedFriends(store, userId) : null)
  const [busy, setBusy] = useState(false)
  // Përgjigjja e zgjedhjes del pranë prekjes: te rreshti i sfidës, ose te forma ("own").
  const [note, setNote] = useState<{ at: ChallengeKind | 'own'; text: string } | null>(null)
  const [title, setTitle] = useState('')
  const [kind, setKind] = useState<ChallengeKind>('training')
  const [target, setTarget] = useState(3)

  const header = <BackHeader title={t('friends.pick.title')} subtitle={t('friends.pick.intro')} fallback="/miqte" back={t('friends.profile.back')} />
  if (!view || !userId) {
    return (
      <div className="flex flex-col gap-4" aria-busy>
        {header}
        <div aria-hidden className="h-64 rounded-xl bg-surface" />
      </div>
    )
  }

  async function choose(challenge: Challenge, at: ChallengeKind | 'own') {
    if (busy || !view || !userId) return
    setBusy(true)
    setNote(null)
    try {
      const monday = await chooseChallenge(friendsRemote, view, challenge)
      if (monday === null) setNote({ at, text: t('friends.pick.taken') })
      else if (monday === view.monday) {
        navigate('/miqte', { replace: true })
        return
      } else setNote({ at, text: t('friends.pick.setNext', { title: challengeTitle(t, challenge) }) })
      await reload()
    } catch {
      setNote({ at, text: t('friends.pick.failed') })
    } finally {
      setBusy(false)
    }
  }
  const live = view.source === 'live'
  const answer = (at: ChallengeKind | 'own') =>
    note?.at === at ? (
      <p role="alert" className="basis-full type-caption text-foreground">
        {note.text}
      </p>
    ) : null
  const custom = (event: FormEvent) => {
    event.preventDefault()
    const name = title.trim().slice(0, TITLE_MAX)
    if (name !== '') void choose({ kind, target, title: name }, 'own')
  }

  return (
    <div className="flex flex-col gap-[18px]">
      {header}
      {/* Pse "Zgjidh" pret: thuhet para butonave, jo në fund të faqes (V180). */}
      {live ? null : (
        <div className="flex flex-col items-start gap-3">
          <p role="status" className="type-body text-muted-foreground">
            {t(!read ? 'server.friends.reading' : !online ? 'friends.offlineText' : view.signedOut ? 'server.signedOut' : 'server.noAnswer')}
          </p>
          {read ? <FriendsAgain signedOut={view.signedOut} onRetry={() => void reload()} /> : null}
        </div>
      )}
      <section aria-labelledby="challenge-ready" className="flex flex-col gap-2">
        <h2 id="challenge-ready" className="type-label text-muted-foreground">
          {t('friends.pick.ready')}
        </h2>
        <ul className={cn(surfaceClass, 'flex flex-col overflow-hidden rounded-xl')}>
          {PRESETS.map((preset) => {
            const name = challengeTitle(t, preset)
            const active = live && (view.chosen ? same(view.challenge, preset) : !view.challengeUnknown && preset === PRESETS[0])
            const next = same(view.next, preset)
            return (
              <li key={preset.kind} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-subtle px-3.5 py-2.5 last:border-b-0">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="type-body-strong">{name}</span>
                  <span className="type-caption text-muted-foreground">{t(`friends.challenge.about.${preset.kind}`)}</span>
                </span>
                {active || next ? (
                  <span className="shrink-0 type-caption font-semibold text-data">{t(active ? 'friends.pick.active' : 'friends.pick.nextWeek')}</span>
                ) : (
                  <Button variant="outline" aria-label={t('friends.pick.choose', { title: name })} className="shrink-0 normal-case" disabled={busy || !live} onClick={() => void choose(preset, preset.kind)}>
                    {t('friends.pick.chooseShort')}
                  </Button>
                )}
                {answer(preset.kind)}
              </li>
            )
          })}
        </ul>
      </section>

      <form onSubmit={custom} aria-labelledby="challenge-own" className={cn(surfaceClass, 'flex flex-col gap-3 rounded-xl p-4')}>
        <h2 id="challenge-own" className="type-display-s">
          {t('friends.pick.own')}
        </h2>
        <label className="flex flex-col gap-2">
          <span className="type-label text-muted-foreground">{t('friends.pick.ownName')}</span>
          <input value={title} maxLength={TITLE_MAX} enterKeyHint="done" onChange={(event) => setTitle(event.target.value)} className={cn(inputClass, 'h-button text-[17px]')} />
        </label>
        <div role="group" aria-label={t('friends.pick.ownKind')} className="flex flex-col gap-2">
          <span className="type-label text-muted-foreground">{t('friends.pick.ownKind')}</span>
          <div className="grid grid-cols-2 gap-2">
            {CHALLENGE_KINDS.map((value) => (
              <Button key={value} variant="outline" aria-pressed={kind === value} className={cn('h-auto min-h-touch px-2 py-2 text-[13px] leading-tight whitespace-normal normal-case', kind === value && chosenChip)} onClick={() => setKind(value)}>
                {t(`friends.pick.kind.${value}`)}
              </Button>
            ))}
          </div>
        </div>
        <div role="group" aria-label={t('friends.pick.ownTarget')} className="flex flex-col gap-2">
          <span className="type-label text-muted-foreground">{t('friends.pick.ownTarget')}</span>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(44px,1fr))] gap-1.5">
            {[1, 2, 3, 4, 5, 6, 7].map((value) => (
              <Button key={value} variant="outline" aria-pressed={target === value} className={cn('min-h-touch min-w-touch px-0 tabular-nums', target === value && chosenChip)} onClick={() => setTarget(value)}>
                {value}
              </Button>
            ))}
          </div>
        </div>
        <Button type="submit" variant="primary" size="lg" disabled={busy || !live || title.trim() === ''}>
          {t('friends.pick.ownSave')}
        </Button>
        {answer('own')}
      </form>

      <p className="type-caption text-muted-foreground">{t('friends.pick.rule')}</p>
    </div>
  )
}
