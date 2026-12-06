import { useId } from 'react'
import { DayPicker } from '@/components/forms/day-picker'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icons'
import { weekdayInSentence } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'

// Fleta "Ndërro programin" (V103, bordi "Ndërro programin"): çfarë mbetet, çfarë ndryshon (ditët e
// stërvitjes, kur programi ka numër tjetër ditësh) dhe "Ndrysho ditët". Hapi i ditëve është fletë e vetë
// (?ndrysho=ditet), që butoni mbrapa të kthejë te përmbledhja.

export interface SwitchSheetProps {
  step: 'ndrysho' | 'ditet'
  activeName: string
  /** "Faza 1 · Java 3", ose null kur programi aktiv s'ka tregues. */
  week: string | null
  currentDays: number[]
  days: number[]
  programDays: number
  busy: boolean
  onDays: (days: number[]) => void
  onEditDays: () => void
  onConfirm: () => void
  onClose: () => void
}

function Item({ icon, children }: { icon: 'zgjedhur' | 'dergo'; children: string }) {
  return (
    <li className="flex items-start gap-2.5">
      <Icon name={icon} size={20} className="mt-px shrink-0" />
      <span className="type-body">{children}</span>
    </li>
  )
}

export function SwitchSheet(props: SwitchSheetProps) {
  const { t, lang } = useI18n()
  const labelId = useId()
  const { days, programDays } = props
  if (props.step === 'ditet') {
    const ok = days.length === programDays
    return (
      <Sheet
        title={t('programs.switch.pickDays')}
        description={t('programs.switch.pickHint', { count: programDays, chosen: days.length })}
        onClose={props.onClose}
        footer={
          <Button variant="primary" size="xl" disabled={!ok} onClick={props.onClose}>
            {t('programs.switch.pickDone')}
          </Button>
        }
      >
        <span id={labelId} className="sr-only">
          {t('programs.switch.pickDays')}
        </span>
        <DayPicker value={days} onChange={props.onDays} labelledBy={labelId} />
      </Sheet>
    )
  }
  const changed = days.join() !== props.currentDays.join()
  const dayNames = days.map((day) => weekdayInSentence(t, lang, day)).join(', ')
  return (
    <Sheet
      title={t('programs.switch.title')}
      description={props.week ? t('programs.switch.text', { name: props.activeName, week: props.week }) : t('programs.switch.textPlain', { name: props.activeName })}
      onClose={props.onClose}
      footer={
        <div className="flex flex-col gap-2">
          <Button variant="primary" size="xl" disabled={props.busy || days.length !== programDays} onClick={props.onConfirm}>
            {t('programs.switch.confirm')}
          </Button>
          <Button variant="outline" size="lg" className="w-full" onClick={props.onClose}>
            {t('programs.switch.cancel')}
          </Button>
        </div>
      }
    >
      <h3 className="type-label text-muted-foreground">{t('programs.switch.keep')}</h3>
      <ul className="flex flex-col gap-2">
        <Item icon="zgjedhur">{t('programs.switch.keep.sessions')}</Item>
        <Item icon="zgjedhur">{t('programs.switch.keep.e1rm')}</Item>
        <Item icon="zgjedhur">{t('programs.switch.keep.rest')}</Item>
      </ul>
      {changed ? (
        <>
          <h3 className="type-label text-muted-foreground">{t('programs.switch.change')}</h3>
          <ul className="flex flex-col gap-2">
            <Item icon="dergo">{t('programs.switch.change.days', { count: days.length, days: dayNames })}</Item>
            <Item icon="dergo">{t('programs.switch.change.reminders')}</Item>
          </ul>
        </>
      ) : null}
      <button type="button" onClick={props.onEditDays} className="flex min-h-touch items-center self-start type-body-strong text-ember-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground">
        {t('programs.switch.editDays')}
      </button>
    </Sheet>
  )
}
