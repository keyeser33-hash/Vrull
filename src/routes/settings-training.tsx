import { useGatedQuery } from '@/components/layout/page-gate'
import { useState } from 'react'
import { Group, LinkRow, ChoiceRow, Row, SwitchRow } from '@/components/layout/list-group'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icons'
import { activeProgramHome } from '@/data/programme'
import { store, useLocalQuery } from '@/data/app-data'
import { readScreenOn, saveScreenOn } from '@/data/screen-on'
import { settingsRow } from '@/data/settings-row'
import { readTrainingProfile, saveTrainingProfile } from '@/data/training-profile'
import { programBlockName, programName } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { localDate } from '@/lib/calendar'
import { changeSex, SEXES, type TrainingEditor } from './settings-training-logic'
import { LEVELS, PLACES, TRAINING_GOALS, type TrainingProfile } from '@/program/recommend'

// "Stërvitja ime" te Cilësimet (V104, bordi "Cilësimet › Stërvitja ime") dhe gjinia te Profili (V102).
// Niveli, qëllimi dhe vendi ndryshojnë vetëm rekomandimin; programi aktiv mbetet (V103).


const sexOf = async () => {
  const value = (await settingsRow(store))?.sex
  return value === 'male' || value === 'female' ? value : null
}

/** Rreshti "Gjinia" te Profili. */
export function SexRow({ onOpen }: { onOpen: () => void }) {
  const { t } = useI18n()
  const sex = useGatedQuery(sexOf, [])
  if (sex === undefined) return null
  const value = sex ? t(`mytraining.sex.${sex}`) : t('mytraining.sex.unset')
  return <Row label={t('mytraining.sex')} value={value} onClick={onOpen} />
}

/** Seksioni "Stërvitja ime": programi, java, niveli, qëllimi, vendi dhe shënimi. */
export function TrainingGroup({ onOpen }: { onOpen: (editor: TrainingEditor) => void }) {
  const { t } = useI18n()
  const state = useGatedQuery(async () => ({ home: await activeProgramHome(store, store.now()), profile: await readTrainingProfile(store), screenOn: await readScreenOn(store) }), [])
  if (!state) return null
  const { home, profile, screenOn } = state
  const chosen = (key: 'level' | 'goal' | 'place') => (profile ? t(`programs.${key}.${profile[key]}` as 'programs.level.beginner') : t('mytraining.choose'))
  return (
    <div id="stervitja" className="flex scroll-mt-4 flex-col gap-2">
      <Group title={t('mytraining.title')}>
        <LinkRow to="/programet" label={t('mytraining.programme')} value={home ? programName(t, home.programName, home.template) : t('mytraining.choose')} />
        {home ? (
          <LinkRow
            to="/programi"
            label={t('mytraining.week')}
            value={
              // Java 0 nuk numërohet (V97b): "Java 0 · pastaj 12 javë".
              home.weekNumber === 0
                ? t('mytraining.weekTechnique', { block: programBlockName(t, home.week.blockName, home.template), total: home.totalWeeks })
                : t('mytraining.weekValue', { current: home.weekNumber, total: home.totalWeeks, block: programBlockName(t, home.week.blockName, home.template) })
            }
          />
        ) : null}
        <Row label={t('mytraining.level')} value={chosen('level')} onClick={() => onOpen('niveli')} />
        <Row label={t('mytraining.goal')} value={chosen('goal')} onClick={() => onOpen('qellimi')} />
        <Row label={t('mytraining.place')} value={chosen('place')} onClick={() => onOpen('vendi')} />
        <SwitchRow label={t('mytraining.screenOn')} detail={t('mytraining.screenOnDetail')} checked={screenOn} onChange={(on) => void saveScreenOn(store, on)} />
        <LinkRow to="/cilesimet/pajisjet" label={t('gym.title')} />
      </Group>
      <p className="px-1 type-caption text-muted-foreground">{t('mytraining.note')}</p>
    </div>
  )
}

