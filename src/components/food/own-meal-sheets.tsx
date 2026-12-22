import { type FormEvent, useState } from 'react'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { Field } from '@/components/ui/field'
import { store, useLocalQuery } from '@/data/app-data'
import { isNameTaken, type OwnMeal, ownMeals, removeOwnMeal, renameOwnMeal, sameMealName, saveOwnMeal } from '@/data/own-meals'
import type { Portion } from '@/data/quick-food'
import { foodName } from '@/i18n/domain'
import { useI18n } from '@/i18n/use-i18n'
import { gramsText, kcalText } from '@/routes/nutrition-format'
import { FoodTile } from './food-tile'

// "Vaktet e mia" (V178, SPEC §0.3y): ruajtja e një vakti të regjistruar me emër, dhe fleta e një vakti të ruajtur me
// ushqimet, emrin që ndryshohet dhe heqjen.

const input = 'h-[52px] w-full rounded-md border border-subtle bg-background px-3.5 type-body-l text-foreground placeholder:text-muted-foreground'

function PortionList({ items }: { items: readonly Portion[] }) {
  const i18n = useI18n()
  const { t } = i18n
  return (
    <ul className="flex shrink-0 flex-col border-b border-border tabular-nums">
      {items.map((item) => {
        const name = foodName(t, item)
        return (
          <li key={item.foodId} className="flex min-h-14 items-center gap-3 border-t border-border">
            <FoodTile size="md" names={[item.name, name]} />
            <span className="min-w-0 flex-1 truncate type-body">{name}</span>
            <span className="shrink-0 type-caption text-muted-foreground">{[item.grams === null ? null : gramsText(i18n, item.grams), `${kcalText(i18n, item.kcal)} kcal`].filter(Boolean).join(' · ')}</span>
          </li>
        )
      })}
    </ul>
  )
}

/** Ruan vaktin me emër; i njëjti emër zëvendëson vaktin e ruajtur dhe fleta e thotë para ruajtjes. */
export function SaveMealSheet({ items, onClose, onSaved }: { items: readonly Portion[]; onClose: () => void; onSaved: (name: string, undo: () => Promise<void>) => void }) {
  const { t } = useI18n()
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const saved = useLocalQuery(() => ownMeals(store), [])
  const clean = name.trim()
  const replaces = clean !== '' && (saved ?? []).some((meal) => sameMealName(meal.name, clean))
  const save = (event?: FormEvent) => {
    event?.preventDefault()
    if (!clean || busy) return
    setBusy(true)
    void saveOwnMeal(store, clean, items)
      .then((saved) => (saved ? onSaved(clean, saved.undo) : undefined))
      .finally(() => setBusy(false))
  }
  return (
    <Sheet
      title={t('ownmeal.saveTitle')}
      description={t('ownmeal.saveHint')}
      onClose={onClose}
      footer={
        <Button variant="primary" size="xl" disabled={!clean || busy} onClick={() => save()}>
          {t('ownmeal.save')}
        </Button>
      }
    >
      <form onSubmit={save}>
        <Field label={t('ownmeal.name')} hint={replaces ? t('ownmeal.replaces') : undefined}>
          {(control) => <input {...control} value={name} maxLength={60} autoComplete="off" enterKeyHint="done" placeholder={t('ownmeal.namePlaceholder')} onChange={(event) => setName(event.target.value)} className={input} />}
        </Field>
      </form>
      <PortionList items={items} />
    </Sheet>
  )
}

/** Një vakt i ruajtur: ushqimet, emri dhe heqja me "Zhbëj". */
export function OwnMealSheet({ meal, onClose }: { meal: OwnMeal; onClose: () => void }) {
  const i18n = useI18n()
  const { t, fmt } = i18n
  const [name, setName] = useState(meal.name)
  const [undo, setUndo] = useState<(() => Promise<void>) | null>(null)
  const [busy, setBusy] = useState(false)
  const clean = name.trim()
  const taken = useLocalQuery(() => isNameTaken(store, meal.id, clean), [meal.id, clean]) ?? false
  /**
   * Një veprim (true: fleta mbyllet pas tij). Një prekje e dytë nuk e përsërit, as ndërsa fleta mbyllet: ajo do të mbyllej
   * dy herë, dhe "Zhbëj" do të humbte vaktin.
   */
  const run = (action: () => Promise<boolean>) => {
    if (busy) return
    setBusy(true)
    let closes = false
    void action()
      .then((done) => (closes = done))
      .finally(() => (closes ? onClose() : setBusy(false)))
  }
  const remove = async () => {
    const back = await removeOwnMeal(store, meal.id)
    setUndo(() => back)
    return false
  }
  const save = (event?: FormEvent) => {
    event?.preventDefault()
    if (clean && !taken) run(() => renameOwnMeal(store, meal.id, clean))
  }
  if (undo) {
    return (
      <Sheet title={meal.name} onClose={onClose}>
        <p role="status" className="m-0 type-body">
          {t('ownmeal.removed', { name: meal.name })}
        </p>
        <Button variant="secondary" size="lg" className="w-full shrink-0" disabled={busy} onClick={() => run(() => undo().then(() => true))}>
          {t('foodday.undo')}
        </Button>
      </Sheet>
    )
  }
  return (
    <Sheet
      title={meal.name}
      description={t('ownmeal.row', { count: meal.items.length, kcal: kcalText(i18n, meal.kcal), protein: fmt.number(Math.round(meal.proteinG)) })}
      onClose={onClose}
      footer={
        <Button variant="primary" size="xl" disabled={!clean || clean === meal.name || taken || busy} onClick={() => save()}>
          {t('ownmeal.done')}
        </Button>
      }
    >
      <form onSubmit={save}>
        <Field label={t('ownmeal.name')} hint={taken ? t('ownmeal.taken') : undefined}>{(control) => <input {...control} value={name} maxLength={60} autoComplete="off" enterKeyHint="done" onChange={(event) => setName(event.target.value)} className={input} />}</Field>
      </form>
      <PortionList items={meal.items} />
      <Button variant="ghost" className="w-full shrink-0" disabled={busy} onClick={() => run(remove)}>
        {t('ownmeal.remove')}
      </Button>
    </Sheet>
  )
}
