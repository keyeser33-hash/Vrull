import { Link, useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'
import { buttonVariants } from '@/components/ui/button-variants'
import { store, useLocalQuery } from '@/data/app-data'
import { exerciseUse, removedExercises, setExerciseRemoved } from '@/data/own-exercises'
import { useI18n } from '@/i18n/use-i18n'
import { undoNotice } from '@/lib/undo-notice'
import { programPlaces } from './programme-format'

// Te faqja e një ushtrimi tënd (V254): "Ndrysho të dhënat" dhe "Hiqe nga biblioteka", me "Zhbëj". Nuk është
// "Mos e propozo" (V243, `hide-exercise.tsx`), që vlen për ushtrimet e bibliotekës.

export function OwnExercise({ exerciseId, name }: { exerciseId: string; name: string }) {
  const { t, fmt } = useI18n()
  const navigate = useNavigate()
  const removed = useLocalQuery(() => removedExercises(store), [])
  const use = useLocalQuery(() => exerciseUse(store, exerciseId), [exerciseId])
  const places = programPlaces(t, use)
  if (removed === undefined) return null
  const since = removed[exerciseId]

  async function remove() {
    await setExerciseRemoved(store, exerciseId, true)
    undoNotice.show(t('programme.mine.removedNotice', { name }), () => setExerciseRemoved(store, exerciseId, false))
    navigate('/programi/biblioteka', { replace: true })
  }

  return (
    <div className="flex flex-col gap-1.5">
      <Link to={`/programi/biblioteka/krijo?ushtrimi=${exerciseId}`} className={buttonVariants({ variant: 'outline' })}>
        {t('programme.mine.edit')}
      </Link>
      {since ? (
        <>
          <Button variant="outline" onClick={() => void setExerciseRemoved(store, exerciseId, false)}>
            {t('programme.mine.restore')}
          </Button>
          <p role="status" className="type-caption text-muted-foreground">
            {t('programme.mine.removed', { date: fmt.date(new Date(`${since}T12:00:00`), { weekday: false }) })}
          </p>
        </>
      ) : (
        <>
          <Button variant="outline" onClick={() => void remove()}>
            {t('programme.mine.remove')}
          </Button>
          <p className="type-caption text-muted-foreground">
            {t('programme.mine.removeNote')}
            {places ? ` ${t('programme.mine.inPrograms', { places })}` : null}
          </p>
        </>
      )}
    </div>
  )
}
