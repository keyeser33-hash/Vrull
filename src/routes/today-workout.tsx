import { type ReactNode, useState } from 'react'
import { Sheet } from '@/components/layout/sheet'
import { useSheetParam } from '@/components/layout/use-sheet-param'
import { Button } from '@/components/ui/button'
import { store } from '@/data/app-data'
import { pickToday, unpickToday } from '@/data/day-choice'
import type { TodayOffer, WorkoutLabel } from '@/data/today-workout'
import type { WorkoutPlace } from '@/data/training'
import type { I18n } from '@/i18n'
import { muscleName } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { localDate, shiftDate } from '@/lib/calendar'
import { atNoon } from './week-format'

// "Bëje sot këtë" te faqja e një stërvitjeje (V242): butoni dytësor në fund, fleta që thotë çfarë ndodh me stërvitjen e
// radhës dhe me pushimin e muskulit, dhe rruga pas te ajo e zgjedhura.

/** "Dita e këmbëve"; "Stërvitja 4" kur të dyja kanë të njëjtin muskul ose ai nuk njihet. */
function workoutName(t: I18n['t'], workout: WorkoutLabel, other: WorkoutLabel) {
  return workout.theme && other.theme && workout.theme !== other.theme ? t(`plan.theme.${workout.theme}`) : t('extra.pick.workout', { number: String(workout.dayNumber) })
}

/** "nesër", "të enjten", "të enjten, 7 janar" kur është më larg se një javë. */
function whenText({ t, fmt }: Pick<I18n, 't' | 'fmt'>, date: string) {
  const today = localDate(store.now())
  if (date === shiftDate(today, 1)) return t('extra.pick.tomorrow')
  const day = atNoon(date)
  const weekday = t(`extra.pick.for.${day.getDay() || 7}` as 'extra.pick.for.1')
  return date <= shiftDate(today, 6) ? weekday : `${weekday}, ${fmt.date(day, { weekday: false })}`
}

/** "Dita e gjoksit mbetet për të enjten." */
function restOf(i18n: Pick<I18n, 't' | 'fmt'>, offer: TodayOffer) {
  const other = workoutName(i18n.t, offer.other, offer.workout)
  return offer.otherOn ? i18n.t('extra.pick.other', { other, when: whenText(i18n, offer.otherOn) }) : i18n.t('extra.pick.otherNext', { other })
}

/** `foot`: shiriti i fundit të faqes ku rri butoni. Fleta del jashtë tij, që tab-bar-i të mos i rrijë përsipër. */
export function DoTodayButton({ offer, place, foot }: { offer: TodayOffer; place: WorkoutPlace; foot: (button: ReactNode) => ReactNode }) {
  const i18n = useI18n()
  const { t, lang } = i18n
  const [open, show, close] = useSheetParam('sot')
  const [busy, setBusy] = useState(false)
  const name = workoutName(t, offer.workout, offer.other)
  const inSentence = name.charAt(0).toLocaleLowerCase(lang) + name.slice(1)
  const back = offer.kind === 'queue'
  function choose() {
    setBusy(true)
    void pickToday(store, place)
      .then((done) => (done ? close() : undefined))
      .finally(() => setBusy(false))
  }
  return (
    <>
      {foot(
        <Button variant="secondary" ground="page" size="lg" className="w-full" aria-haspopup="dialog" onClick={() => show()}>
          {t('extra.pick.title')}
        </Button>,
      )}
      {open ? (
        <Sheet
          title={t('extra.pick.title')}
          onClose={() => void close()}
          footer={
            <Button variant="primary" size="xl" className="w-full" disabled={busy || offer.blocked} onClick={choose}>
              {t('extra.pick.title')}
            </Button>
          }
        >
          <div className="flex flex-col gap-3">
            {offer.blocked ? null : (
              <p className="type-body-l tabular-nums">
                {t('extra.pick.today', { workout: inSentence })} {back ? t('extra.pick.otherNext', { other: workoutName(t, offer.other, offer.workout) }) : restOf(i18n, offer)}
              </p>
            )}
            {offer.soon && !offer.blocked ? <p className="type-body-strong tabular-nums">{t('extra.pick.soon', { muscle: muscleName(t, offer.soon.group), count: offer.soon.hours })}</p> : null}
            <p className={offer.blocked ? 'type-body' : 'type-body text-muted-foreground'}>{t(offer.blocked ? 'extra.pick.blocked' : 'extra.pick.note')}</p>
          </div>
        </Sheet>
      ) : null}
    </>
  )
}

/** Te faqja e asaj që u zgjodh: çfarë pret pas saj, dhe "Kthehu te radha" deri në setin e parë. */
export function PickedForToday({ offer }: { offer: TodayOffer }) {
  const i18n = useI18n()
  const { t } = i18n
  const [busy, setBusy] = useState(false)
  return (
    <div className="flex flex-col gap-2">
      <p className="type-body text-muted-foreground tabular-nums">
        {t('extra.pick.picked')} {restOf(i18n, offer)}
      </p>
      {offer.blocked ? null : (
        <Button
          variant="outline"
          size="lg"
          className="w-full"
          disabled={busy}
          onClick={() => {
            setBusy(true)
            void unpickToday(store).finally(() => setBusy(false))
          }}
        >
          {t('extra.pick.undo')}
        </Button>
      )}
    </div>
  )
}