/** Fleta e një zgjedhjeje: një prekje ruan dhe mbyll; pa "Ruaj", si zgjedhjet e tjera me rreshta. */
export function TrainingSheet({ editor, onClose }: { editor: TrainingEditor; onClose: () => void }) {
  const { t } = useI18n()
  const [failed, setFailed] = useState(false)
  const current = useLocalQuery(async () => ({ profile: await readTrainingProfile(store), sex: await sexOf() }), [])
  if (!current) return null
  const { profile, sex } = current
  // Llogari pa profil (para V102): të tria pyetjet bashkë, pa vlera të heshtura për dy të tjerat.
  if (editor !== 'gjinia' && !profile) return <ProfileSheet onClose={onClose} />

  const options =
    editor === 'gjinia'
      ? SEXES.map((value) => ({ value, label: t(`mytraining.sex.${value}`), checked: sex === value, save: () => changeSex(value, localDate(store.now())) }))
      : editor === 'niveli'
        ? LEVELS.map((value) => ({ value, label: t(`programs.level.${value}`), checked: profile?.level === value, save: () => saveTrainingProfile(store, { ...profile!, level: value }) }))
        : editor === 'qellimi'
          ? TRAINING_GOALS.map((value) => ({ value, label: t(`programs.goal.${value}`), checked: profile?.goal === value, save: () => saveTrainingProfile(store, { ...profile!, goal: value }) }))
          : PLACES.map((value) => ({ value, label: t(`programs.place.${value}`), checked: profile?.place === value, save: () => saveTrainingProfile(store, { ...profile!, place: value }) }))
  const title = t(editor === 'gjinia' ? 'mytraining.sex' : editor === 'niveli' ? 'mytraining.level' : editor === 'qellimi' ? 'mytraining.goal' : 'mytraining.place')

  return (
    <Sheet title={title} onClose={onClose}>
      <Group>
        {options.map((option) => (
          <ChoiceRow
            key={option.value}
            name={`mytraining-${editor}`}
            value={option.value}
            label={option.label}
            checked={option.checked}
            onChange={() => {
              setFailed(false)
              void option.save().then(onClose, () => setFailed(true))
            }}
          />
        ))}
      </Group>
      {failed ? (
        <p role="alert" className="flex items-center gap-2 type-caption text-danger">
          <Icon name="paralajmerim" size={18} />
          {t('mytraining.saveFailed')}
        </p>
      ) : null}
    </Sheet>
  )
}

/** Profili i parë i stërvitjes: niveli, qëllimi dhe vendi në një fletë; "Ruaj" kur janë zgjedhur të tria. */
function ProfileSheet({ onClose }: { onClose: () => void }) {
  const { t } = useI18n()
  const [draft, setDraft] = useState<Partial<TrainingProfile>>({})
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const { level, goal, place } = draft
  const ready = level && goal && place ? { level, goal, place } : null
  const save = () => {
    if (!ready) return
    setBusy(true)
    setFailed(false)
    void saveTrainingProfile(store, ready).then(onClose, () => {
      setBusy(false)
      setFailed(true)
    })
  }
  const groups = [
    { key: 'level' as const, title: t('mytraining.level'), options: LEVELS.map((value) => ({ value, label: t(`programs.level.${value}`) })) },
    { key: 'goal' as const, title: t('mytraining.goal'), options: TRAINING_GOALS.map((value) => ({ value, label: t(`programs.goal.${value}`) })) },
    { key: 'place' as const, title: t('mytraining.place'), options: PLACES.map((value) => ({ value, label: t(`programs.place.${value}`) })) },
  ]
  return (
    <Sheet
      title={t('mytraining.title')}
      onClose={onClose}
      footer={
        <Button variant="primary" size="xl" className="w-full" disabled={!ready || busy} onClick={save}>
          {t('common.save')}
        </Button>
      }
    >
      <p className="type-caption text-muted-foreground">{t('mytraining.allThree')}</p>
      {groups.map((group) => (
        <Group key={group.key} title={group.title}>
          {group.options.map((option) => (
            <ChoiceRow
              key={option.value}
              name={`mytraining-${group.key}`}
              value={option.value}
              label={option.label}
              checked={draft[group.key] === option.value}
              onChange={() => setDraft((before) => ({ ...before, [group.key]: option.value }))}
            />
          ))}
        </Group>
      ))}
      {failed ? (
        <p role="alert" className="flex items-center gap-2 type-caption text-danger">
          <Icon name="paralajmerim" size={18} />
          {t('mytraining.saveFailed')}
        </p>
      ) : null}
    </Sheet>
  )
}
