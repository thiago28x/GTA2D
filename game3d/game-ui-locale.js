import { overrideTranslationRows } from "../shared/translation-overrides.js";
import { BOOT_COPY } from "./boot-copy.js";
import { currentLanguage, makeUiTranslator, normalizeUiLanguage, translateStaticUi, UI_LANGUAGE_STORAGE_KEY } from "../shared/ui-locale.js";
import { GAME_UI_COPY } from "./game-ui-copy.js";
import { GAME_SERVICE_COPY } from "./game-service-copy.js";
import { CASINO_COPY } from "./casino-copy.js";
import {LANDMARK_GAME_COPY} from "../shared/landmark-copy.js";
import { GAME_EXTRA_COPY } from "./game-extra-copy.js";
import { GAME_MAP_COPY } from "./game-map-copy.js";
import { NPC_UI_COPY } from "./npc-ui-copy.js";
import { NPC_JOB_COPY_ROWS } from "../shared/npc-jobs.js";
import { WORLD_SOCIAL_COPY_ROWS } from "../shared/world-social.js";
import { COMPANION_LINES } from "../shared/companion-copy.js";
import { setMissionLanguage, viceKeyText } from "./vice-key-mission-i18n.js";
import { gamePage } from "./mobile-orientation.js";

export let GAME_LANGUAGE = currentLanguage();
const LOCALES = ["pt", "es", "it"];
const copy = overrideTranslationRows("game", [...BOOT_COPY, ...GAME_UI_COPY, ...GAME_SERVICE_COPY, ...CASINO_COPY, ...LANDMARK_GAME_COPY, ...GAME_EXTRA_COPY, ...GAME_MAP_COPY, ...NPC_UI_COPY, ...NPC_JOB_COPY_ROWS, ...WORLD_SOCIAL_COPY_ROWS,
  ...Object.values(COMPANION_LINES)]);
const exact = makeUiTranslator(copy);
const reverse = new Map(); // translated -> english (first row wins)
for (const [source, pt, es, it] of copy) {
  for (const translated of [pt, es, it]) {
    if (translated && translated !== source && !reverse.has(translated)) reverse.set(translated, source);
  }
}
const token = /\$\{(\w+)\}/g;
const escape = value => value.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&");
function templatePattern(text) {
  let pattern = "^", offset = 0;
  for (const m of text.matchAll(token)) {
    pattern += escape(text.slice(offset, m.index)) + "(.+?)";
    offset = m.index + m[0].length;
  }
  return new RegExp(pattern + escape(text.slice(offset)) + "$");
}
const templates = copy.flatMap(([source, pt, es, it]) => {
  if (![...source.matchAll(token)].length) return [];
  const row = { pt, es, it };
  return [{
    source, ...row,
    patterns: { en: templatePattern(source), pt: templatePattern(pt), es: templatePattern(es), it: templatePattern(it) },
  }];
});

const cache = { en: new Map(), pt: new Map(), es: new Map(), it: new Map() };

// Accepts English or any already-translated string, so switching language
// live can re-translate text that is already on screen.
export function gameText(source, locale = GAME_LANGUAGE) {
  if (typeof source !== "string" || !Object.hasOwn(cache, locale)) return source;
  const translated = cache[locale].get(source);
  if (translated !== undefined) return translated;
  const result = translate(source, locale);
  if (cache[locale].size >= 800) cache[locale].clear();
  cache[locale].set(source, result);
  return result;
}

function translate(source, locale) {
  if (typeof source !== "string") return source;
  const english = reverse.get(source) ?? source;
  if (locale === "en") {
    if (english !== source) return english;
    const restored = viceKeyText(source, "en");
    return restored !== source ? restored : templateText(source, "en") ?? source;
  }
  if (!LOCALES.includes(locale)) return source;
  const translated = exact(english, locale);
  if (translated !== english) return translated;
  return templateText(source, locale) ?? viceKeyText(source, locale);
}

function templateText(source, locale) {
  for (const template of templates) {
    for (const from of ["en", ...LOCALES]) {
      if (!template.patterns[from].test(source)) continue;
      const match = template.patterns[from].exec(source);
      const fromKeys = [...(from === "en" ? template.source : template[from]).matchAll(token)].map(m => m[1]);
      const values = Object.fromEntries(fromKeys.map((key, i) => [key, match[i + 1]]));
      const target = locale === "en" ? template.source : template[locale];
      return target.replace(token, (part, key) => values[key] ?? part);
    }
  }
  return null;
}

export function translateGameMarkup(scope) {
  translateStaticUi(scope, gameText, GAME_LANGUAGE);
}

export function syncLiveGameLanguageUrl(view,language){
  const locale=normalizeUiLanguage(language);
  if(!view || !locale)return;
  // An explicit parameter chooses the initial language. An in-game switch
  // must not leave dynamic panels or the touch wrapper pinned to that old
  // parameter, and never changes other join/preview arguments.
  for(const page of new Set([view,gamePage(view)])){
    try{
      const url=new URL(page.location.href);
      if(url.searchParams.has("lang") && url.searchParams.get("lang")!==locale){
        url.searchParams.set("lang",locale);
        page.history.replaceState(page.history.state,"",url.href);
      }
    }catch{}
  }
}

// Switch language in place: future gameText/viceKeyText calls and the
// saved choice update immediately, listeners re-render their panels,
// and the caller re-translates the visible markup. No page refresh.
export function setGameLanguage(next) {
  const language = normalizeUiLanguage(next);
  if (!language || language === GAME_LANGUAGE) return GAME_LANGUAGE;
  GAME_LANGUAGE = language;
  setMissionLanguage(language);
  try { globalThis.localStorage?.setItem(UI_LANGUAGE_STORAGE_KEY, language); } catch {}
  syncLiveGameLanguageUrl(globalThis.window,language);
  if (globalThis.document) {
    document.documentElement.lang = language === "pt" ? "pt-BR" : language === "it" ? "it-IT" : language;
  }
  globalThis.dispatchEvent?.(new CustomEvent("turbo-language-change", { detail: { language } }));
  return GAME_LANGUAGE;
}

export function displayLocale() {
  return { pt: "pt-BR", es: "es-419", it: "it-IT" }[GAME_LANGUAGE] || "en-US";
}
