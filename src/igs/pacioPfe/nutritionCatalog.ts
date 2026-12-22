/** Provides the food and beverage choices and their per-serving specifications for the intake demo. */
import type { NutritionCatalogProduct, NutrientValues } from './nutritionIntake'

type CatalogRow = [name: string, kind: NutritionCatalogProduct['kind'], serving: string, preparation: string, nutrients: NutrientValues]

const foods: CatalogRow[] = [
  ['Coffee', 'beverage', '1 beverage pouch (240 mL)', 'rehydratable', [4, 0.3, 0.5, 0.0, 0.0, 5]],
  ['Green tea', 'beverage', '1 beverage pouch (240 mL)', 'rehydratable', [2, 0.0, 0.5, 0.0, 0.0, 2]],
  ['Mango-peach smoothie', 'beverage', '1 beverage pouch (240 mL)', 'rehydratable', [120, 1.5, 28.0, 0.5, 2.0, 15]],
  ['Chocolate breakfast drink', 'beverage', '1 beverage pouch (240 mL)', 'rehydratable', [130, 5.0, 22.0, 2.5, 1.5, 160]],
  ['Vanilla breakfast drink', 'beverage', '1 beverage pouch (240 mL)', 'rehydratable', [130, 5.0, 22.0, 2.5, 1.0, 150]],
  ['Strawberry breakfast drink', 'beverage', '1 beverage pouch (240 mL)', 'rehydratable', [130, 5.0, 23.0, 2.0, 1.0, 145]],
  ['Lemonade', 'beverage', '1 beverage pouch (240 mL)', 'rehydratable', [103, 0.0, 26.0, 0.0, 0.0, 20]],
  ['Apple cider', 'beverage', '1 beverage pouch (240 mL)', 'rehydratable', [90, 0.0, 22.5, 0.0, 0.0, 15]],
  ['Pineapple drink', 'beverage', '1 beverage pouch (240 mL)', 'rehydratable', [90, 0.0, 22.5, 0.0, 0.0, 10]],
  ['Cocoa', 'beverage', '1 beverage pouch (240 mL)', 'rehydratable', [151, 3.5, 27.0, 3.5, 2.0, 170]],
  ['Tortillas', 'food', '1 tortilla (49 g)', 'ready-to-eat', [150, 4.0, 26.0, 3.5, 1.5, 320]],
  ['Wheat flat bread', 'food', '1 flatbread (60 g)', 'ready-to-eat', [172, 6.0, 30.0, 3.0, 3.5, 290]],
  ['Vegetable quiche', 'food', '1 pouch (170 g)', 'rehydratable', [386, 15.0, 26.0, 25.0, 2.5, 580]],
  ['Breakfast sausage', 'food', '1 pouch (60 g)', 'rehydratable', [198, 12.0, 1.5, 16.0, 0.0, 460]],
  ['Couscous with nuts', 'food', '1 pouch (150 g)', 'rehydratable', [280, 9.0, 40.0, 9.5, 4.0, 310]],
  ['Mango salad', 'food', '1 pouch (115 g)', 'thermostabilized', [78, 1.0, 19.0, 0.5, 2.5, 5]],
  ['Granola with blueberries', 'food', '1 pouch (65 g)', 'rehydratable', [270, 6.5, 43.0, 8.0, 4.5, 110]],
  ['Barbecued beef brisket', 'food', '1 pouch (170 g)', 'irradiated', [500, 38.0, 16.0, 31.0, 0.5, 720]],
  ['Broccoli au gratin', 'food', '1 pouch (140 g)', 'rehydratable', [190, 9.0, 14.0, 11.0, 3.0, 440]],
  ['Spicy green beans', 'food', '1 pouch (125 g)', 'rehydratable', [75, 2.5, 11.0, 2.5, 3.5, 280]],
  ['Macaroni & cheese', 'food', '1 pouch (170 g)', 'rehydratable', [328, 13.0, 38.0, 14.0, 2.0, 620]],
  ['Tropical fruit salad', 'food', '1 pouch (115 g)', 'thermostabilized', [60, 0.5, 15.0, 0.0, 1.5, 10]],
  ['Butternut squash', 'food', '1 pouch (130 g)', 'rehydratable', [72, 1.5, 16.5, 0.5, 3.0, 180]],
  ['Cauliflower au gratin', 'food', '1 pouch (135 g)', 'rehydratable', [165, 7.0, 12.0, 10.0, 2.5, 390]],
  ['Almonds', 'food', '1 packet (28 g)', 'ready-to-eat', [164, 6.0, 6.0, 14.0, 3.5, 95]],
  ['Cashews', 'food', '1 packet (28 g)', 'ready-to-eat', [157, 5.0, 9.0, 12.5, 1.0, 90]],
  ['Maple syrup', 'food', '1 packet (20 g)', 'ready-to-eat', [52, 0.0, 13.5, 0.0, 0.0, 2]],
  ['Chocolate spread', 'food', '1 packet (15 g)', 'ready-to-eat', [80, 1.0, 9.0, 4.5, 0.5, 10]],
  ['Peanut butter', 'food', '1 packet (15 g)', 'ready-to-eat', [88, 3.5, 3.0, 7.5, 1.0, 65]],
  ['Almond butter', 'food', '1 packet (15 g)', 'ready-to-eat', [92, 3.0, 3.0, 8.5, 1.5, 35]],
  ['Hot sauce', 'food', '1 packet (5 mL)', 'ready-to-eat', [1, 0.0, 0.2, 0.0, 0.0, 120]],
  ['Spicy mustard', 'food', '1 packet (5 g)', 'ready-to-eat', [5, 0.3, 0.4, 0.3, 0.2, 65]],
  ['Strawberry jam', 'food', '1 packet (14 g)', 'ready-to-eat', [37, 0.1, 9.5, 0.0, 0.2, 5]],
  ['Honey', 'food', '1 packet (14 g)', 'ready-to-eat', [43, 0.0, 11.5, 0.0, 0.0, 1]],
  ['Cinnamon', 'food', '1 packet (2 g)', 'ready-to-eat', [5, 0.1, 1.6, 0.0, 1.1, 1]],
  ['Cookies', 'food', '1 packet (30 g)', 'ready-to-eat', [148, 2.0, 20.0, 7.0, 0.5, 115]],
  ['Chocolate', 'food', '1 bar (40 g)', 'ready-to-eat', [214, 2.5, 24.0, 12.5, 1.5, 30]],
  ['Cake', 'food', '1 pouch (70 g)', 'thermostabilized', [257, 3.5, 38.0, 10.5, 1.0, 240]],
  ['Candy-coated almonds', 'food', '1 packet (38 g)', 'ready-to-eat', [190, 4.0, 22.0, 10.0, 2.0, 20]],
  ['Cobbler', 'food', '1 pouch (130 g)', 'thermostabilized', [299, 3.0, 52.0, 9.0, 2.5, 210]],
  ['Pudding', 'food', '1 pouch (110 g)', 'thermostabilized', [126, 2.5, 23.0, 3.0, 0.5, 165]],
]

export const nutritionCatalog: NutritionCatalogProduct[] = foods.map(([name, kind, serving, preparation, nutrients]) => ({
  name, kind, serving, preparation, nutrients,
}))
