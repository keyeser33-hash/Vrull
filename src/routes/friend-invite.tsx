import { useCallback, useEffect, useState } from 'react'
import { BackHeader } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { surfaceClass } from '@/components/ui/surface'
import { friendsRemote, store, useAuth } from '@/data/app-data'
import { type FriendInvite, isSignedOut } from '@/data/friends'
import { serverDown } from '@/data/server-state'
import { DOWNLOAD_LINK, INVITE_DAYS, newInviteCode, showInviteCode } from '@/friends/card'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'

// Fto një mik (V84; bordi "18 · Fto një mik" te kanavaca "Vrull - Propozimi UX"): pronari krijon një kod që vlen 7
// ditë dhe përdoret një herë, dhe ia dërgon mikut bashkë me lidhjen e shkarkimit. Miku e shkarkon APK-në nga
// Release-i i fundit në GitHub (repo-ja është publike; vendim i 29.11.2026) dhe hyn me kodin te hyrja.

/** Pse nuk u krye (V180): duhet hyrë përsëri, serveri nuk përgjigjet, ose rrjeti. */
const failText = (error: unknown) => (!navigator.onLine ? 'friends.invite.failed' : isSignedOut(error) ? 'server.signedOut' : serverDown.get() ? 'server.noAnswer' : 'friends.invite.failed')

export function FriendInvitePage() {
  const { t, fmt } = useI18n()
  const { admin } = useAuth()
  const [invites, setInvites] = useState<FriendInvite[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)

  const run = useCallback(
    async (action?: () => Promise<void>) => {
      setBusy(true)
      setNote(null)
      try {
        await action?.()
        setInvites(await friendsRemote.invites())
      } catch (error) {
        setNote(t(failText(error)))
        setInvites((current) => current ?? [])
      } finally {
        setBusy(false)
      }
    },
    [t],
  )
  useEffect(() => {
    if (!admin) return
    let alive = true
    const read = () =>
      void friendsRemote
        .invites()
        .then((rows) => {
          if (!alive) return
          setInvites(rows)
          setNote(null)
        })
        .catch((error: unknown) => {
          if (!alive) return
          setInvites((current) => current ?? [])
          setNote(t(failText(error)))
        })
    read()
    // Pa internet kodi nuk lexohet (V225i); kur rrjeti kthehet, faqja e lexon vetë.
    window.addEventListener('online', read)
    return () => {
      alive = false
      window.removeEventListener('online', read)
    }
  }, [admin, t])

  const header = <BackHeader title={t('friends.invite')} subtitle={t('friends.invite.intro')} fallback="/miqte" back={t('friends.invite.back')} />
  if (!admin) {
    return (
      <div className="flex flex-col gap-4">
        {header}
        <p className="type-body text-muted-foreground">{t('friends.invite.adminOnly')}</p>
      </div>
    )
  }

  const now = store.now().getTime()
  const open = invites?.find((invite) => invite.usedAt === null && Date.parse(invite.expiresAt) > now) ?? null
  const used = invites?.filter((invite) => invite.usedAt !== null).length ?? 0
  const until = open ? fmt.date(new Date(open.expiresAt), { weekday: false }) : ''
  const create = () => run(() => friendsRemote.createInvite(newInviteCode(), new Date(store.now().getTime() + INVITE_DAYS * 86_400_000).toISOString()))
  const copy = async () => {
    if (!open) return
    try {
      await navigator.clipboard.writeText(t('friends.invite.message', { link: DOWNLOAD_LINK, code: showInviteCode(open.code), date: until }))
      setNote(t('friends.invite.copied'))
    } catch {
      setNote(t('friends.invite.copyFailed'))
    }
  }
  const steps = [
    [t('friends.invite.step1'), t('friends.invite.step1Text')],
    [t('friends.invite.step2'), t('friends.invite.step2Text')],
    [t('friends.invite.step3'), t('friends.invite.step3Text')],
  ]

  return (
    <div className="flex flex-col gap-[18px]">
      {header}
      <section aria-labelledby="invite-code" className={cn(surfaceClass, 'flex flex-col gap-2 rounded-xl p-4')}>
        <h2 id="invite-code" className="type-label text-muted-foreground">
          {t('friends.invite.code')}
        </h2>
        {invites === null ? (
          <div aria-hidden className="h-12 rounded-md bg-surface-2" />
        ) : open ? (
          <>
            <p className="font-display text-[40px] leading-none font-extrabold tracking-[0.06em] tabular-nums select-all">{showInviteCode(open.code)}</p>
            <p className="type-caption text-muted-foreground">
              {t('friends.invite.valid', { date: until })} · {t('friends.invite.once')}
            </p>
          </>
        ) : (
          <p className="type-body text-muted-foreground">{t('friends.invite.none')}</p>
        )}
      </section>

      <section aria-labelledby="invite-steps" className="flex flex-col gap-2">
        <h2 id="invite-steps" className="type-label text-muted-foreground">
          {t('friends.invite.steps')}
        </h2>
        <ol className={cn(surfaceClass, 'flex flex-col overflow-hidden rounded-xl')}>
          {steps.map(([title, text], index) => (
            <li key={title} className="flex gap-3 border-b border-subtle px-3.5 py-3 last:border-b-0">
              <span aria-hidden className="type-body-strong text-muted-foreground tabular-nums">
                {String(index + 1).padStart(2, '0')}
              </span>
              <span className="flex flex-col">
                <span className="type-body-strong">{title}</span>
                <span className="type-caption text-muted-foreground">{text}</span>
              </span>
            </li>
          ))}
        </ol>
      </section>

      <div className="flex flex-col gap-2">
        {open ? (
          <>
            <Button variant="primary" size="xl" className="w-full" disabled={busy} onClick={() => void copy()}>
              {t('friends.invite.copy')}
            </Button>
            <Button variant="ghost" size="lg" className="w-full normal-case" disabled={busy} onClick={() => void run(() => friendsRemote.removeInvite(open.id))}>
              {t('friends.invite.remove')}
            </Button>
          </>
        ) : (
          <Button variant="primary" size="xl" className="w-full" disabled={busy || invites === null} onClick={() => void create()}>
            {t('friends.invite.create')}
          </Button>
        )}
        <p aria-live="polite" className="min-h-5 type-caption text-muted-foreground">
          {note ?? (used > 0 ? t('friends.invite.used', { count: used }) : '')}
        </p>
      </div>
    </div>
  )
}
