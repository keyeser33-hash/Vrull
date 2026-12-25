import { useEffect, useId, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { DayPicker } from '@/components/forms/day-picker'
import { TimeStepper } from '@/components/forms/time-stepper'
import { ValueStepper } from '@/components/forms/value-stepper'
import { Group, LinkRow, Row, rowClass, SwitchRow } from '@/components/layout/list-group'
import { BackHeader } from '@/components/layout/page'
import { PageGate, useGatedQuery, useGatePart, useSettledQuery } from '@/components/layout/page-gate'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icons'
import {
  auth,
  scheduler,
  store,
  updater,
  updatesSupported,
  useAppUpdate,
  useAuth,
  usePendingChanges,
  useSyncStatus,
} from '@/data/app-data'
import { factsEnabled, setFactsEnabled } from '@/data/learn'
import { measureContext } from '@/data/body'
import { localDate, parseWeight, type Profile, type ProfileView, readProfile, updateProfile } from '@/data/profile'
import { reminderSettings } from '@/data/reminders'
import { shareExport } from '@/data/share-export'
import { syncSummary } from '@/data/sync-status-text'
import { LANGUAGE_NAMES } from '@/i18n/language'
import { useI18n } from '@/i18n/use-i18n'
import { useBackground } from '@/lib/background'
import { bodyWeightRange, formatWeight, fromKg, roundShown, toKg, useWeightUnit } from '@/lib/weight-unit'
import { cn } from '@/lib/cn'
import { useToday } from '@/lib/use-today'
import { type Jump, measureJumps } from '@/progress/measure-check'
import { isDayBefore } from '@/progress/measure-form'
import { batteryUnrestricted, requestBatteryExemption } from '@/lib/rest-alarm'
import { readTheme } from '@/lib/theme'
import type { ReminderToggles } from '@/reminders/plan'
import { UpdateSheet } from './app-update'
import { oneDecimal } from './body-format'
import { AiUsageGroup } from './settings-ai'
import { CycleRow } from './settings-cycle'
import { HealthConnectRow } from './settings-health'
import { MusicRow } from './settings-music-row'
import { WeatherRow } from './settings-water'
import { WatchRow } from './settings-watch'
import { ProfileCard } from './settings-profile'
import { SourcesSheet } from './settings-sources'
import { SexRow, TrainingGroup, TrainingSheet } from './settings-training'
import { isTrainingEditor, type TrainingEditor } from './settings-training-logic'
import { SignInFields, useSignIn } from './sign-in-fields'
import { versionRowDetail } from './update-format'

// Cilësimet (bordi "Cilësimet", V2-E1-05): Profili, Pamja, Mëso (§0.3e), Njoftimet, AI (V2-E1-11), Sinkronizimi,
// Versioni dhe "Dil" në fund. Seksionet e etapave të tjera (ora dhe Health Connect, Admini) mungojnë
// deri atëherë. Një rresht hap një fletë (?ndrysho=...), që butoni mbrapa i Android-it e mbyll, ose një
// ekran (Pamja, Rikujtuesit).

type ProfileEditor = 'pesha' | 'dite' | 'oraret'
/** Sa kohë pas pyetjes prekjet numërohen ende si pjesë e asaj që e hapi (si te "Shto matjen"). */
const DOUBLE_TAP_MS = 500

type Editor = ProfileEditor | TrainingEditor | 'dil' | 'hyr' | 'burimet' | 'perditesimi'
const isProfileEditor = (value: Editor | null): value is ProfileEditor => value === 'pesha' || value === 'dite' || value === 'oraret'

// Radha e bordit: "Stërvitja, vaktet, suplementet, matjet".
const REMINDER_ORDER: (keyof ReminderToggles)[] = ['training', 'meals', 'supplements', 'water', 'measurements']

export function SettingsPage() {
  const { t, fmt, lang } = useI18n()
  const session = useAuth()
  const [profileRead, remindersRead] = [useSettledQuery(() => readProfile(store), []), useSettledQuery(() => reminderSettings(store), [])]
  const profile = profileRead.value
  const reminders = remindersRead.value
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const [theme] = useState(readTheme)
  const background = useBackground()
  const unit = useWeightUnit()
  const today = useToday()
  const editor = params.get('ndrysho') as Editor | null
  const open = (name: Editor) => setParams({ ndrysho: name })
  const close = () => navigate(-1)

  const days = profile ? [...profile.trainingDays].sort((a, b) => a - b).map((day) => t(`day.short.${day}` as 'day.short.1')).join(', ') : ''
  // Orët që ndryshojnë sipas ditës nuk thuhen si një orë e vetme (V209).
  const scheduleDetail = profile
    ? t('settings.scheduleDetail', { training: profile.timesVary ? t('settings.byDay') : profile.trainingTime, wake: profile.wakeTime, sleep: profile.sleepTime })
    : ''
  const enabled = reminders ? REMINDER_ORDER.filter((key) => reminders.toggles[key]).map((key) => t(`reminders.list.${key}`)) : []
  const remindersDetail = enabled.length ? capitalize(enabled.join(', ')) : t('settings.remindersOff')

  return (
    <div className="flex flex-col gap-3.5">
      <BackHeader title={t('settings.title')} back={t('common.back')} />

      <PageGate className="flex flex-col gap-3.5" skeleton={<div aria-hidden className="h-80 rounded-lg bg-surface" />}>
        <GatePart settled={profileRead.settled && remindersRead.settled} />

        <ProfileCard />

        {profile ? (
          <Group title={t('settings.profile')}>
            <Row
              label={t('settings.weight')}
              detail={profile.weightDate && profile.weightDate !== today ? fmt.date(new Date(`${profile.weightDate}T12:00:00`), { weekday: false }) : undefined}
              value={profile.weightKg === null ? t('settings.noWeight') : formatWeight(fmt, profile.weightKg, unit, { minDigits: 1, maxDigits: 1 })}
              onClick={() => open('pesha')}
            />
            <SexRow onOpen={() => open('gjinia')} />
            <Row label={t('settings.trainingDays')} value={days} onClick={() => open('dite')} />
            <Row
              label={t('settings.schedule')}
              detail={scheduleDetail}
              ariaLabel={`${t('settings.schedule')}, ${scheduleDetail}`}
              onClick={() => open('oraret')}
            />
          </Group>
        ) : null}

        <TrainingGroup onOpen={open} />

        <CycleRow />

        <Group title={t('health.group')}>
          <HealthConnectRow />
          <WeatherRow />
          <WatchRow />
          <MusicRow />
        </Group>

        <Group title={t('settings.appearance')}>
          <LinkRow to="/cilesimet/pamja" label={t('settings.theme')} value={t(`settings.theme.${theme}`)} ariaLabel={`${t('settings.theme')}, ${t(`settings.theme.${theme}`)}`} />
          <LinkRow
            to="/cilesimet/pamja"
            label={t('settings.background')}
            value={t(`settings.background.${background}`)}
            ariaLabel={`${t('settings.background')}, ${t(`settings.background.${background}`)}`}
          />
          <LinkRow to="/cilesimet/pamja" label={t('units.weight')} value={unit} ariaLabel={`${t('units.weight')}, ${unit}`} />
          <LinkRow to="/cilesimet/pamja" label={t('settings.language')} value={LANGUAGE_NAMES[lang]} ariaLabel={`${t('settings.language')}, ${LANGUAGE_NAMES[lang]}`} />
        </Group>

        <LearnGroup />

        <Group title={t('settings.notifications')}>
          <LinkRow to="/cilesimet/rikujtuesit" label={t('settings.reminders')} detail={reminders ? remindersDetail : undefined} />
          <TimerRow />
        </Group>

        <AiUsageGroup />

        {session.admin ? (
          <Group title={t('admin.group')}>
            <LinkRow to="/cilesimet/admin" label={t('admin.row')} value={t('admin.rowDetail')} ariaLabel={`${t('admin.row')}, ${t('admin.rowDetail')}`} />
            <LinkRow to="/cilesimet/admin/ushqimet" label={t('adminFoods.row')} detail={t('adminFoods.rowDetail')} ariaLabel={`${t('adminFoods.row')}, ${t('adminFoods.rowDetail')}`} />
          </Group>
        ) : null}

        <SyncGroup onSignIn={() => open('hyr')} />

        <Group title={t('settings.accountGroup')}>
          <LinkRow to="/cilesimet/llogaria" label={t('account.title')} />
          <LinkRow to="/cilesimet/ndihme" label={t('help.title')} />
          <LinkRow to="/cilesimet/privatesia" label={t('privacy.title')} />
        </Group>

        <VersionGroup onOpenUpdate={() => open('perditesimi')} onOpenSources={() => open('burimet')} />

        <div className="flex flex-col gap-2 pt-1">
          <Button variant="outline" size="lg" className="w-full" onClick={() => open('dil')}>
            {t('settings.signOut')}
          </Button>
          <p className="text-center type-caption text-muted-foreground">{t('settings.signOutNote')}</p>
        </div>
      </PageGate>

      {isTrainingEditor(editor) ? <TrainingSheet editor={editor} onClose={close} /> : null}
      {editor === 'dil' ? <SignOutSheet onClose={close} /> : null}
      {editor === 'hyr' ? <SignInSheet email={session.email} onClose={close} /> : null}
      {editor === 'burimet' ? <SourcesSheet onClose={close} /> : null}
      {editor === 'perditesimi' ? <UpdateSheet onClose={close} /> : null}
      {profile && isProfileEditor(editor) ? <ProfileSheet editor={editor} profile={profile} onClose={close} /> : null}
    </div>
  )
}

/** Leximet e vetë faqes, si pjesë e `PageGate`. */
function GatePart({ settled }: { settled: boolean }) {
  useGatePart(settled)
  return null
}

const capitalize = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1)

