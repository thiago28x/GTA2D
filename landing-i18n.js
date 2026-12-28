import { LANDING_COPY } from "./shared/landing-copy.js";
import { translationText } from "./shared/translation-overrides.js";
// Landing page translations: English (default, in the HTML), Português
// (Brasil) and Español. Language pick order: ?lang= override, saved choice
// (footer switcher), then the browser's language list, with the server's
// Accept-Language as a cross-check — a pt/es signal from either source wins
// over a default-English navigator (in-app WebViews report en-US even on
// pt-BR phones). Anything else falls back to English.
// Static copy is tagged with data-i18n="key" in landing.html; dynamic
// strings in the page script go through TurboI18n.t(key, englishFallback).
(function () {


  function normalize(code) {
    if (!code) return null;
    var c = String(code).toLowerCase();
    if (c.indexOf("pt") === 0) return "pt";
    if (c.indexOf("es") === 0) return "es";
    if (c.indexOf("it") === 0) return "it";
    if (c.indexOf("en") === 0) return "en";
    return null;
  }

  // v2 key: the old "turboViceLang" key could hold a stale "en" from a
  // one-off switcher click, which then overrode browser detection forever.
  var SAVED_KEY = "turboViceLang.v2";

  function detect() {
    try {
      var q = new URLSearchParams(location.search).get("lang");
      if (normalize(q)) return normalize(q);
    } catch (e) { /* ignore */ }
    try {
      var saved = localStorage.getItem(SAVED_KEY);
      if (normalize(saved)) return normalize(saved);
    } catch (e) { /* ignore */ }
    var langs = navigator.languages && navigator.languages.length
      ? navigator.languages : [navigator.language];
    var navHit = null;
    for (var i = 0; i < langs.length; i++) {
      navHit = normalize(langs[i]);
      if (navHit) break;
    }
    var serverHit = normalize(window.__GAME_CONFIG__ && window.__GAME_CONFIG__.lang);
    if (navHit && navHit !== "en") return navHit;
    if (serverHit && serverHit !== "en") return serverHit;
    return navHit || serverHit || "en";
  }

  var lang = detect();
  var baseline = LANDING_COPY[lang] || null;
  var dict = baseline && Object.fromEntries(Object.entries(baseline).map(([key, value]) =>
    [key, key === "ranks" ? value : translationText("landing", key, lang, value)]));

  function t(key, fallback) {
    return translationText("landing", key, lang, (dict && dict[key]) || fallback);
  }

  function apply() {
    document.documentElement.lang = lang === "pt" ? "pt-BR" : lang;
    if (!dict) return; // English is already in the HTML.
    if (dict.docTitle) document.title = dict.docTitle;
    var meta = document.querySelector('meta[name="description"]');
    if (meta && dict.metaDesc) meta.setAttribute("content", dict.metaDesc);
    document.querySelectorAll("[data-i18n]").forEach(function (el) {
      var v = dict[el.getAttribute("data-i18n")];
      if (v) el.textContent = v;
    });
    document.querySelectorAll("[data-i18n-html]").forEach(function (el) {
      var v = dict[el.getAttribute("data-i18n-html")];
      if (v) el.innerHTML = v;
    });
    document.querySelectorAll("[data-i18n-placeholder]").forEach(function (el) {
      var v = dict[el.getAttribute("data-i18n-placeholder")];
      if (v) el.setAttribute("placeholder", v);
    });
    document.querySelectorAll("[data-i18n-aria]").forEach(function (el) {
      var v = dict[el.getAttribute("data-i18n-aria")];
      if (v) el.setAttribute("aria-label", v);
    });
    document.querySelectorAll("[data-i18n-roledescription]").forEach(function (el) {
      var v = dict[el.getAttribute("data-i18n-roledescription")];
      if (v) el.setAttribute("aria-roledescription", v);
    });
    document.querySelectorAll("[data-i18n-alt]").forEach(function (el) {
      var v = dict[el.getAttribute("data-i18n-alt")];
      if (v) el.setAttribute("alt", v);
    });
  }

  window.TurboI18n = {
    lang: lang,
    locale: lang === "pt" ? "pt-BR" : lang === "es" ? "es" : lang === "it" ? "it-IT" : "en-US",
    t: t,
    rank: function (title) {
      return translationText("ranks", title, lang, dict?.ranks?.[title] || title);
    },
    setLang: function (code) {
      var next = normalize(code);
      if (!next) return;
      try { localStorage.setItem(SAVED_KEY, next); } catch (e) { /* ignore */ }
      var url = new URL(location.href);
      url.searchParams.set("lang", next === "pt" ? "pt-BR" : next);
      location.href = url.toString();
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", apply);
  } else {
    apply();
  }
})();
