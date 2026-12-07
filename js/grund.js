'use strict';
// Grundlagen: Datenmodell, Kategorien und Stichwörter, Vorschläge, Speichern, Startdaten, Zustand. Wird als Erstes geladen.
/* Einkaufsroute – Prototyp (Liste, Läden, Zonen-Editor, automatische Sortierung)
   Alles läuft im Browser. Daten liegen in IndexedDB auf dem Gerät.

   Datenmodell:
   S = { storeId, stores: [Store], cats: [{ id, name, kw: [Stichwörter] }], items: [Item], recent: ["Anzeigename", …] (zuletzt neu getippte Wörter für die Autovervollständigung) }
   Store = { id, name, bg (Foto als Data-URL oder null), h (Plan-Höhe bei Breite 1000), zones: [Zone], main: { kategorieId: zoneId } (Standard-Bereich, wenn eine Kategorie in mehreren Bereichen liegt) }
   Zone  = { id, name, cats: [Kategorie-IDs], prods: { produktname: Anzeigename }, rect: {x,y,w,h} oder null }
   Regel: ein festgelegtes Produkt (prods) gewinnt vor der Kategorie. Eine Kategorie darf in mehreren Zonen stehen;
   dann zählt die erste Zone in der Laufreihenfolge, solange kein Produkt festgelegt ist.   <- Reihenfolge im Array = Laufweg
   Item  = { id, name, qty, note, photo (Data-URL oder fehlt), cat, done, ts, dt? (wann abgehakt), sec?, ord? }
   List  = { id, name, items, storeId, g (Gruppe), type? ('simple' = einfache Liste), secs? [{ id, name }], keepDone? }
           Einfache Liste: ohne Geschäft/Kategorien, Reihenfolge nach it.ord (sonst ts), Abschnitt it.sec (siehe „Listen-Typen“ unten)
*/

