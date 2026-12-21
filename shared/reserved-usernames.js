// Usernames that impersonate a named NPC are reserved. The player is a
// separate person in the cast's story, so nobody signs up as Luana Carrera
// (or LuanaCaminos, Luan4_Caminos, xXLuanaCarreraXx, CarreraLuana, ...).
// Current cast/local names are derived from the registry so future NPCs are
// covered automatically; aliases cover the cast's previous names and the
// originals they parody, which are equally impersonating.
import registryData from "../data/npcs.json" with { type: "json" };

const LEET = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t", 8: "b", "@": "a", $: "s" };

/** "Luan4_Caminos" -> ["luana", "caminos"]; repeats collapsed ("Luuana" -> "luana"). */
export function normalizeNameParts(value) {
  return String(value || "")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[0134578@$]/g, (c) => LEET[c])
    .replace(/ph/g, "f")
    .split(/[^a-z]+/)
    .filter(Boolean)
    .map((part) => part.replace(/(.)\1+/g, "$1"));
}

const normalizeJoined = (value) => normalizeNameParts(value).join("");

// Previous cast names (pre-rename) and the originals they parody.
const ALIAS_FULL_NAMES = [
  "Jake Duval", "Luana Caminos", "Carl Hampton", "Bobby Ice", "Dre King",
  "Bia Lux", "Raul Batista", "Carlos Johnson", "Nico Belic", "Mike Townsend",
  "Frank Clinton", "Travis Philips", "Claudio Speed", "Lancelot Dance",
  "Ramon Belic", "Lester Crust", "Lamarr Davis", "Ken Rosenburger",
  "Jason Duval", "Lucia Caminos", "Brian Heder", "Cal Hampton", "Boobie Ike",
  "DreQuan Priest", "Bae Luxe", "Raul Bautista", "Tommy Vercetti",
  "Carl Johnson", "CJ Johnson", "Niko Bellic", "Michael De Santa",
  "Michael Townley", "Franklin Clinton", "Trevor Philips", "Claude Speed",
  "Lance Vance", "Roman Bellic", "Lester Crest", "Lamar Davis", "Big Smoke",
  "Ken Rosenberg", "Big Vape",
];

// Distinctive single names: blocked anywhere inside a username. Common
// first names alone (Jake, Luana, Stephanie, Marta, Luna...) stay allowed;
// it is the full identity that is reserved.
const ALIAS_MONONYMS = [
  "redban", "roxie", "roxy", "catarina", "catalina", "lancelot",
  "alvarez",
];

const STAFF_EXACT = new Set(["admin", "administrator", "moderator", "official"]);

function patternsForFullName(name) {
  const parts = normalizeNameParts(name);
  if (parts.length < 2) return [];
  const [first, ...rest] = parts;
  return [
    parts.join(""),                    // luanacarrera
    [...parts].reverse().join(""),     // carreraluana
    first[0] + rest.join(""),          // lcarrera
    rest.join("") + first[0],          // carreral
  ];
}

const RESERVED_PATTERNS = new Set([
  ...registryData.npcs
    .filter((n) => n.tier >= 1)
    .flatMap((n) => patternsForFullName(n.name)),
  ...ALIAS_FULL_NAMES.flatMap(patternsForFullName),
  ...ALIAS_MONONYMS.map(normalizeJoined),
  "turbovice",
]);

export function isReservedUsername(username) {
  const joined = normalizeJoined(username);
  if (!joined) return false;
  if (STAFF_EXACT.has(joined)) return true;
  for (const pattern of RESERVED_PATTERNS) {
    if (joined.includes(pattern)) return true;
  }
  return false;
}
