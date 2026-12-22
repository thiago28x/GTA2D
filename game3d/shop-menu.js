import { gameText as t, translateGameMarkup } from "./game-ui-locale.js";
import { resolveMenu } from "../shared/items-catalog.js";

/** Simple vending menu for the little outdoor shops. */
export function createShopMenu({ onBuy }) {
  const root = document.createElement("div");
  root.id = "shopMenu";
  root.hidden = true;
  root.innerHTML = `
    <div class="shop-menu-card">
      <div class="shop-menu-head">
        <span class="shop-menu-title"></span>
        <span class="shop-menu-money"></span>
        <button class="shop-menu-close" aria-label="Close shop">×</button>
      </div>
      <div class="shop-menu-items"></div>
      <div class="shop-menu-note"></div>
    </div>`;
  document.body.appendChild(root);
  translateGameMarkup(root);
  const title = root.querySelector(".shop-menu-title");
  const money = root.querySelector(".shop-menu-money");
  const itemsEl = root.querySelector(".shop-menu-items");
  const note = root.querySelector(".shop-menu-note");
  let current = null;

  function close() {
    root.hidden = true;
    current = null;
  }
  root.querySelector(".shop-menu-close").addEventListener("click", close);
  root.addEventListener("click", (e) => { if (e.target === root) close(); });

  return {
    get open() { return Boolean(current); },
    get anchorId() { return current?.anchor.id ?? null; },
    close,
    openShop(anchor, shop, moneyNow) {
      current = { anchor, shop };
      title.textContent = shop.label;
      money.textContent = `$${moneyNow}`;
      note.textContent = t("");
      itemsEl.replaceChildren();
      for (const [itemId, def] of Object.entries(resolveMenu(shop.menuId))) {
        const btn = document.createElement("button");
        btn.className = "shop-menu-item";
        const heal = def.heal === "full" ? "Full heal" : def.heal ? `+${def.heal} HP` : "";
        btn.innerHTML = `
          <span class="shop-menu-icon">${def.icon || "🛒"}</span>
          <span class="shop-menu-label">${t(def.label)}${heal ? `<small>${t(heal)}</small>` : ""}</span>
          <span class="shop-menu-price">$${def.price}</span>`;
        btn.addEventListener("click", () => onBuy(anchor.id, itemId));
        itemsEl.appendChild(btn);
      }
      root.hidden = false;
    },
    onResult(msg, moneyNow) {
      money.textContent = `$${moneyNow}`;
      note.textContent = t(msg.ok
        ? t(`Enjoy your ${t(String(msg.label || "item")).toLowerCase()}!`)
        : {
            FULL_HP: "You're already at full health.",
            FULL_ARMOR: "Armor is already full.",
            ALREADY_OWNED: "You already own that.",
            NEED_WEAPON: "You need the matching weapon first.",
            FULL_AMMO: "Ammo is already full.",
            INSUFFICIENT_FUNDS: "Not enough cash.",
          }[msg.code] || "Can't buy that right now.");
    },
  };
}
