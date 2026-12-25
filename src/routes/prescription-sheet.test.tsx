import { render, screen } from '@testing-library/react'
import { installDoubleTapGuard } from '@/lib/double-tap'
import { tap } from '@/test/tap'
import { PrescriptionSheet } from './prescription-sheet'
import { onTestFinished } from 'vitest'

// Pas fshirjes rreshtat ngjiten dhe "Hiq javën 1" i radhës del nën gisht: prekja e dytë s'duhet ta fshijë.
it('dy prekje të shpejta te "Hiq javën 1" fshijnë vetëm një javë', async () => {
  onTestFinished(installDoubleTapGuard())
  const week = { min: 8, max: 12, beyondFailure: false }
  render(<PrescriptionSheet levelText="blloku Forca" initial={{ type: 'rep_ladder', ladder: [week, week, week] }} onApply={() => {}} onClose={() => {}} />)
  const first = () => screen.getByRole('button', { name: 'Hiq javën 1' })
  await tap(first(), 1000)
  await tap(first(), 1120)
  expect(screen.getAllByRole('button', { name: /^Hiq javën / })).toHaveLength(2)
})
