// Sa larg proteinës së ushqimit që zëvendësohet quhet ende "e njëjta" te "Ndërro" (V260d): porcionet hidhen me hapa
// (një vezë, 10 g), ndaj pak gramë ndryshim s'janë lajm.

/** Gramët e proteinës që ndryshojnë (negativ: më pak), ose 0 kur porcioni e mban proteinën. */
export function proteinChange(from: number, to: number): number {
  const delta = Math.round(to) - Math.round(from)
  return Math.abs(delta) <= Math.max(3, from * 0.1) ? 0 : delta
}
