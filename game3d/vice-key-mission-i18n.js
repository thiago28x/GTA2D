import { overrideTranslationRows } from "../shared/translation-overrides.js";
import { VICE_KEY_MISSION_COPY } from "./vice-key-mission-copy.js";

// Match the existing landing-page locale precedence, including its saved setting.
export function detectMissionLanguage({ search, saved, browser = [], server } = {}) {
  const normalize = (value) => /^(pt|es|it|en)(?:[-_]|$)/i.exec(value ?? "")?.[1].toLowerCase();
  const explicit = normalize(new URLSearchParams(search).get("lang")) || normalize(saved);
  if (explicit) return explicit;
  const browserHit = browser.map(normalize).find(Boolean);
  const serverHit = normalize(server);
  return (browserHit !== "en" && browserHit) || serverHit || browserHit || "en";
}

function browserMissionLanguage() {
  let saved;
  try { saved = globalThis.localStorage?.getItem("turboViceLang.v2"); } catch {}
  const nav = globalThis.navigator;
  return detectMissionLanguage({
    search: globalThis.location?.search, saved,
    browser: nav?.languages?.length ? nav.languages : [nav?.language],
    server: globalThis.__GAME_CONFIG__?.lang,
  });
}

/** Exact English keys keep new or workshop-edited copy in English until translated. */
let language = browserMissionLanguage();

export function setMissionLanguage(next) {
  if (["en", "pt", "es", "it"].includes(next)) language = next;
  return language;
}

const LOCALES = ["pt", "es", "it"];
const known = new Map(); // english -> { pt, es, it }
const reverse = new Map(); // translated -> english (first row wins)
const templates = []; // { english, keys, pt, es, it, patterns: { en, pt, es, it } }
const token = /\$\{(\w+)\}/g;
const vars = { cash: String.raw`([$][\d,.]+)`, number: String.raw`(\d+)`, car: "(.+?)", name: "(.+?)" };
function escapeRegex(text) {
  return text.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&");
}
function templatePattern(text) {
  let pattern = "^", offset = 0;
  for (const match of text.matchAll(token)) {
    pattern += escapeRegex(text.slice(offset, match.index)) + (vars[match[1]] ?? "(.+?)");
    offset = match.index + match[0].length;
  }
  return new RegExp(pattern + escapeRegex(text.slice(offset)) + "$");
}
for (const [english, pt, es, it] of overrideTranslationRows("missions", VICE_KEY_MISSION_COPY)) {
  const row = { pt, es, it };
  for (const locale of LOCALES) if (row[locale] && !reverse.has(row[locale])) reverse.set(row[locale], english);
  if (![...english.matchAll(token)].length) {
    known.set(english, row);
    continue;
  }
  const keys = [...english.matchAll(token)].map(m => m[1]);
  templates.push({
    english, keys, ...row,
    patterns: { en: templatePattern(english), pt: templatePattern(pt), es: templatePattern(es), it: templatePattern(it) },
  });
}

function fill(text, values) {
  return text.replace(token, (original, key) => values[key] ?? original);
}

// Accepts English or any already-translated string, so switching language
// live can re-translate text that is already on screen.
export function viceKeyText(text, locale = language) {
  if (typeof text !== "string" || (locale !== "en" && !LOCALES.includes(locale))) return text;
  const english = known.has(text) ? text : reverse.get(text);
  if (english) return locale === "en" ? english : known.get(english)[locale];
  for (const template of templates) {
    for (const from of ["en", ...LOCALES]) {
      const match = template.patterns[from].exec(text);
      if (!match) continue;
      // Template keys follow the English order; translated templates may
      // reorder placeholders, so map captures by that locale's key order.
      const fromKeys = [...(from === "en" ? template.english : template[from]).matchAll(token)].map(m => m[1]);
      const values = Object.fromEntries(fromKeys.map((key, i) => [key, match[i + 1]]));
      return fill(locale === "en" ? template.english : template[locale], values);
    }
  }
  return text;
}

// Localize presentation only; mission IDs, protocol, user overrides and saved progress stay intact.
export function localizeViceKeyMissionState(state, locale = language) {
  if (!state || locale === "en") return state;
  const translateFields = (obj, fields) => {
    if (!obj) return obj;
    let translated = obj;
    for (const key of fields) {
      const text = viceKeyText(obj[key], locale);
      if (text !== obj[key]) {
        if (translated === obj) translated = { ...obj };
        translated[key] = text;
      }
    }
    return translated;
  };
  const { run } = state;
  const objective = run?.objective;
  return {
    ...state,
    ...(Array.isArray(state.catalog) ? { catalog: state.catalog.map(m => translateFields(m, ["title", "briefing", "preview"])) } : {}),
    ...(objective ? {
      run: { ...run, objective: {
        ...translateFields(objective, ["label", "eventSms"]),
        ...(objective.options ? { options: objective.options.map(o => translateFields(o, ["label"])) } : {}),
        ...(objective.interaction ? { interaction: translateFields(objective.interaction, ["line"]) } : {}),
      } },
    } : {}),
    ...(state.travisScene ? { travisScene: translateFields(state.travisScene, ["line"]) } : {}),
    ...(state.storyReaction ? { storyReaction: translateFields(state.storyReaction, ["line"]) } : {}),
    ...(state.respraySms ? { respraySms: translateFields(state.respraySms, ["text"]) } : {}),
    ...(state.taxiSms ? { taxiSms: translateFields(state.taxiSms, ["text"]) } : {}),
  };
}
