import { Link, useNavigate, useSearchParams } from 'react-router'
import { Sheet } from '@/components/layout/sheet'
import { buttonVariants } from '@/components/ui/button-variants'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icons'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { pickWarmupMoves, warmupMinutes } from '@/program/warmup-moves'

const PARAM = 'ngrohje'

/** Rreshti i poshtëm te Programi (V229): ngrohja me hapa (V229) ose shtrirja (V191); nuk kërkon program. */
export function WarmupAndStretch() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const choices = [
    { to: '/ngrohja', title: t('warmflow.choose.warmup'), caption: t('warmflow.choose.warmupCaption', { minutes: warmupMinutes(pickWarmupMoves([]).length) }) },
    { to: '/shtrirja', title: t('warmflow.choose.stretch'), caption: t('warmflow.choose.stretchCaption') },
  ]
  return (
    <>
      <Button
        variant="outline"
        aria-haspopup="dialog"
        className="h-12 justify-between rounded-md px-3.5"
        onClick={() =>
          setParams((current) => {
            const next = new URLSearchParams(current)
            next.set(PARAM, '1')
            return next
          })
        }
      >
        {t('warmflow.programme')}
        <Icon name="hap" size={20} />
      </Button>
      {params.has(PARAM) ? (
        <Sheet title={t('warmflow.programme')} onClose={() => navigate(-1)}>
          <div className="flex flex-col gap-2">
            {choices.map((choice) => (
              // `replace`: mbrapa te faqja e zgjedhur kthen te Programi, jo te fleta.
              <Link key={choice.to} to={choice.to} replace className={cn(buttonVariants({ variant: 'outline' }), 'h-auto min-h-row justify-between rounded-md px-3.5 py-2 text-left')}>
                <span className="flex min-w-0 flex-col">
                  <span className="type-body-strong">{choice.title}</span>
                  <span className="type-caption text-muted-foreground">{choice.caption}</span>
                </span>
                <Icon name="hap" size={20} />
              </Link>
            ))}
          </div>
        </Sheet>
      ) : null}
    </>
  )
}
