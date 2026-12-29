import { readFileSync, writeFileSync, renameSync, unlinkSync } from "node:fs";
import { randomUUID } from "node:crypto";

export function createTranslationStore({ sql, path }) {
  if (sql) return {
    async list() {
      return sql`SELECT id, locale, value, revision FROM translation_overrides`;
    },
    async save({ id, locale, value, revision }) {
      const saved = revision === 0
        ? await sql`INSERT INTO translation_overrides (id, locale, value, revision)
            VALUES (${id}, ${locale}, ${value}, 1) ON CONFLICT DO NOTHING RETURNING revision`
        : await sql`UPDATE translation_overrides SET value = ${value}, revision = revision + 1
            WHERE id = ${id} AND locale = ${locale} AND revision = ${revision} RETURNING revision`;
      if (saved.length) return { ok: true, id, locale, value, revision: saved[0].revision };
      const [current] = await sql`SELECT value, revision FROM translation_overrides WHERE id = ${id} AND locale = ${locale}`;
      return { ok: false, id, locale, ...current };
    },
  };
  function list() {
    try {
      const rows = JSON.parse(readFileSync(path, "utf8"));
      if (!Array.isArray(rows)) throw new Error("Invalid local translation file");
      return rows;
    } catch (error) {
      if (error.code === "ENOENT") return [];
      throw error;
    }
  }
  return {
    list,
    save({ id, locale, value, revision }) {
      const rows = list();
      const index = rows.findIndex(row => row.id === id && row.locale === locale);
      const current = rows[index];
      if ((current?.revision ?? 0) !== revision) return { ok: false, id, locale, ...current };
      const next = { id, locale, value, revision: revision + 1 };
      if (index < 0) rows.push(next);
      else rows[index] = next;
      const tmp = path + "." + randomUUID() + ".tmp";
      try {
        writeFileSync(tmp, JSON.stringify(rows) + "\n", { flag: "wx", mode: 0o600 });
        renameSync(tmp, path);
      } finally {
        try { unlinkSync(tmp); } catch (error) { if (error.code !== "ENOENT") throw error; }
      }
      return { ok: true, ...next };
    },
  };
}