// ---------- Kategorien und Stichwörter ----------
// Die Reihenfolge hier ist die Standardreihenfolge, wenn kein Laden gewählt ist.
// Es gibt sie auf Deutsch und Englisch (gleiche Kennungen). Welche gilt, entscheidet die Sprache der App (js/sprache.js):
// neue Nutzer starten damit, „Auf Standard zurücksetzen“ nimmt sie auch. Vorhandene Kategorien der Nutzer bleiben, wie sie sind.
const DEFAULT_CATS_DE = [
  // Obst & Gemüse in der Form, in der man es meist kauft (Mehrzahl), damit die Vorschläge beim Tippen passen.
  // Die Einzahl wird trotzdem erkannt (siehe kwStem). „äpfel“ steht vor „apfel“, damit „Äpfel“ vorgeschlagen wird.
  { id: 'obst', name: 'Obst & Gemüse', kw: ['äpfel', 'apfel', 'bananen', 'birnen', 'tomaten', 'gurke', 'paprika', 'zwiebeln', 'knoblauch', 'salat', 'eisberg', 'karotten', 'möhren', 'kartoffeln', 'zitronen', 'orangen', 'mandarinen', 'beere', 'erdbeer', 'himbeer', 'erdbeeren', 'himbeeren', 'heidelbeeren', 'trauben', 'brokkoli', 'blumenkohl', 'zucchini', 'spinat', 'pilze', 'champignons', 'avocados', 'lauch', 'kohl', 'ingwer', 'petersilie', 'schnittlauch', 'gemüse', 'obst', 'mango', 'ananas', 'melone', 'pfirsiche', 'radieschen', 'sellerie', 'aubergine', 'rucola', 'kürbis', 'süßkartoffeln', 'frühlingszwiebeln', 'limetten'] },
  { id: 'brot', name: 'Brot & Backwaren', kw: ['brot', 'brötchen', 'semmel', 'toast', 'baguette', 'croissant', 'kuchen', 'laugen', 'brezel', 'tortilla', 'wrap', 'knäckebrot', 'fladenbrot'] },
  { id: 'milch', name: 'Milch & Käse', kw: ['milch', 'hafermilch', 'sojamilch', 'mandelmilch', 'käse', 'joghurt', 'quark', 'butter', 'sahne', 'eier', 'mozzarella', 'parmesan', 'skyr', 'frischkäse', 'margarine', 'schmand', 'crème', 'creme fraiche', 'gouda', 'feta', 'halloumi', 'tofu', 'pudding', 'kefir'] },
  { id: 'fleisch', name: 'Fleisch & Fisch', kw: ['fleisch', 'hähnchen', 'huhn', 'hack', 'wurst', 'schinken', 'salami', 'speck', 'lachs', 'fisch', 'garnelen', 'steak', 'schnitzel', 'bratwurst', 'würstchen', 'gyros', 'pute', 'rind', 'schwein', 'aufschnitt'] },
  { id: 'konserven', name: 'Nudeln, Reis & Dosen', kw: ['nudeln', 'pasta', 'tortellini', 'gnocchi', 'lasagne', 'ravioli', 'spaghetti', 'penne', 'fusilli', 'reis', 'dose', 'tomatenmark', 'passierte', 'linsen', 'bohnen', 'kichererbsen', 'haferflocken', 'müsli', 'couscous', 'öl', 'olivenöl', 'essig', 'soße', 'sauce', 'ketchup', 'senf', 'mayo', 'thunfisch', 'mais', 'brühe', 'cornflakes', 'marmelade', 'honig', 'nutella', 'erdnussbutter', 'pesto', 'kokosmilch', 'suppe'] },
  { id: 'gewuerze', name: 'Backen & Gewürze', kw: ['salz', 'pfeffer', 'gewürz', 'zimt', 'curry', 'paprikapulver', 'oregano', 'backpulver', 'vanille', 'hefe', 'natron', 'muskat', 'kümmel', 'kurkuma', 'mehl', 'zucker', 'puderzucker', 'speisestärke', 'chili'] },
  { id: 'snacks', name: 'Süßes & Snacks', kw: ['schokolade', 'chips', 'kekse', 'keks', 'gummibär', 'süßigkeit', 'nüsse', 'riegel', 'bonbon', 'popcorn', 'salzstangen', 'eiscreme', 'lakritz', 'erdnüsse', 'cracker'] },
  { id: 'getraenke', name: 'Getränke', kw: ['wasser', 'saft', 'cola', 'bier', 'wein', 'limo', 'sprudel', 'tee', 'kaffee', 'schorle', 'fanta', 'sprite', 'mate', 'spezi', 'energy', 'sekt', 'gin', 'wodka', 'prosecco', 'kakao'] },
  { id: 'tk', name: 'Tiefkühl', kw: ['tiefkühl', 'tk-', 'pizza', 'eis', 'pommes', 'fischstäbchen', 'gefrorene', 'rahmspinat'] },
  { id: 'drogerie', name: 'Drogerie & Haushalt', kw: ['zahnpasta', 'zahnbürste', 'shampoo', 'duschgel', 'seife', 'deo', 'toilettenpapier', 'klopapier', 'taschentücher', 'spülmittel', 'waschmittel', 'müllbeutel', 'müllsack', 'küchenrolle', 'tampons', 'spülmaschinentabs', 'wattepads', 'rasierer', 'batterien', 'glühbirne', 'schwamm', 'backpapier', 'alufolie', 'frischhaltefolie', 'kerze'] },
  { id: 'tier', name: 'Tierbedarf', kw: ['katzenfutter', 'hundefutter', 'tierfutter', 'nassfutter', 'trockenfutter', 'katzenstreu', 'leckerli', 'kauknochen', '*futter'] },
  { id: 'sonst', name: 'Sonstiges', kw: [] }
];
// Englisch: Mehrzahl, wo man es so kauft („apples“); die Einzahl wird trotzdem erkannt (siehe kwStem).
const DEFAULT_CATS_EN = [
  { id: 'obst', name: 'Fruit & Vegetables', kw: ['apples', 'bananas', 'pears', 'tomatoes', 'cucumber', 'peppers', 'bell pepper', 'onions', 'garlic', 'lettuce', 'salad', 'carrots', 'potatoes', 'lemons', 'oranges', 'tangerines', 'berries', 'strawberries', 'raspberries', 'blueberries', 'grapes', 'broccoli', 'cauliflower', 'zucchini', 'spinach', 'mushrooms', 'avocados', 'leek', 'cabbage', 'ginger', 'parsley', 'chives', 'basil', 'herbs', 'vegetables', 'veggies', 'fruit', 'mango', 'pineapple', 'melon', 'watermelon', 'peaches', 'cherries', 'plums', 'kiwi', 'radishes', 'celery', 'eggplant', 'arugula', 'kale', 'pumpkin', 'butternut', 'sweet potatoes', 'spring onions', 'limes'] },
  { id: 'brot', name: 'Bread & Bakery', kw: ['bread', 'rolls', 'buns', 'toast', 'baguette', 'croissants', 'cake', 'pretzels', 'tortillas', 'wraps', 'crispbread', 'flatbread', 'bagels', 'muffins', 'pita', 'donuts'] },
  { id: 'milch', name: 'Dairy & Eggs', kw: ['milk', 'oat milk', 'soy milk', 'almond milk', 'cheese', 'yogurt', 'yoghurt', 'quark', 'butter', 'cream', 'eggs', 'mozzarella', 'parmesan', 'cheddar', 'skyr', 'cream cheese', 'cottage cheese', 'margarine', 'sour cream', 'crème fraîche', 'creme fraiche', 'gouda', 'feta', 'halloumi', 'tofu', 'pudding', 'kefir'] },
  { id: 'fleisch', name: 'Meat & Fish', kw: ['meat', 'chicken', 'ground beef', 'minced meat', 'mince', 'sausages', 'ham', 'salami', 'bacon', 'salmon', 'fish', 'shrimp', 'prawns', 'steak', 'schnitzel', 'bratwurst', 'hot dogs', 'turkey', 'beef', 'pork', 'lamb', 'cold cuts'] },
  { id: 'konserven', name: 'Pasta, Rice & Cans', kw: ['pasta', 'noodles', 'tortellini', 'gnocchi', 'lasagna', 'ravioli', 'spaghetti', 'penne', 'fusilli', 'rice', 'canned', 'tinned', 'tomato paste', 'tomato puree', 'passata', 'crushed tomatoes', 'lentils', 'beans', 'chickpeas', 'oats', 'oatmeal', 'muesli', 'granola', 'cereal', 'couscous', 'oil', 'olive oil', 'vinegar', 'sauce', 'ketchup', 'mustard', 'mayo', 'mayonnaise', 'tuna', 'corn', 'stock', 'broth', 'cornflakes', 'jam', 'honey', 'nutella', 'peanut butter', 'pesto', 'coconut milk', 'soup'] },
  { id: 'gewuerze', name: 'Baking & Spices', kw: ['salt', 'pepper', 'black pepper', 'spice', 'cinnamon', 'curry', 'paprika', 'oregano', 'baking powder', 'baking soda', 'vanilla', 'yeast', 'nutmeg', 'caraway', 'cumin', 'turmeric', 'flour', 'sugar', 'powdered sugar', 'icing sugar', 'cornstarch', 'chili', 'chilli'] },
  { id: 'snacks', name: 'Sweets & Snacks', kw: ['chocolate', 'chips', 'crisps', 'cookies', 'biscuits', 'gummy', 'candy', 'sweets', 'nuts', 'peanuts', 'granola bars', 'protein bars', 'popcorn', 'pretzel sticks', 'licorice', 'crackers'] },
  { id: 'getraenke', name: 'Drinks', kw: ['water', 'sparkling water', 'juice', 'cola', 'coke', 'beer', 'wine', 'lemonade', 'soda', 'tea', 'coffee', 'fanta', 'sprite', 'mate', 'energy drink', 'ginger ale', 'ginger beer', 'champagne', 'prosecco', 'gin', 'vodka', 'whisky', 'cocoa', 'hot chocolate', 'smoothie'] },
  { id: 'tk', name: 'Frozen', kw: ['frozen', 'pizza', 'ice cream', 'ice cubes', 'fries', 'fish fingers', 'fish sticks', 'popsicles'] },
  { id: 'drogerie', name: 'Household & Personal Care', kw: ['toothpaste', 'toothbrush', 'shampoo', 'conditioner', 'shower gel', 'body wash', 'soap', 'deodorant', 'toilet paper', 'tissues', 'dish soap', 'washing-up liquid', 'detergent', 'laundry', 'trash bags', 'garbage bags', 'bin bags', 'paper towels', 'kitchen roll', 'tampons', 'pads', 'diapers', 'dishwasher tabs', 'cotton pads', 'razor', 'shaving cream', 'sunscreen', 'hand cream', 'batteries', 'light bulb', 'sponge', 'baking paper', 'parchment paper', 'aluminum foil', 'tin foil', 'cling film', 'plastic wrap', 'candles'] },
  { id: 'tier', name: 'Pet Supplies', kw: ['cat food', 'dog food', 'pet food', 'wet food', 'dry food', 'cat litter', 'kitty litter', 'dog treats', 'cat treats', 'chew bones'] },
  { id: 'sonst', name: 'Other', kw: [] }
];
const DEFAULT_CATS = LANG === 'en' ? DEFAULT_CATS_EN : DEFAULT_CATS_DE;
// Die Kategorien liegen im Zustand (S.cats) und sind änderbar. DEFAULT_CATS sind die Werkseinstellungen.
const cloneCat = (c) => ({ id: c.id, name: c.name, kw: [...c.kw] });
let CATS = DEFAULT_CATS.map(cloneCat), CAT_BY_ID = {}, CAT_INDEX = {};
function indexCats() {
  CAT_BY_ID = Object.fromEntries(CATS.map((c) => [c.id, c]));
  CAT_INDEX = Object.fromEntries(CATS.map((c, i) => [c.id, i]));
}
indexCats();
const HUES = [150, 25, 205, 350, 45, 270, 175, 310];

