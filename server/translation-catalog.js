import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { TRANSLATION_LANGUAGES } from "../shared/translation-overrides.js";
import { BOOT_COPY } from "../game3d/boot-copy.js";
import { GAME_UI_COPY } from "../game3d/game-ui-copy.js";
import { GAME_SERVICE_COPY } from "../game3d/game-service-copy.js";
import { CASINO_COPY } from "../game3d/casino-copy.js";
import { LANDMARK_GAME_COPY } from "../shared/landmark-copy.js";
import { GAME_EXTRA_COPY } from "../game3d/game-extra-copy.js";
import { GAME_MAP_COPY } from "../game3d/game-map-copy.js";
import { NPC_UI_COPY } from "../game3d/npc-ui-copy.js";
import { VICE_KEY_MISSION_COPY } from "../game3d/vice-key-mission-copy.js";
import { COMPANION_LINES } from "../shared/companion-copy.js";
import { COMPANION_UI_COPY } from "../shared/companion-ui-copy.js";
import { DATE_SOCIAL_ACTIONS } from "../shared/date-social.js";
import { SHOP_COPY } from "../shared/auto-shop-i18n-copy.js";
import { ENTRY_COPY } from "../shared/entry-copy.js";
import { SHOWROOM_COPY } from "../shared/showroom-copy.js";
import { SHOWROOM_ITEMS_COPY } from "../shared/showroom-items-copy.js";
import { LANDING_COPY } from "../shared/landing-copy.js";
import { LOBBY_COPY } from "../shared/lobby-copy.js";
import { PROPERTY_MARKET_COPY } from "../shared/property-market-copy.js";
import { copy as HOME_GUEST_COPY } from "../game3d/home-guest-copy.js";
import { copy as HOME_SEAT_COPY } from "../game3d/home-seat-copy.js";
import { copy as WAIFU_COPY } from "../game3d/waifu-copy.js";
import { COLLECTING_ITEMS } from "../shared/collecting-items.js";
import { ITEMS } from "../shared/items-catalog.js";
import { words as COLLECTION_COPY } from "../game3d/collecting-ui-copy.js";

const decode = s => s.replace(/&(#x[a-f0-9]+|#\d+|amp|apos|quot|lt|gt|nbsp);/gi, (all, e) => {
  if (e[0] === "#") {
    const n = e[1] === "x" ? parseInt(e.slice(2), 16) : Number(e.slice(1));
    return n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : all;
  }
  return ({ amp: "&", apos: "'", quot: '"', lt: "<", gt: ">", nbsp: " " })[e] ?? all;
});
const normalize = s => decode(s.replace(/<(?!br\s*\/?>)[^>]*>/gi, "").replace(/\s+/g, " ").trim())
  .replace(/\s*<br\s*\/?>\s*/gi, "<br>");