/**
 * Mëso (§0.3e, bordi "Cilësimet"): çelësi "A e dije?", i ndezur si parazgjedhje; ruhet te `user_settings.learn_facts`
 * (sinkronizohet). Çelësi ndryshon menjëherë dhe ruajtja vjen pas, pa pritur bazën.
 */
function LearnGroup() {
  const { t } = useI18n()
  const saved = useGatedQuery(() => factsEnabled(store), [])
  const [chosen, setChosen] = useState<boolean | null>(null)
  if (saved === undefined) return null
  return (
    <Group title={t('learn.settings.group')}>
      <SwitchRow
        label={t('learn.settings.facts')}
        detail={t('learn.settings.factsDetail')}
        checked={chosen ?? saved}
        onChange={(on) => {
          setChosen(on)
          void setFactsEnabled(store, on)
        }}
      />
    </Group>
  )
}

/** Vetëm në telefon: përjashtimi nga optimizimi i baterisë, kur timer-i vonon me ekran të kyçur. */
function TimerRow() {
  const { t } = useI18n()
  // undefined sa kohë pyetet telefoni; null në shfletues ose pa përgjigje.
  const [unrestricted, setUnrestricted] = useState<boolean | null | undefined>(undefined)
  useEffect(() => {
    const check = () => void batteryUnrestricted().then(setUnrestricted)
    check()
    // Pas dritares së sistemit, app-i kthehet në plan të parë: gjendja lexohet përsëri.
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [])
  useGatePart(unrestricted !== undefined)
  if (unrestricted === null || unrestricted === undefined) return null
  return (
    <Row
      label={t('settings.restTimer')}
      value={t(unrestricted ? 'settings.batteryUnrestricted' : 'settings.removeBatteryLimit')}
      onClick={() => void requestBatteryExemption()}
      disabled={unrestricted}
      action
    />
  )
}

const DOT = { success: 'bg-success', muted: 'bg-muted-foreground', danger: 'bg-danger' } as const
const TONE = { success: 'text-success', muted: 'text-foreground', danger: 'text-danger' } as const

function SyncGroup({ onSignIn }: { onSignIn: () => void }) {
  const i18n = useI18n()
  const { t } = i18n
  const status = useSyncStatus()
  const pending = usePendingChanges()
  const [now, setNow] = useState(() => new Date())
  const [exporting, setExporting] = useState(false)
  const [problem, setProblem] = useState(false)
  // Koha relative ("para 5 min") rifreskohet vetë.
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000)
    return () => clearInterval(timer)
  }, [])
  const summary = syncSummary(status, now, i18n)

  async function exportData() {
    setExporting(true)
    setProblem(false)
    try {
      await shareExport()
    } catch {
      setProblem(true)
    } finally {
      setExporting(false)
    }
  }

  return (
    <Group title={t('settings.sync')}>
      <div className={cn(rowClass, 'min-h-16 py-2.5')}>
        <div role="status" className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className={cn('flex items-center gap-2 type-body-strong', TONE[summary.tone])}>
            <span aria-hidden className={cn('size-2 shrink-0 rounded-pill', DOT[summary.tone])} />
            {summary.title}
          </span>
          {summary.detail ? <span className="type-caption text-muted-foreground">{summary.detail}</span> : null}
          {pending > 0 ? <span className="type-caption text-muted-foreground tabular-nums">{t('sync.pending', { count: pending })}</span> : null}
        </div>
        {/* Sesioni ka mbaruar (V163): sinkronizimi nuk ndihmon, duhet hyrë përsëri. */}
        {!status.syncing && status.last?.status === 'signed_out' ? (
          <Button variant="outline" className="shrink-0" onClick={onSignIn}>
            {t('sync.signIn')}
          </Button>
        ) : (
          <Button variant="outline" className="shrink-0" disabled={status.syncing} onClick={() => void scheduler.syncNow()}>
            {t('settings.syncNow')}
          </Button>
        )}
      </div>
      <Row
        label={exporting ? t('settings.exporting') : t('settings.export')}
        ariaLabel={exporting ? t('settings.exporting') : t('settings.export')}
        detail={t('settings.exportHint')}
        value="JSON"
        disabled={exporting}
        onClick={() => void exportData()}
      />
      {problem ? (
        <p role="alert" className="border-t border-border px-4 py-3 type-caption text-danger">
          {t('settings.exportFailed')}
        </p>
      ) : null}
    </Group>
  )
}

