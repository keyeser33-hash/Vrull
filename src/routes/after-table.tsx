import { Button } from '@/components/ui/button'
import { Icon } from '@/components/ui/icons'
import { inputClass } from '@/components/ui/field-styles'
import { surfaceClass } from '@/components/ui/surface'
import { afterTracking } from '@/data/workout-after'
import { useI18n } from '@/i18n/use-i18n'
import { cn } from '@/lib/cn'
import { afterKey, type AfterTableState, maxAmount, parseAmount } from './after-table-state'
import { EditorFooter } from './builder-parts'
import { dotted, setsText } from './programme-format'
import { FreeSetCount } from './session-free'

// Tabela e "E bëra, po e shënoj" (V74; bordi "4 · Regjistro pas stërvitjes"): një rresht për ushtrim, me "Bërë", peshën dhe
// përsëritjet. E përdorin stërvitja e radhës dhe stërvitja e lirë e një dite të shkuar (V241e).

/** `counted`: numri i seteve ndryshohet te rreshti (stërvitja e lirë, pa plan). */
export function AfterTable({ table, counted = false }: { table: AfterTableState; counted?: boolean }) {
  const { t, fmt } = useI18n()
  const { unit } = table
  return (
    <ul className="flex flex-col gap-2">
      {table.items.map((state, index) => {
        const { row } = state
        const tracking = afterTracking(row)
        const weighted = tracking === 'weight_reps'
        const timed = tracking === 'timed'
        const amountLabel = timed ? t('after.seconds') : t('after.reps')
        const name = row.exercise.name
        return (
          <li key={afterKey(row)} className={cn(surfaceClass, 'flex flex-col gap-2 rounded-lg p-3', state.done ? null : 'opacity-60')}>
            <div className="flex items-center gap-3">
              <button
                type="button"
                role="checkbox"
                aria-checked={state.done}
                aria-label={t('after.done', { exercise: name })}
                onClick={() => table.toggleDone(index)}
                className={cn(
                  'flex size-touch shrink-0 items-center justify-center rounded-md border-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground',
                  state.done ? 'border-foreground bg-foreground text-background' : 'border-subtle text-transparent',
                )}
              >
                <Icon name="zgjedhur" size={22} />
              </button>
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="type-body-strong">{name}</span>
                <span className="type-caption text-muted-foreground tabular-nums">{setsText(fmt, state.sets.length, row.slot.target)}</span>
              </div>
              {/* Te rreshti i emrit (V225h), që karta të mos marrë një rresht vetëm për këtë. */}
              {state.done && state.sets.length > 1 ? (
                <button
                  type="button"
                  aria-expanded={state.open}
                  onClick={() => table.toggleOpen(index)}
                  className="min-h-touch max-w-24 shrink-0 rounded-md text-right text-[13px] leading-tight font-medium text-muted-foreground underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
                >
                  {t(state.open ? 'after.together' : 'after.perSet')}
                </button>
              ) : null}
            </div>
            {state.done ? (
              <>
                {(state.open ? state.sets.map((_, set) => set) : [null]).map((set) => {
                  const draft = state.sets[set ?? 0]
                  const key = `${index}:${set ?? 'all'}`
                  const number = set === null ? 0 : (row.sets[set]?.setNumber ?? set + 1)
                  const which = set === null ? name : t('after.setOf', { exercise: name, set: number })
                  const wrong = table.touched.has(`${key}:reps`) && parseAmount(draft.reps, timed) === null
                  // Një numër i shkruar jashtë kufirit: thuhet pse nuk ruhet; një fushë bosh e thotë vetë.
                  const limit = wrong && draft.reps.trim() !== '' ? `after-limit-${key}` : undefined
                  return (
                    <div key={set ?? 'all'} className="flex flex-wrap items-center gap-2">
                      <span className="w-14 shrink-0 type-caption text-muted-foreground tabular-nums">{set === null ? t('after.allSets', { count: state.sets.length }) : t('session.setLabel', { set: String(number) })}</span>
                      {weighted ? (
                        <label className="flex min-w-0 flex-1 items-center gap-1.5">
                          <input
                            inputMode="decimal"
                            aria-label={t('after.weightFor', { exercise: which, unit })}
                            aria-invalid={(table.touched.has(`${key}:weight`) && (table.kgOf(draft.weight) === null || table.kgOf(draft.weight) === 0)) || undefined}
                            value={draft.weight}
                            onBlur={() => table.touch(`${key}:weight`)}
                            onChange={(event) => {
                              table.touch(`${key}:weight`)
                              table.setField(index, set, 'weight', event.target.value)
                            }}
                            className={cn(inputClass, 'min-w-0 px-2 text-center font-display text-xl font-extrabold')}
                          />
                          <span className="type-caption text-muted-foreground">{unit}</span>
                        </label>
                      ) : null}
                      <label className="flex min-w-0 flex-1 items-center gap-1.5">
                        <input
                          inputMode="numeric"
                          aria-label={t('after.amountFor', { amount: amountLabel, exercise: which })}
                          aria-invalid={wrong || undefined}
                          aria-describedby={limit}
                          value={draft.reps}
                          onBlur={() => table.touch(`${key}:reps`)}
                          onChange={(event) => {
                            table.touch(`${key}:reps`)
                            table.setField(index, set, 'reps', event.target.value)
                          }}
                          className={cn(inputClass, 'min-w-0 px-2 text-center font-display text-xl font-extrabold')}
                        />
                        <span className="type-caption text-muted-foreground">{timed ? 's' : t('after.repsShort')}</span>
                      </label>
                      {limit ? (
                        <p id={limit} className="w-full type-caption text-danger">
                          {t(timed ? 'extra.after.secondsLimit' : 'extra.after.repsLimit', { max: maxAmount(timed) })}
                        </p>
                      ) : null}
                    </div>
                  )
                })}
                {counted ? <FreeSetCount ground="card" sets={state.sets.length} done={0} onChange={(count) => table.setCount(index, count)} /> : null}
              </>
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}

/** Sa ushtrime ruhen, çfarë mungon dhe "Ruaj dhe mbyll stërvitjen". */
export function AfterFooter({ table, busy, onSave }: { table: AfterTableState; busy: boolean; onSave: () => void }) {
  const { t } = useI18n()
  const { done, missing, changed } = table
  return (
    <EditorFooter>
      <p aria-live="polite" className="type-caption text-muted-foreground tabular-nums">
        {missing > 0 ? t('after.missing', { count: missing }) : dotted([t('after.count', { done, total: table.items.length }), changed > 0 ? t('after.changed', { count: changed }) : null])}
      </p>
      <Button variant="primary" size="xl" className="h-auto min-h-14 w-full py-2 text-center whitespace-normal" disabled={busy || done === 0 || missing > 0} onClick={onSave}>
        {t('after.save')}
      </Button>
    </EditorFooter>
  )
}
