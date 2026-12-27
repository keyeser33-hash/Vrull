import { LinkRow, Group } from '@/components/layout/list-group'
import { Sheet } from '@/components/layout/sheet'
import { BarbellSide } from '@/components/session/barbell'
import { Segmented } from '@/components/ui/segmented'
import { store } from '@/data/app-data'
import { saveExerciseBar } from '@/data/exercise-bar'
import { useI18n } from '@/i18n/use-i18n'
import { formatWeight } from '@/lib/weight-unit'
import { BAR_OPTIONS, type PlateSplit } from '@/program/plates'

// Fleta "Shufra dhe disqet" (V227b): shufra e ushtrimit, disqet e një ane me numrin e secilit dhe lidhja te pajisjet.

export function BarSheet({
  exerciseId,
  barKg,
  split,
  onClose,
}: {
  exerciseId: string
  barKg: number
  split: PlateSplit | null
  onClose: () => void
}) {
  const { t, fmt } = useI18n()
  const counts = [...new Set(split?.plates ?? [])].map((kg) => ({ kg, count: split!.plates.filter((plate) => plate === kg).length }))
  return (
    <Sheet title={t('gym.sheet.title')} onClose={onClose}>
      <Segmented
        label={t('session.keypad.barChoose')}
        ground="card"
        value={String(barKg)}
        options={BAR_OPTIONS.map((option) => ({ value: String(option), label: option === 0 ? t('session.keypad.noBar') : formatWeight(fmt, option, 'kg') }))}
        onChange={(value) => void saveExerciseBar(store, exerciseId, Number(value))}
      />
      <section aria-labelledby="bar-side" className="flex flex-col gap-2">
        <h3 id="bar-side" className="type-label text-muted-foreground">
          {t('gym.sheet.side')}
        </h3>
        <BarbellSide plates={split?.plates ?? []} />
        {counts.length ? (
          <ul className="flex flex-col gap-1">
            {counts.map(({ kg, count }) => (
              <li key={kg} className="type-body-strong tabular-nums">
                {t('gym.plateCount', { count, weight: formatWeight(fmt, kg, 'kg') })}
              </li>
            ))}
          </ul>
        ) : (
          <p className="type-body text-muted-foreground">{t(split ? 'session.keypad.emptyBar' : 'gym.noLoad')}</p>
        )}
      </section>
      <Group>
        <LinkRow to="/cilesimet/pajisjet" label={t('gym.title')} />
      </Group>
    </Sheet>
  )
}
