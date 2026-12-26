import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { BackHeader } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { ExercisePhoto } from '@/components/ui/exercise-photo'
import { Expand } from '@/components/ui/expand'
import { Icon } from '@/components/ui/icons'
import { surfaceClass } from '@/components/ui/surface'
import { store, useLocalQuery } from '@/data/app-data'
import { cardioDateAt } from '@/data/cardio'
import { stretchPlan, stretchWeek } from '@/data/stretching'
import { muscleName } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { planSeconds, roundMinutes, type Stretch, type StretchStep, stretchSteps } from '@/program/stretches'
import { EditorFooter, Segmented } from './builder-parts'
import { StretchTimer } from './stretching-timer'

// Shtrirja (V191, SPEC §0.3ac): lista për muskujt e seancës (`?seanca=<id>`) ose për gjithë trupin, dhe numërimi mbi të
// (`?hapi=1`, që butoni mbrapa i Android-it ta mbyllë). Lista që zgjodhi përdoruesi ngrin kur nis numërimi.

const SESSION_PARAM = 'seanca'
const STEP_PARAM = 'hapi'

interface Run {
  steps: StretchStep[]
  startedAt: Date
}

export function StretchingPage() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const { key } = useLocation()
  // Faqja e parë në histori (pas një rifreskimi) nuk ka ku të kthehet.
  const [first] = useState(key === 'default')
  const sessionId = params.get(SESSION_PARAM)
  const counting = params.get(STEP_PARAM) === '1'
  const plan = useLocalQuery(() => stretchPlan(store, sessionId), [sessionId])
  const week = useLocalQuery(async () => stretchWeek(store, await cardioDateAt(store, store.now())), [])
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set())
  const [rounds, setRounds] = useState<1 | 2>(1)
  const [run, setRun] = useState<Run | null>(null)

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
  const orphan = counting && run === null
  useEffect(() => {
    if (orphan) setCounting(false, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orphan])

  const list = plan?.stretches.filter((stretch) => !removed.has(stretch.id)) ?? []
  const minutes = roundMinutes(planSeconds(list, rounds))

  return (
    <>
      <div className="flex flex-col gap-4" inert={run !== null}>
        <BackHeader
          title={t('stretch.title')}
          subtitle={plan && list.length ? t(plan.session ? 'stretch.subtitle.session' : 'stretch.subtitle.body', { minutes }) : undefined}
          back={t('common.back')}
          fallback="/programi"
        />
        {plan ? (
          <>
            {week?.times ? <p className="type-body-strong tabular-nums">{t('stretch.week', { count: week.times, minutes: week.minutes })}</p> : null}
            {plan.avoid.length ? (
              <p className="type-body text-muted-foreground">{t('stretch.avoid', { joints: plan.avoid.map((joint) => t(`adapt.joint.${joint}`).toLocaleLowerCase()).join(', ') })}</p>
            ) : null}
            {list.length ? (
              <ul aria-label={t('stretch.list')} className={cn(surfaceClass, 'flex flex-col rounded-lg px-3')}>
                {list.map((stretch) => (
                  <StretchRow key={stretch.id} stretch={stretch} onRemove={() => setRemoved(new Set([...removed, stretch.id]))} />
                ))}
              </ul>
            ) : (
              <p className="type-body text-muted-foreground">{t('stretch.empty')}</p>
            )}
            {removed.size ? (
              <Button variant="outline" className="self-start" onClick={() => setRemoved(new Set())}>
                {t('stretch.restore')}
              </Button>
            ) : null}
            <Segmented
              label={t('stretch.rounds')}
              options={[
                { value: '1', label: t('stretch.rounds.1') },
                { value: '2', label: t('stretch.rounds.2') },
              ]}
              value={rounds === 1 ? '1' : '2'}
              onChange={(value) => setRounds(value === '1' ? 1 : 2)}
            />
            <div className="flex flex-col gap-2 type-caption text-muted-foreground">
              <p>{t('stretch.holdText')}</p>
              <p>{t('stretch.honest')}</p>
            </div>
            <EditorFooter>
              <Button
                variant="primary"
                size="xl"
                disabled={!list.length}
                onClick={() => {
                  setRun({ steps: stretchSteps(list, rounds), startedAt: store.now() })
                  setCounting(true)
                }}
              >
                {t('stretch.start')}
              </Button>
            </EditorFooter>
          </>
        ) : null}
      </div>
      {run ? (
        <StretchTimer
          steps={run.steps}
          startedAt={run.startedAt}
          open={counting}
          onReopen={() => setCounting(true)}
          onClose={() => navigate(-1)}
          onEnd={() => setRun(null)}
          // Dy hapa mbrapa: numërimi dhe lista, te ekrani nga erdhi përdoruesi.
          onDone={() => (first ? navigate('/', { replace: true }) : navigate(-2))}
        />
      ) : null}
    </>
  )
}

/** Rreshti: fotoja e mbajtjes, emri, muskuli; prekja hap si bëhet, "×" e heq nga lista e sotme. */
function StretchRow({ stretch, onRemove }: { stretch: Stretch; onRemove: () => void }) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const muscle = muscleName(t, stretch.group)
  return (
    <li className="border-b border-border last:border-b-0">
      <div className="relative flex min-h-row items-center gap-3 py-2">
        <ExercisePhoto libraryId={stretch.id} frame={stretch.hold} ground="card" />
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex min-w-0 flex-1 flex-col text-left outline-none after:absolute after:inset-0 after:rounded-md after:content-[''] focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-foreground"
        >
          <span className="type-body-strong">{stretch.name}</span>
          <span className="type-caption text-muted-foreground">{stretch.sides === 2 ? t('stretch.bothSides', { muscle }) : muscle}</span>
        </button>
        <Icon name="poshte" size={18} className={cn('shrink-0 text-muted-foreground transition-transform duration-150 ease-out', open && 'rotate-180')} />
        <Button variant="ghost" size="icon" aria-label={t('stretch.remove', { name: stretch.name })} className="relative z-10 -mr-2 rounded-pill text-muted-foreground" onClick={onRemove}>
          <Icon name="mbyll-vrull" size={20} />
        </Button>
      </div>
      <Expand open={open} className="flex flex-col gap-2.5">
        <div className={cn('grid gap-2', stretch.steps && 'grid-cols-2')}>
          {stretch.steps ? <ExercisePhoto libraryId={stretch.id} ground="card" className="aspect-[3/2] h-auto w-full" /> : null}
          <ExercisePhoto libraryId={stretch.id} frame={stretch.hold} ground="card" className="aspect-[3/2] h-auto w-full" />
        </div>
        <p className="pb-3 type-body">{t(`stretch.how.${stretch.id}`)}</p>
      </Expand>
    </li>
  )
}
