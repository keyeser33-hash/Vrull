import { useId, useState } from 'react'
import { Sheet } from '@/components/layout/sheet'
import { Button } from '@/components/ui/button'
import { inputClass } from '@/components/ui/field-styles'
import { store } from '@/data/app-data'
import { createCustomFood, type CustomFoodInput, type Food, ownFoodNamed, updateCustomFood } from '@/data/foods'
import type { MessageKey } from '@/i18n'
import { useI18n } from '@/i18n/use-i18n'
import { parseGrams } from '@/routes/nutrition-format'

// Ushqimi i ri (SPEC §9, TH-15): emri, kcal dhe makrot për 100 g, porcioni opsional. Fleta hapet nga "Ushqim i ri" te
// kërkimi dhe nga barkodi që nuk gjendet; pas ruajtjes ushqimi hapet te fleta e sasisë. Me `food` e ndryshon atë
// (V204); një emër që ekziston pyet para se të krijohet i dyti. Tekstet 'food.*'.

const FIELDS = [
  { key: 'kcal', label: 'food.field.kcal' },
  { key: 'proteinG', label: 'food.field.protein' },
  { key: 'carbsG', label: 'food.field.carbs' },
  { key: 'fatG', label: 'food.field.fat' },
] as const satisfies readonly { key: string; label: MessageKey }[]

type CustomProblem = 'food.error.name' | 'food.error.numbers' | 'food.error.range' | 'food.error.serving'

export function CustomFoodSheet({ initialName, food, onClose, onCreated }: { initialName: string; /** Ushqimi që ndryshohet. */ food?: Food; onClose: () => void; onCreated: (id: string) => void }) {
  const { t, fmt, lang } = useI18n()
  // Pa ndarës mijëshesh, që "Ruaj" ta lexojë përsëri si të njëjtin numër.
  const shown = (value: number) => String(value).replace('.', lang === 'sq' ? ',' : '.')
  const [name, setName] = useState(food?.name ?? initialName)
  const [values, setValues] = useState<Record<(typeof FIELDS)[number]['key'], string>>(
    food ? { kcal: shown(food.kcal), proteinG: shown(food.proteinG), carbsG: shown(food.carbsG), fatG: shown(food.fatG) } : { kcal: '', proteinG: '', carbsG: '', fatG: '' },
  )
  const [fibre, setFibre] = useState(food && food.fiberG !== null ? shown(food.fiberG) : '')
  const [serving, setServing] = useState(food?.servingG ? shown(food.servingG) : '')
  const [problem, setProblem] = useState<CustomProblem | null>(null)
  // Ushqimi me të njëjtin emër, kur pyetet para krijimit të të dytit.
  const [twin, setTwin] = useState<Food | null>(null)
  const nameId = useId()
  const fibreId = useId()
  const servingId = useId()
  const parse = (text: string) => (text.trim() === '' ? Number.NaN : Number(text.trim().replace(',', '.')))

  function read(): CustomFoodInput | null {
    const fail = (value: CustomProblem) => {
      setProblem(value)
      return null
    }
    if (!name.trim()) return fail('food.error.name')
    const numbers = Object.fromEntries(FIELDS.map((field) => [field.key, parse(values[field.key])])) as Record<(typeof FIELDS)[number]['key'], number>
    if (Object.values(numbers).some((value) => !Number.isFinite(value) || value < 0)) return fail('food.error.numbers')
    if (numbers.kcal > 900 || numbers.proteinG + numbers.carbsG + numbers.fatG > 100) return fail('food.error.range')
    const fiberG = fibre.trim() === '' ? null : parse(fibre)
    if (fiberG !== null && !Number.isFinite(fiberG)) return fail('food.error.numbers')
    if (fiberG !== null && (fiberG < 0 || fiberG > 100)) return fail('food.error.range')
    const servingG = serving.trim() === '' ? null : parseGrams(serving)
    if (serving.trim() !== '' && servingG === null) return fail('food.error.serving')
    return { name, ...numbers, fiberG, servingG }
  }

  async function save(second = false) {
    const input = read()
    if (!input) return
    if (food) {
      await updateCustomFood(store, food.id, input)
      return onCreated(food.id)
    }
    const existing = second ? null : await ownFoodNamed(store, input.name)
    if (existing) return setTwin(existing)
    onCreated(await createCustomFood(store, input))
  }

  async function updateTwin(existing: Food) {
    const input = read()
    if (!input) return
    // Porcioni dhe fibra bosh nuk i heqin ato që kishte.
    await updateCustomFood(store, existing.id, { ...input, fiberG: input.fiberG ?? existing.fiberG, servingG: input.servingG ?? existing.servingG })
    onCreated(existing.id)
  }

  return (
    <Sheet
      title={t(food ? 'food.edit.title' : 'food.new')}
      onClose={onClose}
      footer={
        twin ? (
          <div className="flex flex-col gap-2">
            <p role="alert" className="type-caption tabular-nums">
              {t('food.duplicate.text', { food: twin.name, kcal: fmt.number(Math.round(twin.kcal)), protein: fmt.number(twin.proteinG, { maxDigits: 1 }) })}
            </p>
            <Button variant="primary" size="xl" onClick={() => void updateTwin(twin)}>
              {t('food.duplicate.update')}
            </Button>
            <Button variant="outline" onClick={() => void save(true)}>
              {t('food.duplicate.create')}
            </Button>
          </div>
        ) : (
          <Button variant="primary" size="xl" onClick={() => void save()}>
            {t(food ? 'food.edit.save' : 'food.saveFood')}
          </Button>
        )
      }
    >
      <label htmlFor={nameId} className="text-sm leading-5 font-medium">
        {t('food.name')}
      </label>
      <input id={nameId} value={name} maxLength={120} autoComplete="off" onChange={(event) => (setName(event.currentTarget.value), setProblem(null), setTwin(null))} className={inputClass} />
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-sm leading-5 font-semibold">{t('food.per100')}</legend>
        <div className="grid grid-cols-2 gap-2">
          {FIELDS.map((field) => (
            <NumberInput key={field.key} label={t(field.label)} value={values[field.key]} onChange={(value) => (setValues((current) => ({ ...current, [field.key]: value })), setProblem(null))} />
          ))}
        </div>
      </fieldset>
      <label htmlFor={fibreId} className="text-sm leading-5 font-medium">
        {t('fibre.field')}
      </label>
      <input id={fibreId} inputMode="decimal" autoComplete="off" placeholder={t('fibre.fieldEmpty')} value={fibre} onChange={(event) => (setFibre(event.currentTarget.value), setProblem(null))} className={inputClass} />
      <label htmlFor={servingId} className="text-sm leading-5 font-medium">
        {t('food.servingField')}
      </label>
      <input id={servingId} inputMode="decimal" autoComplete="off" placeholder={t('food.noServing')} value={serving} onChange={(event) => setServing(event.currentTarget.value)} className={inputClass} />
      {problem ? (
        <p role="alert" className="type-caption text-danger">
          {t(problem)}
        </p>
      ) : null}
    </Sheet>
  )
}

function NumberInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm leading-5 font-medium">
        {label}
      </label>
      <input id={id} inputMode="decimal" autoComplete="off" value={value} onChange={(event) => onChange(event.currentTarget.value)} className={inputClass} />
    </div>
  )
}
