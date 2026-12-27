import { type ReactNode, useId, useState } from 'react'
import { Sheet } from '@/components/layout/sheet'
import { useSheetParam } from '@/components/layout/use-sheet-param'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { Icon } from '@/components/ui/icons'
import { Segmented } from '@/components/ui/segmented'
import { surfaceClass } from '@/components/ui/surface'
import { store, useLocalQuery } from '@/data/app-data'
import { chooseLightWeek, removeLightWeek } from '@/data/light-week'
import { dismissLightWeek, type LightChoice, lightWeekOffer, lightWeekView } from '@/data/light-week-offer'
import type { I18n } from '@/i18n'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { undoNotice } from '@/lib/undo-notice'
import type { WeekRef } from '@/progress/week-weights'
import { joinNames } from './body-format'
import { dotted, weekLabel } from './programme-format'
import { atNoon } from './week-format'

// Java e lehtë (V234) te Programi dhe te "Peshat e javës": propozimi me arsyen, java e zgjedhur me "Hiqe" dhe zgjedhja
// me dorë. Asnjëra nuk është bllok i përhershëm: Programi i tregon vetëm kur ka një propozim ose një javë të lehtë.

const SHEET_PARAM = 'java-lehte'

const labelOf = ({ t }: Pick<I18n, 't'>, week: LightChoice) => weekLabel(t, week.label, week.template)
/** "Vlen për 3 stërvitjet që mbeten këtë javë.", ose java me emër kur nis pas kësaj. */
const scopeOf = (i18n: Pick<I18n, 't'>, week: LightChoice) => (week.current ? i18n.t('lightweek.scope', { count: week.workouts }) : i18n.t('lightweek.scopeWeek', { week: labelOf(i18n, week) }))

/** Zgjedhja dhe heqja, me "Zhbëj". */
function useLightWeek() {
  const { t } = useI18n()
  const [busy, setBusy] = useState(false)
  const run = async (week: LightChoice, action: typeof chooseLightWeek, text: 'lightweek.chosen' | 'lightweek.removed') => {
    setBusy(true)
    try {
      undoNotice.show(t(text), await action(store, week))
    } finally {
      setBusy(false)
    }
  }
  return {
    busy,
    choose: (week: LightChoice) => run(week, chooseLightWeek, 'lightweek.chosen'),
    remove: (week: LightChoice) => run(week, removeLightWeek, 'lightweek.removed'),
  }
}

function LightCard({ caption, children, actions }: { caption?: string; children: ReactNode; actions: ReactNode }) {
  const { t } = useI18n()
  const id = useId()
  return (
    <section aria-labelledby={id} className={cn(surfaceClass, 'flex shrink-0 flex-col gap-3 rounded-xl p-4')}>
      <div className="flex flex-col gap-1">
        <h2 id={id} className="type-title font-extrabold">
          {t('lightweek.title')}
        </h2>
        {caption ? <p className="type-caption text-muted-foreground tabular-nums">{caption}</p> : null}
        {children}
      </div>
      <div className="flex flex-wrap gap-2">{actions}</div>
    </section>
  )
}

/** Te Programi: java e lehtë e zgjedhur me "Hiqe", ose propozimi me arsyen e tij; përndryshe asgjë. */
export function ProgrammeLightWeek() {
  const i18n = useI18n()
  const { t } = i18n
  const view = useLocalQuery(() => lightWeekView(store), [])
  const offer = useLocalQuery(() => lightWeekOffer(store), [])
  if (view?.chosen.length) return view.chosen.map((week) => <ChosenLightWeek key={`${week.blockId}|${week.week}`} week={week} />)
  if (!view || !offer) return null
  const { reason, week } = offer
  return (
    <OfferCard week={week}>
      <p className="type-body-strong">{reason.kind === 'stall' ? t('lightweek.reason.stall', { exercises: joinNames(i18n, reason.exercises) }) : t('lightweek.reason.readiness', { count: reason.days })}</p>
    </OfferCard>
  )
}

