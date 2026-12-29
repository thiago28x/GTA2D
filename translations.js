const $ = id => document.getElementById(id);
const language = $("language"), search = $("search"), list = $("list"), count = $("count"), more = $("more");
const status = $("save-status");
const pages = new Map();
let active, limit = 40, loadSequence = 0;
const pageSize = 40;
const endpoint = "/admin/translations";
const folded = value => value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
const draft = row => row.draft ?? row.value;
const dirty = row => draft(row) !== row.value;

function summarize() {
  const all = [...pages.values()].flatMap(page => page.rows);
  const pending = all.filter(row => row.saving || row.timer).length;
  const errors = all.filter(row => row.kind === "error").length;
  status.textContent = errors ? errors + (errors === 1 ? " edit not saved" : " edits not saved")
    : pending ? "Saving…" : all.some(row => row.kind === "saved") ? "All changes saved" : "";
  status.dataset.kind = errors ? "error" : pending ? "pending" : "saved";
}

function mark(row, text, kind) {
  row.message = text;
  row.kind = kind;
  if (row.indicator?.isConnected) {
    row.indicator.textContent = text;
    row.indicator.dataset.kind = kind;
  }
  summarize();
}

function schedule(row) {
  clearTimeout(row.timer);
  row.timer = null;
  if (dirty(row) && !row.saving) row.timer = setTimeout(() => void save(row), 350);
  mark(row, row.saving || row.timer ? "Saving…" : "Saved", row.saving || row.timer ? "pending" : "saved");
}

async function save(row) {
  clearTimeout(row.timer);
  row.timer = null;
  if (row.saving || !dirty(row) || row.kind === "error") return;
  row.saving = true;
  const sent = draft(row);
  mark(row, "Saving…", "pending");
  try {
    const response = await fetch(endpoint, {
      method: "PATCH", cache: "no-store", credentials: "same-origin", keepalive: true,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: row.id, locale: row.locale, value: sent, revision: row.revision }),
      signal: AbortSignal.timeout(12000),
    });
    const data = await response.json();
    if (response.status === 409) {
      row.revision = data.revision;
      row.value = data.value;
      if (data.value !== sent) throw new Error(data.message);
    } else if (!response.ok) {
      throw new Error(data.message || "Could not save. Change this field again to retry.");
    } else {
      row.revision = data.revision;
      row.value = data.value;
    }
    row.saving = false;
    if (dirty(row)) schedule(row);
    else { row.draft = null; mark(row, "Saved", "saved"); }
  } catch (error) {
    row.saving = false;
    mark(row, error.name === "Error" && error.message !== "Failed to fetch" ? error.message :
      "Could not save. Change this field again to retry.", "error");
  }
}

function field(labelText, value, readonly, locale) {
  const label = document.createElement("label");
  label.textContent = labelText;
  const input = document.createElement("textarea");
  input.value = value;
  input.rows = value.length > 105 ? 3 : 1;
  input.readOnly = readonly;
  input.lang = locale;
  if (!readonly) input.maxLength = 3000;
  label.append(input);
  return [label, input];
}

function render() {
  if (!active) { list.replaceChildren(); more.hidden = true; return; }
  const q = folded(search.value.trim());
  const rows = active.rows.filter(row => !q || row.index.includes(q) || folded(draft(row)).includes(q));
  count.textContent = rows.length.toLocaleString() + (rows.length === 1 ? " translation" : " translations");
  more.hidden = rows.length <= limit;
  list.replaceChildren(...rows.slice(0, limit).map(row => {
    const item = document.createElement("article");
    item.className = "row";
    const info = document.createElement("div"); info.className = "row-meta";
    const section = document.createElement("span"); section.textContent = row.section;
    const indicator = document.createElement("span"); indicator.textContent = row.message ?? "";
    indicator.dataset.kind = row.kind ?? ""; row.indicator = indicator;
    info.append(section, indicator);
    const columns = document.createElement("div"); columns.className = "columns";
    const [left] = field("English · original", row.source, true, "en");
    const [right, input] = field(active.name, draft(row), false, row.locale === "pt" ? "pt-BR" : row.locale);
    const changed = () => { row.draft = input.value; schedule(row); };
    input.addEventListener("input", event => { if (!event.isComposing) changed(); });
    input.addEventListener("compositionend", changed);
    input.addEventListener("change", () => void save(row));
    columns.append(left, right);
    item.append(info, columns);
    return item;
  }));
}

async function load() {
  const sequence = ++loadSequence;
  const locale = language.value;
  limit = pageSize;
  active = pages.get(locale);
  if (active) { render(); return; }
  count.textContent = "Loading…";
  render();
  try {
    const response = await fetch(endpoint + "?lang=" + locale, { cache: "no-store", credentials: "same-origin", signal: AbortSignal.timeout(12000) });
    const body = await response.json();
    if (sequence !== loadSequence) return;
    if (!response.ok) throw new Error(body.message || "Could not load translations.");
    active = { name: language.selectedOptions[0].textContent, rows: body.rows.map(row => ({
      ...row, locale, index: folded(row.section + "\n" + row.source),
    })) };
    pages.set(locale, active);
    render();
  } catch (error) {
    if (sequence === loadSequence) count.textContent = error.name === "TimeoutError" ?
      "Could not load translations. Refresh to retry." : error.message;
  }
}

language.addEventListener("change", load);
search.addEventListener("input", () => { limit = pageSize; render(); });
more.addEventListener("click", () => { limit += pageSize; render(); });
addEventListener("pagehide", () => {
  for (const page of pages.values()) for (const row of page.rows) if (row.timer) void save(row);
});
void load();
