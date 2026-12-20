export interface NutritionCategoryCard {
  id: string
  title: string
  examples: string
  tip: string
}

export interface MealIdea {
  meal: 'Breakfast' | 'Lunch' | 'Evening snacks' | 'Dinner'
  ideas: string[]
  note: string
}

export const NUTRITION_CARDS: NutritionCategoryCard[] = [
  {
    id: 'vegetables',
    title: 'Seasonal vegetables',
    examples: 'Palak, methi, lauki, gajar, beans, bhindi, cabbage, cauliflower',
    tip: 'Lightly steamed, sautéed, or cooked in minimal oil with mild spices.',
  },
  {
    id: 'fruits',
    title: 'Seasonal fruits',
    examples: 'Guava (amrood), apple, papaya, orange, pomegranate, amla',
    tip: 'Whole fresh fruits are preferable to sweetened packaged juices.',
  },
  {
    id: 'whole-grains',
    title: 'Whole grains & millets',
    examples: 'Whole-wheat roti, jowar, bajra, ragi, oats, brown or hand-pounded rice',
    tip: 'Whole grains provide fibre that supports heart and digestive health.',
  },
  {
    id: 'pulses',
    title: 'Pulses & legumes',
    examples: 'Moong dal, masoor dal, toor dal, chana, rajma, sprouts',
    tip: 'Plant proteins and fibre pair well with vegetables and whole-grain rotis.',
  },
  {
    id: 'nuts-seeds',
    title: 'Unsalted nuts & seeds',
    examples: 'Small portions of unsalted almonds, walnuts, flaxseeds, roasted chana',
    tip: 'Choose plain, unsalted varieties if they fit your dietary restrictions.',
  },
  {
    id: 'lower-salt',
    title: 'Lower-salt food choices',
    examples: 'Fresh lemon, jeera, dhania, ginger, garlic, and herbs instead of extra salt',
    tip: 'Limit pickles (achaar), papad, namkeen, and table salt added at meals.',
  },
  {
    id: 'less-processed',
    title: 'Alternatives to heavily processed foods',
    examples: 'Home-cooked poha, upma, or roasted makhana instead of instant noodles or chips',
    tip: 'Packaged snacks and bakery items often carry hidden sodium and unhealthy fats.',
  },
  {
    id: 'healthy-fats',
    title: 'Limiting saturated & trans fats',
    examples: 'Modest amounts of mustard, groundnut, or rice-bran oil; avoid vanaspati/reheated oils',
    tip: 'Limit deep-fried snacks, heavy butter/ghee toppings, and repeated-use frying oil.',
  },
]

export const INDIAN_MEAL_IDEAS: MealIdea[] = [
  {
    meal: 'Breakfast',
    ideas: [
      'Vegetable oats or broken-wheat (dalia) upma with peas and carrots',
      'Moong dal chilla with mint-coriander chutney (low salt)',
      'Vegetable poha with lightly roasted peanuts and lemon',
    ],
    note: 'Warm, light breakfasts are gentle on winter mornings.',
  },
  {
    meal: 'Lunch',
    ideas: [
      '2 whole-wheat or bajra/jowar rotis, moong or masoor dal, palak/lauki sabzi, and cucumber-carrot salad',
      'Small portion of brown or parboiled rice with rajma/chana and stir-fried seasonal greens',
    ],
    note: 'Use herbs and spices for flavour instead of extra salt or pickles.',
  },
  {
    meal: 'Evening snacks',
    ideas: [
      'Roasted makhana or unsalted roasted chana with warm unsweetened herbal tea or masala chai',
      'Steamed corn or boiled sprouted moong chaat with lemon and chopped tomato',
    ],
    note: 'Avoid deep-fried samosas, pakoras, and salty namkeen.',
  },
  {
    meal: 'Dinner',
    ideas: [
      'Warm moong dal khichdi with bottle gourd (lauki), carrots, and a spoon of plain curd',
      '1–2 phulkas with mixed vegetable soup or lightly spiced tinda/tori sabzi',
    ],
    note: 'Lighter, earlier dinners can feel more comfortable in cold weather.',
  },
]