function VersionGroup({ onOpenUpdate, onOpenSources }: { onOpenUpdate: () => void; onOpenSources: () => void }) {
  const i18n = useI18n()
  const { t } = i18n
  const state = useAppUpdate()
  const supported = updatesSupported()
  const name = t('settings.appVersion', { version: __APP_VERSION__ })
  const detail = supported ? (versionRowDetail(state, i18n) ?? t('settings.checksItself')) : null
  const release = 'release' in state ? state.release : undefined
  return (
    <Group title={t('settings.version')}>
      {supported && release ? (
        <Row label={name} detail={detail} ariaLabel={`${name}, ${detail}`} onClick={onOpenUpdate} />
      ) : (
        <div className={cn(rowClass, 'min-h-16 py-2.5')}>
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="type-body-strong tabular-nums">{name}</span>
            {detail ? <span className="type-caption text-muted-foreground">{detail}</span> : null}
          </span>
          {supported ? (
            <Button variant="outline" className="shrink-0" disabled={state.status === 'checking'} onClick={() => void updater.check({ force: true })}>
              {t('update.checkNow')}
            </Button>
          ) : null}
        </div>
      )}
      <Row label={t('settings.sources')} onClick={onOpenSources} />
    </Group>
  )
}

/** "Hyr përsëri" (V163): e njëjta llogari si në telefon; të dhënat lokale nuk preken dhe sinkronizimi niset vetë. */
function SignInSheet({ email, onClose }: { email: string | null; onClose: () => void }) {
  const { t } = useI18n()
  const formId = useId()
  const form = useSignIn(email ?? '', onClose)
  return (
    <Sheet
      title={t('sync.signedOutTitle')}
      description={t('sync.signInText')}
      onClose={onClose}
      footer={
        <Button type="submit" form={formId} variant="primary" size="xl" disabled={!form.ready}>
          {t(form.busy ? 'entry.login.busy' : 'entry.login.submit')}
        </Button>
      }
    >
      <form id={formId} noValidate onSubmit={(event) => void form.submit(event)}>
        <SignInFields form={form} />
      </form>
    </Sheet>
  )
}

