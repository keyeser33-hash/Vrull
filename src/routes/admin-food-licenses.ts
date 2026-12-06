import type { PhotoLicense } from '@/catalog/server-row'
import type { MessageKey } from '@/i18n'

// Licencat e fotos së pjatës (V136), jashtë skedarit të komponentëve të redaktorit.
export const LICENSES: { id: PhotoLicense; label: MessageKey }[] = [
  { id: 'own', label: 'adminFoods.photo.license.own' },
  { id: 'CC0-1.0', label: 'adminFoods.photo.license.cc0' },
  { id: 'CC-BY-4.0', label: 'adminFoods.photo.license.ccBy' },
  { id: 'CC-BY-SA-4.0', label: 'adminFoods.photo.license.ccBySa' },
]
