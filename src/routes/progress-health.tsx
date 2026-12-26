import { useGatePart, useGatedQuery } from '@/components/layout/page-gate'
import { useEffect, useState } from 'react'
import { Group } from '@/components/layout/list-group'
import { ListRow } from '@/components/ui/list-row'
import { store } from '@/data/app-data'
import { readProfile } from '@/data/profile'
import { sleepText } from '@/health/format'
import { useHealthDays } from '@/health/store'
import { latestRestingHeart, sleepAverage, stepsAverage } from '@/health/summary'
import { useI18n } from '@/i18n/use-i18n'
import { foodDate } from '@/nutrition/food-day'
import { onAppResume } from '@/lib/app-visibility'

// Progresi › gjumi dhe hapat nga Health Connect (V126): mesatarja e hapave të 7 ditëve, e gjumit të 7 netëve dhe zemra në
// qetësi e fundit; vetëm rreshtat me vlerë, pa asnjë seksioni mungon.

export function HealthSection() {
  const i18n = useI18n()
  const { t, fmt } = i18n
  const days = useHealthDays()
  const profile = useGatedQuery(() => readProfile(store), [])
  // Edhe ora vlen: dita e ushqimit ndërrohet te zgjimi, ndaj merret sërish sa herë kthehet app-i.
  const [now, setNow] = useState(() => new Date())
  useEffect(() => onAppResume(() => setNow(new Date())), [])
  useGatePart(days !== undefined)
  if (!days || !profile) return null
  const today = foodDate(now, profile.wakeTime)
  const steps = stepsAverage(days, today)
  const sleep = sleepAverage(days, today)
  const heart = latestRestingHeart(days, today)
  if (steps === null && sleep === null && heart === null) return null
  return (
    <Group title={t('health.progress.title')}>
      <ul className="m-0 flex list-none flex-col p-0 px-4">
        {steps !== null ? <ListRow name={t('health.progress.steps')} detail={t('health.progress.stepsDetail')} value={fmt.number(steps)} /> : null}
        {sleep !== null ? <ListRow name={t('health.progress.sleep')} detail={t('health.progress.sleepDetail')} value={sleepText(i18n, sleep)} /> : null}
        {heart ? <ListRow name={t('health.progress.heart')} detail={t('health.progress.heartDetail')} value={t('health.progress.bpm', { bpm: heart.bpm })} /> : null}
      </ul>
    </Group>
  )
}
