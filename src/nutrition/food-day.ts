// Dita e ushqimit (V46, GLOSSARY): ushqimi, uji dhe suplementet e një dite nuk ndërrohen në mesnatë,
// por 3 orë para zgjimit (05:20 me zgjim në 08:20), që vakti para gjumit pas mesnate t'i përkasë
// ditës që po mbaron. Me zgjim para orës 03:00 ndërrimi mbetet në mesnatë.

export const FOOD_DAY_LEAD_MINUTES = 180

const pad = (value: number) => String(value).padStart(2, '0')
const isoDate = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

/** Data e ditës së ushqimit për një çast, sipas orës së zgjimit ("HH:MM"). */
export function foodDate(now: Date, wakeTime: string): string {
  const [hours, minutes] = wakeTime.split(':').map(Number)
  const start = Math.max(0, hours * 60 + minutes - FOOD_DAY_LEAD_MINUTES)
  if (now.getHours() * 60 + now.getMinutes() >= start) return isoDate(now)
  const previous = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
  return isoDate(previous)
}

/** Ora kur nis dita e re e ushqimit ("HH:MM"): 3 orë para zgjimit, jo para mesnatës (V108). */
export function foodDayChange(wakeTime: string): string {
  const [hours, minutes] = wakeTime.split(':').map(Number)
  const start = Math.max(0, hours * 60 + minutes - FOOD_DAY_LEAD_MINUTES)
  return `${pad(Math.floor(start / 60))}:${pad(start % 60)}`
}

/**
 * Minutat e një çasti nga mesnata e datës së dhënë (pas mesnate kalojnë 1440). Sipas orës së murit, si oraret: ditën
 * kur ndërron ora, 12:00 mbetet 720 (V207).
 */
export function minutesInFoodDay(now: Date, date: string): number {
  const [year, month, day] = date.split('-').map(Number)
  const days = (Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(year, month - 1, day)) / 86_400_000
  return days * 1440 + now.getHours() * 60 + now.getMinutes()
}

/**
 * Dita të cilës i përket një seancë: kur nisi pas mesnate, sa dita e ushqimit ishte ende e mëparshmja (V46), ajo ditë.
 * Një seancë e shkruar për një datë tjetër nga ajo e nisjes (kutia e AI-së) mban datën e vet.
 */
export function sessionFoodDate(session: Readonly<Record<string, unknown>>, wakeTime: string): string {
  const date = String(session.date).slice(0, 10)
  if (!session.started_at) return date
  const started = new Date(String(session.started_at))
  return isoDate(started) === date ? foodDate(started, wakeTime) : date
}
