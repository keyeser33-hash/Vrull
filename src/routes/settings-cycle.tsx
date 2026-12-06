import { useId, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { Group, LinkRow, Row, SwitchRow } from '@/components/layout/list-group'
import { BackHeader } from '@/components/layout/page'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icons'
import { surfaceClass } from '@/components/ui/surface'
import { type CycleProblem, daysBetween, validateCycle } from '@/cycle/cycle'
import { store, useLocalQuery } from '@/data/app-data'
import { clearCycleHistory, type CycleEntry, cycles, cycleTracking, endCycle, removeCycle, saveCycle, setCycleTracking, startCycle } from '@/data/cycle'
import { readProfile } from '@/data/profile'
import { settingsRow } from '@/data/settings-row'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { foodDate } from '@/nutrition/food-day'

// Cilësimet › Cikli (V124): i fikur për të gjithë, privat. Çelësi, "Filloi sot" (dita e ushqimit, V46), "Shto datat",
// "Mbaroi sot", lista e cikleve të fundit (ndryshim, fshirje) dhe "Fshi gjithë historinë" (me konfirmim në fletë).
// Fletat hapen me parametër në adresë (`fleta=shto|ndrysho|fshi`), që butoni mbrapa i Android-it t'i mbyllë.

const SHEET = 'fleta'
const START = 'fillimi'
const RECENT = 6

async function readCycle() {
  const profile = await readProfile(store)
  const today = foodDate(store.now(), profile?.wakeTime ?? '08:00')
  return { on: await cycleTracking(store), list: await cycles(store), today }
}

export function CyclePage() {
  const { t, fmt } = useI18n()
  const data = useLocalQuery(readCycle, [])
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const [endFailed, setEndFailed] = useState(false)
  const [chosen, setChosen] = useState<boolean | null>(null)
  if (!data) return <BackHeader title={t('cycle.title')} back={t('settings.backToSettings')} fallback="/cilesimet" />
  const { list, today } = data
  const on = chosen ?? data.on
  const open = (sheet: string, start?: string) => setParams(start ? { [SHEET]: sheet, [START]: start } : { [SHEET]: sheet })
  const close = () => navigate(-1)
  const sheet = params.get(SHEET)
  const editing = list.find((cycle) => cycle.start === params.get(START))
  const last = list[list.length - 1]
  const day = (date: string) => fmt.date(new Date(`${date}T12:00:00`))
  const recent = [...list].reverse().slice(0, RECENT)

  return (
    <div className="flex flex-col gap-[18px]">
      <BackHeader title={t('cycle.title')} back={t('settings.backToSettings')} fallback="/cilesimet" />
      <p className="type-body text-muted-foreground">{t('cycle.privacy')}</p>
      <Group>
        <SwitchRow
          label={t('cycle.track')}
          detail={t('cycle.trackDetail')}
          checked={on}
          onChange={(next) => {
            setChosen(next)
            void setCycleTracking(store, next)
          }}
        />
      </Group>
      {!on ? <p className="type-caption text-muted-foreground">{t('cycle.offNote')}</p> : null}

      {on ? (
        <>
          <p className="type-body text-muted-foreground">{t('cycle.evidence')}</p>
          <div className="flex flex-col gap-2">
            <Button
              variant="secondary"
              size="lg"
              className="w-full"
              onClick={() => {
                setEndFailed(false)
                void startCycle(store, today)
              }}
            >
              {t('cycle.startToday')}
            </Button>
            {last && last.end === null ? (
              <Button
                variant="secondary"
                size="lg"
                className="w-full"
                onClick={async () => setEndFailed(!(await endCycle(store, today)))}
              >
                {t('cycle.endToday')}
              </Button>
            ) : null}
            <Button variant="outline" size="lg" className="w-full" onClick={() => open('shto')}>
              {t('cycle.addDates')}
            </Button>
            {endFailed ? (
              <p role="alert" className="type-caption text-danger">
                {t('cycle.endFailed')}
              </p>
            ) : null}
          </div>

          <Group title={t('cycle.recent')}>
            {recent.length === 0 ? <p className="px-4 py-3 type-body text-muted-foreground">{t('cycle.empty')}</p> : null}
            {recent.map((cycle) => (
              <Row
                key={cycle.id}
                label={cycle.end ? t('cycle.range', { start: day(cycle.start), end: day(cycle.end) }) : t('cycle.rangeOpen', { start: day(cycle.start) })}
                value={cycle.end ? t('cycle.length', { count: daysBetween(cycle.start, cycle.end) + 1 }) : t('cycle.ongoing')}
                onClick={() => open('ndrysho', cycle.start)}
              />
            ))}
          </Group>
        </>
      ) : null}

      {list.length > 0 ? (
        <Button variant="outline" size="lg" className="w-full" onClick={() => open('fshi')}>
          {t('cycle.clear')}
        </Button>
      ) : null}

      {sheet === 'shto' ? <CycleSheet today={today} onClose={close} /> : null}
      {sheet === 'ndrysho' && editing ? <CycleSheet today={today} entry={editing} onClose={close} /> : null}
      {sheet === 'fshi' ? <ClearSheet onClose={close} /> : null}
    </div>
  )
}

/** Fleta e datave: fillimi dhe, me zgjedhje, mbarimi; ndryshimi i fillimit zëvendëson rreshtin e vjetër. */
function CycleSheet({ today, entry, onClose }: { today: string; entry?: CycleEntry; onClose: () => void }) {
  const { t } = useI18n()
  const [start, setStart] = useState(entry?.start ?? today)
  const [end, setEnd] = useState<string | null>(entry?.end ?? null)
  const [problem, setProblem] = useState<CycleProblem | null>(null)
  const save = async () => {
    const check = validateCycle({ start, end })
    if (!check.ok) return setProblem(check.reason)
    await saveCycle(store, check.value, entry?.start)
    onClose()
  }
  return (
    <Sheet
      title={t(entry ? 'cycle.sheet.edit' : 'cycle.sheet.add')}
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-2">
          <Button variant="primary" size="lg" className="w-full" onClick={() => void save()}>
            {t('common.save')}
          </Button>
          {entry ? (
            <Button
              variant="outline"
              size="lg"
              className="w-full"
              onClick={async () => {
                await removeCycle(store, entry.id)
                onClose()
              }}
            >
              {t('cycle.sheet.delete')}
            </Button>
          ) : null}
        </div>
      }
    >
      <DateField label={t('cycle.sheet.start')} value={start} max={today} onChange={(value) => setStart(value)} />
      {end === null ? (
        <Button variant="secondary" size="lg" className="w-full" onClick={() => setEnd(start)}>
          {t('cycle.sheet.setEnd')}
        </Button>
      ) : (
        <>
          <DateField label={t('cycle.sheet.end')} value={end} onChange={(value) => setEnd(value)} />
          <Button variant="ghost" size="lg" className="w-full" onClick={() => setEnd(null)}>
            {t('cycle.sheet.noEnd')}
          </Button>
        </>
      )}
      {problem ? (
        <p role="alert" className="type-caption text-danger">
          {t(`cycle.error.${problem}`)}
        </p>
      ) : null}
    </Sheet>
  )
}

