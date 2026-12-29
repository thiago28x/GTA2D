// The HTML shell supplies only saved overrides; bundled English keys stay stable.
export const TRANSLATION_LANGUAGES = Object.freeze(["pt", "es", "it"]);
export const TRANSLATION_COLUMNS = Object.freeze(["en", ...TRANSLATION_LANGUAGES]);

export function translationText(group, key, locale, fallback) {
  const language = typeof locale === "string" ? locale.toLowerCase().split(/[-_]/)[0] : null;
  if (!TRANSLATION_LANGUAGES.includes(language)) return fallback;
  const entries = globalThis.__TRANSLATION_OVERRIDES__?.[group];
  return entries && Object.hasOwn(entries, key) ? entries[key]?.[language] ?? fallback : fallback;
}

export function translationRow(group, key, locale, row) {
  const language = typeof locale === "string" ? locale.toLowerCase().split(/[-_]/)[0] : "en";
  return translationText(group, key, language, row?.[TRANSLATION_COLUMNS.indexOf(language)] ?? row?.[0]);
}

export function overrideTranslationRows(group, rows) {
  if (!globalThis.__TRANSLATION_OVERRIDES__?.[group]) return rows;
  return rows.map(([source, ...values]) => [source, ...TRANSLATION_LANGUAGES.map((lang, i) =>
    translationText(group, source, lang, values[i]))]);
}