const normKey = (n) => n.toLowerCase().replace(/\s+/g, ' ').trim();
// Schlüssel zum Erkennen von Doppelten: Einzahl und Mehrzahl zählen gleich (Tomate = Tomaten, Apfel = Äpfel, Nudel = Nudeln)
// Englisch (nur wenn die App auf Englisch läuft, damit sich für deutsche Daten nichts ändert): Apples = Apple, Berries = Berry.
const STEM_SPECIAL = { eier: 'ei', eggs: 'egg' };
function stemWord(w) {
  if (STEM_SPECIAL[w]) return STEM_SPECIAL[w];
  if (LANG === 'en' && w.length >= 5 && w.endsWith('s') && !w.endsWith('ss')) w = w.slice(0, -1); // Mehrzahl-s weg, dann weiter wie sonst
  if (w.length >= 5) {
    if (w.endsWith('en')) return w.slice(0, -2);
    if (/[ne]$/.test(w)) return w.slice(0, -1);
    if (LANG === 'en' && w.endsWith('y')) return w.slice(0, -1) + 'i'; // berry = berries (berrie -> berri)
  }
  return w;
}
const dupKey = (n) => fold(normKey(n)).split(/[\s\-]+/).map(stemWord).join(' ');
const pinIdx = (st, name) => { const d = dupKey(name); return st.zones.findIndex((z) => z.prods && Object.keys(z.prods).some((k) => dupKey(k) === d)); };

