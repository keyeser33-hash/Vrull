import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { BackHeader } from '@/components/layout/page'
import { Button } from '@/components/ui/button'
import { ProgressTrack } from '@/components/ui/progress-bar'
import { store, useLocalQuery } from '@/data/app-data'
import { openBeforeSwitch } from '@/data/training'
import { createFromTemplate, programList } from '@/data/program-editor'
import { daysForTemplate, resumableCopy, startProgramme, startTemplate } from '@/data/program-start'
import { readProfile } from '@/data/profile'
import { hiddenIds } from '@/data/hidden-exercises'
import { muscleName, programBlockName, programDayName, programName, programWeekLabel } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { type LibraryExercise, loadLibrary } from '@/program/library'
import { templateSubstitutes } from '@/program/hidden'
import { MUSCLE_GROUPS } from '@/program/muscles'
import { supersetGroups } from '@/program/supersets'
import { blockOutline, blockWeek, sessionMinutes, templateMuscles, weeklySets } from '@/program/template-facts'
import { isTemplateId, type ProgramTemplate, templateById, templateSummary } from '@/program/templates'
import { repsRange, useTemplateNames } from './builder-format'
import { NotFound } from './builder-parts'
import { useSheet } from './editor-nav'
import { stopsAt } from './programme-format'
import { SwitchSheet } from './program-switch'

// Faqja e programit (V103, bordi "Faqja e programit"): për kë është, si ecën, java tipike, setet në javë,
// "Fillo këtë program" (me fletën "Ndërro programin" kur ka program aktiv) dhe "Përshtate para nisjes".

const SETS_SHOWN = 6
const FIRST_EXERCISES = 3

export function ProgramDetailPage() {
  const { t } = useI18n()
  const { templateId } = useParams()
  if (!isTemplateId(templateId)) return <NotFound text={t('programs.detail.notFound')} back={t('builder.programmes.title')} fallback="/programet" />
  return <Detail template={templateById(templateId)} />
}