// English heading, markup/attribute text, and dynamic fallback literals stay
// authoritative in their original landing files. No evaluating browser code.
export function landingEnglish(html, runtime, auth = "", authRoutes = "") {
  const english = Object.create(null);
  for (const [, key, , value] of runtime.matchAll(/I18N\.t\(\s*['"]([a-zA-Z0-9_]+)['"]\s*,\s*(['"])((?:\\.|(?!\2)[^\\\r\n])*)\2/g)) {
    english[key] = value.replace(/\\(['"\\])/g, "$1");
  }
  for (const [, key, value] of auth.matchAll(/error:\s*"([a-z_]+)",\s*message:\s*"([^"]+)"/g)) {
    english["authError_" + key] ??= value;
  }
  const rateLimit = authRoutes.match(/err\(429, "rate_limited", "([^"]+)"/)?.[1];
  if (rateLimit) english.authError_rate_limited = rateLimit;
  for (const [, , key, value] of runtime.matchAll(/authFailure\(\w+,\s*(['"])([a-zA-Z0-9_]+)\1,\s*'([^']+)'\)/g)) {
    english[key] ??= value;
  }
  english.docTitle = normalize(html.match(/<title>([^<]*)<\/title>/i)?.[1] ?? "");
  english.metaDesc = normalize(html.match(/<meta\s+name="description"\s+content="([^"]*)"/i)?.[1] ?? "");
  for (const [, , key, source] of html.matchAll(/<([\w-]+)\b[^<>]*\sdata-i18n(?:-html)?="([^"]+)"[^<>]*>([\s\S]*?)<\/\1>/gi)) {
    if (source.trim()) english[key] = normalize(source);
  }
  const attrs = { aria: "aria-label", placeholder: "placeholder", alt: "alt", roledescription: "aria-roledescription" };
  for (const [tag] of html.matchAll(/<[\w-]+\b[^<>]*\sdata-i18n-[a-z]+="[^"]+"[^<>]*>/gi)) {
    for (const [, kind, key] of tag.matchAll(/\sdata-i18n-(aria|placeholder|alt|roledescription)="([^"]+)"/gi)) {
      const source = tag.match(new RegExp('\\s' + attrs[kind] + '="([^"]*)"'))?.[1];
      if (source) english[key] = decode(source);
    }
  }
  return english;
}

export function createTranslationCatalog(root) {
  const rows = new Map();
  function add(group, section, key, [source, ...values]) {
    if (typeof source !== "string" || !source || !values.some(v => typeof v === "string" && v)) return;
    const id = createHash("sha256").update(JSON.stringify([group, key])).digest("hex").slice(0, 32);
    const defaults = Object.fromEntries(TRANSLATION_LANGUAGES.map((lang, i) => [lang, values[i] ?? ""]));
    rows.set(id, { id, group, section, key, source, defaults, htmlBreak: group === "landing" && key === "footer" });
  }
  const exact = (group, section, table) => {
    for (const row of table) add(group, section, row[0], row);
  };
  const keyed = (group, section, table) => {
    for (const [key, row] of Object.entries(table)) add(group, section, key, row);
  };
  const column = (group, section, english, table) => {
    for (const [key, source] of Object.entries(english)) {
      add(group, section, key, [source, ...TRANSLATION_LANGUAGES.map(lang => table[lang]?.[key])]);
    }
  };
  // Keep row ordering identical to the exact-match game translator.
  exact("game", "Game UI", BOOT_COPY);
  exact("game", "Game UI", GAME_UI_COPY);
  exact("game", "Game services", GAME_SERVICE_COPY);
  exact("game", "Lucky Tide casino", CASINO_COPY);
  exact("game", "Landmark interiors", LANDMARK_GAME_COPY);
  exact("game", "Game UI", GAME_EXTRA_COPY);
  exact("game", "Map and editor", GAME_MAP_COPY);
  exact("game", "Street NPCs", NPC_UI_COPY);
  exact("game", "Companion dialogue", Object.values(COMPANION_LINES));
  exact("missions", "Mission dialogue and objectives", VICE_KEY_MISSION_COPY);
  exact("shop", "Afterhours Mod Shop", SHOP_COPY);
  const sections = { lobby: "Lobby", setup: "Character setup", features: "Feature requests", payments: "Payments", auth: "Sign-in" };
  for (const [section, table] of Object.entries(ENTRY_COPY)) keyed("entry:" + section, sections[section] ?? section, table);
  keyed("showroom", "Showroom", SHOWROOM_COPY);
  keyed("showroom-items", "Showroom", SHOWROOM_ITEMS_COPY);
  keyed("home-guests", "Home visits", HOME_GUEST_COPY);
  keyed("home-seats", "Home visits", HOME_SEAT_COPY);
  keyed("waifu", "Waifu contacts", WAIFU_COPY);
  keyed("collecting", "Bag and collecting", COLLECTION_COPY);
  for (const [key, item] of Object.entries({ ...ITEMS, ...COLLECTING_ITEMS })) {
    if (item.labels) add("item-names", "Item names", key,
      [item.labels.en ?? item.label, item.labels["pt-BR"], item.labels.es, item.labels.it]);
  }
  keyed("property", "Vice Homes", PROPERTY_MARKET_COPY);
  keyed("companions", "Companion UI", COMPANION_UI_COPY);
  keyed("companions", "Companion UI", Object.fromEntries(Object.entries(DATE_SOCIAL_ACTIONS)
    .map(([id, action]) => ["social_" + id, action.copy])));
  column("lobby", "Lobby", LOBBY_COPY.en, LOBBY_COPY);
  const html = readFileSync(resolve(root, "landing.html"), "utf8");
  const runtime = readFileSync(resolve(root, "shared/landing-page.js"), "utf8");
  const auth = readFileSync(resolve(root, "server/auth/auth-service.js"), "utf8");
  const authRoutes = readFileSync(resolve(root, "server/http/auth-routes.js"), "utf8");
  column("landing", "Landing page", landingEnglish(html, runtime, auth, authRoutes), LANDING_COPY);
  const ranks = Object.fromEntries([...new Set(Object.values(LANDING_COPY).flatMap(l => Object.keys(l.ranks)))].map(rank => [rank, rank]));
  column("ranks", "Landing page", ranks, Object.fromEntries(Object.entries(LANDING_COPY).map(([lang, l]) => [lang, l.ranks])));
  return rows;
}
