import { useId, useState } from 'react'
import { Sheet } from '@/components/layout/sheet'
import { useSheetParam } from '@/components/layout/use-sheet-param'
import { Button } from '@/components/ui/button'
import { inputClass } from '@/components/ui/field-styles'
import { Icon } from '@/components/ui/icons'
import { store } from '@/data/app-data'
import { type PastSession, renameWorkout } from '@/data/history'
import { programDayName } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { NAME_INPUT_MAX } from '@/progress/workout-name'

// "Emërtoje" (V263a) te faqja e një stërvitjeje të lirë: emri i vet, ose ndryshimi dhe heqja e tij.

export function WorkoutName({ session }: { session: PastSession }) {
  const { t } = useI18n()
  const [open, show, close] = useSheetParam('emri')
  return (
    <>
      <Button variant="ghost" className="-mr-2 shrink-0 px-2" aria-haspopup="dialog" onClick={() => show()}>
        <Icon name="edito" size={18} />
        {t(session.givenName ? 'history.name.change' : 'history.name.set')}
      </Button>
      {open ? <NameSheet session={session} onClose={() => void close()} /> : null}
    </>
  )
}

function NameSheet({ session, onClose }: { session: PastSession; onClose: () => void }) {
  const { t } = useI18n()
  const given = session.givenName?.trim() ?? ''
  const [text, setText] = useState(given)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const id = useId()
  const form = useId()
  async function write(value: string) {
    if (busy) return
    setBusy(true)
    setFailed(false)
    try {
      await renameWorkout(store, session.id, value)
      onClose()
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }
  const unchanged = text.trim() === given
  return (
    <Sheet
      title={t('history.name.title')}
      onClose={onClose}
      footer={
        <div className={cn('grid gap-2', given && 'grid-cols-2')}>
          {given ? (
            <Button variant="outline" size="lg" className="h-auto min-h-button py-1 whitespace-normal" disabled={busy} onClick={() => void write('')}>
              {t('history.name.remove')}
            </Button>
          ) : null}
          <Button variant="primary" size="lg" type="submit" form={form} disabled={busy || unchanged}>
            {t('common.save')}
          </Button>
        </div>
      }
    >
      <form
        id={form}
        className="flex flex-col gap-1.5"
        onSubmit={(event) => {
          event.preventDefault()
          if (!unchanged) void write(text)
        }}
      >
        <label htmlFor={id} className="sr-only">
          {t('history.name.title')}
        </label>
        <input
          id={id}
          autoComplete="off"
          autoCapitalize="sentences"
          enterKeyHint="done"
          maxLength={NAME_INPUT_MAX}
          value={text}
          placeholder={programDayName(t, session.muscleName, null)}
          aria-describedby={`${id}-hint`}
          onChange={(event) => setText(event.currentTarget.value)}
          className={inputClass}
        />
        <p id={`${id}-hint`} className="type-caption text-muted-foreground">
          {t('history.name.hint')}
        </p>
        {failed ? (
          <p role="alert" className="type-caption text-danger">
            {t('history.edit.failed')}
          </p>
        ) : null}
      </form>
    </Sheet>
  )
}
