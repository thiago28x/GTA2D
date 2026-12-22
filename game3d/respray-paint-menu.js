import { gameText as t } from "./game-ui-locale.js";
import { routeMenuKey } from "./menu-keys.js";

import { RESPRAY_PAINTS, RESPRAY_TIERS, getResprayPaintById } from "../shared/respray-paints.js";

const amount = new Intl.NumberFormat("en-US");
let instance = 0;
const node = (doc, tag, name, content) => {
  const n = doc.createElement(tag);
  if (name) n.className = name;
  if (content !== undefined) n.textContent = t(content);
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
  const panel = node(doc, "section", "mod-paint-panel");
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-modal", "true");
  panel.setAttribute("aria-labelledby", id);
  const title = node(doc, "h2", "mod-paint-title", options.title ?? "Pay 'n Spray");
  title.id = id;
  const storyNote = options.quote?.story
    ? node(doc, "p", "mod-paint-subtitle", "Travis covered this one. Pick any standard color.")
    : null;
  const stock = node(doc, "div", "mod-paint-current");
  const chip = node(doc, "span", "mod-paint-current-chip");
  chip.setAttribute("aria-hidden", "true");
  const current = node(doc, "span", "mod-paint-current-label");
  stock.append(chip, current);
  const tiers = node(doc, "div", "mod-paint-tiers");
  // The custom mixer is not mounted in Pay 'N Spray. Afterhours still uses createPaintPicker.
  const cost = node(doc, "div", "mod-paint-cost");
  const balanceRow = node(doc, "div", "mod-paint-cost-row");
  const balanceValue = node(doc, "strong", "mod-paint-balance");
  balanceRow.append(node(doc, "span", "", "Cash balance"), balanceValue);
  const priceRow = node(doc, "div", "mod-paint-cost-row");
  const costLabel = node(doc, "span", "", "Paint job");
  const costValue = node(doc, "strong", "", "Select a paint");
  priceRow.setAttribute("aria-live", "polite");
  priceRow.append(costLabel, costValue);
  cost.append(balanceRow, priceRow);
  const notice = node(doc, "p", "mod-paint-notice");
  notice.setAttribute("role", "status");
  notice.hidden = true;
  const actions = node(doc, "div", "mod-paint-actions");
  const cancel = button(doc, "mod-paint-cancel", "Cancel");
  const confirm = button(doc, "mod-paint-confirm", "Choose a paint");
  cancel.setAttribute("aria-keyshortcuts", "Escape");
  confirm.setAttribute("aria-keyshortcuts", "E");
  const shortcuts = node(doc, "p", "mod-paint-shortcuts");
  shortcuts.append(node(doc, "kbd", "", "Esc"), " " + t("Cancel") + " ", node(doc, "kbd", "", "E"), " " + t("Confirm"));
  actions.append(cancel, confirm);
  panel.append(title);
  if (storyNote) panel.append(storyNote);
  panel.append(stock, tiers, cost, notice, actions, shortcuts);
  wrap.append(panel);
  const previousFocus = doc.activeElement;
  root.append(wrap);
  const color = normalizePaintHex(options.color) ?? "#808080";
  const finish = options.finish ?? "stock";
  const original = RESPRAY_PAINTS.find(paint => paint.color === color && paint.finish === finish);
  let selected = null, busy = false, destroyed = false;
  const swatches = new Map();
  const prices = options.quote?.prices ?? {};
  const availablePrice = id => Object.hasOwn(prices, id) && Number.isSafeInteger(prices[id]) && prices[id] >= 0 ? prices[id] : null;
  const cash = price => "$" + amount.format(price);
  const costText = price => price === 0 ? t("Free") : cash(price);
  let balance;
  function setBalance(value) {
    const next = Number.isFinite(value) ? value : null;
    if (balance === next || destroyed) return;
    balance = next;
    balanceValue.textContent = t(balance === null ? "Unavailable" : cash(balance));
  }
  setBalance(options.balance);
  for (const tier of RESPRAY_TIERS) {
    const paints = RESPRAY_PAINTS.filter(paint => paint.tier === tier.id && availablePrice(paint.id) !== null);
    if (!paints.length) continue;
    const group = node(doc, "section", "mod-paint-tier");
    group.dataset.tier = tier.id;
    const header = node(doc, "div", "mod-paint-tier-header");
    const priceList = paints.map(paint => availablePrice(paint.id));
    const min = Math.min(...priceList), max = Math.max(...priceList);
    header.append(node(doc, "h3", "", tier.name),
      node(doc, "span", "", min === max ? costText(min) : cash(min) + "–" + cash(max)));
    const palette = node(doc, "div", "mod-paint-palette");
    palette.setAttribute("role", "group");
    palette.setAttribute("aria-label", t(tier.name));
    for (const paint of paints) {
      const s = button(doc, "mod-paint-swatch");
      s.style.setProperty("--swatch", paint.color);
      s.style.setProperty("background-color", paint.color, "important");
      s.title = t(paint.name) + " · " + costText(availablePrice(paint.id));
      s.setAttribute("aria-label", s.title);
      s.dataset.paintId = paint.id;
      s.dataset.color = paint.color;
      s.dataset.finish = paint.finish;
      s.addEventListener("click", () => selectPaint(paint.id));
      palette.append(s);
      swatches.set(paint.id, s);
    }
    group.append(header, palette);
    tiers.append(group);
  }
  function render() {
    const price = selected ? availablePrice(selected.id) : null;
    confirm.disabled = busy || price === null;
    stock.dataset.finish = selected?.finish ?? finish;
    stock.style.setProperty("--swatch", selected?.color ?? color);
    const coatingLabel = ({ matte: "Matte", metallic: "Metalflake", pearl: "Pearl", chrome: "Chrome" })[finish];
    current.textContent = selected ? t("Preview:") + " " + t(selected.name)
      : t("Current paint:") + " " + (t(original?.name) ?? color.toUpperCase() + (coatingLabel ? " / " + t(coatingLabel) : ""));
    costValue.textContent = t(price === null ? "Select a paint" : costText(price));
    confirm.textContent = t(busy ? "Sending." : selected && price !== null
      ? t("Confirm") + " " + t(selected.name) + (price === 0 ? " " + t("(free)") : " " + cash(price)) : "Choose a paint");
    for (const [paintId, swatch] of swatches) swatch.setAttribute("aria-pressed", String(paintId === selected?.id));
  }
  function setBusy(value) {
    if (destroyed) return;
    busy = Boolean(value);
    panel.setAttribute("aria-busy", String(busy));
    for (const control of [cancel, ...swatches.values()]) control.disabled = busy;
    render();
  }
  function setError(message) {
    if (destroyed) return;
    notice.textContent = t(message) || "";
    notice.hidden = !message;
  }
  function selectPaint(paintId, force = false) {
    if ((!force && busy) || destroyed || availablePrice(paintId) === null) return;
    selected = getResprayPaintById(paintId);
    if (!selected) return;
    render();
    setError("");
    options.onPreview?.(selected.color, selected.finish);
  }
  function close() { if (!busy && !destroyed) options.onCancel?.(); }
  async function apply() {
    if (confirm.disabled || destroyed || !selected) return;
    setBusy(true);
    setError("");
    try {
      const answer = await options.onConfirm?.(selected.id);
      if (answer === false || answer?.ok === false) setError(answer?.error || "The paint job could not be completed. Try again.");
    } catch (err) {
      setError(err?.message || "The paint job could not be completed. Try again.");
    } finally {
      setBusy(false);
    }
  }
  cancel.addEventListener("click", close);
  confirm.addEventListener("click", apply);
  const keyLayer = [{open: () => !destroyed, close, confirm: apply}];
  const menuKeys = event => routeMenuKey(event, keyLayer);
  doc.defaultView?.addEventListener("keydown", menuKeys);
  panel.addEventListener("keydown", event => {
    if (event.key !== "Tab") return;
    const controls = [...panel.querySelectorAll("button:not(:disabled)")];
    const first = controls[0], last = controls.at(-1);
    if (event.shiftKey && doc.activeElement === first) {
      event.preventDefault(); last?.focus();
    } else if (!event.shiftKey && doc.activeElement === last) {
      event.preventDefault(); first?.focus();
    }
  });
  render();
  cancel.focus({preventScroll: true});
  return { selectPaint: id => selectPaint(id, true), setBalance, setError, cancel: close, confirm: apply, destroy() {
    if (destroyed) return;
    destroyed = true;
    doc.defaultView?.removeEventListener("keydown", menuKeys);
    wrap.remove();
    if (previousFocus?.isConnected) previousFocus.focus({preventScroll: true});
  }};
}
