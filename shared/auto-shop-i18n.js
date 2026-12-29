import { overrideTranslationRows } from "./translation-overrides.js";
import { currentLanguage, makeUiTranslator, translateStaticUi } from "./ui-locale.js";
import { SHOP_COPY } from "./auto-shop-i18n-copy.js";

const translate = makeUiTranslator(overrideTranslationRows("shop", SHOP_COPY));
export const shopLanguage = currentLanguage;

export function shopText(source, values, locale = shopLanguage()) {
  const message = translate(source, locale);
  return values ? message.replace(/\{(\w+)\}/g, (token, key) =>
    Object.hasOwn(values, key) ? values[key] : token) : message;
}

export function localizeShopPage(doc) {
  const locale = shopLanguage();
  doc.documentElement.lang = locale === "pt" ? "pt-BR" : locale;
  if (locale !== "en") translateStaticUi(doc.body, translate, locale);
}
