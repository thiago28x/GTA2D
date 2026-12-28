import { TRANSLATION_LANGUAGES } from "../../shared/translation-overrides.js";
import { readJson } from "./util.js";

export const TRANSLATION_ROUTE = "/admin/translations";
const MANAGED_TOKEN = /\$?\{\w+\}|%[sd]|<br\s*\/?>/gi;
const tokens = value => [...value.matchAll(MANAGED_TOKEN)].map(match =>
  /^<br/i.test(match[0]) ? "<br>" : match[0]).sort().join("\0");

export function validateTranslation(row, locale, value) {
  if (!row || !TRANSLATION_LANGUAGES.includes(locale) || typeof value !== "string" ||
    !value.trim() || value.length > 3000 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)) {
    return "Enter a translation between 1 and 3,000 characters.";
  }
  const plain = row.htmlBreak ? value.replace(/<br\s*\/?>/gi, "") : value;
  // Runtime copy is plain text. The landing footer alone contains authored
  // line-break tags. No arbitrary attributes, markup or script are accepted.
  if (/[<>]/.test(plain)) return "Use plain text; HTML is not allowed.";
  const original = row.defaults[locale] || row.source;
  if (tokens(value) !== tokens(original)) return "Keep placeholders and formatting tokens unchanged.";
  return null;
}

function publicState(records, catalog) {
  const data = Object.create(null);
  for (const rec of records.values()) {
    const row = catalog.get(rec.id);
    if (!row || rec.value === row.defaults[rec.locale] || validateTranslation(row, rec.locale, rec.value)) continue;
    data[row.group] ??= Object.create(null);
    data[row.group][row.key] ??= Object.create(null);
    data[row.group][row.key][rec.locale] = rec.value;
  }
  // The serialization is inserted into an HTML script element. Never allow
  // a saved string or an authored source key to end the script.
  return Object.keys(data).length ? JSON.stringify(data).replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029") : "";
}

export async function createTranslationRoutes(catalog, repository) {
  const records = new Map();
  const recordKey = (id, lang) => id + ":" + lang;
  for (const record of await repository.list()) records.set(recordKey(record.id, record.locale), record);
  let snapshot = publicState(records, catalog);
  const json = (body, status = 200) =>
    Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

  async function handle(req, url, { local, admin, origin }) {
    if (url.pathname !== TRANSLATION_ROUTE) return null;
    if (!local && !admin) return json({ message: "Open Admin and sign in first." }, 401);
    if (req.method === "GET") {
      const locale = url.searchParams.get("lang");
      if (!TRANSLATION_LANGUAGES.includes(locale)) return json({ message: "Pick a language." }, 400);
      return json({ rows: [...catalog.values()].map(row => {
        const record = records.get(recordKey(row.id, locale));
        const value = record && !validateTranslation(row, locale, record.value) ? record.value : row.defaults[locale];
        return { id: row.id, section: row.section, source: row.source, value, revision: record?.revision ?? 0 };
      }) });
    }
    if (req.method !== "PATCH") return json({ message: "Method not allowed." }, 405);
    if (req.headers.get("origin") !== origin ||
      ["cross-site", "same-site"].includes(req.headers.get("sec-fetch-site"))) {
      return json({ message: "Open the editor on this server to edit translations." }, 403);
    }
    if (req.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
      return json({ message: "Expected JSON." }, 415);
    }
    const { value: body, bad } = await readJson(req);
    if (bad) return json({ message: "Invalid or oversized edit." }, 400);
    const { id, locale, value, revision } = body;
    const row = catalog.get(id);
    if (!row || !Number.isSafeInteger(revision) || revision < 0) return json({ message: "Unknown translation." }, 400);
    const validation = validateTranslation(row, locale, value);
    if (validation) return json({ message: validation }, 400);
    const saved = await repository.save({ id, locale, value, revision });
    const key = recordKey(id, locale);
    // Concurrent responses cannot rewind the active HTML snapshot.
    if (typeof saved.revision === "number" && saved.revision >= (records.get(key)?.revision ?? 0)) {
      records.set(key, saved);
      snapshot = publicState(records, catalog);
    }
    if (!saved.ok) return json({
      message: "This field was edited elsewhere. Edit again to save your version.",
      revision: saved.revision ?? 0,
      value: saved.value ?? row.defaults[locale],
    }, 409);
    return json({ revision: saved.revision, value: saved.value });
  }
  return { handle, snapshot: () => snapshot };
}