// Die Kategorie eines neuen Eintrags kommt nur aus den Stichwörtern der Kategorien.
function guessCat(name) { return keywordGuess(name); }

// Wortstamm eines Stichworts für die Erkennung: Mehrzahl-Endungen fallen weg, damit „tomaten“ auch „Tomate“ erkennt,
// „zwiebeln“ auch „Zwiebel“, „pilze“ auch „Pilz“. Kurze Wörter (bis 4 Buchstaben) bleiben, wie sie sind.
// Englisch: „berries“ erkennt auch „berry“, „tomatoes“ auch „tomato“.
const kwStem = (k) => (k.length >= 5 ? k.replace(/(ies|oes|en|n|e|s)$/, '') : k);
// Stichwörter mit Stern sind Muster: „tk*“ = Wort beginnt mit tk (ohne Mehrzahl-Kürzung), „*saft“ = Wort endet auf saft,
// „*bio*“ = enthält bio. Ohne Stern: Wortanfang, Mehrzahl-Endung egal (siehe kwStem).
const KW_SEP = '[\\s\\-/,]', reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const KW_RE = new Map(); // Stichwort → { re, len } (einmal bauen, dann wiederverwenden)
function kwPattern(k) {
  if (KW_RE.has(k)) return KW_RE.get(k);
  const starts = k.startsWith('*'), ends = k.length > 1 && k.endsWith('*'), core = k.replace(/^\*|\*$/g, '');
  let p = null;
  if (core && starts && ends) p = { re: new RegExp(reEsc(core)), len: core.length };
  else if (core && starts) p = { re: new RegExp(reEsc(core) + `(?=${KW_SEP}|$)`), len: core.length };
  else if (core && ends) p = { re: new RegExp(KW_SEP + reEsc(core)), len: core.length };
  else if (core) { const s = kwStem(k); p = { re: new RegExp(KW_SEP + reEsc(s)), len: s.length }; }
  KW_RE.set(k, p);
  return p;
}
const isPattern = (k) => k.includes('*');
// Welches Stichwort gewinnt? 1. genau der ganze Name (z. B. von Hand gelernt), 2. Muster mit Stern („tk*“ = immer Tiefkühl),
// 3. sonst der längste Treffer am Wortanfang ("paprikapulver" schlägt "paprika").
function keywordGuess(name) {
  const n = ' ' + name.toLowerCase(), whole = normKey(name);
  let best = null, bestScore = 0;
  for (const c of CATS) {
    for (const k of c.kw) {
      const p = kwPattern(k);
      if (!p || !p.re.test(n)) continue;
      let score = p.len;
      if (k === whole) score += 1000;
      else if (isPattern(k)) score += 100;
      if (score > bestScore) { best = c.id; bestScore = score; }
    }
  }
  return best || 'sonst';
}

// Hat jemand von Hand eine Kategorie gewählt, wird der Name dort ein Stichwort (und verschwindet aus den anderen).
// Passt die Kategorie schon zur Stichwort-Vermutung, braucht es kein neues Stichwort.
function learnKeyword(name, catId) {
  const key = normKey(name);
  if (!key || !CAT_BY_ID[catId]) return;
  CATS.forEach((c) => { c.kw = c.kw.filter((k) => k !== key); });
  if (keywordGuess(name) !== catId) CAT_BY_ID[catId].kw.push(key);
}