function SignOutSheet({ onClose }: { onClose: () => void }) {
  const { t } = useI18n()
  const pending = usePendingChanges()
  const { live } = useAuth()
  const status = useSyncStatus()
  // Pa server hyrja nuk kthehet dot (V163): thuhet para daljes. Pa sesion nuk dihet nëse serveri punon, ndaj thuhet edhe atëherë.
  const noServer = !live || status.last?.status === 'unreachable' || status.last?.status === 'offline'
  return (
    <Sheet title={t('common.signOut')} onClose={onClose}>
      <p className="type-body text-muted-foreground">
        {t('settings.signOutText')}
        {pending > 0 ? ` ${t('settings.signOutPending')}` : ''}
      </p>
      {noServer ? (
        <p role="note" className="flex items-start gap-2 type-body-strong">
          <Icon name="paralajmerim" size={20} className="mt-0.5 shrink-0" />
          {t('settings.signOutNoServer')}
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" size="lg" onClick={onClose}>
          {t('common.cancel')}
        </Button>
        <Button variant="outline" size="lg" onClick={() => void auth.signOut()}>
          {t('common.signOut')}
        </Button>
      </div>
    </Sheet>
  )
}

const SHEET_TITLES = { pesha: 'settings.weight', dite: 'settings.trainingDays', oraret: 'settings.schedule' } as const

/** Një vlerë e profilit në fletë; ruhet vetëm me "Ruaj", që një prekje e gabuar të mos ndryshojë asgjë. */
function ProfileSheet({ editor, profile, onClose }: { editor: ProfileEditor; profile: ProfileView; onClose: () => void }) {
  const i18n = useI18n()
  const { t, fmt } = i18n
  const daysLabel = useId()
  const errorId = useId()
  const unit = useWeightUnit()
  const shown = (value: number) => fmt.number(value, { maxDigits: unit === 'lb' ? 1 : 2 })
  // Pesha në fletë mbahet në njësinë e zgjedhur; te baza hyn si kg (V115).
  const bodyStep = unit === 'lb' ? 1 : 0.5
  const [days, setDays] = useState(profile.trainingDays)
  const [times, setTimes] = useState({ trainingTime: profile.trainingTime, wakeTime: profile.wakeTime, sleepTime: profile.sleepTime })
  // Fusha mban vetëm peshën e sotme; një matje e vjetër del e zbehtë dhe − e + nisin prej saj (V209).
  const last = profile.weightKg === null ? null : roundShown(fromKg(profile.weightKg, unit), unit)
  const lastText = profile.weightKg === null ? '' : shown(fromKg(profile.weightKg, unit))
  const [today] = useState(() => localDate(new Date()))
  const fromToday = profile.weightDate === today
  const [weight, setWeight] = useState<number | null>(fromToday ? last : null)
  const [weightText, setWeightText] = useState(fromToday ? lastText : '')
  const [touched, setTouched] = useState(false)
  // Një numër larg të fundit pyet një herë, si te "Shto matjen" (V199).
  const [question, setQuestion] = useState<{ jump: Jump; kg: number } | null>(null)
  const asked = useRef<number | null>(null)
  const askedAt = useRef(0)
  // Një prekje e dyfishtë mbi "Ruaj" bie mbi butonat e pyetjes: ata nuk marrin prekje derisa pyetja të jetë parë.
  const answer = (action: () => void) => () => {
    if (performance.now() - askedAt.current >= DOUBLE_TAP_MS) action()
  }
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const setWeightValue = (value: number) => {
    const rounded = roundShown(value, unit)
    setWeight(rounded)
    setWeightText(shown(rounded))
    setProblem(null)
    setTouched(true)
    setQuestion(null)
  }

  async function write(patch: Partial<Profile>) {
    setBusy(true)
    try {
      await updateProfile(store, patch)
      onClose()
    } catch {
      setProblem(t('profile.saveFailed'))
      setBusy(false)
    }
  }

  async function save() {
    let patch: Partial<Profile>
    if (editor === 'pesha') {
      // Një vlerë e paprekur nuk ruhet si matje (V209).
      if (!touched && profile.weightKg !== null) return onClose()
      const value = weight === null ? null : parseWeight(String(toKg(weight, unit)))
      if (value === null) return setProblem(t('profile.weightInvalid', bodyWeightRange(unit)))
      const latest = profile.weightKg !== null && profile.weightDate ? { value: profile.weightKg, date: profile.weightDate } : undefined
      const before = (await measureContext(store, today)).previous.weight_kg ?? latest
      const [jump] = measureJumps({ weight_kg: value }, { weight_kg: before }, today)
      if (jump && asked.current !== value) {
        asked.current = value
        askedAt.current = performance.now()
        return setQuestion({ jump, kg: value })
      }
      patch = { weightKg: value }
    } else if (editor === 'dite') {
      if (days.length === 0) return setProblem(t('profile.daysInvalid'))
      patch = { trainingDays: days }
    } else {
      // Me orë që ndryshojnë sipas ditës, fleta ruan vetëm zgjimin dhe gjumin.
      patch = profile.timesVary ? { wakeTime: times.wakeTime, sleepTime: times.sleepTime } : times
    }
    await write(patch)
  }

  const jumpText = ({ value, before }: Jump) => {
    const delta = Math.abs(fromKg(value, unit) - fromKg(before.value, unit))
    const params = {
      value: formatWeight(fmt, value, unit, { minDigits: 1, maxDigits: 1 }),
      delta: `${oneDecimal(i18n, delta)}\u00a0${unit}`,
      when: isDayBefore(before.date, today) ? t('measure.jumpYesterday') : t('measure.jumpOn', { date: fmt.date(new Date(`${before.date}T12:00:00`), { weekday: false }) }),
    }
    return t(value < before.value ? 'measure.jumpLess' : 'measure.jumpMore', params)
  }

  const footer = question ? (
    <div className="flex flex-col gap-2">
      <p role="alert" className="type-body tabular-nums">
        {`${jumpText(question.jump)} ${t('measure.jumpAsk')}`}
      </p>
      <Button variant="primary" size="xl" disabled={busy} onClick={answer(() => void write({ weightKg: question.kg }))}>
        {t('measure.jumpYes')}
      </Button>
      <Button variant="outline" size="xl" disabled={busy} onClick={answer(() => setQuestion(null))}>
        {t('measure.jumpEdit')}
      </Button>
    </div>
  ) : (
    <Button variant="primary" size="xl" disabled={busy} onClick={() => void save()}>
      {t('common.save')}
    </Button>
  )
  return (
    <Sheet title={t(SHEET_TITLES[editor])} onClose={onClose} footer={footer}>
      {editor === 'pesha' ? (
        <>
          <ValueStepper
            variant="hero"
            hideLabel
            label={t('profile.weight')}
            text={weightText}
            unit={unit}
            placeholder={lastText || shown(unit === 'lb' ? 177.5 : 80.5)}
            inputMode="decimal"
            minusLabel={t('ui.stepper.lowerWeight', { step: bodyStep, unit })}
            plusLabel={t('ui.stepper.raiseWeight', { step: bodyStep, unit })}
            onMinus={() => setWeightValue((weight ?? last ?? (unit === 'lb' ? 176 : 80)) - bodyStep)}
            onPlus={() => setWeightValue((weight ?? last ?? (unit === 'lb' ? 176 : 80)) + bodyStep)}
            onCommit={(text) => {
              const parsed = Number(text.trim().replace(',', '.'))
              if (text.trim() && Number.isFinite(parsed)) setWeightValue(parsed)
            }}
            invalid={Boolean(problem)}
            describedBy={problem ? errorId : undefined}
          />
          <p className="text-center type-caption text-muted-foreground">{t('profile.weightSaved')}</p>
        </>
      ) : editor === 'dite' ? (
        <div className="flex flex-col gap-1.5">
          <p id={daysLabel} className="sr-only">
            {t('settings.trainingDays')}
          </p>
          <DayPicker value={days} onChange={(next) => (setDays(next), setProblem(null))} labelledBy={daysLabel} />
          <p className="type-caption text-muted-foreground">{t('profile.daysHint')}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {profile.timesVary ? (
            // `replace`: mbrapa nga Oraret e vakteve kthehet te Cilësimet, jo te kjo fletë me vlerat e vjetra.
            <Link to="/ushqimi/oraret" replace className={cn(rowClass, 'rounded-lg border border-border py-2.5')}>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="type-body-strong">{t('profile.trainingTime')}</span>
                <span className="type-caption text-muted-foreground">{t('settings.byDayLink')}</span>
              </span>
              <Icon name="poshte" size={18} className="shrink-0 -rotate-90 text-muted-foreground" />
            </Link>
          ) : null}
          {(
            [
              ['trainingTime', 'profile.trainingTime'],
              ['wakeTime', 'profile.wake'],
              ['sleepTime', 'profile.sleep'],
            ] as const
          ).filter(([key]) => key !== 'trainingTime' || !profile.timesVary).map(([key, label]) => (
            <TimeStepper
              key={key}
              variant="row"
              label={t(label)}
              short={t(label)}
              value={times[key]}
              onChange={(value) => setTimes((current) => ({ ...current, [key]: value }))}
            />
          ))}
        </div>
      )}
      {problem ? (
        <p id={errorId} role="alert" className="flex items-center gap-2 type-caption text-danger">
          <Icon name="paralajmerim" size={18} />
          {problem}
        </p>
      ) : null}
    </Sheet>
  )
}
