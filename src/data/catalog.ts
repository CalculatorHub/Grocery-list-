import {
  CatalogCategory,
  CategorySectionMeta,
  UnitType,
} from '../types/grocery';

export const UNIT_OPTIONS: Record<UnitType, string[]> = {
  weight: [
    '50 gm',
    '100 gm',
    '150 gm',
    '200 gm',
    '250 gm',
    '300 gm',
    '400 gm',
    '500 gm',
    '750 gm',
    '1 kg',
    '1.5 kg',
    '2 kg',
    '3 kg',
    '5 kg',
    '10 kg',
    '25 kg',
  ],
  liquid: [
    '100 ml',
    '200 ml',
    '250 ml',
    '500 ml',
    '750 ml',
    '1 litre',
    '2 litres',
    '3 litres',
    '5 litres',
    '10 litres',
  ],
  piece: [
    '1 Piece',
    '2 Pieces',
    '3 Pieces',
    '5 Pieces',
    '6 Pieces',
    '10 Pieces',
    '12 Pieces',
    '1 Packet',
    '2 Packets',
    '5 Packets',
    '1 Box',
  ],
};

export const ALL_UNIT_OPTIONS: string[] = Array.from(
  new Set([
    ...UNIT_OPTIONS.weight,
    ...UNIT_OPTIONS.liquid,
    ...UNIT_OPTIONS.piece,
  ])
);

export function getQuantityOptions(unitType: UnitType, defaultQuantity: string): string[] {
  const lower = defaultQuantity.toLocaleLowerCase();
  let resolvedType: UnitType = unitType;
  if (lower.includes('gm') || lower.includes('kg')) {
    resolvedType = 'weight';
  } else if (lower.includes('ml') || lower.includes('litre')) {
    resolvedType = 'liquid';
  } else if (lower.includes('piece') || lower.includes('packet') || lower.includes('box')) {
    resolvedType = 'piece';
  }

  const options = UNIT_OPTIONS[resolvedType] || UNIT_OPTIONS.weight;
  return options.includes(defaultQuantity)
    ? options
    : [defaultQuantity, ...options];
}

export const CATEGORY_SECTIONS: CategorySectionMeta[] = [
  { id: 'fresh', en: 'FRESH', te: 'ఫ్రెష్ (తాజా సరుకులు)' },
  { id: 'grocery-kitchen', en: 'GROCERY & KITCHEN', te: 'కిరాణా & వంటగది' },
  { id: 'snacks-drinks', en: 'SNACKS & DRINKS', te: 'స్నాక్స్ & పానీయాలు' },
];