function Detail({ template }: { template: ProgramTemplate }) {
  const { t, fmt } = useI18n()
  const names = useTemplateNames()
  const navigate = useNavigate()
  const { sheet, open, close } = useSheet()
  const [library, setLibrary] = useState<LibraryExercise[]>([])
  const [busy, setBusy] = useState(false)
  const [picked, setPicked] = useState<number[] | null>(null)
  useEffect(() => {
    void loadLibrary().then(setLibrary)
  }, [])
  const info = useLocalQuery(async () => ({ programs: await programList(store), days: (await readProfile(store)).trainingDays, leaving: await openBeforeSwitch(store, null), copy: await resumableCopy(store, template.id) }), [template.id])

  const { id } = template
  const { weeks, days } = templateSummary(template)
  const active = info?.programs.find((program) => program.active) ?? null
  const isActive = active?.template === id
  const currentDays = info?.days ?? []
  // Kopja e nisur e këtij shablloni (V253e): "Vazhdo nga …" ose "Nis nga e para".
  const copy = isActive ? null : (info?.copy ?? null)
  const nextDays = picked ?? copy?.days ?? daysForTemplate(id, currentDays)

  const blockName = (name: string) => (template.localized ? (names.block[name] ?? name) : programBlockName(t, name, template.id))
  const dayName = (name: string) => (template.localized ? (names.day[name] ?? name) : programDayName(t, name, template.id))
  const muscles = templateMuscles(template, library)
  // "Mos e propozo" (V243): pamja tregon ushtrimet që do të ketë programi i ri.
  const hidden = useLocalQuery(() => hiddenIds(store), [])
  const substitutes = templateSubstitutes(template, library, hidden ?? new Set())
  const exerciseName = (exerciseId: string) => {
    const substitute = substitutes.get(exerciseId)
    if (substitute) return substitute.name
    if (template.source.kind === 'defs') return template.source.exercises.find((exercise) => exercise.id === exerciseId)?.name ?? exerciseId
    return library.find((exercise) => exercise.id === exerciseId)?.name ?? exerciseId.replaceAll('_', ' ')
  }
  const sets = Object.entries(weeklySets(template, muscles))
    .filter(([, value]) => value > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, SETS_SHOWN)
  const top = sets[0]?.[1] ?? 1
  const week = blockWeek(template)
  const sortedDays = [...template.program.days].sort((a, b) => a.position - b.position)
  const groupName = (groupId: string) => muscleName(t, MUSCLE_GROUPS.find((group) => group.id === groupId)?.id ?? groupId)

  async function start() {
    if (active && !isActive) {
      open('ndrysho')
      return
    }
    await begin()
  }
  async function begin(resume: string | null = null) {
    setBusy(true)
    try {
      if (resume) await startProgramme(store, resume, picked ?? undefined)
      else await startTemplate(store, id, names, picked ?? (copy ? nextDays : undefined))
      navigate('/programi', { replace: true })
    } catch {
      setBusy(false)
    }
  }
  async function adapt() {
    setBusy(true)
    try {
      const programId = await createFromTemplate(store, id, names)
      navigate(`/programi/editori/${programId}`)
    } catch {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <BackHeader title={names.program[id]} subtitle={`${t(`programs.level.${template.level}`)} · ${t('builder.count.weeks', { count: weeks })}`} back={t('builder.programmes.title')} fallback="/programet" />

      <ul className="flex flex-wrap gap-1.5">
        {[t('programs.detail.daysPerWeek', { count: days }), t('programs.minutes', { minutes: sessionMinutes(template) }), t(`programs.placeShort.${template.place}`)].map((chip) => (
          <li key={chip} className="flex h-7 items-center rounded-pill bg-surface-2 px-2.5 text-[13px] font-semibold tabular-nums">
            {chip}
          </li>
        ))}
      </ul>

      <section aria-labelledby="detail-for" className="flex flex-col gap-1.5">
        <h2 id="detail-for" className="type-label text-muted-foreground">
          {t('programs.detail.for')}
        </h2>
        <p className="type-body">{t(`programs.for.${id}`)}</p>
      </section>

      <section aria-labelledby="detail-how" className="flex flex-col gap-1.5">
        <h2 id="detail-how" className="type-label text-muted-foreground">
          {t('programs.detail.how')}
        </h2>
        <ul className="grid grid-cols-2 gap-1.5">
          {blockOutline(template).map((block, index) => (
            <li key={`${block.name}-${index}`} className="flex flex-col rounded-lg bg-surface-2 px-2.5 py-2">
              <span className="type-body-strong text-sm">{`${blockName(block.name)} · ${t('builder.count.weeks', { count: block.weeks })}`}</span>
              {block.reps ? <span className="type-caption text-muted-foreground tabular-nums">{t('programs.detail.reps', { range: block.lastReps ? `${repsRange(fmt, block.reps)} → ${repsRange(fmt, block.lastReps)}` : repsRange(fmt, block.reps) })}</span> : null}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="detail-week" className="flex flex-col gap-1.5">
        <h2 id="detail-week" className="type-label text-muted-foreground">
          {t('programs.detail.typical')}
        </h2>
        <ul className="flex flex-col gap-1.5">
          {sortedDays.map((day, index) => {
            const slots = week[index]?.slots ?? []
            // Superset-et dhe qarqet e ditës (V110): "Superset A: Triceps Pushdown + Hammer Curls".
            const groups = supersetGroups(slots, (slot) => slot.slotId).map((group) => ({
              key: group.keys.join(),
              text: t('programs.superset.line', {
                name: t(`superset.name.${group.kind}`, { letter: group.letter }),
                exercises: group.keys.map((key) => exerciseName(slots.find((slot) => slot.slotId === key)!.exerciseId)).join(' + '),
              }),
            }))
            return (
              <li key={day.id} className="flex min-h-[50px] items-center gap-3 rounded-lg border border-surface-border bg-surface px-3 py-1.5">
                <span aria-hidden className="flex size-[30px] shrink-0 items-center justify-center rounded-pill border border-subtle text-sm font-bold">
                  {String.fromCharCode(65 + index)}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="type-caption text-muted-foreground">{`${dayName(day.name)} · ${t('builder.count.exercises', { count: slots.length })}`}</span>
                  <span className="truncate text-sm">{slots.slice(0, FIRST_EXERCISES).map((slot) => exerciseName(slot.exerciseId)).join(' · ')}</span>
                  {groups.map((group) => (
                    <span key={group.key} className="type-caption border-l-2 border-l-ember-text pl-2 text-ember-text">
                      {group.text}
                    </span>
                  ))}
                </span>
              </li>
            )
          })}
        </ul>
      </section>

      {template.source.kind === 'defs' || library.length > 0 ? (
      <section aria-labelledby="detail-sets" className="flex flex-col gap-1.5">
        <h2 id="detail-sets" className="type-label text-muted-foreground">
          {t('programs.detail.sets')}
        </h2>
        <ul className="grid grid-cols-2 gap-x-3.5 gap-y-2">
          {sets.map(([groupId, value]) => (
            <li key={groupId} className="flex flex-col gap-1">
              <span className="flex justify-between gap-2 text-[13px]">
                <span>{groupName(groupId)}</span>
                <span className="text-muted-foreground tabular-nums">{t('builder.count.sets', { count: value })}</span>
              </span>
              <ProgressTrack ratio={value / top} tone="data" ground="page" />
            </li>
          ))}
        </ul>
      </section>
      ) : null}

      <p className="text-center type-caption text-muted-foreground">{t('programs.detail.keep')}</p>
      <div className="flex flex-col gap-2">
        <Button variant="primary" size="xl" disabled={busy || info === undefined} onClick={() => (isActive ? navigate('/programi') : void start())}>
          {isActive ? t('programs.detail.open') : t('programs.detail.start')}
        </Button>
        {isActive ? null : (
          <Button variant="outline" size="lg" className="w-full" disabled={busy} onClick={() => void adapt()}>
            {t('programs.detail.adapt')}
          </Button>
        )}
      </div>

      {(sheet === 'ndrysho' || sheet === 'ditet') && active ? (
        <SwitchSheet
          // Çdo hap është fletë e re: roja e prekjes së saj nis nga e para.
          key={sheet}
          step={sheet}
          activeName={programName(t, active.name, active.template)}
          week={stopsAt(t, info?.leaving ?? null, active.pointer, active.template)}
          open={info?.leaving ?? null}
          currentDays={currentDays}
          days={nextDays}
          programDays={days}
          resume={copy ? programWeekLabel(t, copy.point, id) : null}
          busy={busy}
          onDays={setPicked}
          onEditDays={() => open('ditet')}
          onConfirm={() => void begin(copy?.id ?? null)}
          onFresh={copy ? () => void begin() : undefined}
          onClose={close}
        />
      ) : null}
    </div>
  )
}
