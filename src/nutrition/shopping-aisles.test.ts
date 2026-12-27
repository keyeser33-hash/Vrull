import { describe, expect, it } from 'vitest'
import common from '@/catalog/data/foods-common.json'
import rest from '@/catalog/data/foods-rest.json'
import { type ShopAisle, type ShopItem, shoppingList } from './shopping'

// Rafti i ushqimeve të Listës (V252e) mbi grupet e vërteta të skedarëve të app-it.
const groups = new Set([...common.groups, ...rest.groups])

const TABLE: [group: string, nameEn: string, aisle: ShopAisle][] = [
  ['Fruits and Fruit Juices', 'Melons, cantaloupe, raw', 'produce'],
  ['Fruits and Fruit Juices', 'Pineapple, raw, all varieties', 'produce'],
  ['Fruits and Fruit Juices', 'Orange juice, raw', 'other'],
  ['Fruit', 'Blackcurrants, stewed without sugar', 'produce'],
  ['Fruit or fruit product', 'Peach', 'produce'],
  ['fruits, vegetables, legumes and nuts', 'Cherry tomato, raw', 'produce'],
  ['fruits, vegetables, legumes and nuts', 'Lentil, boiled', 'produce'],
  ['fruits, vegetables, legumes and nuts', 'Walnut, dried, husked', 'pantry'],
  ['fruits, vegetables, legumes and nuts', 'Butternut squash, raw', 'produce'],
  ['White potatoes, baked or boiled', 'Potato, baked', 'produce'],
  ['Vegetables and Vegetable Products', 'Broccoli, raw', 'produce'],
  ['Vegetables on a sandwich', 'Avocado, for use on a sandwich', 'produce'],
  ['meat, egg and fish', 'Beef, rib steak, raw', 'meat'],
  ['meat, egg and fish', 'Egg, hard-boiled', 'dairy'],
  ['Oatmeal', 'Oatmeal, regular or quick, made with water', 'pantry'],
  ['Popcorn', 'Popcorn, NFS', 'pantry'],
  ['Potato chips', 'Potato chips, plain', 'pantry'],
  ['Tortilla, corn, other chips', 'Tortilla chips', 'pantry'],
  ['Egg rolls, dumplings, sushi', 'Sushi, NFS', 'other'],
  ['Fried rice and lo/chow mein', 'Lo mein, with beef', 'other'],
  ['Stir-fry and soy-based sauce mixtures', 'Beef with soy-based sauce', 'other'],
  ['Finfish and Shellfish Products', 'Fish, carp, raw', 'meat'],
  ['Poultry Products', 'Chicken, breast, raw', 'meat'],
  ['Dairy and Egg Products', 'Egg, whole, raw, fresh', 'dairy'],
  ['Baked Products', 'Bread, whole-wheat', 'bakery'],
  ['Cereal Grains and Pasta', 'Rice flour, white', 'pantry'],
  ['Legumes and Legume Products', 'Peanut butter, creamy', 'pantry'],
  ['Nut and Seed Products', 'Nuts, walnuts', 'pantry'],
  ['Beverages', 'Beverages, carbonated, tonic water', 'other'],
]

const item = (group: string, nameEn: string): ShopItem => ({ food: 'food:x', name: nameEn, sourceId: 'x', grams: 100, unit: 'gram', unitGrams: 1, listed: { group, nameEn } })

describe('rafti sipas grupit të Listës', () => {
  it.each(TABLE)('%s · %s → %s', (group, nameEn, aisle) => {
    expect(groups.has(group)).toBe(true)
    expect(shoppingList({ day: [item(group, nameEn)] }, ['day'])[0].aisle).toBe(aisle)
  })

  it('patatja e pjekur e thotë peshën e gatuar', () => {
    expect(shoppingList({ day: [item('White potatoes, baked or boiled', 'Potato, baked')] }, ['day'])[0].cooked).toBe(true)
  })
})
