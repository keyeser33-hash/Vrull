import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { DateRow } from '@/components/forms/date-row'
import { ProgressTabs } from '@/components/layout/progress-tabs'
import { i18nFor } from '@/i18n'
import { METRICS } from '@/progress/metrics'
import { changeText } from './progress-text'
import { SwitchSheet } from './program-switch'
import { goalCells } from './week-format'

// Kontrolli i dytë i Valës 25 (F5): tekstet dhe pamja me shkronja të mëdha. Gjerësitë maten live; këtu rri shkaku.
const sq = i18nFor('sq')
const en = i18nFor('en')
const NB = '\u00A0'

describe('numri dhe njësia rrinë bashkë (13, 20)', () => {
  it('"edhe 3 ditë" dhe "3 more days"', () => {
    for (const key of ['progress.now.stillFood', 'progress.now.stillWater'] as const) {
      expect(sq.t(key, { count: 3 })).toContain(`3${NB}ditë`)
      expect(en.t(key, { count: 3 })).toContain(`3${NB}more${NB}days`)
      expect(en.t(key, { count: 1 })).toContain(`1${NB}more${NB}day`)
    }
  })

  it('"60 × 10" te Miqtë', () => {
    for (const { t } of [sq, en]) {
      for (const key of ['friends.recent.record', 'friends.recent.mineRecord'] as const)
        expect(t(key, { name: 'Dea', what: 'Bench Press', weight: '60', reps: 10 })).toContain(`60${NB}×${NB}10`)
    }
  })

  it('intervali i hapave nuk ndahet te viza, as nga fjala "hapa"', () => {
    for (const key of ['food.targets.activity.lightText', 'food.targets.activity.standingText'] as const) {
      expect(sq.t(key, { from: 8000, to: 12000 })).toContain(`8${NB}000\u2060–\u206012${NB}000${NB}hapa`)
      expect(en.t(key, { from: 8000, to: 12000 })).toContain(`8,000\u2060–\u206012,000${NB}steps`)
    }
  })

  it('data te "nga {date}" te perimetrat', () => {
    const waist = METRICS.find((metric) => metric.key === 'waist_cm')!
    const change = { delta: 0.5, from: { date: '2026-11-23', value: 84 } }
    expect(changeText(sq, waist, change)).toContain(`23${NB}nëntor`)
    expect(changeText(en, waist, change)).toContain(`23${NB}November`)
    expect(changeText(en, waist, { ...change, delta: 0 })).toContain(`23${NB}November`)
  })

  it('"Java 1" te fleta "Ndërro programin?"', () => {
    const none = () => {}
    render(<SwitchSheet step="ndrysho" activeName="Shortcut to Size" week="Vëllimi · Java 1" currentDays={[1]} days={[1]} programDays={1} resume={null} open={null} busy={false} onDays={none} onEditDays={none} onConfirm={none} onClose={none} />)
    expect(screen.getByRole('dialog').textContent).toContain(`ndalon te Vëllimi · Java${NB}1.`)
  })
})

describe('tekstet (6, 15, 21)', () => {
  it('titujt e gjatë anglisht kanë vizë të butë', () => {
    expect(en.t('bodyModel.shape.title')).toBe('By measure\u00ADments')
    expect(en.t('measure.title')).toBe('Add measure\u00ADment')
  })

  it('fleta e fshirjes e citon butonin me emrin e plotë', () => {
    expect(sq.t('history.delete.reopens')).toContain(`"${sq.t('programme.restore')}"`)
  })

  it('pa vit lindjeje anglishtja thotë se është mosha', () => {
    expect(en.t('entry.targets.noYear', { age: 30 })).toBe('Without your year of birth, we use an age of 30.')
  })
})

describe('java pa ditë stërvitjeje (22)', () => {
  const goals = (done: number) => ({ training: { done, target: 0, met: null, days: [] }, food: null, water: null })

  it('pa numrin zero para "pa stërvitje"', () => {
    for (const i18n of [sq, en]) {
      const [training] = goalCells(i18n, goals(0))
      expect(training).toMatchObject({ value: '', short: '–', unit: i18n.t('week.goal.noTraining') })
    }
    expect(goalCells(sq, goals(1))[0].value).toBe('1')
  })
})

describe('pamja me shkronja të mëdha (7, data)', () => {
  it('tab-et e Progresit marrin gjerësinë e emrit', () => {
    const router = createMemoryRouter([{ path: '/', element: <ProgressTabs active="summary" /> }])
    render(<RouterProvider router={router} />)
    expect(screen.getByRole('tablist')).toHaveClass('grid-cols-[repeat(4,minmax(max-content,1fr))]')
  })

  it('data e rreshtit nuk pritet', () => {
    render(<DateRow label="Data" shown="Sot, e premte, 25 dhjetor" date="2026-12-25" onDate={() => {}} />)
    const shown = screen.getByText('Sot, e premte, 25 dhjetor')
    expect(shown).not.toHaveClass('truncate')
    expect(shown.parentElement).toHaveClass('min-h-14')
  })
})
