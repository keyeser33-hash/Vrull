import { sameWord, words } from './words'

// Fjalët e përditshme (V177, V206, V248): një burim i vetëm për Kutinë (`nutrition/free-text.ts`) dhe kërkimin te
// "Shto" (`search.ts`), që "koka kola" ose "tranguj" të gjejnë të njëjtin ushqim në të dy vendet. Logjikë pa UI.

export const WHEY_ID = 'usda-fdc-173180'
const WHEY = ['whey', 'whey protein', 'whey proteine', 'proteine whey', 'pluhur whey', 'pluhur proteine', 'proteine pluhur', 'pluhur proteinash', 'protein powder']

/**
 * Si i thonë njerëzit ushqimet e përditshme kur Lista i ka me një emër tjetër ose me disa: fjalët → ID e Listës.
 * null: fjala është tepër e përgjithshme ("peshk"), ndaj nuk zgjidhet një ushqim me hamendje. Prova kontrollon që
 * çdo ID gjendet te të zakonshmet. `own`: kur vlen një ushqim i përdoruesit në vend të ID-së. Pa të, me më së shumti një
 * fjalë më tepër; `exact`, vetëm me po këtë emër ("gjalpë" nuk është "Gjalpë kikiriku"); `kind`, çdo ushqim i tij i këtij
 * lloji ("djathë" është djathi i planit, sado i gjatë ta ketë emrin).
 */
export const EVERYDAY: [phrases: string[], id: string | null, own?: 'exact' | 'kind'][] = [
  [WHEY, WHEY_ID],
  [['sufllaqe', 'suflaqe', 'sufllaqja', 'suflaqja'], 'usda-fdc-2706962'],
  [['pule', 'mish pule', 'gjoks pule', 'pule e pjekur', 'fileto pule', 'chicken', 'chicken breast', 'chicken fillet'], 'usda-fdc-171477'],
  [['mish i bluar', 'mish i grire', 'mish vici i bluar', 'mish vici i grire', 'mish gjedhi i bluar', 'ground beef', 'minced beef', 'mince'], 'usda-fdc-171793'],
  [['ton', 'ton i konservuar', 'tuna'], 'usda-fdc-334194'],
  [['makarona', 'makaronat', 'spageti', 'pasta', 'spaghetti'], 'usda-fdc-169737'],
  [['fasule', 'fasulet'], 'vrull-dish-fasule'],
  [['tost', 'toast', 'buke e thekur'], 'usda-fdc-174925'],
  [['kos i kulluar', 'greek yoghurt', 'greek yogurt'], 'usda-fdc-2259794'],
  [['kafe', 'kafe turke', 'kafe ekspres', 'ekspres', 'espresso', 'coffee'], 'usda-fdc-171891'],
  [['koka kola', 'coca cola', 'cola', 'coke'], 'usda-fdc-174852'],
  [['koka kola zero', 'coca cola zero', 'coke zero', 'diet coke'], 'usda-fdc-175099'],
  [['proshute', 'ham'], 'usda-fdc-173864'],
  [['feta', 'djathe feta', 'feta cheese'], 'usda-fdc-173420'],
  [['yoghurt', 'yogurt', 'natural yoghurt', 'plain yoghurt'], 'usda-fdc-2259793'],
  [['burger', 'hamburger'], 'usda-fdc-170693'],
  [['pice', 'pizza'], 'usda-fdc-170317'],
  [['potato'], 'usda-fdc-170093'],
  [['tranguj', 'trangull', 'trangulli', 'cucumber'], 'usda-fdc-2346406'],
  [['perime', 'perimet', 'perime te ziera', 'vegetables', 'mixed vegetables'], 'usda-fdc-170472'],
  [['salad', 'green salad', 'side salad'], 'usda-fdc-2709822'],
  [['tuna salad'], 'usda-fdc-175160'],
  [['fries', 'french fries', 'chips'], 'usda-fdc-2709456'],
  [['crisps'], 'usda-fdc-169677'],
  [['steak', 'beef steak', 'sirloin steak'], 'usda-fdc-173050'],
  [['shrimp', 'prawns', 'karkaleca', 'karkaleca deti'], 'usda-fdc-175180'],
  [['scrambled eggs', 'veze te trazuara'], 'usda-fdc-172187'],
  // Djathi i zakonshëm: i bardhë në shqip, çedar në anglisht. Kaçkavalli nuk është te Lista; gauda ka vlerat më të afërta.
  [['djathe'], 'usda-fdc-173420', 'kind'],
  [['cheese'], 'usda-fdc-328637', 'kind'],
  [['kackavall', 'djathe kackavall'], 'usda-fdc-171241'],
  [['salce kosi', 'krem kosi', 'sour cream'], 'usda-fdc-2346387'],
  [['kos frutash', 'fruit yoghurt', 'fruit yogurt'], 'usda-fdc-2705426'],
  [['ajran', 'dhalle', 'ayran'], 'livsmedelsverket-6959'],
  [['buke e zeze', 'buke integrale', 'brown bread'], 'usda-fdc-335240'],
  [['gjevrek', 'bagel'], 'usda-fdc-174899'],
  [['kornfleks', 'kornfleiks', 'korn fleiks', 'corn flakes', 'cornflakes'], 'usda-fdc-2708453'],
  [['nutella', 'krem lajthie', 'hazelnut spread'], 'usda-fdc-168000'],
  [['rrush i thate', 'stafidhe', 'raisins'], 'usda-fdc-168165'],
  [['birre', 'beer'], 'usda-fdc-168746'],
  // Vera e tavolinës (V248): pa këtë "wine" bëhet verë e shkumëzuar, me gotë 180 g.
  [['vere', 'wine', 'red wine'], 'usda-fdc-173190'],
  [['white wine'], 'usda-fdc-174837'],
  // Orizi në pjatë, jo i pagatuari, edhe te kërkimi.
  [['oriz', 'rice'], 'usda-fdc-168878', 'kind'],
  [['kapucino', 'cappuccino'], 'usda-fdc-2710472'],
  [['kafe latte', 'latte'], 'usda-fdc-2710386'],
  [['pije energjike', 'energjike', 'energy drink'], 'usda-fdc-2710756'],
  [['gjalpe', 'butter'], 'usda-fdc-173430', 'exact'],
  [['kikirike', 'peanuts'], 'usda-fdc-2515376', 'exact'],
  [['bajame', 'almonds'], 'usda-fdc-2346393', 'exact'],
  [['peshk', 'fish', 'mish', 'meat', 'salce', 'sauce', 'lenge', 'supe', 'soup', 'gjelle', 'stew', 'sandvic', 'sandwich'], null],
]

const EVERYDAY_WORDS = EVERYDAY.flatMap(([phrases, id, own]) => phrases.map((phrase) => ({ words: words(phrase), id, own })))

/** Emri i përditshëm që ka po këto fjalë, në çfarëdo radhe; undefined kur nuk është te lista. */
export const everyday = (said: readonly string[]) => EVERYDAY_WORDS.find((entry) => entry.words.length === said.length && said.every((word) => entry.words.some((own) => sameWord(word, own))))
