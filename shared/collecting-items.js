// Collectibles are grounded in a physical source and a specific recipient.
// IDs remain stable for existing bags, including retired prototype loot.
import { WILDLIFE_COLLECTION_ITEMS } from "./collection-wildlife-catalog.js";
const labels = (en, pt, es, it) => Object.freeze({ en, "pt-BR": pt, es, it });
const list = (...values) => Object.freeze(values);
const stack = (max = 10) => Object.freeze({ kind: "stack", max });
const wardrobe = Object.freeze({ kind: "wardrobe", max: 0 });
const spawn = (regions, weight = 1, window = null) => Object.freeze({
  regions: Object.freeze(regions), weight, enabled: true, window: window && Object.freeze(window),
});
const offer = (id, price, xp = 0, kind = "sale", extra = {}) => Object.freeze({ id, price, xp, kind, ...extra });
const offers = (...rows) => Object.freeze(rows);
const find = (name, family, icon, options = {}) => {
  const sinks = options.sinks ?? offers();
  return Object.freeze({ label: name.en, labels: name, family, icon, price: null, model: null,
    rarity: "common", inventory: stack(), buyFrom: list(), sellTo: list(...sinks.filter(s => s.kind !== "recipe" && s.kind !== "wardrobe").map(s => s.id)),
    favorites: list(), uses: list(), spawn: null, sinks, ...options });
};
const shell = (name, model, color, variant, price, options = {}) => find(name, "beach", "🐚", {
  group: model, model, worldSpawn: "shore", sourceLabel: "Beaches and tidal pools", variant, color, inventory: stack(8),
  sinks: offers(offer("beachCollector", price)), uses: list("sell", "collect", "display"), spawn: spawn(["beach", "islet"], 8), ...options,
});
const rareShell = (name, model, color, variant, price, xp) => shell(name, model, color, variant, price, {
  rarity: "rare", inventory: stack(3), sinks: offers(offer("museum", price, xp, "donation")), spawn: spawn(["beach", "islet"], 1),
});
const relic = (name, model, color, price, xp, options = {}) => find(name, "treasure", "🪙", {
  model, color, rarity: "rare", inventory: stack(3), worldSpawn: "shore", sourceLabel: "Rare beach finds",
  sinks: offers(offer("museum", price, xp, "donation")), uses: list("sell", "collect", "display"), spawn: spawn(["beach", "islet"], 1), ...options,
});
const jewelry = (name, model, color, price, xp, options = {}) => relic(name, model, color, price, xp, {
  sinks: offers(offer("pawn", price, xp)), sourceLabel: "Lost valuables on beaches", ...options,
});
const salvage = (name, model, color, price, options = {}) => find(name, "salvage", "🔩", {
  model, color, worldSpawn: "garage", sourceLabel: "Workshops, scrapyards and garages", sinks: offers(offer("mechanic", price)),
  uses: list("sell", "serviceCredit"), spawn: spawn(["garage"], 5), ...options,
});
const cat = (name, color, price, xp) => salvage(name, "catalyticConverter", color, price, {
  rarity: "rare", inventory: stack(2), worldSpawn: "storage", sourceLabel: "Rotating grocery and warehouse stockroom finds",
  sinks: offers(offer("mechanic", price, xp, "donation")), spawn: null,
});
const postcard = (name, variant, options = {}) => find(name, "treasure", "🏝️", {
  group: "postcard", variant, inventory: stack(5), favorites: list("daydreamer"),
  uses: list("collect", "display", "gift"), sourceLabel: "Retired prototype item", retired: true, ...options,
});
const crab = (name, color, variant) => find(name, "beach", "🦀", {
  group: "crab", subtype: "crab", worldSpawn: "beach", model: "crab", variant, color,
  inventory: stack(8), sourceLabel: "Catch on sandy beaches", sinks: offers(offer("fishMarket", 8)), uses: list("sell"), spawn: spawn(["beach"], 3),
});
const critter = (name, model, worldSpawn, color, options = {}) => find(name, "wildlife", model === "frog" ? "🐸" : "🦎", {
  group: model, subtype: model, model, worldSpawn, color, inventory: stack(10), uses: list(), observationOnly: true,
  sourceLabel: "Living wildlife (observation only)", spawn: spawn([worldSpawn], 3), ...options,
});
const fieldGift = offer("researcher", 0, 0, "donation", { gift: true });
const fruit = (name, icon, options = {}) => find(name, "fruit", icon, {
  subtype: "treeFruit", treeKind: "leafy", inventory: stack(10), sourceLabel: "Shake matching fruit trees",
  sinks: offers(offer("grocer", 3), offer("juice", 0, 0, "recipe", { output: options.recipeOutput ?? "juice" })),
  favorites: list("foodie"), uses: list("eat", "cook", "gift", "sell"), spawn: spawn(["grove", "islet"], 4), ...options,
});

