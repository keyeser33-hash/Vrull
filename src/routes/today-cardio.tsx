import { useNavigate, useSearchParams } from 'react-router'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icons'
import { ListRow } from '@/components/ui/list-row'
import { surfaceClass } from '@/components/ui/surface'
import { store, useLocalQuery } from '@/data/app-data'
import { cardioDay } from '@/data/cardio'
import type { TodayView } from '@/data/today'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { cardioLine } from './cardio-format'
import { CardioSheetHost } from './cardio-sheet'
import { CARDIO_DATE_PARAM, CARDIO_ID_PARAM, CARDIO_LIST_SHEET, CARDIO_SHEET, SHEET, useOpenSheet } from './sheet-params'

// Rreshti "Kardio" te Sot (V112): pas kartës së stërvitjes, para javës. Bosh: "Shto kardio"; me shënime: "{minutat} min ·
// {llojet}" dhe prekja hap listën e ditës (ndryshim), plus "Shto". Prushi mbetet i stërvitjes: rreshti nuk e përdor.

const rowClass = cn(surfaceClass, 'flex min-h-row w-full items-center gap-3 rounded-xl px-4 py-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground')

export function TodayCardio({ view }: { view: TodayView }) {
  const i18n = useI18n()
  const { t } = i18n
  const open = useOpenSheet()
  const [params] = useSearchParams()
  const entries = useLocalQuery(() => cardioDay(store, view.date), [view.date])
  if (!entries) return null
  const minutes = entries.reduce((total, entry) => total + entry.minutes, 0)
  const kinds = [...new Set(entries.map((entry) => t(`cardio.kind.${entry.kind}`)))].join(', ')
  const summary = t('cardio.row.summary', { minutes, kinds })
  const date = { [CARDIO_DATE_PARAM]: view.date }
  return (
    <>
      <section aria-label={t('cardio.title')}>
        {entries.length === 0 ? (
          <button type="button" className={rowClass} onClick={() => open(CARDIO_SHEET, date)}>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="type-body-strong">{t('cardio.add')}</span>
              <span className="type-caption text-muted-foreground">{t('cardio.addHint')}</span>
            </span>
            <Icon name="shto" size={22} className="shrink-0 text-muted-foreground" />
          </button>
        ) : (
          <div className={cn(surfaceClass, 'flex items-center gap-1 rounded-xl py-1 pr-2 pl-4')}>
            <button
              type="button"
              aria-label={t('cardio.row.open', { summary })}
              className="flex min-h-row min-w-0 flex-1 flex-col justify-center text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
              onClick={() => open(CARDIO_LIST_SHEET, date)}
            >
              <span className="type-caption text-muted-foreground">{t('cardio.title')}</span>
              <span className="type-body-strong tabular-nums">{summary}</span>
            </button>
            <Button variant="secondary" size="lg" className="shrink-0" onClick={() => open(CARDIO_SHEET, date)}>
              {t('cardio.addShort')}
            </Button>
          </div>
        )}
      </section>
      {params.get(SHEET) === CARDIO_LIST_SHEET ? <CardioList date={params.get(CARDIO_DATE_PARAM) ?? view.date} /> : null}
      <CardioSheetHost />
    </>
  )
}

/** Lista e shënimeve të ditës: prekja hap fletën e ndryshimit (zëvendëson listën), "Shto" një të re. */
function CardioList({ date }: { date: string }) {
  const i18n = useI18n()
  const { t } = i18n
  const open = useOpenSheet()
  const navigate = useNavigate()
  const entries = useLocalQuery(() => cardioDay(store, date), [date])
  const close = () => navigate(-1)
  return (
    <Sheet
      title={t('cardio.title')}
      onClose={close}
      footer={
        <Button variant="secondary" size="lg" className="w-full" onClick={() => open(CARDIO_SHEET, { [CARDIO_DATE_PARAM]: date }, true)}>
          {t('cardio.add')}
        </Button>
      }
    >
      <ul>
        {(entries ?? []).map((entry) => (
          <ListRow key={entry.id} name={cardioLine(i18n, entry)} detail={t(`cardio.intensity.${entry.intensity}`)} onSelect={() => open(CARDIO_SHEET, { [CARDIO_DATE_PARAM]: date, [CARDIO_ID_PARAM]: entry.id }, true)} />
        ))}
      </ul>
    </Sheet>
  )
}
