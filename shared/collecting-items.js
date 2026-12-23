// Catalog data only. Existing shops, pickups, contacts and showroom do not
// consume these policies; preview with the isolated Items Lab first.
const labels = (en, pt, es, it) => Object.freeze({ en, "pt-BR": pt, es, it });
const list = (...values) => Object.freeze(values);
const stack = (max = 10) => Object.freeze({ kind: "stack", max });
const wardrobe = Object.freeze({ kind: "wardrobe", max: 0 });
const spawn = (regions, weight = 1, window = null) => Object.freeze({
  regions: Object.freeze(regions), weight, enabled: true, window: window && Object.freeze(window),
});
const find = (name, family, icon, options = {}) => Object.freeze({
  label: name.en, labels: name, family, icon, price: null, model: null,
  rarity: "common", inventory: stack(), buyFrom: list(), sellTo: list(),
  favorites: list(), uses: list(), spawn: null, ...options,
});

const conch = (name, color, variant) => find(name, "beach", "🐚", {
  group: "conch", model: "conch", worldSpawn: "shore", variant, color, inventory: stack(8), sellTo: list("baitShop"),
  uses: list("sell", "collect", "display"), spawn: spawn(["beach"], 4),
});
const postcard = (name, variant, options = {}) => find(name, "treasure", "🏝️", {
  group: "postcard", variant, inventory: stack(5), favorites: list("daydreamer"),
  sellTo: list("collector"), uses: list("collect", "display", "gift", "sell"), ...options,
});

const crab = (name, color, variant) => find(name, "beach", "🦀", {
  group: "crab", subtype: "crab", worldSpawn: "beach", model: "crab", variant, color,
  inventory: stack(10), uses: list("collect"), spawn: spawn(["beach"], 3),
});

const critter = (name, model, worldSpawn, color, options = {}) => find(name, "wildlife", model === "frog" ? "🐸" : "🦎", {
  group: model, subtype: model, model, worldSpawn, color, inventory: stack(10), uses: list("collect"),
  spawn: spawn([worldSpawn], 3), ...options,
});

const fruit = (name, icon, options = {}) => find(name, "fruit", icon, {
  subtype: "treeFruit", treeKind: "leafy", inventory: stack(10), sellTo: list("diner", "fruitStand"),
  favorites: list("foodie"), uses: list("eat", "cook", "gift", "sell"),
  spawn: spawn(["grove", "islet"], 4), ...options,
});