export const COLLECTING_ITEMS = Object.freeze({
  keyLime: fruit(labels("Key Lime", "Limão-galego", "Lima de los Cayos", "Lime delle Keys"), "🍋‍🟩", {
    color: "#9be34b", recipeOutput: "limeCooler", spawn: spawn(["grove", "islet"], 5),
  }),
  freshCoconut: fruit(labels("Fresh Coconut", "Coco fresco", "Coco fresco", "Cocco fresco"), "🥥", { treeKind: "palm", color: "#9c703d" }),
  mango: fruit(labels("Mango", "Manga", "Mango", "Mango"), "🥭", { color: "#f6a52a", recipeOutput: "smoothie" }),
  guava: fruit(labels("Guava", "Goiaba", "Guayaba", "Guava"), "🍈", { color: "#f0a65e" }),
  banana: fruit(labels("Banana", "Banana", "Plátano", "Banana"), "🍌", { color: "#f9da4e", recipeOutput: "smoothie" }),
  papaya: fruit(labels("Papaya", "Mamão", "Papaya", "Papaya"), "🍈", { color: "#ff8438" }),
  hibiscusFlower: fruit(labels("Hibiscus Flower", "Flor de hibisco", "Flor de hibisco", "Fiore di ibisco"), "🌺", {
    treeKind: "hibiscus", color: "#f24937", sourceLabel: "Shake red hibiscus shrubs", spawn: null,
  }),
  pineNuts: fruit(labels("Pine Nuts", "Pinhões", "Piñones", "Pinoli"), "🌰", {
    treeKind: "pine", color: "#dfab62", sourceLabel: "Shake shore pines and black spruces",
    sinks: offers(offer("grocer", 3), fieldGift, offer("cook", 0, 0, "recipe", { output: "snack", inputQty: 2 })),
  }),
  wildBerries: fruit(labels("Wild Berries", "Frutas silvestres", "Frutos del bosque", "Frutti di bosco"), "🫐", {
    treeKind: "fir", color: "#be416a", sourceLabel: "Shake blue spruces and balsam firs",
    sinks: offers(offer("grocer", 3), fieldGift, offer("juice", 0, 0, "recipe", { output: "juice", inputQty: 2 })),
  }),
  honeycomb: find(labels("Honeycomb chunk", "Pedaço de favo de mel", "Trozo de panal", "Pezzo di favo"), "pantry", "🍯", {
    model: "honeycomb", worldSpawn: "hive", color: "#d89523", buyFrom: list("honeyStand"), favorites: list("foodie"),
    sourceLabel: "Wild hives and beekeeping boxes", sinks: offers(offer("grocer", 4),offer("cook",0,0,"recipe",{output:"honeyTea",inputQty:1})), uses: list("eat", "cook", "gift", "sell"), spawn: spawn(["grove"], 3),
  }),
  // Original conch IDs retain their existing colour/stack identities.
  "conch-blue": shell(labels("Blue Conch", "Concha azul", "Caracola azul", "Conchiglia blu"), "conch", "#60a5fa", "blue", 7),
  "conch-orange": shell(labels("Orange Conch", "Concha laranja", "Caracola naranja", "Conchiglia arancione"), "conch", "#fb923c", "orange", 6),
  "conch-white": shell(labels("White Conch", "Concha branca", "Caracola blanca", "Conchiglia bianca"), "conch", "#f1f5f9", "white", 6),
  bayScallop: shell(labels("Bay Scallop", "Vieira da baía", "Vieira de bahía", "Cappasanta di baia"), "scallop", "#edbca5", "bay", 6),
  calicoScallop: shell(labels("Calico Scallop", "Vieira pintada", "Vieira moteada", "Cappasanta variegata"), "scallop", "#cd8158", "calico", 8, { accent: "#f8d6a8" }),
  giantCockle: shell(labels("Giant Cockle", "Berbigão gigante", "Berberecho gigante", "Cuore di mare gigante"), "cockle", "#e8d6a5", "giant", 8),
  pricklyCockle: shell(labels("Prickly Cockle", "Berbigão espinhoso", "Berberecho espinoso", "Cuore spinoso"), "cockle", "#c68a78", "prickly", 9),
  letteredOlive: shell(labels("Lettered Olive Shell", "Concha oliva", "Caracol oliva", "Oliva marina"), "olive", "#ba8958", "lettered", 10, { accent: "#654633" }),
  lightningWhelk: shell(labels("Lightning Whelk", "Búzio relâmpago", "Caracola relámpago", "Buccino fulmine"), "whelk", "#dfc6ae", "lightning", 12, { accent: "#80624d", rarity: "uncommon", spawn: spawn(["beach", "islet"], 4) }),
  moneyCowrie: shell(labels("Money Cowrie", "Búzio-moeda", "Caurí moneda", "Ciprea moneta"), "cowrie", "#ffe5b7", "money", 10),
  sandDollar: shell(labels("Sand Dollar", "Bolacha-do-mar", "Dólar de arena", "Dollaro della sabbia"), "sandDollar", "#e9dec4", "sand", 7),
  queenConch: rareShell(labels("Queen Conch", "Concha-rainha", "Caracola reina", "Conchiglia regina"), "queenConch", "#eda69a", "queen", 95, 45),
  chamberedNautilus: rareShell(labels("Chambered Nautilus", "Náutilo", "Nautilo", "Nautilo"), "nautilus", "#d9a46f", "chambered", 165, 80),
  rarePearl: rareShell(labels("Rare Pearl", "Pérola rara", "Perla rara", "Perla rara"), "pearl", "#fff0d5", "pearl", 135, 65),
  seaGlass: shell(labels("Sea Glass", "Vidro do mar", "Vidrio marino", "Vetro di mare"), "seaGlass", "#43b5a8", "green", 7),
  // Crabs are edible seafood traded at the fish market; frogs and lizards remain scenic.
  "crab-blue": crab(labels("Blue Crab", "Caranguejo azul", "Cangrejo azul", "Granchio blu"), "#3199e4", "blue"),
  "crab-yellow": crab(labels("Yellow Crab", "Caranguejo amarelo", "Cangrejo amarillo", "Granchio giallo"), "#f5c52e", "yellow"),
  "crab-red": crab(labels("Red Crab", "Caranguejo vermelho", "Cangrejo rojo", "Granchio rosso"), "#e64a35", "red"),
  "frog-green": critter(labels("Green Tree Frog", "Perereca-verde", "Rana arborícola verde", "Raganella verde"), "frog", "wetland", "#75bc43"),
  "frog-marsh": critter(labels("Marsh Frog", "Rã-do-brejo", "Rana de pantano", "Rana di palude"), "frog", "wetland", "#9c9251", { accent: "#c6b86f" }),
  "lizard-green": critter(labels("Green Anole", "Anolis-verde", "Anolis verde", "Anolide verde"), "lizard", "grove", "#6eae36"),
  "lizard-blue-tail": critter(labels("Blue-tailed Lizard", "Lagarto-de-cauda-azul", "Lagarto de cola azul", "Lucertola dalla coda blu"), "lizard", "grove", "#987447", { accent: "#3d8dda" }),
  // Nine historically or personally valuable finds, not arbitrary road litter.
  doubloon: relic(labels("Gold Doubloon", "Dobrão de ouro", "Doblón de oro", "Doblone d'oro"), "doubloon", "#d5aa3c", 190, 75, { worldSpawn: "treasure", sourceLabel: "Sandy clearings on small islands", spawn: spawn(["islet"], 1) }),
  silverPieceOfEight: relic(labels("Silver Piece of Eight", "Real de oito", "Real de a ocho", "Pezzo da otto"), "doubloon", "#aeb7b4", 145, 60, { accent: "#e5eeee" }),
  pirateMedallion: relic(labels("Old Ship Medallion", "Medalhão de navio", "Medallón de barco", "Medaglione navale"), "medallion", "#9b7745", 110, 50),
  goldIngotFragment: relic(labels("Gold Ingot Fragment", "Fragmento de lingote de ouro", "Fragmento de lingote de oro", "Frammento di lingotto d'oro"), "ingot", "#efb846", 210, 90),
  brassCompass: relic(labels("Antique Brass Compass", "Bússola de latão antiga", "Brújula de latón antigua", "Bussola antica in ottone"), "compass", "#ad8651", 125, 45, { worldSpawn: "treasure", sourceLabel: "Sandy clearings on small islands", spawn: spawn(["islet"], 1) }),
  goldWeddingRing: jewelry(labels("Lost Gold Wedding Ring", "Aliança de ouro perdida", "Alianza de oro perdida", "Fede d'oro smarrita"), "ring", "#eac045", 135, 35),
  gemstoneRing: jewelry(labels("Lost Emerald Ring", "Anel de esmeralda perdido", "Anillo de esmeralda perdido", "Anello di smeraldo smarrito"), "gemRing", "#dcb55c", 195, 55, { accent: "#3ca16c" }),
  silverBracelet: jewelry(labels("Silver Bracelet", "Pulseira de prata", "Pulsera de plata", "Bracciale d'argento"), "bracelet", "#c1cfce", 105, 25),
  lostWristwatch: jewelry(labels("Lost Wristwatch", "Relógio de pulso perdido", "Reloj de pulsera perdido", "Orologio da polso smarrito"), "watch", "#c4b28b", 125, 35),
  pearlPendant: jewelry(labels("Pearl Pendant", "Pingente de pérola", "Colgante de perla", "Ciondolo con perla"), "pendant", "#f1dcb5", 130, 35),
  // Everyday spares are low-value and the rare CATs live inside stockrooms.
  sparkPlug: salvage(labels("Spark Plug", "Vela de ignição", "Bujía", "Candela d’accensione"), "sparkPlug", "#adbac2", 8),
  chromeTrim: salvage(labels("Chrome Trim", "Friso cromado", "Moldura cromada", "Modanatura cromata"), "chromeTrim", "#a9bbc9", 12, { rarity: "uncommon", spawn: spawn(["garage"], 3) }),
  hubcap: salvage(labels("Hubcap", "Calota", "Tapacubos", "Copricerchio"), "hubcap", "#bac3cb", 10, { inventory: stack(5) }),
  brakePad: salvage(labels("Brake Pad", "Pastilha de freio", "Pastilla de freno", "Pastiglia freno"), "brakePad", "#656363", 9),
  oilFilter: salvage(labels("Oil Filter", "Filtro de óleo", "Filtro de aceite", "Filtro dell'olio"), "oilFilter", "#536b91", 8),
  alternator: salvage(labels("Alternator", "Alternador", "Alternador", "Alternatore"), "alternator", "#8f9693", 18, { rarity: "uncommon", spawn: spawn(["garage"], 3) }),
  wheelBearing: salvage(labels("Wheel Bearing", "Rolamento de roda", "Rodamiento de rueda", "Cuscinetto ruota"), "bearing", "#859595", 12),
  catalyticConverter: cat(labels("Catalytic Converter (CAT)", "Catalisador", "Convertidor catalítico", "Catalizzatore"), "#7d8c8b", 105, 45),
  catalyticConverterSport: cat(labels("Sport Catalytic Converter (CAT)", "Catalisador esportivo", "Catalizador deportivo", "Catalizzatore sportivo"), "#baa06e", 145, 70),
  catalyticConverterVintage: cat(labels("Vintage Catalytic Converter (CAT)", "Catalisador clássico", "Catalizador clásico", "Catalizzatore d'epoca"), "#9c7863", 185, 90),
  goldenFlamingo: find(labels("Golden Flamingo", "Flamingo dourado", "Flamenco dorado", "Fenicottero dorato"), "ornament", "🦩", {
    model: "flamingo", worldSpawn: "lawn", color: "#f2b33d", rarity:"rare", inventory:stack(5), sourceLabel: "Existing yard treasure hunt",
    uses: list("collect","display"), spawn: spawn(["lawn"],1),
  }),
  vintagePostcard: postcard(labels("Vintage Postcard", "Cartão-postal retrô", "Postal retro", "Cartolina vintage"), "classic", { model: "postcard", color: "#dfc593" }),
  holidayPostcard: postcard(labels("Holiday Postcard", "Cartão-postal natalino", "Postal navideña", "Cartolina natalizia"), "holiday", {
    rarity: "limited", spawn: spawn(["islet"], 3, { startsAt: "2026-12-24T00:00:00Z", endsAt: "2027-01-02T00:00:00Z" }),
  }),
  vintage45: find(labels("Vintage Vinyl Record", "Compacto de vinil retrô", "Sencillo de vinilo retro", "45 giri vintage"), "treasure", "💿", {
    model: "record", sourceLabel: "Retired prototype item", retired: true, color: "#48526a", rarity: "uncommon", inventory: stack(4), uses: list("display"),
  }),
  boardwalkTee: find(labels("Boardwalk Tee", "Camiseta do calçadão", "Camiseta del paseo", "Maglietta del lungomare"), "clothing", "👕", {
    subtype: "tee", inventory: wardrobe, buyFrom: list("clothes"), uses: list("wear"), sourceLabel: "Clothing shop interior only", price: 75,
    sinks: offers(offer("clothes", 75, 0, "wardrobe")), outfit: Object.freeze({topStyle:"tshirt",topColor:"#258b83",bottomStyle:"shorts",bottomColor:"#e1c79b"}),
  }),
  vintageDress: find(labels("Vintage Night-Out Dress", "Vestido de festa retrô", "Vestido de fiesta retro", "Abito da sera vintage"), "clothing", "👗", {
    subtype: "dress", model: "foldedDress", rarity: "rare", color: "#e879c6", inventory: wardrobe,
    buyFrom: list("clothes"), uses: list("wardrobeUnlock"), sourceLabel: "Clothing shop interior only", price: 165,
    sinks: offers(offer("clothes", 165, 0, "wardrobe")), outfit: Object.freeze({topStyle:"dress",topColor:"#bc3569"}),
  }),
  islandHawaiian: find(labels("Island Hawaiian Shirt", "Camisa havaiana", "Camisa hawaiana", "Camicia hawaiana"), "clothing", "👕", {
    subtype: "shirt", inventory: wardrobe, buyFrom: list("clothes"), uses: list("wear"), sourceLabel: "Clothing shop interior only", price: 110,
    sinks: offers(offer("clothes", 110, 0, "wardrobe")), outfit: Object.freeze({topStyle:"hawaiian",topColor:"#e58d58",patternColor:"#2b756a",bottomStyle:"shorts",bottomColor:"#375b77"}),
  }),
  coastalJacket: find(labels("Coastal Evening Jacket", "Jaqueta costeira", "Chaqueta costera", "Giacca costiera"), "clothing", "🧥", {
    subtype: "jacket", inventory: wardrobe, buyFrom: list("clothes"), uses: list("wear"), sourceLabel: "Clothing shop interior only", price: 180,
    sinks: offers(offer("clothes", 180, 0, "wardrobe")), outfit: Object.freeze({topStyle:"jacket",topColor:"#23334c",undershirtColor:"#ede5ca",bottomStyle:"pants",bottomColor:"#343039"}),
  }),
  marinaSundress: find(labels("Marina Sundress", "Vestido de verão da marina", "Vestido ligero de marina", "Vestito estivo marina"), "clothing", "👗", {
    subtype: "dress", inventory: wardrobe, buyFrom: list("clothes"), uses: list("wear"), sourceLabel: "Clothing shop interior only", price: 125,
    sinks: offers(offer("clothes", 125, 0, "wardrobe")), outfit: Object.freeze({topStyle:"sundress",topColor:"#e8b333",patternColor:"#f9e3ab"}),
  }),
  beachSwimsuit: find(labels("Beach Swimsuit", "Roupa de banho", "Traje de baño", "Costume da bagno"), "clothing", "👙", {
    subtype: "swim", inventory: wardrobe, buyFrom: list("clothes"), uses: list("wear"), sourceLabel: "Clothing shop interior only", price: 95,
    sinks: offers(offer("clothes", 95, 0, "wardrobe")), outfit: Object.freeze({topStyle:"bikiniTop",topColor:"#ef6457",bottomStyle:"bikiniBottom",bottomColor:"#d85f79"}),
  }),
  "xmas-velvet-kiss": find(labels("Velvet Kiss", "Beijo de veludo", "Beso de terciopelo", "Bacio di velluto"), "clothing", "👗", {
    subtype: "dress", rarity: "premium", color: "#a63b63", inventory: wardrobe,
    uses: list("wear"), previewOnly: true, offerChannel: "showroom", image: "/assets/showroom/xmas-velvet-kiss.webp",
  }),
  ...WILDLIFE_COLLECTION_ITEMS,
});

// The catalog, not client-supplied prices, controls every collection delivery.
export const COLLECTION_SINKS = Object.freeze(Object.fromEntries([...new Set(Object.values(COLLECTING_ITEMS)
  .flatMap(item => (item.sinks ?? []).map(s => s.id)))].map(id => [id, Object.freeze(Object.entries(COLLECTING_ITEMS)
  .flatMap(([itemId,item]) => (item.sinks ?? []).filter(s => s.id === id).map(s => Object.freeze({itemId,...s}))))])));
export function getCollectionSinkOffer(itemId, sinkId) {
  return Object.hasOwn(COLLECTING_ITEMS,itemId) ? COLLECTING_ITEMS[itemId].sinks?.find(s => s.id === sinkId) ?? null : null;
}
