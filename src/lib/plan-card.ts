import { safeStorage } from './safe-storage'

// Karta "Plani yt është ende ai i Jimit" te Ushqimi (V94): shfaqet pas përgjigjes te "Si ha ti", derisa përdoruesi
// ta ndryshojë Planin tim ose të shtypë "Jo tani". Mbahet vetëm në telefon, si tema.

const STORAGE_KEY = 'th-plan-card'

export const planCard = {
  dismissed: () => safeStorage.getItem(STORAGE_KEY) === '1',
  dismiss: () => safeStorage.setItem(STORAGE_KEY, '1'),
}
