import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { BackHeader } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { ExercisePhoto } from '@/components/ui/exercise-photo'
import { Expand } from '@/components/ui/expand'
import { Icon } from '@/components/ui/icons'
import { surfaceClass } from '@/components/ui/surface'
import { store, useLocalQuery } from '@/data/app-data'
import { warmupPlan } from '@/data/warmup-flow'
import { muscleName } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { type WarmupMove, type WarmupStep, warmupMinutes, warmupStepsOf } from '@/program/warmup-moves'
import { EditorFooter } from './builder-parts'
import { WarmupTimer } from './warmup-timer'

// Ngrohja me hapa (V229, SPEC §0.3ah): lista për muskujt e seancës së hapur (`?seanca=<id>`) ose për gjithë trupin, dhe
// numërimi mbi të (`?hapi=1`, që butoni mbrapa i Android-it ta mbyllë). Si te shtrirja, lista ngrin kur nis numërimi.

const SESSION_PARAM = 'seanca'
const STEP_PARAM = 'hapi'

export function WarmupFlowPage() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const { key } = useLocation()
  // Faqja e parë në histori (pas një rifreskimi) nuk ka ku të kthehet.
  const [first] = useState(key === 'default')
  const sessionId = params.get(SESSION_PARAM)
  const counting = params.get(STEP_PARAM) === '1'
  const plan = useLocalQuery(() => warmupPlan(store, sessionId), [sessionId])
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set())
  const [steps, setSteps] = useState<WarmupStep[] | null>(null)

  const setCounting = (on: boolean, replace = false) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        if (on) next.set(STEP_PARAM, '1')
        else next.delete(STEP_PARAM)
        return next
      },
      { replace },
    )

  // Adresa e numërimit pa një numërim (app-i u rihap): mbetet lista.
  const orphan = counting && steps === null
  useEffect(() => {
    if (orphan) setCounting(false, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orphan])

  const moves = plan?.moves.filter((move) => !removed.has(move.id)) ?? []

  return (
    <>
      <div className="flex flex-col gap-4" inert={steps !== null}>
        <BackHeader
          title={t('warmflow.title')}
          subtitle={plan ? t(plan.session ? 'warmflow.subtitle.session' : 'warmflow.subtitle.body', { minutes: warmupMinutes(moves.length) }) : undefined}
          back={t('common.back')}
          fallback="/programi"
        />
        {plan ? (
          <>
            {plan.avoid.length ? (
              <p className="type-body text-muted-foreground">{t('warmflow.avoid', { joints: plan.avoid.map((joint) => t(`adapt.joint.${joint}`).toLocaleLowerCase()).join(', ') })}</p>
            ) : null}
            <ul aria-label={t('warmflow.list')} className={cn(surfaceClass, 'flex flex-col rounded-lg px-3')}>
              <li className="flex min-h-row items-center gap-3 border-b border-border py-2 last:border-b-0">
                <span aria-hidden className="flex h-12 w-[72px] shrink-0 items-center justify-center rounded-[8px] bg-surface-2 text-muted-foreground">
                  <Icon name="luaj" size={20} />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="type-body-strong">{t('warmflow.easy.name')}</span>
                  <span className="type-caption text-muted-foreground">{t('warmflow.easy.caption')}</span>
                </span>
              </li>
              {moves.map((move) => (
                <MoveRow key={move.id} move={move} onRemove={() => setRemoved(new Set([...removed, move.id]))} />
              ))}
            </ul>
            {removed.size ? (
              <Button variant="outline" className="self-start" onClick={() => setRemoved(new Set())}>
                {t('warmflow.restore')}
              </Button>
            ) : null}
            <p className="type-caption text-muted-foreground">{t('warmflow.evidence')}</p>
            <EditorFooter>
              <Button
                variant="primary"
                size="xl"
                onClick={() => {
                  setSteps(warmupStepsOf(moves))
                  setCounting(true)
                }}
              >
                {t('warmflow.start')}
              </Button>
            </EditorFooter>
          </>
        ) : null}
      </div>
      {steps ? (
        <WarmupTimer
          steps={steps}
          session={plan?.session ?? false}
          open={counting}
          onReopen={() => setCounting(true)}
          onClose={() => navigate(-1)}
          onEnd={() => setSteps(null)}
          // Dy hapa mbrapa: numërimi dhe lista, te ekrani nga erdhi përdoruesi.
          onDone={() => (first ? navigate('/', { replace: true }) : navigate(-2))}
        />
      ) : null}
    </>
  )
}

/** Rreshti: foto, emri, muskuli; prekja hap si bëhet me të dyja fotot, "×" e heq nga lista e sotme. */
function MoveRow({ move, onRemove }: { move: WarmupMove; onRemove: () => void }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  return (
    <li className="border-b border-border last:border-b-0">
      <div className="relative flex min-h-row items-center gap-3 py-2">
        <ExercisePhoto libraryId={move.id} ground="card" />
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex min-w-0 flex-1 flex-col text-left outline-none after:absolute after:inset-0 after:rounded-md after:content-[''] focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-foreground"
        >
          <span className="type-body-strong">{move.name}</span>
          <span className="type-caption text-muted-foreground">{t('warmflow.seconds', { muscle: muscleName(t, move.group) })}</span>
        </button>
        <Icon name="poshte" size={18} className={cn('shrink-0 text-muted-foreground transition-transform duration-150 ease-out', open && 'rotate-180')} />
        <Button variant="ghost" size="icon" aria-label={t('warmflow.remove', { name: move.name })} className="relative z-10 -mr-2 rounded-pill text-muted-foreground" onClick={onRemove}>
          <Icon name="mbyll-vrull" size={20} />
        </Button>
      </div>
      <Expand open={open} className="flex flex-col gap-2.5">
        <div className="grid grid-cols-2 gap-2">
          <ExercisePhoto libraryId={move.id} ground="card" className="aspect-[3/2] h-auto w-full" />
          <ExercisePhoto libraryId={move.id} frame="end" ground="card" className="aspect-[3/2] h-auto w-full" />
        </div>
        <p className="pb-3 type-body">{t(`warmflow.how.${move.id}`)}</p>
      </Expand>
    </li>
  )
}
