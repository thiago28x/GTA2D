# Translation editor

Open **Admin → Translations** (/translations.html). The same Google admin
session is used on production; the direct local dev server follows its existing
local-admin access rules. Pick Brazilian Portuguese, Spanish, or Italian and
type in the field next to the English original. Input saves after a brief pause
or when leaving the field. No save button or confirmation dialog. Reopening
the player page gets the saved copy; already-open pages keep their original
snapshot until refreshed. Search matches English, current translation, or section.

English is the fixed source. Many runtime translators use its exact text as
their lookup key. Edits affect only the selected language; they do not modify
mission IDs, active player data, authorization, pricing, or source files.
Placeholders must be retained. Plain text is required, except the landing
footer's existing line break. Concurrent edits to the same field are detected;
the UI keeps the typed text and shows that it was not saved.

Production uses the existing Postgres instance (migration 027). Local
memory-mode dev stores edits atomically in the gitignored
.translation-overrides.local.json at the repo root. That data is not
auto-promoted to production. Type the shipped translation back into the
field to restore it.

The catalog is assembled from the existing authored dictionaries by
server/translation-catalog.js. It includes core game, missions, NPC and
companion dialogue, collecting item names, public entry pages, and store/home
UI. Untranslated hardcoded text, unused keys without active English copy,
developer tool strings outside those catalogs, generated text, and player text
are not treated as authored translations. Register new localization dictionaries
with the catalog and apply overrides in their runtime lookups.