// ---------- Autovervollständigung ----------
// Vorschläge kommen aus den Stichwörtern, den Einträgen auf der Liste und den zuletzt neu getippten Wörtern.
const STEMS = new Set(['frozen', 'canned', 'tinned', 'vegetables', 'veggies', 'fruit', 'herbs', 'spice', 'candy', 'sweets', 'gummy', 'meat', 'erdbeer', 'himbeer', 'tk-', 'tiefkühl', 'gefrorene', 'passierte', 'gewürz', 'süßigkeit', 'gemüse', 'obst', 'beere', 'dose', 'crème', 'rind', 'schwein', 'laugen', 'gummibär']); // Wortanfänge, keine Produkte
const fold = (s) => s.toLowerCase().replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 'ss');
// Abstand zwischen zwei Wörtern (Einfügen, Löschen, Ersetzen, Vertauschen zählt je 1)
function editDist(a, b) {
  const m = a.length, n = b.length;
  if (Math.abs(m - n) > 2) return 3;
  const d = Array.from({ length: m + 1 }, (_, i) => { const r = new Array(n + 1).fill(0); r[0] = i; return r; });
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[m][n];
}
// Tippfehler-Verdacht: fast gleich wie ein bekanntes Wort, aber nicht identisch
const nearAny = (f, keys) => f.length >= 5 && keys.some((x) => x !== f && x[0] === f[0] && Math.abs(x.length - f.length) <= 1 && editDist(f, x) <= 1);
function poolEntries() {
  const kws = new Map();
  CATS.forEach((c) => c.kw.forEach((k) => {
    const f = fold(k);
    if (STEMS.has(k) || k.endsWith('-') || isPattern(k) || kws.has(f)) return; // Wortteile und Muster sind keine Vorschläge
    kws.set(f, { name: k.charAt(0).toUpperCase() + k.slice(1), key: f, src: 1 });
  }));
  const keys = [...kws.keys()], own = new Map();
  const addOwn = (n) => {
    const f = fold(normKey(n));
    if (f.length < 2 || kws.has(f) || own.has(f) || nearAny(f, keys)) return; // Tippfehler sollen nicht als Vorschlag zurückkommen
    own.set(f, { name: n, key: f, src: 0 });
  };
  S.items.forEach((i) => addOwn(i.name));
  (S.recent || []).forEach(addOwn);
  (S.meals || []).forEach((m) => m.ing.forEach((i) => addOwn(i.name)));
  return [...own.values(), ...kws.values()];
}
function suggestions(q) {
  const qf = fold(normKey(q));
  if (qf.length < 2) return [];
  const open = new Map(S.items.filter((i) => !i.done).map((i) => [dupKey(i.name), i.id]));
  const out = [];
  for (const p of poolEntries()) {
    const k = p.key;
    let tier = -1, dist = 0;
    if (k === qf) tier = -0.5; // vollständig getippt: bleibt als erster Vorschlag stehen (zeigt z. B. "auf der Liste")
    else if (k.startsWith(qf)) tier = 0;
    else if (k.split(/[\s\-]/).some((w, i) => i > 0 && w.startsWith(qf))) tier = 1;
    else if (qf.length >= 3 && k.includes(qf)) tier = 2;
    else if (qf.length >= 5 && k[0] === qf[0]) {
      dist = Math.min(editDist(qf, k), ...[-1, 0, 1].map((d) => editDist(qf, k.slice(0, qf.length + d))));
      if (dist <= (qf.length >= 8 ? 2 : 1)) tier = 3;
    }
    if (tier > -1) out.push({ ...p, tier, dist });
  }
  out.sort((a, b) => a.tier - b.tier || a.dist - b.dist || a.src - b.src || a.key.length - b.key.length || a.name.localeCompare(b.name, LOCALE));
  return out.slice(0, 4).map((p) => ({ name: p.name, cat: keywordGuess(p.name), listed: open.get(dupKey(p.name)) || '' }));
}
// Neue Wörter merken. Tippfehler (fast gleich wie ein bekanntes Wort) landen nicht in der Merkliste.
function rememberName(name) {
  const f = fold(normKey(name));
  if (f.length < 2) return;
  S.recent = S.recent || [];
  const known = poolEntries().map((p) => p.key);
  if (known.includes(f)) {
    const i = S.recent.findIndex((n) => fold(normKey(n)) === f);
    if (i > 0) S.recent.unshift(...S.recent.splice(i, 1));
    return;
  }
  if (nearAny(f, known)) return;
  S.recent = [name, ...S.recent].slice(0, 100);
}

// "2 Milch", "500g Mehl", "3x Joghurt", "2 Flaschen Wasser" -> Menge und Name trennen
// Kurze Einheiten werden angehängt ("500g"), Wort-Einheiten behalten ihr Leerzeichen ("2 Flaschen").
const WORD_UNITS = 'flaschen?|dosen?|becher|bund|kisten?|gläser|glas|tüten?|rollen?|pakete?|beutel|päckchen|tafeln?|stange|stangen|netz|schalen?|el|tl|prisen?'
  + '|bottles?|cans?|tins?|cups?|bunch|bunches|crates?|jars?|bags?|rolls?|boxes|box|bars?|cartons?|loaf|loaves|slices?|tbsp|tsp|pinch|pinches'; // englisch
