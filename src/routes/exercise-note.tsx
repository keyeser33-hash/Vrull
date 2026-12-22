import { useId, useState } from 'react'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { inputClass } from '@/components/ui/field-styles'
import { Icon } from '@/components/ui/icons'
import { store } from '@/data/app-data'
import { EXERCISE_NOTE_MAX, setExerciseNote } from '@/data/training'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'

// Shënimi për një ushtrim (V182, SPEC §0.3z): "karrigia në 4, kapja e ngushtë". Një për ushtrim, i njëjti në çdo program;
// del te seanca nën emrin e tij dhe te faqja e ushtrimit, dhe ndryshohet nga të dyja.

/** Shënimi me fjalët e përdoruesit; prekja e hap për ndryshim. */
export function NoteLine({ note, onOpen, className }: { note: string; onOpen: () => void; className?: string }) {
  const { t } = useI18n()
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={onOpen}
      className={cn('flex min-h-touch w-full items-center gap-2.5 rounded-md text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground', className)}
    >
      <Icon name="shenimi" size={18} className="shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1 type-body wrap-anywhere whitespace-pre-line text-foreground">
        <span className="sr-only">{t('note.yours')}:</span> {note}
      </span>
    </button>
  )
}

export function ExerciseNoteSheet({ name, note, exerciseId, onClose }: { name: string; note: string | null; exerciseId: () => string | Promise<string>; onClose: () => void }) {
  const { t } = useI18n()
  const [text, setText] = useState(note ?? '')
  const [busy, setBusy] = useState(false)
  const id = useId()
  async function write(value: string) {
    if (busy) return
    setBusy(true)
    try {
      await setExerciseNote(store, await exerciseId(), value)
      onClose()
    } finally {
      setBusy(false)
    }
  }
  return (
    <Sheet
      title={t('note.title')}
      description={name}
      onClose={onClose}
      footer={
        <div className={cn('grid gap-2', note && 'grid-cols-2')}>
          {note ? (
            <Button variant="outline" size="lg" disabled={busy} onClick={() => void write('')}>
              {t('note.remove')}
            </Button>
          ) : null}
          <Button variant="primary" size="lg" disabled={busy || text.trim() === (note ?? '')} onClick={() => void write(text)}>
            {t('common.save')}
          </Button>
        </div>
      }
    >
      <label htmlFor={id} className="sr-only">
        {t('note.title')}
      </label>
      <textarea
        id={id}
        rows={3}
        maxLength={EXERCISE_NOTE_MAX}
        value={text}
        placeholder={t('note.example')}
        aria-describedby={`${id}-hint`}
        onChange={(event) => setText(event.currentTarget.value)}
        className={cn(inputClass, 'h-auto min-h-touch resize-none py-2.5')}
      />
      <p id={`${id}-hint`} className="type-caption text-muted-foreground">
        {t('note.hint')}
      </p>
    </Sheet>
  )
}
