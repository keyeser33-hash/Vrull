// Pëlqimi për çdo llogari (V125): leja e Health Connect i përket app-it në telefon, jo llogarisë. Telefoni ruan id-në e
// përdoruesit që shtypi "Lidhe"; leximi dhe shkrimi ndodhin vetëm kur ajo përputhet me përdoruesin e tanishëm. Një llogari
// tjetër në të njëjtin telefon e sheh "Lidhe" edhe kur lejet e sistemit janë dhënë. `clearAccountPhoneKeys` e heq çelësin.

export const HEALTH_CONSENT_KEY = 'vrull.health.user'

/** Id-ja e përdoruesit që e lidhi Health Connect në këtë telefon; null kur askush. */
export function healthConsentUser(storage: Pick<Storage, 'getItem'> = window.localStorage): string | null {
  try {
    return storage.getItem(HEALTH_CONSENT_KEY) || null
  } catch {
    return null
  }
}

/** True kur përdoruesi i tanishëm e ka lidhur Health Connect në këtë telefon. */
export function hasHealthConsent(userId: string | null | undefined): boolean {
  return Boolean(userId) && healthConsentUser() === userId
}

export function grantHealthConsent(userId: string): void {
  try {
    window.localStorage.setItem(HEALTH_CONSENT_KEY, userId)
  } catch {
    // Pa localStorage pëlqimi nuk ruhet: faqja thjesht tregon "Lidhe" herën tjetër.
  }
}