function parseEntry(text) {
  const t = text.trim();
  const w = t.match(new RegExp(`^(\\d+(?:[.,]\\d+)?)\\s*(${WORD_UNITS})\\s+(.+)$`, 'i'));
  if (w) return { qty: `${w[1]} ${w[2]}`, name: w[3].trim() };
  const m = t.match(/^(\d+(?:[.,]\d+)?\s?(?:x|×|g|kg|l|ml|stk|stück|pck|pack|packung|packungen|packs|pcs|pc|oz|lbs|lb)?)\s+(.+)$/i);
  return m ? { qty: m[1].replace(/\s+/g, ''), name: m[2].trim() } : { qty: '', name: t };
}

// ---------- Gesprochene Eingabe (Diktieren über die iPhone-Tastatur) ----------
// „Ich brauche noch Milch, Brot und zwei Butter“ -> ["Milch", "Brot", "2 Butter"]
// „und“/„sowie“ trennen wie ein Komma, Füllwörter fallen weg, Zahlwörter und Mengenwörter werden zu Mengen.
// Die Regeln gibt es je Sprache (SPEECH.de / SPEECH.en), es gilt die Sprache der App.
const UNIT_NUM = '^(\\d+(?:[.,]\\d+)?)\\s*';
const SPEECH = {
  de: {
    nums: { zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12, fünfzehn: 15, zwanzig: 20, dreißig: 30, vierzig: 40, fünfzig: 50, hundert: 100, zweihundert: 200, dreihundert: 300, fünfhundert: 500 },
    half: /^(?:ein(?:e|en)?\s+halbe[snr]?|halbe[snr]?)\s+/i, halfTo: '0,5 ',
    oneHalf: /^(?:anderthalb|eineinhalb)\s+/i, oneHalfTo: '1,5 ',
    few: /^ein\s+paar\s+/i, // „ein paar Äpfel“ -> „Äpfel“
    lead: /^(?:und|also|ähm|äh|dann|außerdem|ich\s+brauche|wir\s+brauchen|brauche|brauchen|bitte|noch|auch|mal|kauf(?:e|t|en)?|hol(?:e|t|en)?|wir\s+haben\s+(?:keine?n?|kein|nichts)|es\s+fehl(?:t|en))\b[,\s]*/i,
    tail: /[,\s]*\b(?:bitte|noch|mehr|auch|mitbringen|kaufen|holen)$/i,
    article: /^(?:ein|eine|einen|einem)$/,
    unitWord: /^(?:kilo|kilogramm|gramm|liter|milliliter|packung|stück|flasche|dose|becher|bund|kiste|glas|tüte|rolle|paket|beutel|päckchen|tafel|netz|schale|esslöffel|teelöffel|prise)\b/i,
    // Gesprochene Einheit nach einer Zahl -> Kurzform: „2 Kilo“ -> „2kg“, „3 Packungen“ -> „3 Pck“, „2 Esslöffel“ -> „2 EL“
    units: [['kilogramm|kilo', 'kg'], ['gramm', 'g'], ['milliliter', 'ml'], ['liter', 'l'], ['packungen|packung', ' Pck'], ['stück', ' Stk'], ['esslöffel', ' EL'], ['teelöffel', ' TL']],
    split: /[,;\n]|\s+(?:und|sowie|plus)\s+/i, drop: /^(?:und|noch|bitte)$/i
  },
  // Englisch: „I need milk, bread and two kilos of apples“ -> ["Milk", "Bread", "2kg apples"]
  en: {
    nums: { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, hundred: 100 },
    half: /^(?:half\s+an?|a\s+half|half)\s+/i, halfTo: '0.5 ',
    oneHalf: /^one\s+and\s+a\s+half\s+/i, oneHalfTo: '1.5 ', // steht meist schon als „1.5“ da (siehe splitSpoken)
    few: /^(?:a\s+couple\s+of|a\s+few)\s+/i, // „a few apples“ -> „apples“
    lead: /^(?:and|also|um+|uh+|then|plus|i\s+need|we\s+need|i\s+want|we\s+want|need|please|some|more|buy|get|grab|pick\s+up|add|we(?:['’]re|\s+are)\s+out\s+of|we\s+have\s+no|there(?:['’]s|\s+is)\s+no)\b[,\s]*/i,
    tail: /[,\s]*\b(?:please|too|as\s+well|also)$/i,
    article: /^(?:a|an|one)$/,
    unitWord: /^(?:kilo|kilogram|gram|liter|litre|milliliter|millilitre|pound|ounce|pack|packet|package|piece|bottle|can|tin|cup|bunch|crate|jar|bag|roll|box|bar|carton|loaf|dozen|tablespoons?|teaspoons?|pinch)\b/i,
    units: [['kilograms?|kilos?', 'kg'], ['grams?', 'g'], ['milliliters?|millilitres?', 'ml'], ['liters?|litres?', 'l'], ['pounds?', 'lb'], ['ounces?', 'oz'], ['packets?|packages?|packs?', ' pack'], ['pieces?', ' pcs'], ['tablespoons?', ' tbsp'], ['teaspoons?', ' tsp']],
    split: /[,;\n]|\s+(?:and|plus|as\s+well\s+as)\s+/i, drop: /^(?:and|also|please)$/i
  }
};
const speech = () => SPEECH[LANG] || SPEECH.de;
function spokenPart(p) {
  const L = speech(), en = L === SPEECH.en;
  let s = p.trim().replace(/[.!?]+$/, '').trim();
  for (let i = 0; i < 4; i++) { const t = s.replace(L.lead, ''); if (t === s) break; s = t; }
  for (let i = 0; i < 3; i++) { const t = s.replace(L.tail, ''); if (t === s) break; s = t; }
  // halbe Mengen: „ein halbes Kilo Mehl“ -> „500g Mehl“, „ein halber Liter Sahne“ -> „0,5l Sahne“
  const half = s.match(L.half);
  if (half) s = L.halfTo + s.slice(half[0].length);
  s = s.replace(L.oneHalf, L.oneHalfTo);
  s = s.replace(L.few, '');
  // Zahlwörter -> Ziffern; „ein/eine“ nur vor einer Einheit („ein Kilo Mehl“), sonst ist es nur der Artikel („eine Gurke“)
  const first = s.split(/\s+/)[0].toLowerCase();
  if (L.nums[first]) s = L.nums[first] + s.slice(first.length);
  else if (L.article.test(first)) {
    const rest = s.slice(first.length).trim();
    s = L.unitWord.test(rest) ? '1 ' + rest : rest;
  }
  if (en) s = s.replace(/^(\d+)\s+dozen\s+(?:of\s+)?/i, (m, n) => n * 12 + ' '); // „a dozen eggs“ -> „12 eggs“
  // Mengenwörter vereinheitlichen: „2 Kilo“ -> „2kg“, „0,5 kg“ -> „500g“
  for (const [words, short] of L.units) s = s.replace(new RegExp(`${UNIT_NUM}(?:${words})\\b`, 'i'), '$1' + short);
  if (en) s = s.replace(/^(\d+(?:[.,]\d+)?\s?[a-z]*)\s+of\s+/i, '$1 '); // „2 bottles of water“ -> „2 bottles water“
  s = s.replace(/^0[.,]5kg\b/i, '500g').replace(/^0[.,]25kg\b/i, '250g');
  s = s.replace(/^(\d+)\s+x\s+/i, '$1x ');
  // Englisch diktiert kommt klein an: auch den Namen hinter einer Menge groß beginnen („2 butter“ -> „2 Butter“)
  if (en) {
    const name = parseEntry(s).name;
    if (name && s.endsWith(name)) s = s.slice(0, s.length - name.length) + name.charAt(0).toUpperCase() + name.slice(1);
  }
  return s.charAt(0).toUpperCase() + s.slice(1);
}
// Diktiert ohne Komma („Bananen Äpfel Tomaten“): Ist jedes Wort für sich ein bekanntes Produkt (Stichwort einer Kategorie),
// wird es aufgeteilt. „Rote Bete“ bleibt zusammen („rote“ ist kein Stichwort), ebenso alles mit Menge („2 Bananen Äpfel“)
// und mehrteilige Stichwörter („Creme fraiche“). Wortteile (STEMS) und Muster zählen nicht als Produkt.
function productKeys() {
  const set = new Set();
  CATS.forEach((c) => c.kw.forEach((k) => { if (!STEMS.has(k) && !isPattern(k) && !k.endsWith('-')) set.add(dupKey(k)); }));
  return set;
}
function splitWords(s) {
  const words = s.split(/\s+/);
  if (words.length < 2 || parseEntry(s).qty) return [s];
  const keys = productKeys();
  if (keys.has(dupKey(s)) || !words.every((w) => keys.has(dupKey(w)))) return [s];
  return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1));
}
function splitSpoken(text) {
  const L = speech();
  if (L === SPEECH.en) text = text.replace(/\bone\s+and\s+a\s+half\b/gi, '1.5'); // sonst trennt das „and“ die Menge
  return text.split(L.split).map(spokenPart).flatMap(splitWords).filter((x) => x && !L.drop.test(x));
}

