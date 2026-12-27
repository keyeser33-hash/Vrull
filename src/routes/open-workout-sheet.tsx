import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import type { OpenBefore } from '@/data/free-session'
import { programDayName } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'

/**
 * "Ke një stërvitje të hapur" (V231e): një seancë e programit dhe një e lirë nuk rrinë bashkë. "Vazhdo atë" kthen te ajo;
 * tjetra e mbyll si të bërë me setet e saj (V97a), ose e heq kur s'ka asnjë set.
 */
export function OpenWorkoutSheet({ open, busy, onResume, onReplace, onClose }: { open: OpenBefore; busy: boolean; onResume: () => void; onReplace: () => void; onClose: () => void }) {
  const { t } = useI18n()
  const name = programDayName(t, open.dayName, open.template)
  return (
    <Sheet
      title={t('free.open.title')}
      description={open.sets > 0 ? t('free.open.text', { name, count: open.sets }) : t('free.open.textEmpty')}
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-2">
          <Button variant="primary" size="xl" className="w-full" disabled={busy} onClick={onResume}>
            {t('free.open.resume')}
          </Button>
          <Button variant="secondary" size="lg" className="w-full" aria-busy={busy || undefined} onClick={onReplace}>
            {t(open.sets > 0 ? 'free.open.close' : 'free.open.discard')}
          </Button>
        </div>
      }
    />
  )
}
