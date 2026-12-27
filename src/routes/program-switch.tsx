import { useId, useState } from 'react'
import { DayPicker } from '@/components/forms/day-picker'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icons'
import { weekdayInSentence } from '@/i18n/domain'
import { NBSP } from '@/i18n/format'
import { useI18n } from '@/i18n/use-i18n'

// Fleta "Ndërro programin" (V103, V215, bordi "Ndërro programin"), për çdo nisje: çfarë mbetet, çfarë ndryshon
// (ditët e stërvitjes), "Ndrysho ditët" dhe ku vazhdon programi i nisur. Hapi i ditëve është fletë e vetë
// (?ndrysho=ditet), që butoni mbrapa të kthejë te përmbledhja.

/** Sa zgjat prekja e dytë e një prekjeje të dyfishtë: fleta që sapo doli nuk e merr. */
const DOUBLE_TAP_MS = 500

export interface SwitchSheetProps {
  step: 'ndrysho' | 'ditet'
  activeName: string
  /** "Faza 1 · Java 3", ose null kur programi aktiv s'ka tregues. */
  week: string | null
  currentDays: number[]
  days: number[]
  programDays: number
  /** "Faza 2 · Java 2" kur programi që nis ishte nisur; null = nisje si e re. */
  resume: string | null
  /** Teksti i veprimit kryesor kur s'është as nisje, as vazhdim: "Rinis nga e para" (V271b). */
  confirmText?: string
  /** Seanca e hapur që mbyll ndërrimi, me numrin e seteve; null pa të. */
  open: { sets: number } | null
  busy: boolean
  onDays: (days: number[]) => void
  onEditDays: () => void
  onConfirm: () => void
  /** "Nis nga e para" (V253e), kur "Vazhdo nga …" është veprimi kryesor. */
  onFresh?: () => void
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
  const [openedAt] = useState(() => performance.now())
  const settled = (action: () => void) => () => {
    if (performance.now() - openedAt >= DOUBLE_TAP_MS) action()
  }
  if (props.step === 'ditet') {
    // Mund të mbash më pak ose më shumë ditë se programi: radha e stërvitjeve ecën (Q3).
    const ok = days.length > 0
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
      description={props.week ? t('programs.switch.text', { name: props.activeName, week: props.week.replace(/ (?=\d)/g, NBSP) }) : t('programs.switch.textPlain', { name: props.activeName })}
      onClose={settled(props.onClose)}
      footer={
        <div className="flex flex-col gap-2">
          <Button variant="primary" size="xl" disabled={props.busy || days.length === 0} onClick={settled(props.onConfirm)}>
            {props.confirmText ?? (props.resume ? t('programs.switch.resume', { week: props.resume }) : t('programs.switch.confirm'))}
          </Button>
          {props.resume && props.onFresh ? (
            <Button variant="outline" size="lg" className="w-full" disabled={props.busy || days.length === 0} onClick={settled(props.onFresh)}>
              {t('programs.switch.fresh')}
            </Button>
          ) : null}
          <Button variant="outline" size="lg" className="w-full" onClick={settled(props.onClose)}>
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
        {!changed && days.length > 0 ? <Item icon="zgjedhur">{t('programs.switch.keep.days', { days: dayNames })}</Item> : null}
      </ul>
      {changed || props.open ? (
        <>
          <h3 className="type-label text-muted-foreground">{t('programs.switch.change')}</h3>
          <ul className="flex flex-col gap-2">
            {props.open ? <Item icon="dergo">{t('programs.switch.open', { count: props.open.sets })}</Item> : null}
            {changed ? (
              <>
                <Item icon="dergo">{t('programs.switch.change.days', { count: days.length, days: dayNames })}</Item>
                <Item icon="dergo">{t('programs.switch.change.reminders')}</Item>
              </>
            ) : null}
          </ul>
        </>
      ) : null}
      <button type="button" onClick={props.onEditDays} className="flex min-h-touch items-center self-start type-body-strong text-ember-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground">
        {t('programs.switch.editDays')}
      </button>
    </Sheet>
  )
}
