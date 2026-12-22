import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import type { FriendsView } from '@/data/friends'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { useOnline } from '@/lib/use-online'
import { cachedNote } from './use-friends'

// Kur java e miqve nuk u lexua (V180): çfarë po shihet dhe rruga përpara.

/** "Provo sërish"; kur sesioni ka mbaruar (V163) "Hyr përsëri", sepse asnjë provë tjetër nuk ndihmon. */
export function FriendsAgain({ signedOut, size = 'default', busy = false, onRetry }: { signedOut?: boolean; size?: 'default' | 'lg'; busy?: boolean; onRetry: () => void }) {
  const { t } = useI18n()
  const online = useOnline()
  const look = { variant: size === 'lg' ? ('secondary' as const) : ('outline' as const), size, className: 'shrink-0' }
  return online && signedOut ? (
    <Link to="/cilesimet?ndrysho=hyr" className={cn(buttonVariants(look))}>
      {t('sync.signedOutTitle')}
    </Link>
  ) : (
    <Button {...look} disabled={busy} onClick={onRetry}>
      {t('friends.retry')}
    </Button>
  )
}

/** Shënimi mbi kopjen e fundit të telefonit, me veprimin e tij sapo leximi mbaroi pa përgjigje. */
export function FriendsCopyNote({ view, read, onRetry }: { view: FriendsView; read: boolean; onRetry: () => void }) {
  const i18n = useI18n()
  const online = useOnline()
  if (view.source !== 'cached') return null
  return (
    <div className="flex min-h-touch items-center gap-3">
      <p role="status" className="min-w-0 flex-1 type-caption text-muted-foreground">
        {cachedNote(i18n, view, read, online)}
      </p>
      {read ? <FriendsAgain signedOut={view.signedOut} onRetry={onRetry} /> : null}
    </div>
  )
}