// ---------- Hilfsfunktionen ----------
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 9);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- Speicher (IndexedDB, Fallback localStorage) ----------
const DB_NAME = 'einkaufsroute', KEY = 'state';
function openDb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function loadState() {
  try {
    const db = await openDb();
    return await new Promise((res, rej) => {
      const q = db.transaction('kv').objectStore('kv').get(KEY);
      q.onsuccess = () => res(q.result || null);
      q.onerror = () => rej(q.error);
    });
  } catch (e) {
    try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (_) { return null; }
  }
}
// Die Einträge der aktiven Liste liegen im Betrieb in S.items und werden nur beim Speichern in ihre Liste zurückgelegt
function snapshot() {
  const l = curList();
  if (l) { l.items = S.items; l.storeId = S.storeId; }
  const snap = { ...S };
  delete snap.items;
  return snap;
}
let saveTimer = null;
// Zustand in IndexedDB schreiben (geht das nicht: localStorage); fertig, wenn die Daten wirklich gespeichert sind
async function writeState() {
  clearTimeout(saveTimer); saveTimer = null;
  try {
    const db = await openDb();
    await new Promise((ok, fail) => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(snapshot(), KEY); tx.oncomplete = ok; tx.onerror = () => fail(tx.error); });
  } catch (e) {
    try { localStorage.setItem(KEY, JSON.stringify(snapshot())); } catch (_) { /* Speicher gesperrt */ }
  }
}
function save() {
  if (window.syncHook) window.syncHook(); // Konto: Änderung zum Hochladen vormerken
  clearTimeout(saveTimer);
  saveTimer = setTimeout(writeState, 120);
}
// Sofort speichern und warten, bis es fertig ist (vor einem Neuladen, z. B. beim Sprachwechsel)
async function saveNow() {
  if (window.syncHook) window.syncHook();
  await writeState();
}
// Ein vorgemerktes Speichern sofort erledigen. Wichtig vor dem Merken des Abgleich-Stands (sync.js): Der darf nie weiter sein
// als die gespeicherten Daten, sonst hält das Gerät nach einem Neustart fehlende Einträge für gelöscht und löscht sie überall.
const flushSave = () => (saveTimer ? writeState() : Promise.resolve());

