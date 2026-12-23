import { API_URL, getToken } from "./auth.js";

import { ENTRY_LOCALES, entryLanguage, entryTranslator, entryUrl, translateEntryPage } from "../shared/entry-i18n.js";

const language = entryLanguage();
const locale = ENTRY_LOCALES[language];
const t = entryTranslator("payments", language);
translateEntryPage(t, language);
document.querySelector("#backShowroom").href = entryUrl("/showroom.html#heat", language);
document.querySelector("#backLobby").href = entryUrl("/lobby.html", language);

const params = new URLSearchParams(location.search);
const order = params.get("order");
// Only a known local seasonal SKU associated with this exact checkout is
// accepted. Payment receipts remain server-verified; this never buys a car.
const seasonalItems = new Set(["xmas-countash-noel","xmas-skyline-arctic","xmas-mistletoe-lowrider","xmas-santas-getaway"]);
let seasonalItem;
try { if (order) seasonalItem=sessionStorage.getItem("tv-seasonal-checkout-order:"+order); } catch {}
const seasonalReturn = seasonalItems.has(seasonalItem) ? entryUrl("/showroom.html?item="+encodeURIComponent(seasonalItem)+"#christmas",language) : null;
if (seasonalReturn) document.querySelector("#backShowroom").href=seasonalReturn;
const heading = document.querySelector("#heading");
const note = document.querySelector("#note");
const items = document.querySelector("#items");
const actions = document.querySelector("#actions");
const STATUSES = new Set(["paid", "pending", "expired", "refunded", "partial", "disputed"]);
const statusLabel = status => STATUSES.has(status) ? t(status) : t("unavailable");
let page = 0, timer, loading = false;
const usd = cents => (cents / 100).toLocaleString(locale, {style:"currency",currency:"USD",currencyDisplay:"code"});

function node(tag, text) {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
}

function button(text, handler) {
  const control = node("button", text);
  control.onclick = handler;
  actions.append(control);
}

function receipt(payment) {
  const row = node("article", "");
  const line = node("div", "");
  line.className = "line";
  line.append(node("strong", payment.heat.toLocaleString(locale) + " Heat"), node("strong", usd(payment.cents)));
  row.append(line, node("b", (payment.test ? t("test") : "") + statusLabel(payment.status)));
  if (payment.reversedCents) row.append(node("div", t("reversed", {amount: usd(payment.reversedCents)})));
  row.append(node("small", new Date(payment.date).toLocaleString(locale)), node("small", t("orderNumber", {id: payment.id})));
  if (!order) {
    const link = node("a", t(payment.status === "pending" ? "checkStatus" : "receipt"));
    link.href = entryUrl("/payments.html?order=" + encodeURIComponent(payment.id), language);
    row.append(link);
  }
  items.append(row);
}

async function refresh() {
  if (loading) return;
  loading = true;
  clearTimeout(timer);
  try {
    const query = new URLSearchParams(order ? {order} : {page});
    const res = await fetch(API_URL + "/api/shop/payments?" + query, {
      headers: {Authorization: "Bearer " + getToken()}, cache: "no-store",
    });
    if (res.status === 401) {
      heading.textContent = t("signInHeading");
      note.textContent = t("signInNote");
      items.replaceChildren();
      actions.replaceChildren(Object.assign(node("a", t("signIn")), {href:entryUrl("/landing.html", language)}));
      return;
    }
    if (!res.ok) throw Error();
    const {payments, more} = await res.json();
    items.replaceChildren();
    actions.replaceChildren();
    if (order) {
      const payment = payments[0];
      const status = payment?.status;
      if (status === "paid" && seasonalReturn && !params.has("back")) {
        // Reopen the car after the signed payment has actually been credited.
        // The player must explicitly confirm the HEAT purchase there.
        try { sessionStorage.removeItem("tv-seasonal-checkout-order:"+order); } catch {}
        location.replace(seasonalReturn); return;
      }
      heading.textContent = status === "pending" && params.has("back") ? t("stopped")
        : statusLabel(status);
      note.textContent = {
        paid: t("paidNote"),
        pending: t(params.has("back") ? "pendingBack" : "pendingNote"),
        expired: t("expiredNote"),
        refunded: t("refundedNote"),
        partial: t("partialNote"),
        disputed: t("disputedNote"),
      }[status] || t("accountNote");
      actions.append(Object.assign(node("a", t("all")), {href:entryUrl("/payments.html", language)}));
      if (status === "paid") button(t("close"), () => window.close());
      if (status === "pending") timer = setTimeout(refresh, 5000);
    } else {
      heading.textContent = t("history");
      note.textContent = t(payments.length ? "historyNote" : "empty");
      if (page) button(t("newer"), () => { page--; refresh(); });
      if (more) button(t("older"), () => { page++; refresh(); });
      button(t("refresh"), refresh);
    }
    payments.forEach(receipt);
  } catch {
    heading.textContent = t("failed");
    note.textContent = t("failedNote");
    items.replaceChildren();
    actions.replaceChildren();
    button(t("retry"), refresh);
  } finally {
    loading = false;
  }
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) clearTimeout(timer);
  else refresh();
});
refresh();
