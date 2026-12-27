import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { BackHeader } from '@/components/layout/page'
import { Segmented } from '@/components/ui/segmented'
import { store, useLocalQuery } from '@/data/app-data'
import { saveWorkoutAfter, workoutAfter, type WorkoutAfter } from '@/data/workout-after'
import { programDayName } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { localDate, shiftDate } from '@/lib/calendar'
import { AfterFooter, AfterTable } from './after-table'
import { useAfterTable } from './after-table-state'
import { FreeAfterPage } from './free-after'
import { dotted } from './programme-format'

// "E bëra, po e shënoj" (V74, V75; bordi "4 · Regjistro pas stërvitjes" te kanavaca "Vrull - Propozimi UX"): e gjithë
// stërvitja e radhës në një tabelë, për kë i shënon setet pas palestrës. Çdo ushtrim është një rresht me peshën dhe
// përsëritjet e synimit të sotëm (V144) dhe me "Bërë" të ndezur; ndryshohet vetëm çfarë ndryshoi. Kur setet janë njësoj,
// një fushë i ndryshon të gjitha; "Setet veç e veç" i hap një nga një. Ruajtja mbyll stërvitjen sot ose dje.

/** `/programi/shenoje`; me `?lira=1`, një stërvitje e lirë për një ditë të shkuar (V241e). */
export function WorkoutAfterPage() {
  const [params] = useSearchParams()
  return params.has('lira') ? <FreeAfterPage /> : <NextAfterPage />
}

function NextAfterPage() {
  const { t } = useI18n()
  const view = useLocalQuery(() => workoutAfter(store), [])
  if (view === undefined) {
    return (
      <div className="flex flex-col gap-4">
        <BackHeader title={t('after.title')} fallback="/programi" back={t('after.back')} />
        <div aria-hidden className="h-24 rounded-lg bg-surface" />
        <div aria-hidden className="h-24 rounded-lg bg-surface" />
      </div>
    )
  }
  if (view === null) {
    return (
      <div className="flex flex-col gap-4">
        <BackHeader title={t('after.title')} fallback="/programi" back={t('after.back')} />
        <p className="type-body text-muted-foreground">{t('after.none')}</p>
      </div>
    )
  }
  return <AfterForm view={view} />
}

function AfterForm({ view: opened }: { view: WorkoutAfter }) {
  // Fletorja mbetet ajo e stërvitjes që u hap: ruajtja e çon programin te stërvitja tjetër para se të hapet mbyllja, dhe ushtrimet e
  // saj nuk kanë rreshta këtu.
  const [view] = useState(opened)
  const { t } = useI18n()
  const navigate = useNavigate()
  const table = useAfterTable(view.rows)
  const { done, missing } = table
  const [yesterday, setYesterday] = useState(false)
  const [busy, setBusy] = useState(false)

  async function save() {
    if (busy || done === 0 || missing > 0) return
    setBusy(true)
    try {
      const today = localDate(store.now())
      const sessionId = await saveWorkoutAfter(store, yesterday ? shiftDate(today, -1) : today, table.picked())
      if (sessionId) navigate(`/seanca/mbyllja/${sessionId}`, { replace: true })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-1 flex-col gap-3">
      <BackHeader title={t('after.title')} subtitle={dotted([t('programme.workout', { number: view.dayNumber }), programDayName(t, view.dayName, view.template)])} fallback="/programi" back={t('after.back')} />
      <p className="type-body text-muted-foreground">{t('after.intro')}</p>

      <Segmented
        label={t('after.when')}
        options={[
          { value: '0', label: t('after.today') },
          { value: '1', label: t('after.yesterday') },
        ]}
        value={yesterday ? '1' : '0'}
        onChange={(value) => setYesterday(value === '1')}
      />

      <AfterTable table={table} />

      <AfterFooter table={table} busy={busy} onSave={() => void save()} />
    </div>
  )
}
