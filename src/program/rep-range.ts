/**
 * Intervali i përsëritjeve si tekst, i njëjti në gjithë app-in: "9–11", "8+", "20–30+"; kur dy kufijtë
 * janë një numër, vetëm ai ("10", jo "10–10"). `number` është formatuesi i gjuhës (`fmt.number`).
 */
export function repRangeText(range: { min: number; max: number | null; beyond?: boolean }, number: (value: number) => string, dash = '–'): string {
  const { min, max, beyond } = range
  if (max === null) return `${number(min)}+`
  return `${min === max ? '' : `${number(min)}${dash}`}${number(max)}${beyond ? '+' : ''}`
}