function OfferCard({ week, children }: { week: LightChoice; children: ReactNode }) {
  const i18n = useI18n()
  const { t } = i18n
  const { busy, choose } = useLightWeek()
  return (
    <LightCard
      actions={
        <>
          <Button variant="secondary" size="lg" className="flex-auto" disabled={busy} onClick={() => void choose(week)}>
            {t('lightweek.choose')}
          </Button>
          <Button variant="ghost" size="lg" disabled={busy} onClick={() => void dismissLightWeek(store, week)}>
            {t('lightweek.notNow')}
          </Button>
        </>
      }
    >
      {children}
      <p className="type-body text-muted-foreground">
        {t('lightweek.what')} {scopeOf(i18n, week)}
      </p>
    </LightCard>
  )
}

/** Java e lehtë e zgjedhur: cila, sa stërvitje mbeten, çfarë ndryshon dhe "Hiqe". */
export function ChosenLightWeek({ week }: { week: LightChoice }) {
  const i18n = useI18n()
  const { t } = i18n
  const { busy, remove } = useLightWeek()
  const label = labelOf(i18n, week)
  return (
    <LightCard
      caption={dotted([label, week.current ? t('lightweek.left', { count: week.workouts }) : null])}
      actions={
        <Button variant="secondary" size="lg" className="flex-auto" disabled={busy} aria-label={t('lightweek.removeSpoken', { week: label })} onClick={() => void remove(week)}>
          {t('lightweek.remove')}
        </Button>
      }
    >
      <p className="type-body">{t('lightweek.what')}</p>
    </LightCard>
  )
}

/**
 * Te "Peshat e javës": java e lehtë që tregohet me "Hiqe", ose rreshti "Bëje javë të lehtë", që hap fletën me zgjedhjen
 * mes kësaj jave dhe asaj pas saj. Kur rregullat nuk e lejojnë, rreshti nuk del; pas një jave të lehtë thuhet nga kur.
 */
export function WeightsLightWeek({ week }: { week: WeekRef }) {
  const i18n = useI18n()
  const { t, fmt } = i18n
  const view = useLocalQuery(() => lightWeekView(store), [])
  const [shown, show, hide] = useSheetParam(SHEET_PARAM)
  if (!view) return null
  const chosen = view.chosen.find((entry) => entry.blockId === week.blockId && entry.week === week.week)
  if (chosen) return <ChosenLightWeek week={chosen} />
  if (view.againOn) return <p className="type-caption text-muted-foreground">{t('lightweek.again', { date: fmt.date(atNoon(view.againOn), { weekday: false }) })}</p>
  if (view.choices.length === 0 || view.chosen.length > 0) return null
  return (
    <>
      <button type="button" aria-haspopup="dialog" onClick={() => show()} className={cn(buttonVariants({ variant: 'outline' }), 'h-12 shrink-0 justify-between rounded-md px-3.5')}>
        {t('lightweek.open')}
        <Icon name="hap" size={20} />
      </button>
      {shown ? <LightWeekSheet choices={view.choices} preferred={week} onClose={hide} /> : null}
    </>
  )
}

function LightWeekSheet({ choices, preferred, onClose }: { choices: LightChoice[]; preferred: WeekRef; onClose: () => unknown }) {
  const i18n = useI18n()
  const { t } = i18n
  const { choose } = useLightWeek()
  const [busy, setBusy] = useState(false)
  const keyOf = (week: WeekRef) => `${week.blockId}|${week.week}`
  const [key, setKey] = useState(() => keyOf(choices.find((week) => keyOf(week) === keyOf(preferred)) ?? choices[0]))
  const week = choices.find((candidate) => keyOf(candidate) === key) ?? choices[0]
  // Fleta mbyllet para shkrimit: pas tij rreshti që e hapi nuk është më, dhe adresa do të mbante fletën.
  const save = async () => {
    setBusy(true)
    await onClose()
    await choose(week)
  }
  return (
    <Sheet
      title={t('lightweek.title')}
      description={t('lightweek.what')}
      onClose={onClose}
      footer={
        <Button variant="primary" size="xl" className="w-full" disabled={busy} onClick={() => void save()}>
          {t('lightweek.choose')}
        </Button>
      }
    >
      <div className="flex flex-col gap-3">
        {choices.length > 1 ? (
          <Segmented
            label={t('lightweek.for')}
            ground="card"
            value={key}
            onChange={setKey}
            options={choices.map((choice) => ({ value: keyOf(choice), label: choice.current ? t('lightweek.thisWeek') : labelOf(i18n, choice) }))}
          />
        ) : null}
        <p className="type-body">{scopeOf(i18n, week)}</p>
      </div>
    </Sheet>
  )
}
