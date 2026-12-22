export const UI_LANGUAGE_STORAGE_KEY = "turboViceLang.v2";

export function normalizeUiLanguage(value) {
  return /^(pt|es|it|en)(?:[-_]|$)/i.exec(value ?? "")?.[1].toLowerCase();
}

export function detectUiLanguage({ search, saved, browser = [], server } = {}) {
  const explicit = normalizeUiLanguage(new URLSearchParams(search).get("lang")) || normalizeUiLanguage(saved);
  if (explicit) return explicit;
  const browserHit = browser.map(normalizeUiLanguage).find(Boolean);
  return (browserHit !== "en" && browserHit) || normalizeUiLanguage(server) || browserHit || "en";
}

export function currentLanguage() {
  let saved;
  try { saved = globalThis.localStorage?.getItem(UI_LANGUAGE_STORAGE_KEY); } catch {}
  const nav = globalThis.navigator;
  return detectUiLanguage({
    search: globalThis.location?.search, saved,
    browser: nav?.languages?.length ? nav.languages : [nav?.language],
    server: globalThis.__GAME_CONFIG__?.lang,
  });
}

export function makeUiTranslator(rows) {
  const copy = new Map(rows.map(([source, pt, es, it]) => [source, { pt, es, it }]));
  return (source, locale = currentLanguage()) => copy.get(source)?.[locale] ?? source;
}

// Use on static markup only. It preserves keycaps, spans, icons and numeric HUD nodes.
export function translateStaticUi(scope, translate, locale = currentLanguage()) {
  const ignored = "script, style, svg, [data-no-localize], .dev-only";
  const doc = scope.ownerDocument ?? scope;
  const walker = doc.createTreeWalker(scope, globalThis.NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.parentElement?.closest(ignored)) continue;
    const source = node.nodeValue.trim();
    if (!source) continue;
    const translated = translate(source.replace(/\s+/g, " "), locale);
    if (translated !== source.replace(/\s+/g, " ")) node.nodeValue = node.nodeValue.replace(source, translated);
  }
  const attrs = ["aria-label", "title", "alt", "placeholder"];
  for (const el of scope.querySelectorAll(attrs.map(attr => "[" + attr + "]").join(","))) {
    if (el.closest(ignored)) continue;
    for (const attr of attrs) {
      const source = el.getAttribute(attr);
      if (source) el.setAttribute(attr, translate(source, locale));
    }
  }
}
