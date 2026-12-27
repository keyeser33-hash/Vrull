import { useNavigate } from 'react-router'
import { ListRow } from '@/components/ui/list-row'
import { surfaceClass } from '@/components/ui/surface'
import type { RunComparison } from '@/data/run-compare'
import { programBlockName } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { formatWeight, formatWeightNumber, useWeightUnit } from '@/lib/weight-unit'
import { liftPercent } from '@/progress/stage-review'
import { Change } from './stage-review'

// "Kundrejt xhiros 1" te pasqyra e fazës dhe te rezultati (V239): stërvitjet, volumi dhe ushtrimet kryesore, vetëm në
// javët që i kanë të dyja xhirot.

export function RunSection({ compare, template }: { compare: RunComparison; template: string | null }) {
  const { t, fmt } = useI18n()
  const unit = useWeightUnit()
  const navigate = useNavigate()
  const signed = (value: number) => (value > 0 ? '+' : value < 0 ? '−' : '') + fmt.number(Math.abs(value))
  const percent = (value: number) => (value === 0 ? '0%' : `${signed(value)}%`)
  const volume = (kg: number) => formatWeight(fmt, kg, unit, { maxDigits: 0 })
  const { totals, lifts } = compare
  return (
    <section aria-labelledby="stage-run" className="flex flex-col gap-2">
      <h2 id="stage-run" className="type-label text-muted-foreground">
        {t('tape.runTitle', { run: String(compare.previousRun) })}
      </h2>
      {totals ? (
        <>
          <p className="type-caption text-muted-foreground">{t('tape.runWeeks', { count: totals.weeks })}</p>
          <ul className={cn(surfaceClass, 'flex flex-col rounded-lg px-3.5')}>
            <ListRow name={t('tape.runDone')} detail={<Change from={fmt.number(totals.done.before)} to={fmt.number(totals.done.now)} />} value={signed(totals.done.now - totals.done.before)} />
            {totals.volumeKg.before > 0 && totals.volumeKg.now > 0 ? (
              <ListRow
                name={t('tape.runVolume')}
                detail={<Change from={volume(totals.volumeKg.before)} to={volume(totals.volumeKg.now)} />}
                value={percent(liftPercent({ fromKg: totals.volumeKg.before, toKg: totals.volumeKg.now }))}
              />
            ) : null}
          </ul>
        </>
      ) : null}
      {lifts.length ? (
        <>
          <h3 className="type-caption font-semibold text-foreground">{t('tape.runLifts')}</h3>
          <ul className={cn(surfaceClass, 'flex flex-col rounded-lg px-3.5')}>
            {lifts.map((lift) => (
              <ListRow
                key={lift.exerciseId}
                name={lift.name}
                detail={
                  <span className="flex flex-col">
                    <span>
                      {programBlockName(t, lift.blockName, template)} · {t('plan.week', { week: lift.week })}
                    </span>
                    <Change
                      from={`${formatWeightNumber(fmt, lift.from.weightKg, unit)} × ${fmt.number(lift.from.reps)}`}
                      to={`${formatWeightNumber(fmt, lift.to.weightKg, unit)} × ${fmt.number(lift.to.reps)}`}
                    />
                  </span>
                }
                value={percent(liftPercent(lift))}
                onSelect={() => navigate(`/ushtrimi/${lift.exerciseId}`)}
                opensPage
              />
            ))}
          </ul>
          <p className="type-caption text-muted-foreground">{t('tape.runLiftsNote')}</p>
        </>
      ) : null}
    </section>
  )
}