export const CATALOG: CatalogCategory[] = [
  // ------------------------------------
  // SECTION 1: FRESH
  // ------------------------------------
  {
    id: 'fruits-veggies',
    section: 'fresh',
    te: 'పండ్లు మరియు కూరగాయలు',
    en: 'Fruits & Veggies',
    unitType: 'weight',
    imageUrl: '/src/assets/images/cat_fruits_veggies_1796565796041.jpg',
    imageAlt: 'Fresh red apples, green capsicum, tomatoes, coriander and carrots',
    items: [
      { te: 'ఉల్లిపాయలు', en: 'Onions', defaultQty: '3 kg', estPrice: 120 },
      { te: 'బంగాళదుంపలు', en: 'Potatoes', defaultQty: '2 kg', estPrice: 80 },
      { te: 'టమాటాలు', en: 'Tomatoes', defaultQty: '2 kg', estPrice: 70 },
      { te: 'ఆపిల్ పండ్లు', en: 'Fresh Red Apples', defaultQty: '1 kg', estPrice: 180 },
      { te: 'క్యాప్సికం', en: 'Green Capsicum', defaultQty: '500 gm', estPrice: 45 },
      { te: 'క్యారెట్', en: 'Carrots', defaultQty: '500 gm', estPrice: 40 },
      { te: 'వెల్లుల్లి', en: 'Garlic', defaultQty: '250 gm', estPrice: 55 },
      { te: 'అల్లం', en: 'Ginger', defaultQty: '250 gm', estPrice: 40 },
      { te: 'పచ్చిమిర్చి', en: 'Green Chillies', defaultQty: '250 gm', estPrice: 25 },
      { te: 'కొత్తిమీర & కరివేపాకు', en: 'Coriander & Curry Leaves', defaultQty: '100 gm', estPrice: 20 },
      { te: 'నిమ్మకాయలు', en: 'Lemons', defaultQty: '250 gm', estPrice: 30 },
    ],
  },
  {
    id: 'bakery-batters',
    section: 'fresh',
    te: 'బేకరీ మరియు పిండివంటలు',
    en: 'Bakery & Batters',
    unitType: 'piece',
    imageUrl: '/src/assets/images/cat_bakery_batters_1796565795879.jpg',
    imageAlt: 'Fresh sliced bread, burger buns, sponge cake and idli dosa batter',
    items: [
      { te: 'బ్రెడ్', en: 'Bread Loaf', defaultQty: '1 Packet', estPrice: 45 },
      { te: 'ఇడ్లీ & దోస పిండి', en: 'Idli & Dosa Batter', defaultQty: '1 kg', estPrice: 75 },
      { te: 'బన్స్', en: 'Soft Burger Buns', defaultQty: '1 Packet', estPrice: 40 },
      { te: 'టీ కేక్', en: 'Sponge Tea Cake', defaultQty: '250 gm', estPrice: 85 },
      { te: 'రస్క్', en: 'Crispy Milk Rusk', defaultQty: '250 gm', estPrice: 50 },
    ],
  },
  {
    id: 'dairy',
    section: 'fresh',
    te: 'పాల ఉత్పత్తులు',
    en: 'Dairy',
    unitType: 'piece',
    imageUrl: '/src/assets/images/cat_dairy_1796565797162.jpg',
    imageAlt: 'Fresh milk, curd, paneer cubes, butter block and cheese slices',
    items: [
      { te: 'పాలు', en: 'Milk', defaultQty: '1 Packet', estPrice: 34 },
      { te: 'పెరుగు', en: 'Curd (Yogurt)', defaultQty: '500 gm', estPrice: 45 },
      { te: 'పనీర్', en: 'Paneer', defaultQty: '200 gm', estPrice: 95 },
      { te: 'బటర్ (వెన్న)', en: 'Butter', defaultQty: '100 gm', estPrice: 58 },
      { te: 'చీజ్ స్లైసెస్', en: 'Cheese Slices', defaultQty: '200 gm', estPrice: 135 },
      { te: 'మజ్జిగ', en: 'Spiced Buttermilk', defaultQty: '500 ml', estPrice: 30 },
    ],
  },
  {
    id: 'eggs-meat-fish',
    section: 'fresh',
    te: 'గుడ్లు, మాంసం మరియు చేపలు',
    en: 'Eggs, Meat & Fish',
    unitType: 'piece',
    imageUrl: '/src/assets/images/cat_eggs_meat_fish_1796565797691.jpg',
    imageAlt: 'Fresh farm eggs in carton, chicken cuts and fresh fish fillet',
    items: [
      { te: 'కోడి గుడ్లు', en: 'Eggs', defaultQty: '12 Pieces', estPrice: 84 },
      { te: 'చికెన్ కర్రీ కట్', en: 'Chicken Curry Cut', defaultQty: '1 kg', estPrice: 260 },
      { te: 'చేప ముక్కలు', en: 'Fresh Fish Fillet', defaultQty: '500 gm', estPrice: 280 },
      { te: 'మటన్', en: 'Fresh Mutton', defaultQty: '500 gm', estPrice: 420 },
    ],
  },

  // ------------------------------------
  // SECTION 2: GROCERY & KITCHEN
  // ------------------------------------
  {
    id: 'atta-rice-dal',
    section: 'grocery-kitchen',
    te: 'పిండి, బియ్యం, పప్పులు',
    en: 'Atta, Rice, Dal & More',
    unitType: 'weight',
    imageUrl: '/src/assets/images/cat_atta_rice_dal_1796565797614.jpg',
    imageAlt: 'Sona Masoori rice sack, wheat flour, yellow toor dal and green moong',
    items: [
      { te: 'సోనా మసూరి బియ్యం', en: 'Sona Masoori Rice', defaultQty: '10 kg', estPrice: 640 },
      { te: 'బాస్మతి బియ్యం', en: 'Basmati Rice', defaultQty: '1 kg', estPrice: 130 },
      { te: 'గోధుమ పిండి', en: 'Wheat Flour (Atta)', defaultQty: '5 kg', estPrice: 245 },
      { te: 'కందిపప్పు', en: 'Toor Dal', defaultQty: '2 kg', estPrice: 310 },
      { te: 'మినపప్పు', en: 'Urad Dal (Minapappu)', defaultQty: '2 kg', estPrice: 290 },
      { te: 'పెసరపప్పు', en: 'Moong Dal', defaultQty: '1 kg', estPrice: 145 },
      { te: 'శనగపప్పు', en: 'Chana Dal', defaultQty: '1 kg', estPrice: 110 },
      { te: 'ఇడ్లీ రవ్వ', en: 'Idli Rava', defaultQty: '2 kg', estPrice: 110 },
      { te: 'బొంబాయి రవ్వ', en: 'Bombay Rava (Sooji)', defaultQty: '1 kg', estPrice: 60 },
      { te: 'అటుకులు', en: 'Poha (Flattened Rice)', defaultQty: '1 kg', estPrice: 65 },
      { te: 'శనగపిండి', en: 'Besan (Gram Flour)', defaultQty: '500 gm', estPrice: 55 },
      { te: 'మైదా', en: 'Maida (All-Purpose Flour)', defaultQty: '500 gm', estPrice: 32 },
      { te: 'రాగి పిండి', en: 'Ragi Flour', defaultQty: '1 kg', estPrice: 70 },
      { te: 'సేమియా', en: 'Vermicelli (Semiya)', defaultQty: '500 gm', estPrice: 45 },
      { te: 'పల్లీలు', en: 'Groundnuts (Peanuts)', defaultQty: '1 kg', estPrice: 140 },
      { te: 'పుట్నాల పప్పు', en: 'Roasted Gram (Putnalu)', defaultQty: '500 gm', estPrice: 75 },
      { te: 'కాబూలీ శనగలు', en: 'Kabuli Chana (Chickpeas)', defaultQty: '500 gm', estPrice: 85 },
      { te: 'పెసలు', en: 'Whole Green Moong', defaultQty: '500 gm', estPrice: 75 },
      { te: 'రాజ్మా', en: 'Rajma (Kidney Beans)', defaultQty: '500 gm', estPrice: 90 },
    ],
  },
  {
    id: 'oil-ghee-masala',
    section: 'grocery-kitchen',
    te: 'నూనె, నెయ్యి మరియు మసాలాలు',
    en: 'Oil, Ghee & Masala',
    unitType: 'liquid',
    imageUrl: '/src/assets/images/cat_oil_ghee_masala_1796565797859.jpg',
    imageAlt: 'Cooking oil bottle, cow ghee jar, turmeric, chilli powder and whole spices',
    items: [
      { te: 'సన్ ఫ్లవర్ నూనె', en: 'Sunflower Cooking Oil', defaultQty: '3 litres', estPrice: 435 },
      { te: 'వేరుశనగ నూనె', en: 'Groundnut Oil', defaultQty: '2 litres', estPrice: 380 },
      { te: 'నువ్వుల నూనె', en: 'Sesame (Gingelly) Oil', defaultQty: '500 ml', estPrice: 185 },
      { te: 'ఆవు నెయ్యి', en: 'Cow Ghee', defaultQty: '500 ml', estPrice: 360 },
      { te: 'కొబ్బరి నూనె', en: 'Coconut Oil', defaultQty: '500 ml', estPrice: 140 },
      { te: 'దీపం నూనె', en: 'Pooja Lamp Oil', defaultQty: '1 litre', estPrice: 150 },
      { te: 'కల్లు ఉప్పు / టేబుల్ ఉప్పు', en: 'Salt (Crystal & Iodized)', defaultQty: '1 kg', estPrice: 28 },
      { te: 'పసుపు', en: 'Turmeric Powder', defaultQty: '250 gm', estPrice: 75 },
      { te: 'కారం పొడి', en: 'Red Chilli Powder', defaultQty: '500 gm', estPrice: 170 },
      { te: 'చింతపండు', en: 'Tamarind', defaultQty: '500 gm', estPrice: 110 },
      { te: 'ధనియాలు', en: 'Coriander Seeds', defaultQty: '250 gm', estPrice: 65 },
      { te: 'జీలకర్ర', en: 'Cumin Seeds (Jeera)', defaultQty: '200 gm', estPrice: 120 },
      { te: 'ఆవాలు', en: 'Mustard Seeds', defaultQty: '200 gm', estPrice: 35 },
      { te: 'మెంతులు', en: 'Fenugreek Seeds', defaultQty: '100 gm', estPrice: 25 },
      { te: 'ఎండు మిరపకాయలు', en: 'Dry Red Chillies', defaultQty: '250 gm', estPrice: 95 },
      { te: 'బెల్లం', en: 'Jaggery', defaultQty: '1 kg', estPrice: 80 },
      { te: 'పంచదార', en: 'Sugar', defaultQty: '2 kg', estPrice: 96 },
      { te: 'అల్లం వెల్లుల్లి పేస్ట్', en: 'Ginger Garlic Paste', defaultQty: '250 gm', estPrice: 55 },
    ],
  },
  {
    id: 'dry-fruits-cereals',
    section: 'grocery-kitchen',
    te: 'డ్రై ఫ్రూట్స్ మరియు తృణధాన్యాలు',
    en: 'Dry Fruits & Cereals',
    unitType: 'weight',
    imageUrl: '/src/assets/images/cat_dry_fruits_1796622972778.jpg',
    imageAlt: 'Almonds, cashews, raisins, rolled oats and cereals',
    items: [
      { te: 'జీడిపప్పు', en: 'Cashew Nuts (Kaju)', defaultQty: '250 gm', estPrice: 240 },
      { te: 'బాదం పప్పు', en: 'Almonds (Badam)', defaultQty: '250 gm', estPrice: 220 },
      { te: 'కిస్మిస్', en: 'Raisins', defaultQty: '100 gm', estPrice: 55 },
      { te: 'ఓట్స్', en: 'Rolled Oats', defaultQty: '1 kg', estPrice: 195 },
      { te: 'మ్యూస్లీ', en: 'Fruit & Nut Muesli', defaultQty: '500 gm', estPrice: 260 },
      { te: 'ఖర్జూరం', en: 'Dates (Khajoor)', defaultQty: '500 gm', estPrice: 180 },
      { te: 'వాల్‌నట్స్', en: 'Walnuts', defaultQty: '200 gm', estPrice: 250 },
    ],
  },
  {
    id: 'kitchen-must-haves',
    section: 'grocery-kitchen',
    te: 'వంటగది అవసరాలు',
    en: 'Kitchen Must-Haves',
    unitType: 'piece',
    imageUrl: '/src/assets/images/cat_household_products_1796622972030.jpg',
    imageAlt: 'Kitchen canisters, water bottle, dishwash and cleaning essentials',
    items: [
      { te: 'బట్టల డిటర్జెంట్', en: 'Laundry Detergent', defaultQty: '1 kg', estPrice: 145 },
      { te: 'గిన్నెల లిక్విడ్', en: 'Dishwash Liquid', defaultQty: '1 Packet', estPrice: 110 },
      { te: 'స్నానం సబ్బులు', en: 'Bath Soaps', defaultQty: '5 Pieces', estPrice: 175 },
      { te: 'టూత్ పేస్ట్', en: 'Toothpaste', defaultQty: '2 Packets', estPrice: 140 },
      { te: 'షాంపూ', en: 'Shampoo', defaultQty: '1 Packet', estPrice: 165 },
      { te: 'ఫ్లోర్ క్లీనర్', en: 'Floor Cleaner', defaultQty: '1 Packet', estPrice: 130 },
      { te: 'అగరబత్తీలు & కర్పూరం', en: 'Incense Sticks & Camphor', defaultQty: '1 Box', estPrice: 65 },
      { te: 'స్టోరేజ్ బాక్సులు', en: 'Kitchen Storage Containers', defaultQty: '3 Pieces', estPrice: 240 },
      { te: 'అల్యూమినియం ఫాయిల్', en: 'Aluminium Foil Wrap', defaultQty: '1 Box', estPrice: 85 },
      { te: 'వాటర్ బాటిల్', en: 'Steel Water Bottle', defaultQty: '1 Piece', estPrice: 320 },
    ],
  },

  // ------------------------------------
  // SECTION 3: SNACKS & DRINKS
  // ------------------------------------
  {
    id: 'beverages',
    section: 'snacks-drinks',
    te: 'వేడి మరియు చల్లని పానీయాలు',
    en: 'Hot & Cold Beverages',
    unitType: 'weight',
    imageUrl: '/src/assets/images/cat_beverages_1796622972073.jpg',
    imageAlt: 'Tea powder, coffee jar, mango juice bottle and cold beverages',
    items: [
      { te: 'టీ పొడి', en: 'Tea Powder', defaultQty: '500 gm', estPrice: 230 },
      { te: 'కాఫీ పొడి', en: 'Coffee Powder', defaultQty: '200 gm', estPrice: 185 },
      { te: 'మామిడి జ్యూస్', en: 'Mango Fruit Drink', defaultQty: '1 litre', estPrice: 75 },
      { te: 'గ్రీన్ టీ', en: 'Green Tea Bags', defaultQty: '1 Box', estPrice: 160 },
      { te: 'కొబ్బరి నీళ్లు', en: 'Tender Coconut Water', defaultQty: '200 ml', estPrice: 45 },
    ],
  },
  {
    id: 'namkeen-chips',
    section: 'snacks-drinks',
    te: 'నమ్కీన్ మరియు చిప్స్',
    en: 'Namkeen & Chips',
    unitType: 'weight',
    imageAlt: 'Indian namkeen mixture and crispy potato chips',
    items: [
      { te: 'పొటాటో చిప్స్', en: 'Salted Potato Chips', defaultQty: '100 gm', estPrice: 35 },
      { te: 'కారపు మిక్చర్', en: 'Spicy Andhra Mixture', defaultQty: '250 gm', estPrice: 75 },
      { te: 'ఆలూ భుజియా', en: 'Aloo Bhujia', defaultQty: '200 gm', estPrice: 60 },
      { te: 'జంతికలు / మురుకులు', en: 'Crispy Murukku', defaultQty: '250 gm', estPrice: 80 },
    ],
  },
  {
    id: 'biscuits-cookies',
    section: 'snacks-drinks',
    te: 'బిస్కెట్లు మరియు కుకీలు',
    en: 'Biscuits & Cookies',
    unitType: 'weight',
    imageAlt: 'Assorted biscuits and chocolate chip cookies',
    items: [
      { te: 'బిస్కెట్లు', en: 'Biscuits', defaultQty: '250 gm', estPrice: 45 },
      { te: 'మేరీ బిస్కెట్లు', en: 'Marie Gold Biscuits', defaultQty: '250 gm', estPrice: 38 },
      { te: 'చాకో చిప్ కుకీలు', en: 'Choco-Chip Cookies', defaultQty: '200 gm', estPrice: 75 },
      { te: 'ఉస్మానియా బిస్కెట్లు', en: 'Osmania Butter Biscuits', defaultQty: '250 gm', estPrice: 90 },
    ],
  },
  {
    id: 'instant-frozen-food',
    section: 'snacks-drinks',
    te: 'ఇన్‌స్టంట్ మరియు ఫ్రోజెన్ ఫుడ్',
    en: 'Instant & Frozen Food',
    unitType: 'piece',
    imageAlt: 'Instant noodles, golden frozen french fries and ready-to-cook food',
    items: [
      { te: 'ఇన్‌స్టంట్ నూడుల్స్', en: 'Instant Masala Noodles', defaultQty: '1 Packet', estPrice: 60 },
      { te: 'ఫ్రెంచ్ ఫ్రైస్', en: 'Frozen French Fries', defaultQty: '500 gm', estPrice: 135 },
      { te: 'ఫ్రోజెన్ బఠానీలు', en: 'Frozen Green Peas', defaultQty: '500 gm', estPrice: 95 },
      { te: 'ఇన్‌స్టంట్ ఉప్మా మిక్స్', en: 'Instant Upma Mix', defaultQty: '200 gm', estPrice: 55 },
    ],
  },
  {
    id: 'sweets-chocolates',
    section: 'snacks-drinks',
    te: 'స్వీట్లు మరియు చాక్లెట్లు',
    en: 'Sweets & Chocolates',
    unitType: 'weight',
    imageUrl: '/src/assets/images/cat_sweets_chocolates_1796622973128.jpg',
    imageAlt: 'Indian laddoo sweets and milk chocolate bars',
    items: [
      { te: 'చాక్లెట్ బార్', en: 'Milk Chocolate Bar', defaultQty: '100 gm', estPrice: 95 },
      { te: 'డార్క్ చాక్లెట్', en: 'Dark Chocolate', defaultQty: '100 gm', estPrice: 120 },
      { te: 'లడ్డూ', en: 'Motichoor Laddoo', defaultQty: '250 gm', estPrice: 140 },
      { te: 'కాజు కట్లీ', en: 'Kaju Katli', defaultQty: '250 gm', estPrice: 240 },
      { te: 'గులాబ్ జామూన్ మిక్స్', en: 'Gulab Jamun Mix', defaultQty: '200 gm', estPrice: 110 },
    ],
  },
  {
    id: 'ice-creams',
    section: 'snacks-drinks',
    te: 'ఐస్‌క్రీమ్స్',
    en: 'Ice Creams & More',
    unitType: 'liquid',
    imageAlt: 'Ice cream tubs and waffle cones',
    items: [
      { te: 'వెనిలా ఐస్‌క్రీమ్', en: 'Vanilla Ice Cream Tub', defaultQty: '500 ml', estPrice: 140 },
      { te: 'బటర్‌స్కాచ్ ఐస్‌క్రీమ్', en: 'Butterscotch Ice Cream Tub', defaultQty: '500 ml', estPrice: 165 },
      { te: 'మామిడి కుల్ఫీ', en: 'Mango Malai Kulfi', defaultQty: '2 Pieces', estPrice: 80 },
      { te: 'చాక్లెట్ కోన్', en: 'Chocolate Ice Cream Cone', defaultQty: '2 Pieces', estPrice: 90 },
    ],
  },
  {
    id: 'sauces-spreads',
    section: 'snacks-drinks',
    te: 'సాస్‌లు మరియు స్ప్రెడ్స్',
    en: 'Sauces & Spreads',
    unitType: 'weight',
    imageAlt: 'Tomato ketchup bottle, fruit jam and spreads',
    items: [
      { te: 'టమాటా కెచప్', en: 'Tomato Ketchup', defaultQty: '500 gm', estPrice: 115 },
      { te: 'ఫ్రూట్ జామ్', en: 'Mixed Fruit Jam', defaultQty: '500 gm', estPrice: 150 },
      { te: 'పీనట్ బటర్', en: 'Creamy Peanut Butter', defaultQty: '500 gm', estPrice: 195 },
      { te: 'మయోనైజ్', en: 'Eggless Mayonnaise', defaultQty: '250 gm', estPrice: 95 },
    ],
  },
  {
    id: 'gourmet-world-food',
    section: 'snacks-drinks',
    te: 'ప్రత్యేక ఆహార పదార్థాలు',
    en: 'Gourmet & World Food',
    unitType: 'weight',
    imageAlt: 'Extra virgin olive oil bottle, penne pasta and gourmet sauces',
    items: [
      { te: 'ఆలివ్ ఆయిల్', en: 'Extra Virgin Olive Oil', defaultQty: '500 ml', estPrice: 540 },
      { te: 'పాస్తా', en: 'Durum Wheat Penne Pasta', defaultQty: '500 gm', estPrice: 130 },
      { te: 'పాస్తా సాస్', en: 'Italian Pasta Sauce', defaultQty: '300 gm', estPrice: 165 },
      { te: 'చియా సీడ్స్', en: 'Organic Chia Seeds', defaultQty: '250 gm', estPrice: 145 },
    ],
  },
];
