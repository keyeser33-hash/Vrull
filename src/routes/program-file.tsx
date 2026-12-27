import { type ChangeEvent, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { Sheet } from '@/components/layout/sheet'
import { useSheetParam } from '@/components/layout/use-sheet-param'
import { Button } from '@/components/ui/button'
import { surfaceClass } from '@/components/ui/surface'
import { store } from '@/data/app-data'
import { addProgramFile } from '@/data/program-file'
import { shareProgramFile } from '@/data/share-export'
import { parseProgramFile, PROGRAM_FILE_MAX_BYTES, type ProgramFile, type ProgramFileProblem } from '@/files/program-file'
import { programBlockName, programDayName, programName } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { SheetAction } from './builder-parts'
import { useEditorPaths } from './editor-nav'

// Programi si skedar (V236c): "Ndaj programin" te ndërtuesi, "Hap skedarin" te Programet me pamjen para shtimit.

/** "Ndaj programin" te fleta "Më shumë" e ndërtuesit. */
export function ShareProgramAction({ programId }: { programId: string }) {
  const { t } = useI18n()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  async function share() {
    setBusy(true)
    setFailed(false)
    try {
      await shareProgramFile(programId)
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <SheetAction label={t('files.program.share')} detail={t('files.program.shareText')} disabled={busy} onClick={() => void share()} />
      {failed ? (
        <p role="alert" className="type-caption text-danger">
          {t('files.program.shareFailed')}
        </p>
      ) : null}
    </>
  )
}

/** Zgjedhja e skedarit: `inputProps` shkon te një `<input>` i fshehur, `choose` e hap, `file` është skedari i vlefshëm. */
export function useProgramFile() {
  const [reading, setReading] = useState(false)
  const [problem, setProblem] = useState<ProgramFileProblem | null>(null)
  const [file, setFile] = useState<ProgramFile | null>(null)
  const [shown, show, hide] = useSheetParam('skedari')
  const input = useRef<HTMLInputElement>(null)

  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const chosen = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!chosen) return
    setProblem(null)
    if (chosen.size > PROGRAM_FILE_MAX_BYTES) return setProblem('too_big')
    setReading(true)
    try {
      const parsed = parseProgramFile(await chosen.text())
      if (parsed.ok) {
        setFile(parsed.file)
        show()
      } else setProblem(parsed.problem)
    } catch {
      setProblem('not_json')
    } finally {
      setReading(false)
    }
  }

  return {
    file: shown ? file : null,
    reading,
    problem,
    choose: () => input.current?.click(),
    close: () => void hide(),
    inputProps: {
      ref: input,
      type: 'file',
      // Disa telefona e japin `.vrull.json` pa lloj: shfaqet edhe si skedar i thjeshtë.
      accept: '.json,application/json,application/octet-stream,text/plain',
      hidden: true,
      'aria-hidden': true,
      tabIndex: -1,
      'data-testid': 'program-file-input',
      onChange: (event: ChangeEvent<HTMLInputElement>) => void pick(event),
    } as const,
  }
}

/** Pamja para shtimit: emri, blloqet me javët dhe ditët me ushtrimet. */
export function ProgramFileSheet({ file, onClose }: { file: ProgramFile; onClose: () => void }) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const paths = useEditorPaths()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  async function add() {
    setBusy(true)
    setFailed(false)
    try {
      navigate(paths.program(await addProgramFile(store, file)), { replace: true })
    } catch {
      setFailed(true)
      setBusy(false)
    }
  }

  const weeks = file.blocks.reduce((sum, block) => sum + block.weeks, 0)
  return (
    <Sheet
      title={t('files.program.title')}
      description={t('files.program.text')}
      onClose={onClose}
      footer={
        <Button variant="primary" size="xl" disabled={busy} onClick={() => void add()}>
          {t('files.program.add')}
        </Button>
      }
    >
      <div className="flex flex-col gap-1">
        <h3 className="type-title break-words">{programName(t, file.name, file.template)}</h3>
        <p className="type-caption text-muted-foreground tabular-nums">
          {[
            t('files.program.blocks', { count: file.blocks.length }),
            t('files.program.weeks', { count: weeks }),
            t('files.program.days', { count: file.days.length }),
            t('files.program.exercises', { count: file.exercises.length }),
          ].join(' · ')}
        </p>
        <p className="type-caption text-muted-foreground tabular-nums">
          {file.blocks.map((block) => `${programBlockName(t, block.name, file.template)} (${t('files.program.weeks', { count: block.weeks })})`).join(' · ')}
        </p>
      </div>
      <ul className="flex flex-col gap-2">
        {file.days.map((day, index) => (
          <li key={index} className={cn(surfaceClass, 'flex flex-col gap-0.5 rounded-lg bg-surface-2 px-3.5 py-2.5')}>
            <span className="type-body-strong">{programDayName(t, day.name, file.template)}</span>
            <span lang="en" className="type-caption break-words text-muted-foreground">
              {file.slots
                .filter((slot) => slot.day === index)
                .map((slot) => file.exercises[slot.exercise].name)
                .join(', ')}
            </span>
          </li>
        ))}
      </ul>
      {failed ? (
        <p role="alert" className="type-caption text-danger">
          {t('files.program.failed')}
        </p>
      ) : null}
    </Sheet>
  )
}
