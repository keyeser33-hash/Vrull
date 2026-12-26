import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { FoodToastBar } from '@/components/food/food-toast'
import { useFoodToast } from '@/components/food/use-food-toast'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icons'
import { store, useLocalQuery } from '@/data/app-data'
import { currentFoodDate } from '@/data/nutrition'
import { restoreWater, undoWater, waterDay, type WaterLog, waterLogs } from '@/data/water'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { SHEET, useOpenSheet } from '@/routes/sheet-params'
import { litres } from './litres'

// Fleta e ujit (V203), e njëjta te Sot (shtypja e gjatë) dhe te Ushqimi (pllaka e ujit): totali dhe objektivi,
// 250, 330, 500 ml ose sasi tjetër, dhe gotat e ditës, më të rejat lart, secila me heqje dhe "Zhbëj".
// Hapet me `?fleta=uji` (`uji-sasia` për sasinë tjetër), që butoni mbrapa i Android-it ta mbyllë.

export const WATER_SHEET = 'uji'
const AMOUNT_SHEET = 'uji-sasia'
const SIZES = [250, 330, 500] as const
const MIN_ML = 50
const MAX_ML = 2000

export function WaterSheets({ date, onAdd }: { date: string; onAdd: (ml: number) => Promise<unknown> }) {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const sheet = params.get(SHEET)
  const close = () => navigate(-1)
  const pick = (ml: number) => void onAdd(ml).then(close)
  if (sheet === WATER_SHEET) return <WaterSheet date={date} onPick={pick} onClose={close} />
  if (sheet === AMOUNT_SHEET) return <CustomAmount onAdd={pick} onClose={close} />
  return null
}

function WaterSheet({ date, onPick, onClose }: { date: string; onPick: (ml: number) => void; onClose: () => void }) {
  const { t, fmt } = useI18n()
  const open = useOpenSheet()
  const data = useLocalQuery(async () => {
    const [day, logs, today] = await Promise.all([waterDay(store, date), waterLogs(store, date), currentFoodDate(store, store.now())])
    return { day, logs, today }
  }, [date])
  const { toast, show, clear } = useFoodToast()

  async function remove(log: WaterLog) {
    await undoWater(store, log.id)
    show(t('sot.water.removed', { ml: fmt.number(log.ml) }), () => restoreWater(store, log.id))
  }

  return (
    <Sheet title={t('sot.water.title')} onClose={onClose} footer={toast ? <FoodToastBar toast={toast} onClear={clear} /> : undefined}>
      {data ? (
        <p className="tabular-nums">
          <span className="font-display text-[34px] leading-none font-extrabold">{litres(fmt, data.day.totalMl)}</span>{' '}
          <span className="type-body text-muted-foreground">
            {data.day.targetMl === null ? t('sot.water.unit') : t('sot.water.ofTarget', { target: litres(fmt, data.day.targetMl) })}
          </span>
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        {SIZES.map((ml) => (
          <Button key={ml} variant="secondary" size="lg" onClick={() => onPick(ml)}>
            {fmt.unit(ml, 'ml')}
          </Button>
        ))}
        <Button variant="outline" size="lg" onClick={() => open(AMOUNT_SHEET, {}, true)}>
          {t('sot.water.custom')}
        </Button>
      </div>
      {data ? (
        <section aria-labelledby="water-glasses" className="flex flex-col">
          <h3 id="water-glasses" className="type-label text-muted-foreground">
            {date === data.today ? t('sot.water.today') : fmt.date(new Date(`${date}T12:00:00`))}
          </h3>
          {data.logs.length > 0 ? (
            <ul className="flex flex-col">
              {data.logs.map((log) => {
                const time = fmt.time(new Date(log.at))
                return (
                  <li key={log.id} className="flex min-h-[52px] items-center gap-3 border-b border-border last:border-b-0">
                    <span className="type-body text-muted-foreground tabular-nums">{time}</span>
                    <span className="min-w-0 flex-1 type-body-strong tabular-nums">{fmt.unit(log.ml, 'ml')}</span>
                    <Button variant="ghost" size="icon" aria-label={t('sot.water.remove', { ml: fmt.number(log.ml), time })} className="size-11 shrink-0 rounded-pill" onClick={() => void remove(log)}>
                      <Icon name="fshi" size={20} />
                    </Button>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="py-2 type-body text-muted-foreground">{t('sot.water.none')}</p>
          )}
        </section>
      ) : null}
    </Sheet>
  )
}

function CustomAmount({ onClose, onAdd }: { onClose: () => void; onAdd: (ml: number) => void }) {
  const { t, fmt } = useI18n()
  const [text, setText] = useState('')
  const ml = Number(text.replace(',', '.'))
  const valid = text.trim() !== '' && Number.isInteger(ml) && ml >= MIN_ML && ml <= MAX_ML
  return (
    <Sheet
      title={t('sot.water.custom')}
      onClose={onClose}
      footer={
        <Button variant="secondary" size="lg" className="w-full" disabled={!valid} onClick={() => onAdd(ml)}>
          {t('sot.water.customAdd')}
        </Button>
      }
    >
      <label className="flex flex-col gap-2 pb-4">
        <span className="type-label text-muted-foreground">{t('sot.water.customLabel')}</span>
        <input
          inputMode="numeric"
          autoFocus
          value={text}
          onChange={(event) => setText(event.target.value)}
          aria-label={t('sot.water.customLabel')}
          aria-describedby="sot-water-range"
          className="min-h-button rounded-md border border-subtle bg-surface-2 px-3 text-[19px] tabular-nums text-foreground"
        />
        <span id="sot-water-range" className={cn('type-caption', text !== '' && !valid ? 'text-danger' : 'text-muted-foreground')}>
          {t('sot.water.customRange', { min: fmt.number(MIN_ML), max: fmt.number(MAX_ML) })}
        </span>
      </label>
    </Sheet>
  )
}