// ---------- Startdaten ----------
// Neue Nutzer starten leer: keine Beispiel-Einträge, -Essen oder -Geschäfte. Stattdessen erklären kurze Willkommens-Hinweise
// (introCard in js/hilfe.js) Liste, Essen und Geschäfte.
function seed() {
  return { v: 2, storeId: null, stores: [], recent: [], meals: [], items: [] };
}

// ---------- Zustand ----------
let S;
const ui = { tab: 'list', wiggle: null, editStoreId: null, selZone: null, drawing: false, showDone: false, confirmDel: false, justDrew: 0, sheetT: 0, pending: new Map(), confirmCat: false, confirmList: false, dupText: '', dupNames: '', langAsk: null, sel: new Set() };
const curList = () => (S.lists || []).find((l) => l.id === S.listId) || null;
const curStore = () => S.stores.find((s) => s.id === S.storeId) || null;
const editStore = () => S.stores.find((s) => s.id === ui.editStoreId) || null;
// Geschäfte verwenden (Schalter unter Einstellungen → Geschäfte, gilt nur für dieses Gerät). Aus: Die Liste sortiert nur nach
// Kategorien, ohne Geschäft-Auswahl und Bereiche. Die gemeinsamen Daten (Geschäft der Liste) bleiben unverändert.
function storesOn() { try { return localStorage.getItem('ek_stores') !== 'off'; } catch (_) { return true; } }
const listStore = () => (storesOn() ? curStore() : null);
const commit = () => { save(); render(); };
// Einträge einer Liste (die aktive Liste hält ihre Einträge im Betrieb in S.items, siehe snapshot())
const listItems = (l) => (l.id === S.listId ? S.items : l.items || []);
const openCount = (l) => listItems(l).filter((i) => !i.done).length;
// Reihenfolge innerhalb einer Gruppe/eines Abschnitts: von Hand sortiert (it.ord), sonst wie hinzugefügt (it.ts)
const byOrder = (a, b) => (a.ord ?? a.ts) - (b.ord ?? b.ts);
// Abhaken merkt sich den Zeitpunkt (it.dt, ms). Damit steht in „Erledigt“ das zuletzt Abgehakte oben (byDone), und ein Gerät,
// das den Haken erst über den Abgleich sieht (Uhr, Gast-Ansicht, anderes Handy), trägt den Kauf in die Historie nach (sync.js).
function markDone(it, done, t) { it.done = done; if (done) it.dt = t || Date.now(); else delete it.dt; }
const byDone = (a, b) => (b.dt || 0) - (a.dt || 0); // ältere Einträge ohne dt bleiben darunter in ihrer Reihenfolge