export const COLLECTING_ITEMS = Object.freeze({
  keyLime: fruit(labels("Key Lime", "Limão-galego", "Lima de los Cayos", "Lime delle Keys"), "🍋‍🟩", {
    color: "#9be34b", recipeOutput: "limeCooler", spawn: spawn(["grove", "islet"], 5),
  }),
  freshCoconut: fruit(labels("Fresh Coconut", "Coco fresco", "Coco fresco", "Cocco fresco"), "🥥", { treeKind: "palm", color: "#9c703d" }),
  mango: fruit(labels("Mango", "Manga", "Mango", "Mango"), "🥭", { color: "#f6a52a" }),
  guava: fruit(labels("Guava", "Goiaba", "Guayaba", "Guava"), "🍈", { color: "#f0a65e" }),
  banana: fruit(labels("Banana", "Banana", "Plátano", "Banana"), "🍌", { color: "#f9da4e" }),
  papaya: fruit(labels("Papaya", "Mamão", "Papaya", "Papaya"), "🍈", {
    color: "#ff8438", rarity: "uncommon", spawn: spawn(["grove", "islet"], 2),
  }),
  honeycomb: find(labels("Honeycomb chunk", "Pedaço de favo de mel", "Trozo de panal", "Pezzo di favo"), "pantry", "🍯", {
    model: "honeycomb", worldSpawn: "groveFind", color: "#d89523", buyFrom: list("honeyStand"), sellTo: list("honeyStand"), favorites: list("foodie"),
    uses: list("eat", "gift", "sell"), spawn: spawn(["grove"], 3),
  }),
  "conch-blue": conch(labels("Blue Conch", "Concha azul", "Caracola azul", "Conchiglia blu"), "#60a5fa", "blue"),
  "conch-orange": conch(labels("Orange Conch", "Concha laranja", "Caracola naranja", "Conchiglia arancione"), "#fb923c", "orange"),
  "conch-white": conch(labels("White Conch", "Concha branca", "Caracola blanca", "Conchiglia bianca"), "#f1f5f9", "white"),
  "crab-blue": crab(labels("Blue Crab", "Caranguejo azul", "Cangrejo azul", "Granchio blu"), "#3199e4", "blue"),
  "crab-yellow": crab(labels("Yellow Crab", "Caranguejo amarelo", "Cangrejo amarillo", "Granchio giallo"), "#f5c52e", "yellow"),
  "crab-red": crab(labels("Red Crab", "Caranguejo vermelho", "Cangrejo rojo", "Granchio rosso"), "#e64a35", "red"),
  "frog-green": critter(labels("Green Tree Frog", "Perereca-verde", "Rana arborícola verde", "Raganella verde"), "frog", "wetland", "#75bc43"),
  "frog-marsh": critter(labels("Marsh Frog", "Rã-do-brejo", "Rana de pantano", "Rana di palude"), "frog", "wetland", "#9c9251", { accent: "#c6b86f" }),
  "lizard-green": critter(labels("Green Anole", "Anolis-verde", "Anolis verde", "Anolide verde"), "lizard", "grove", "#6eae36"),
  "lizard-blue-tail": critter(labels("Blue-tailed Lizard", "Lagarto-de-cauda-azul", "Lagarto de cola azul", "Lucertola dalla coda blu"), "lizard", "grove", "#987447", { accent: "#3d8dda" }),
  seaGlass: find(labels("Sea Glass", "Vidro do mar", "Vidrio marino", "Vetro di mare"), "beach", "💎", {
    model: "seaGlass", worldSpawn: "shore", color: "#43b5a8", sellTo: list("outfitters"), favorites: list("daydreamer"), uses: list("gift", "sell", "display"),
    spawn: spawn(["beach", "islet"], 3),
  }),
  rarePearl: find(labels("Rare Pearl", "Pérola rara", "Perla rara", "Perla rara"), "beach", "🦪", {
    model: "pearl", worldSpawn: "shore", color: "#fff0d5", rarity: "rare", inventory: stack(3), favorites: list("quiet"), sellTo: list("collector"),
    uses: list("gift", "collect", "display", "sell"), spawn: spawn(["beach", "islet"], 1),
  }),
  sparkPlug: find(labels("Spark Plug", "Vela de ignição", "Bujía", "Candela d’accensione"), "salvage", "🔩", {
    model: "sparkPlug", worldSpawn: "garage", color: "#adbac2", sellTo: list("mechanic"), uses: list("serviceCredit", "sell"), spawn: spawn(["garage"], 5),
  }),
  chromeTrim: find(labels("Chrome Trim", "Friso cromado", "Moldura cromada", "Modanatura cromata"), "salvage", "🛞", {
    model: "chromeTrim", worldSpawn: "garage", color: "#a9bbc9", rarity: "uncommon", sellTo: list("mechanic"), favorites: list("competitor"),
    uses: list("cosmeticUnlock", "gift", "sell"), spawn: spawn(["garage", "islet"], 2),
  }),
  hubcap: find(labels("Hubcap", "Calota", "Tapacubos", "Copricerchio"), "salvage", "🛞", {
    model: "hubcap", worldSpawn: "garage", color: "#bac3cb", inventory: stack(5),
    sellTo: list("mechanic"), uses: list("collect", "sell"), spawn: spawn(["garage"], 4),
  }),
  doubloon: find(labels("Gold Doubloon", "Dobrão de ouro", "Doblón de oro", "Doblone d'oro"), "treasure", "🪙", {
    model: "doubloon", worldSpawn: "treasure", color: "#d5aa3c", rarity: "rare", inventory: stack(4),
    sellTo: list("collector"), uses: list("collect", "display", "sell"), spawn: spawn(["islet"], 1),
  }),
  goldenFlamingo: find(labels("Golden Flamingo", "Flamingo dourado", "Flamenco dorado", "Fenicottero dorato"), "ornament", "🦩", {
    model: "flamingo", worldSpawn: "lawn", color: "#f2b33d", rarity:"rare", inventory:stack(5),
    uses: list("collect","display"), spawn: spawn(["lawn"],1),
  }),
  vintagePostcard: postcard(labels("Vintage Postcard", "Cartão-postal retrô", "Postal retro", "Cartolina vintage"), "classic",
    { model: "postcard", worldSpawn: "treasure", color: "#dfc593", spawn: spawn(["islet"], 4) }),
  holidayPostcard: postcard(labels("Holiday Postcard", "Cartão-postal natalino", "Postal navideña", "Cartolina natalizia"), "holiday",
    { rarity: "limited", spawn: spawn(["islet"], 3, {
      startsAt: "2026-12-24T00:00:00Z", endsAt: "2027-01-02T00:00:00Z",
    }) }),
  vintage45: find(labels("Vintage 45", "Compacto de vinil retrô", "Sencillo de vinilo retro", "45 giri vintage"), "treasure", "💿", {
    model: "record", worldSpawn: "treasure", color: "#48526a", rarity: "uncommon", inventory: stack(4), sellTo: list("collector"),
    favorites: list("crateDigger"), uses: list("collect", "gift", "sell", "display"),
    spawn: spawn(["islet"], 3),
  }),
  boardwalkTee: find(labels("Boardwalk Tee", "Camiseta do calçadão", "Camiseta del paseo", "Maglietta del lungomare"), "clothing", "👕", {
    subtype: "tee", inventory: wardrobe, buyFrom: list("outfitters"), uses: list("wear"),
  }),
  vintageDress: find(labels("Vintage Night-Out Dress", "Vestido de festa retrô", "Vestido de fiesta retro", "Abito da sera vintage"), "clothing", "👗", {
    subtype: "dress", model: "foldedDress", worldSpawn: "treasure", rarity: "rare", color: "#e879c6", inventory: stack(1),
    buyFrom: list("outfitters"), favorites: list("carnival"), uses: list("wardrobeUnlock", "gift"),
    spawn: spawn(["islet"], 1),
  }),
  "xmas-velvet-kiss": find(labels("Velvet Kiss", "Beijo de veludo", "Beso de terciopelo", "Bacio di velluto"), "clothing", "👗", {
    subtype: "dress", rarity: "premium", color: "#a63b63", inventory: wardrobe,
    uses: list("wear"), previewOnly: true, offerChannel: "showroom",
    image: "/assets/showroom/xmas-velvet-kiss.webp",
  }),
});
