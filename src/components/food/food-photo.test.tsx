import { render, screen, waitFor } from '@testing-library/react'
import { AmountSheet } from '@/components/food/amount-sheet'
import { FoodTile } from '@/components/food/food-tile'
import { db } from '@/data/app-data'
import type { BasketItem } from '@/data/basket'
import { language } from '@/i18n/language'

const item = { foodId: 'f1', name: 'Byrek', source: 'catalog', sourceId: 'vrull-byrek', grams: 120, servings: null, servingG: 120, servingLabel: null, per100: { kcal: 250, proteinG: 8, carbsG: 30, fatG: 10 } } as unknown as BasketItem
const photo = { path: 'vrull-byrek/1.jpg', source: 'Wikimedia Commons', author: 'Ana', url: 'https://example.org/foto', license: 'CC-BY-4.0' }

beforeEach(async () => {
  Object.assign(URL, { createObjectURL: () => 'blob:foto', revokeObjectURL: () => undefined })
  await db._catalog_photos.clear()
  await db._catalog_photos.put({ path: photo.path, foodId: 'vrull-byrek', blob: new Blob(['x']) })
})
afterEach(() => language.set('sq'))

describe('fotoja e pjatës', () => {
  it('fleta e sasisë tregon foton me kreditimin, autorin dhe lidhjen (shqip)', async () => {
    render(<AmountSheet item={item} mode="add" left={null} photo={photo} onClose={() => undefined} onSubmit={() => undefined} />)
    expect(await screen.findByRole('img', { name: 'Foto e Byrek' })).toBeTruthy()
    expect(screen.getByText('Foto: Wikimedia Commons · CC BY 4.0')).toBeTruthy()
    expect(screen.getByText('Autori: Ana')).toBeTruthy()
    expect(screen.getByRole('link', { name: /Hap burimin e fotos/ }).getAttribute('href')).toBe('https://example.org/foto')
  })

  it('anglisht, licenca own shkruhet Vrull', async () => {
    language.set('en')
    render(<AmountSheet item={item} mode="add" left={null} photo={{ ...photo, source: 'Vrull', license: 'own', author: null, url: null }} onClose={() => undefined} onSubmit={() => undefined} />)
    expect(await screen.findByText('Photo: Vrull · Vrull')).toBeTruthy()
    expect(screen.getByRole('img', { name: 'Photo of Byrek' })).toBeTruthy()
  })

  it('pllaka e kërkimit tregon foton në vend të ikonës; pa foto ikona e Adminit', async () => {
    const { container, rerender } = render(<FoodTile size="lg" names={['Byrek']} photo={photo.path} />)
    await waitFor(() => expect(container.querySelector('img')).not.toBeNull())
    rerender(<FoodTile size="lg" names={['Byrek']} icon="byrek" />)
    await waitFor(() => expect(container.querySelector('img')).toBeNull())
    expect(container.querySelector('svg')).not.toBeNull()
  })
})
