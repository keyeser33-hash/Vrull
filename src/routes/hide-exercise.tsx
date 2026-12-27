import { Button } from '@/components/ui/button'
import { store, useLocalQuery } from '@/data/app-data'
import { hiddenExercises, setExerciseHidden } from '@/data/hidden-exercises'
import { useI18n } from '@/i18n/use-i18n'

// "Mos e propozo" te faqja e një ushtrimi të bibliotekës (V243); kthehet nga i njëjti vend.

export function HideExercise({ libraryId }: { libraryId: string }) {
  const { t, fmt } = useI18n()
  const hidden = useLocalQuery(() => hiddenExercises(store), [])
  if (hidden === undefined) return null
  const since = hidden[libraryId]
  return (
    <div className="flex flex-col gap-1.5">
      <Button variant="outline" className="w-full" onClick={() => void setExerciseHidden(store, libraryId, !since)}>
        {t(since ? 'swaps.unhide' : 'swaps.hide')}
      </Button>
      <p role="status" className="type-caption text-muted-foreground">
        {since ? t('swaps.hidden.note', { date: fmt.date(new Date(`${since}T12:00:00`), { weekday: false }) }) : t('swaps.hide.note')}
      </p>
    </div>
  )
}
