import { useGatedQuery } from '@/components/layout/page-gate'
import { useRef, useState } from 'react'
import { Link } from 'react-router'
import { Group, rowClass } from '@/components/layout/list-group'
import { BackHeader } from '@/components/layout/page'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { inputClass } from '@/components/ui/field-styles'
import { Icon } from '@/components/ui/icons'
import { surfaceClass } from '@/components/ui/surface'
import { friendsRemote, store, useAuth, useLocalQuery } from '@/data/app-data'
import { type CardPublisher, readProfile, saveProfile } from '@/data/profile-card'
import { cleanName, NAME_MAX } from '@/friends/card'
import { useI18n } from '@/i18n/use-i18n'
import { avatarFromFile } from '@/lib/avatar'
import { cn } from '@/lib/cn'
import { useAvatar } from '@/lib/profile-phone'

// Cilësimet › Profili (V116, SPEC §0.3l): fotoja e madhe nga galeria (prerë katror, 128 px) me "Ndrysho foton" dhe
// "Hiq foton", emri për miqtë (1–24 shenja; i njëjti emër i kartës), emaili vetëm lexim. Ruajtja është lokale dhe e
// menjëhershme; me internet karta e miqve rifreskohet. "Ruaj emrin" është prushi i ekranit.

const publisher = (userId: string | null): CardPublisher => ({ remote: friendsRemote, userId, online: () => navigator.onLine })

export function ProfilePage() {
  const { t } = useI18n()
  const session = useAuth()
  const profile = useLocalQuery(() => readProfile(store), [])
  const phoneAvatar = useAvatar()
  const [draft, setDraft] = useState<string | null>(null)
  const [status, setStatus] = useState<'saved' | 'savedOffline' | 'invalid' | 'photoFailed' | null>(null)
  const [busy, setBusy] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const name = draft ?? profile?.name ?? ''
  const avatar = profile ? profile.avatar : phoneAvatar
  const changed = profile !== undefined && cleanName(name) !== (profile.name ?? '')
  const valid = cleanName(name) !== ''

  async function save(patch: Parameters<typeof saveProfile>[1]) {
    setBusy(true)
    const result = await saveProfile(store, patch, publisher(session.userId))
    setBusy(false)
    if (!result.ok) return setStatus(result.problem === 'bad_name' ? 'invalid' : 'photoFailed')
    if (patch.name !== undefined) setDraft(null)
    setStatus(!result.published && !navigator.onLine ? 'savedOffline' : 'saved')
  }

  async function pick(chosen: File | undefined) {
    if (!chosen) return
    setBusy(true)
    const url = await avatarFromFile(chosen)
    setBusy(false)
    if (url === null) return setStatus('photoFailed')
    await save({ avatar: url })
  }

  return (
    <div className="flex flex-col gap-[18px]">
      <BackHeader title={t('profile.title')} back={t('settings.backToSettings')} fallback="/cilesimet" />

      <section aria-label={t('profile.photoLabel')} className="flex flex-col items-center gap-3">
        <Avatar name={name || ' '} src={avatar} className="size-32 text-4xl" />
        {avatar ? null : <p className="m-0 type-caption text-muted-foreground">{t('profile.photoNone')}</p>}
        <input ref={file} type="file" accept="image/*" aria-label={t('profile.photoLabel')} className="sr-only" tabIndex={-1} onChange={(event) => void pick(event.target.files?.[0]).finally(() => (event.target.value = ''))} />
        <div className="flex flex-wrap justify-center gap-2">
          <Button variant="secondary" disabled={busy || profile === undefined} onClick={() => file.current?.click()}>
            {t(avatar ? 'profile.changePhoto' : 'profile.addPhoto')}
          </Button>
          {avatar ? (
            <Button variant="ghost" disabled={busy} onClick={() => void save({ avatar: null })}>
              {t('profile.removePhoto')}
            </Button>
          ) : null}
        </div>
      </section>

      <form
        className="flex flex-col gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          if (valid && changed) void save({ name })
        }}
      >
        <label className="flex flex-col gap-2">
          <span className="type-label text-muted-foreground">{t('profile.nameLabel')}</span>
          <input
            value={name}
            maxLength={NAME_MAX}
            autoComplete="given-name"
            enterKeyHint="done"
            aria-invalid={status === 'invalid' || undefined}
            onChange={(event) => {
              setDraft(event.target.value)
              setStatus(null)
            }}
            className={cn(inputClass, 'h-button text-[17px]')}
          />
        </label>
        <p className="m-0 type-caption text-muted-foreground">{t(status === 'invalid' ? 'profile.nameInvalid' : 'profile.nameHint')}</p>
        <Button type="submit" variant="primary" size="xl" disabled={busy || !valid || !changed}>
          {t('profile.nameSave')}
        </Button>
        <p role="status" className="m-0 min-h-5 text-center type-caption text-muted-foreground">
          {status === 'saved' ? t('profile.saved') : status === 'savedOffline' ? t('profile.savedOffline') : status === 'photoFailed' ? t('profile.photoFailed') : ''}
        </p>
      </form>

      <Group title={t('profile.emailLabel')}>
        <div className={cn(rowClass, 'cursor-default')}>
          <span className="min-w-0 flex-1 truncate type-body">{session.email ?? t('profile.emailNone')}</span>
        </div>
      </Group>
    </div>
  )
}

/** Karta në krye të Cilësimeve: fotoja ose inicialet, emri, emaili dhe lidhja te Profili. */
export function ProfileCard() {
  const { t } = useI18n()
  const session = useAuth()
  const profile = useGatedQuery(() => readProfile(store), [])
  const phoneAvatar = useAvatar()
  const name = profile?.name ?? null
  const avatar = profile ? profile.avatar : phoneAvatar
  return (
    <Link
      to="/cilesimet/profili"
      aria-label={t('profile.cardLabel', { name: name ?? t('profile.title') })}
      className={cn(surfaceClass, 'flex min-h-[72px] w-full items-center gap-3 rounded-lg px-4 py-2 outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground')}
    >
      <Avatar name={name ?? session.email ?? ' '} src={avatar} className="size-14 text-lg" />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate type-body-strong">{name ?? t('profile.cardNoName')}</span>
        {session.email ? <span className="truncate type-caption text-muted-foreground">{session.email}</span> : null}
      </span>
      <Icon name="hap" size={18} className="shrink-0 text-muted-foreground" />
    </Link>
  )
}
