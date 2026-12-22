import { currentLanguage, makeUiTranslator, translateStaticUi } from "../shared/ui-locale.js";
import { GAME_UI_COPY } from "./game-ui-copy.js";
import { GAME_SERVICE_COPY } from "./game-service-copy.js";
import { GAME_EXTRA_COPY } from "./game-extra-copy.js";
import { GAME_MAP_COPY } from "./game-map-copy.js";
import { NPC_UI_COPY } from "./npc-ui-copy.js";
import { viceKeyText } from "./vice-key-mission-i18n.js";

export const GAME_LANGUAGE = currentLanguage();
const copy = [...GAME_UI_COPY, ...GAME_SERVICE_COPY, ...GAME_EXTRA_COPY, ...GAME_MAP_COPY, ...NPC_UI_COPY];
const exact = makeUiTranslator(copy);
const token = /\$\{(\w+)\}/g;
const escape = value => value.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&");
const templates = copy.flatMap(([source, pt, es, it]) => {
  const matches = [...source.matchAll(token)];
  if (!matches.length) return [];
  let pattern = "^", offset = 0;
  for (const m of matches) {
    pattern += escape(source.slice(offset, m.index)) + "(.+?)";
    offset = m.index + m[0].length;
  }
  const prefix = source.slice(0, matches[0].index);
  return [{ prefix, regex: new RegExp(pattern + escape(source.slice(offset)) + "$"), keys: matches.map(m => m[1]), pt, es, it }];
});

const cache = { pt: new Map(), es: new Map(), it: new Map() };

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
  if (typeof source !== "string" || (locale !== "pt" && locale !== "es" && locale !== "it")) return source;
  const translated = exact(source, locale);
  if (translated !== source) return translated;
  for (const template of templates) {
    if (!source.startsWith(template.prefix)) continue;
    const match = template.regex.exec(source);
    if (!match) continue;
    const substitutions = Object.fromEntries(template.keys.map((key, i) => [key, match[i + 1]]));
    return template[locale].replace(token, (part, key) => substitutions[key] ?? part);
  }
  return viceKeyText(source, locale);
}

export function translateGameMarkup(scope) {
  if (GAME_LANGUAGE !== "en") translateStaticUi(scope, gameText, GAME_LANGUAGE);
}

export function displayLocale() {
  return { pt: "pt-BR", es: "es-419", it: "it-IT" }[GAME_LANGUAGE] || "en-US";
}
