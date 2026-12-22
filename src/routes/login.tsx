import { useLayoutEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Button } from '@/components/ui/button'
import { VrullMark } from '@/components/ui/logo'
import { takeAccountDeletedNotice } from '@/data/account'
import { followDeviceLanguage, language } from '@/i18n/language'
import { useI18n } from '@/i18n/use-i18n'
import { APP_NAME } from '@/lib/app-name'
import { useOnline } from '@/lib/use-online'
import { UpdateNotice } from './app-update'
import { InviteEntry } from './invite-entry'
import { SignInFields, useSignIn } from './sign-in-fields'

// Hyrja (SPEC §3a, bordi "Hyrja · Hyr", V2-E1-17): logoja me emrin, titulli, emaili dhe fjalëkalimi,
// "Hyr" në fund. Llogaria e pronarit krijohet nga admini; miku hyn me "Kam një kod ftese" (V84, `?ftesa=1`,
// `invite-entry.tsx`). Një version i ri i app-it del edhe këtu (V164). Pas hyrjes, porta (gate.tsx) e çon app-in te marrja e të dhënave dhe te hapat e parë.

export function LoginPage() {
  const [params] = useSearchParams()
  // Gjuha ndjek telefonin edhe te hyrja me kod.
  useLayoutEffect(() => {
    followDeviceLanguage(language)
  }, [])
  return params.get('ftesa') === '1' ? <InviteEntry /> : <SignIn />
}

function SignIn() {
  const { t } = useI18n()
  const form = useSignIn()
  const online = useOnline()
  // Pas fshirjes së llogarisë (V113) hyrja thotë "Llogaria u fshi" një herë.
  const [deleted] = useState(takeAccountDeletedNotice)

  return (
    <div className="flex min-h-dvh flex-col bg-background pt-[var(--safe-top)] pb-[var(--safe-bottom)] text-foreground">
      <div aria-hidden className="fixed inset-x-0 top-0 z-30 h-[var(--safe-top)] bg-background" />
      <form noValidate onSubmit={(event) => void form.submit(event)} className="mx-auto flex w-full max-w-[480px] flex-1 flex-col">
        <div className="flex flex-1 flex-col gap-7 px-4 pt-6">
          <div className="flex items-center gap-3">
            <VrullMark size={44} />
            <span className="type-display-s">{APP_NAME}</span>
          </div>

          <div className="flex flex-col gap-2.5 pt-7">
            <h1 className="type-display-m">{t('entry.login.title')}</h1>
            {deleted ? (
              <p role="status" className="type-body-strong">
                {t('account.deleted')}
              </p>
            ) : null}
            <p className="type-body text-muted-foreground">{t('entry.login.intro')}</p>
          </div>

          <SignInFields form={form} note={t(online ? 'entry.login.firstTime' : 'entry.login.offline')} />
          <UpdateNotice />
        </div>

        <div className="flex shrink-0 flex-col gap-3 px-4 pt-3 pb-7">
          <Button type="submit" variant="primary" size="xl" disabled={!form.ready}>
            {t(form.busy ? 'entry.login.busy' : 'entry.login.submit')}
          </Button>
          <Link to="/hyrja?ftesa=1" replace className="min-h-touch content-center text-center text-sm font-medium text-muted-foreground underline underline-offset-4">
            {t('entry.invite.open')}
          </Link>
        </div>
      </form>
    </div>
  )
}
