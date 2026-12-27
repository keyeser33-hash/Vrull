// Ushqimi i një gatimi (V240): `foods` me `source = 'custom'` dhe `source_id` "dish:<id e recetës>". Skedar më vete, që
// `foods.ts` dhe etiketat ta lexojnë pa e marrë logjikën e gatimit.

export const DISH_PREFIX = 'dish:'
export const isDishFood = (sourceId: unknown): boolean => typeof sourceId === 'string' && sourceId.startsWith(DISH_PREFIX)
/** Id-ja e recetës nga `source_id`; null kur ushqimi nuk është gatim. */
export const dishRecipeId = (sourceId: unknown) => (isDishFood(sourceId) ? String(sourceId).slice(DISH_PREFIX.length).split('#')[0] : null)