function DateField({ label, value, max, onChange }: { label: string; value: string; max?: string; onChange: (value: string) => void }) {
  const id = useId()
  return (
    <div className={cn(surfaceClass, 'relative flex h-14 items-center gap-2 rounded-lg pr-1.5 pl-4 has-focus-visible:outline-2 has-focus-visible:outline-foreground')}>
      <label htmlFor={id} className="shrink-0 type-body-strong">
        {label}
      </label>
      <Icon name="kalendari" size={20} className="mx-2 ml-auto shrink-0 text-muted-foreground" />
      <input
        id={id}
        type="date"
        value={value}
        max={max}
        onChange={(event) => {
          if (event.currentTarget.value) onChange(event.currentTarget.value)
        }}
        className="min-w-0 bg-transparent text-right type-body font-medium tabular-nums outline-none"
      />
    </div>
  )
}

/** Konfirmimi i "Fshi gjithë historinë": veprimi përfundimtar `danger`, me fjalë. */
function ClearSheet({ onClose }: { onClose: () => void }) {
  const { t } = useI18n()
  return (
    <Sheet
      title={t('cycle.clear.title')}
      description={t('cycle.clear.body')}
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-2">
          <Button
            variant="danger"
            size="lg"
            className="w-full"
            onClick={async () => {
              await clearCycleHistory(store)
              onClose()
            }}
          >
            {t('cycle.clear.confirm')}
          </Button>
          <Button variant="ghost" size="lg" className="w-full" onClick={onClose}>
            {t('common.cancel')}
          </Button>
        </div>
      }
    />
  )
}

/** Rreshti "Cikli" te Cilësimet: del kur gjinia është "Grua" ose kur cikli është i ndezur (V124). */
export function CycleRow() {
  const { t } = useI18n()
  const state = useLocalQuery(async () => ({ on: await cycleTracking(store), female: (await settingsRow(store))?.sex === 'female' }), [])
  if (!state || !(state.on || state.female)) return null
  const value = t(state.on ? 'cycle.on' : 'cycle.off')
  return (
    <Group>
      <LinkRow to="/cilesimet/cikli" label={t('cycle.title')} value={value} ariaLabel={`${t('cycle.title')}, ${value}`} />
    </Group>
  )
}
