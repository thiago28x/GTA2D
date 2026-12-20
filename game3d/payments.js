import { API_URL, getToken } from "./auth.js";

const params = new URLSearchParams(location.search);
const order = params.get("order");
const heading = document.querySelector("#heading");
const note = document.querySelector("#note");
const items = document.querySelector("#items");
const actions = document.querySelector("#actions");
const labels = {
  paid: "Payment confirmed", pending: "Awaiting confirmation", expired: "Checkout expired",
  refunded: "Refunded", partial: "Partially refunded", disputed: "Payment reversed",
};
let page = 0, timer, loading = false;
const usd = cents => (cents / 100).toLocaleString("en-US", {style:"currency",currency:"USD"});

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
  line.append(node("strong", payment.heat.toLocaleString() + " Heat"), node("strong", usd(payment.cents) + " USD"));
  row.append(line, node("b", (payment.test ? "Test · " : "") + labels[payment.status]));
  if (payment.reversedCents) row.append(node("div", usd(payment.reversedCents) + " reversed"));
  row.append(node("small", new Date(payment.date).toLocaleString()), node("small", "Order " + payment.id));
  if (!order) {
    const link = node("a", payment.status === "pending" ? "Check status" : "View receipt");
    link.href = "/payments.html?order=" + encodeURIComponent(payment.id);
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
      heading.textContent = "Sign in to view payments";
      note.textContent = "Use the account you used at checkout, then open Payments in the lobby.";
      items.replaceChildren();
      actions.replaceChildren(Object.assign(node("a", "Sign in"), {href:"/landing.html"}));
      return;
    }
    if (!res.ok) throw Error();
    const {payments, more} = await res.json();
    items.replaceChildren();
    actions.replaceChildren();
    if (order) {
      const payment = payments[0];
      const status = payment?.status;
      heading.textContent = status === "pending" && params.has("back") ? "Checkout stopped"
        : labels[status] || "Order unavailable";
      note.textContent = {
        paid: "Your Heat was added. Close this tab and return to Afterhours Customs.",
        pending: params.has("back") ? "Checkout was left before confirmation. If you paid, wait here for an update before trying again."
          : "Waiting for Stripe to confirm your payment. This page updates automatically. You can also check Payments in the lobby.",
        expired: "We haven't received confirmation for this checkout.",
        refunded: "This payment was refunded. You keep your unlocked cosmetics.",
        partial: "Part of this payment was refunded. You keep your unlocked cosmetics.",
        disputed: "This payment was reversed after a dispute. You keep your unlocked cosmetics.",
      }[status] || "Check that you’re signed in to the account used at checkout.";
      actions.append(Object.assign(node("a","All payments"), {href:"/payments.html"}));
      if (status === "paid") button("Close tab", () => window.close());
      if (status === "pending") timer = setTimeout(refresh, 5000);
    } else {
      heading.textContent = "Payment history";
      note.textContent = payments.length ? "Card purchases and checkout attempts. Only confirmed purchases add Heat." : "No Heat payments yet.";
      if (page) button("Newer", () => { page--; refresh(); });
      if (more) button("Older", () => { page++; refresh(); });
      button("Refresh", refresh);
    }
    payments.forEach(receipt);
  } catch {
    heading.textContent = "Couldn’t check payments";
    note.textContent = "Check your connection and try again before making another purchase.";
    items.replaceChildren();
    actions.replaceChildren();
    button("Try again", refresh);
  } finally {
    loading = false;
  }
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) clearTimeout(timer);
  else refresh();
});
refresh();
