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
const language = browserMissionLanguage();
const known = new Map();
const templates = [];
const token = /\$\{(\w+)\}/g;
const vars = { cash: String.raw`([$][\d,.]+)`, number: String.raw`(\d+)`, car: "(.+?)", name: "(.+?)" };
function escapeRegex(text) {
  return text.replace(/[.*+?^$(){}|[\]\\]/g, "\\$&");
}
for (const [english, pt, es, it] of VICE_KEY_MISSION_COPY) {
  const matches = [...english.matchAll(token)];
  if (!matches.length) {
    known.set(english, { pt, es, it });
    continue;
  }
  let pattern = "^", offset = 0;
  for (const match of matches) {
    pattern += escapeRegex(english.slice(offset, match.index)) + (vars[match[1]] ?? "(.+?)");
    offset = match.index + match[0].length;
  }
  pattern += escapeRegex(english.slice(offset)) + "$";
  templates.push({ regex: new RegExp(pattern), keys: matches.map(m => m[1]), pt, es, it });
}

export function viceKeyText(english, locale = language) {
  if ((locale !== "pt" && locale !== "es" && locale !== "it") || typeof english !== "string") return english;
  const exact = known.get(english);
  if (exact) return exact[locale];
  for (const template of templates) {
    const match = template.regex.exec(english);
    if (!match) continue;
    const values = Object.fromEntries(template.keys.map((key, i) => [key, match[i + 1]]));
    return template[locale].replace(token, (original, key) => values[key] ?? original);
  }
  return english;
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
        ...translateFields(objective, ["label"]),
        ...(objective.options ? { options: objective.options.map(o => translateFields(o, ["label"])) } : {}),
      } },
    } : {}),
    ...(state.travisScene ? { travisScene: translateFields(state.travisScene, ["line"]) } : {}),
    ...(state.storyReaction ? { storyReaction: translateFields(state.storyReaction, ["line"]) } : {}),
    ...(state.respraySms ? { respraySms: translateFields(state.respraySms, ["text"]) } : {}),
    ...(state.taxiSms ? { taxiSms: translateFields(state.taxiSms, ["text"]) } : {}),
  };
}
