import { routeMenuKey } from "./menu-keys.js";

// Shared paint controls. The caller owns authorization, saving, preview and payment.
export const PAINT_SWATCHES = Object.freeze([
  ["petrol", "Petrol teal", 650, "Deep blue-green.", "#087c83"],
  ["coral", "Vice coral", 650, "Late-night neon red.", "#f24d62"],
  ["violet", "Ultraviolet", 900, "Saturated electric purple.", "#713be6"],
  ["cream", "Bone white", 650, "Warm ivory.", "#f1dfb7"],
  ["black", "Midnight ink", 650, "Blue-black.", "#151e30"],
  ["yellow", "Mango", 800, "Bright sunset gold.", "#ffb21a"],
  ["pink", "Bubblegum", 900, "Hot Miami pink.", "#f063b8"],
].map(Object.freeze));
const extras = [["Steel blue", "#51798c"], ["Cherry red", "#af433c"], ["Mud brown", "#76513a"],
  ["Forest green", "#446348"], ["Concrete grey", "#8d8e85"]];
const colors = [...PAINT_SWATCHES.map(([, label,,, color]) => [label, color]), ...extras];
const amount = new Intl.NumberFormat("en-US");
let instance = 0;
const node = (doc, tag, name, content) => {
  const n = doc.createElement(tag);
  if (name) n.className = name;
  if (content !== undefined) n.textContent = content;
  return n;
};
const button = (doc, name, content) => {
  const b = node(doc, "button", name, content);
  b.type = "button";
  return b;
};
export const normalizePaintHex = value => {
  const trimmed = typeof value === "string" ? value.trim() : "";
  return /^#?[\da-f]{6}$/i.test(trimmed) ? "#" + trimmed.replace(/^#/, "").toLowerCase() : null;
};
export function createPaintPicker(doc, {color, id, label = "Custom color", onColor} = {}) {
  const input = node(doc, "input");
  input.type = "color";
  if (id) input.id = id;
  input.setAttribute("aria-label", label);
  input.value = normalizePaintHex(color) ?? "#808080";
  input.addEventListener("input", () => onColor?.(input.value));
  return input;
}
function addStyle(doc) {
  if (doc.getElementById("mod-shop-paint-style")) return;
  const link = node(doc, "link");
  link.id = "mod-shop-paint-style";
  link.rel = "stylesheet";
  link.href = new URL("./respray-paint-menu.css", import.meta.url).href;
  doc.head.append(link);
}
export function mountPaintMenu(root, options = {}) {
  const doc = root.ownerDocument;
  addStyle(doc);
  const id = "mod-paint-" + ++instance;
  const wrap = node(doc, "div", "mod-paint-layer");
  wrap.dataset.shop = options.theme === "afterhours" ? "afterhours" : "pay-n-spray";
  const panel = node(doc, "section", "mod-paint-panel");
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "true");
  panel.setAttribute("aria-labelledby", id);
  const sign = node(doc, "div", "mod-paint-eyebrow", "VICE KEY  •  BODYWORK");
  const title = node(doc, "h2", "mod-paint-title", options.title ?? "Pay ’n Spray");
  title.id = id;
  const subtitle = node(doc, "p", "mod-paint-subtitle",
    options.subtitle ?? "Fresh paint. No questions.");
  const paletteTitle = node(doc, "p", "mod-paint-label", "Off-the-shelf colors");
  const palette = node(doc, "div", "mod-paint-palette");
  palette.setAttribute("role", "group");
  palette.setAttribute("aria-label", "Off-the-shelf colors");
  const custom = node(doc, "div", "mod-paint-custom");
  const customTitle = node(doc, "span", "", "Mix any color");
  const hex = node(doc, "input", "mod-paint-hex");
  hex.type = "text";
  hex.maxLength = 7;
  hex.autocomplete = "off";
  hex.spellcheck = false;
  hex.setAttribute("aria-label", "Six-digit paint hex color");
  const picker = createPaintPicker(doc, {color: options.color, onColor: next => change(next)});
  const cost = node(doc, "div", "mod-paint-cost");
  const costLabel = node(doc, "span", "", "Paint job");
  const costValue = node(doc, "strong", "", "Waiting for quote…");
  cost.append(costLabel, costValue);
  const notice = node(doc, "p", "mod-paint-notice");
  notice.setAttribute("role", "status");
  notice.hidden = true;
  const actions = node(doc, "div", "mod-paint-actions");
  const cancel = button(doc, "mod-paint-cancel", "Cancel");
  const confirm = button(doc, "mod-paint-confirm", "Confirm paint");
  cancel.setAttribute("aria-keyshortcuts", "Escape");
  confirm.setAttribute("aria-keyshortcuts", "E");
  const shortcuts = node(doc, "p", "mod-paint-shortcuts");
  const escKey = node(doc, "kbd", "", "Esc");
  const confirmKey = node(doc, "kbd", "", "E");
  shortcuts.append(escKey, " Cancel ", confirmKey, " Confirm");
  actions.append(cancel, confirm);
  custom.append(customTitle, picker, hex);
  panel.append(sign, title, subtitle, paletteTitle, palette, custom, cost, notice, actions, shortcuts);
  wrap.append(panel);
  root.append(wrap);
  const previousFocus = doc.activeElement;
  let color = normalizePaintHex(options.color) ?? "#808080";
  let quote = null, busy = false, destroyed = false, valid = true;
  const swatches = colors.map(([name, value]) => {
    const s = button(doc, "mod-paint-swatch");
    s.style.setProperty("--swatch", value);
    // The gameplay shell skins every button globally. Preserve the actual
    // paint sample while that surrounding theme or our stylesheet loads.
    s.style.setProperty("background-color", value, "important");
    s.title = name;
    s.setAttribute("aria-label", name);
    s.addEventListener("click", () => change(value));
    s.dataset.color = value;
    palette.append(s);
    return s;
  });
  function syncButton() {
    confirm.disabled = busy || quote === null || !valid;
    const name = colors.find(([, value]) => value === color)?.[0] ?? color.toUpperCase();
    confirm.textContent = busy ? "Sending." : valid
      ? "Confirm " + name + (quote ? " $" + amount.format(quote.price) : "")
      : "Enter a valid color";
  }
  function setQuote(next) {
    if (destroyed) return;
    quote = typeof next?.price === "number" && Number.isSafeInteger(next.price) && next.price >= 0
      ? {price: next.price, story: next.story === true} : null;
    costValue.textContent = quote ? "$" + amount.format(quote.price) : "Waiting for quote…";
    syncButton();
  }
  function setBusy(value) {
    if (destroyed) return;
    busy = Boolean(value);
    panel.setAttribute("aria-busy", String(busy));
    for (const control of [hex, picker, cancel, ...swatches]) control.disabled = busy;
    syncButton();
  }
  function setColor(next, {keepHex = false} = {}) {
    if (destroyed) return;
    const c = normalizePaintHex(next);
    if (!c) return;
    color = c;
    valid = true;
    hex.removeAttribute("aria-invalid");
    picker.value = color;
    if (!keepHex) hex.value = color.toUpperCase();
    panel.style.setProperty("--chosen-paint", color);
    for (const swatch of swatches) swatch.setAttribute("aria-pressed", String(swatch.dataset.color === color));
    syncButton();
  }
  function setError(message) {
    if (destroyed) return;
    notice.textContent = message || "";
    notice.hidden = !message;
  }
  function change(next, keepHex = false) {
    if (busy || destroyed) return;
    setColor(next, {keepHex});
    setError("");
    options.onPreview?.(color);
  }
  function close() { if (!busy && !destroyed) options.onCancel?.(); }
  async function apply() {
    if (confirm.disabled || destroyed) return;
    setBusy(true);
    setError("");
    try {
      const answer = await options.onConfirm?.(color);
      if (answer === false || answer?.ok === false) setError(answer?.error || "The paint job could not be completed. Try again.");
    } catch (err) {
      setError(err?.message || "The paint job could not be completed. Try again.");
    } finally {
      setBusy(false);
    }
  }
  picker.addEventListener("change", () => {
    if (picker.value !== color) change(picker.value);
  });
  hex.addEventListener("input", () => {
    if (busy) return;
    const value = normalizePaintHex(hex.value);
    if (value) change(value, true);
    else {
      valid = false;
      hex.setAttribute("aria-invalid", "true");
      syncButton();
    }
  });
  hex.addEventListener("blur", () => {
    if (valid) hex.value = color.toUpperCase();
  });
  cancel.addEventListener("click", close);
  confirm.addEventListener("click", apply);
  const keyLayer = [{open: () => !destroyed, close, confirm: apply}];
  const menuKeys = event => routeMenuKey(event, keyLayer);
  doc.defaultView?.addEventListener("keydown", menuKeys);
  panel.addEventListener("keydown", event => {
    if (event.key === "Enter" && event.target === hex) {
      event.preventDefault();
      if (valid && !event.repeat) apply();
    } else if (event.key === "Tab") {
      const controls = [...panel.querySelectorAll("button:not(:disabled), input:not(:disabled)")];
      const first = controls[0], last = controls.at(-1);
      if (event.shiftKey && doc.activeElement === first) {
        event.preventDefault(); last?.focus();
      } else if (!event.shiftKey && doc.activeElement === last) {
        event.preventDefault(); first?.focus();
      }
    }
  });
  setColor(color);
  setQuote(options.quote);
  confirm.focus({preventScroll: true});
  return {setQuote, setColor, setError, setBusy, cancel: close, confirm: apply, destroy() {
    if (destroyed) return;
    destroyed = true;
    doc.defaultView?.removeEventListener("keydown", menuKeys);
    wrap.remove();
    if (previousFocus?.isConnected) previousFocus.focus({preventScroll: true});
  }};
}
