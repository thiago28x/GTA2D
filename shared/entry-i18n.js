import { currentLanguage } from "./ui-locale.js";
import { ENTRY_COPY } from "./entry-copy.js";

export const ENTRY_LOCALES = { en: "en-US", pt: "pt-BR", es: "es", it: "it-IT" };

export const entryLanguage = currentLanguage;

export function entryUrl(path, language = entryLanguage()) {
  const url = new URL(path, location.href);
  url.searchParams.set("lang", ENTRY_LOCALES[language]);
  return url.href;
}


export function entryTranslator(section, language = entryLanguage()) {
  const column = language === "pt" ? 1 : language === "es" ? 2 : language === "it" ? 3 : 0;
  return (key, values = {}) => (Object.hasOwn(ENTRY_COPY[section], key) ? ENTRY_COPY[section][key][column] : undefined)
    ?.replace(/\{(\w+)\}/g, (match, name) => values[name] ?? match);
}

export function translateEntryPage(t, language = entryLanguage()) {
  document.documentElement.lang = ENTRY_LOCALES[language];
  document.title = t("doc");
  for (const node of document.querySelectorAll("[data-entry-text]")) {
    node.textContent = t(node.dataset.entryText);
  }
  for (const [field, attribute] of [["entryAria", "aria-label"], ["entryPlaceholder", "placeholder"]]) {
    const selector = field === "entryAria" ? "[data-entry-aria]" : "[data-entry-placeholder]";
    for (const node of document.querySelectorAll(selector)) node.setAttribute(attribute, t(node.dataset[field]));
  }
}
