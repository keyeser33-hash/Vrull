/**
 * Radha e dy orëve ose datave ISO. `localeCompare` pyet rregullat e gjuhës për çdo çift, dhe mbi mijëra sete zë shumicën e kohës
 * së një leximi (V263d); këto tekste kanë vetëm shifra dhe shenja, ndaj radha e tyre është ajo e kodeve.
 */
export const compareText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0)
