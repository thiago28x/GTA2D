import { routeMenuKey } from "./menu-keys.js";
import { INTERIOR_TYPES } from "../shared/interiors.js";
import { blockedPurchase } from "../shared/interior-service.js";

const feedback = {
  FULL_HP:"Full health", FULL_ARMOR:"Full armor", FULL_AMMO:"Ammo full", NEED_WEAPON:"Weapon required",
  ALREADY_OWNED:"Owned", INSUFFICIENT_FUNDS:"Not enough money", TOO_FAR:"Move closer to the counter.",
  RATE_LIMITED:"One moment, please.", TX_FAILED:"Checkout failed. Please try again.",
  STALE_VISIT:"Re-enter the shop to continue.",
};

export function interiorFeedback(result) {
  return result.ok ? (result.line || "Already processed.") : (feedback[result.code] || "Unavailable right now.");
}

export class InteriorMenu {
  constructor(send) {
    this.send = send;
    this.element = document.createElement("dialog");
    this.element.className = "shop-menu";
    this.element.setAttribute("aria-label","Shop counter");
    this.element.innerHTML = `
      <header><span></span><strong></strong><button type="button" aria-label="Close">×</button></header>
      <h2></h2><p role="status"></p><section></section>
      <footer>↑ ↓ or Q to browse · E to buy · Esc to close</footer>`;
    document.body.append(this.element);
    const style = document.createElement("style");
    style.textContent = `
      .shop-menu{position:fixed;inset:0;margin:auto;width:min(390px,94vw);max-height:88dvh;padding:18px;
        border:2px solid #65557e;border-radius:12px;background:#19172afc;color:#fff3d7;font:14px/1.4 system-ui;
        box-shadow:0 12px 40px #130b2855;overflow:auto}
      .shop-menu::backdrop{background:#130b2859}
      .shop-menu header,.shop-menu section button{display:flex;align-items:center;justify-content:space-between;gap:8px}
      .shop-menu header span{color:#ffbd59;font:bold 13px monospace;text-transform:uppercase;letter-spacing:1px}
      .shop-menu header strong{color:#67ecd3;margin-left:auto}
      .shop-menu button{cursor:pointer;border:1px solid transparent;background:#302b43;color:#fff3d7;border-radius:5px;font:600 14px system-ui;padding:6px 10px}
      .shop-menu button:hover,.shop-menu button:focus-visible{border-color:#ffbd59;outline:none}
      .shop-menu h2{font:bold 22px system-ui;color:#fff3d7;margin:10px 0 3px}
      .shop-menu p{margin:0 0 12px;color:#ded3ea}
      .shop-menu section{display:grid;gap:4px;overflow:auto;max-height:46dvh}
      .shop-menu section button{width:100%;min-height:39px;text-align:left}
      .shop-menu section button[aria-current=true]{border-color:#ffbd59;background:#493350}
      .shop-menu section b{color:#6dedd4;font:600 13px monospace;white-space:nowrap}
      .shop-menu button[aria-disabled=true],.shop-menu button[aria-disabled=true] b{color:#b2a7be}
      .shop-menu footer{font:12px system-ui;margin-top:12px;color:#bcb0cf}
    `;
    document.head.append(style);
    this.element.querySelector("header button").onclick = () => this.cancel();
    this.element.addEventListener("cancel", e => { if (this.pending) e.preventDefault(); });
    this.element.addEventListener("pointerdown", e => e.stopPropagation());
    this.element.addEventListener("click", e => {
      e.stopPropagation();
      if (e.target === this.element && !this.element.matches(":hover")) this.cancel();
    });
    const shortcuts = [{ open: () => this.open, close: () => this.cancel(), confirm: () => this.buy(this.index) }];
    window.addEventListener("keydown", e => {
      if (!this.open || routeMenuKey(e, shortcuts)) return;
      e.stopImmediatePropagation();
      const key = e.key.toLowerCase();
      if (!["q", "arrowdown", "arrowup"].includes(key)) return;
      e.preventDefault();
      this.select(this.index + (key === "arrowup" ? -1 : 1));
    }, true);
  }

  get open() { return this.element.open; }
  cancel() { if (!this.pending) this.close(); }
  close() { this.element.close(); }

  show(type, actor, player, preview=false) {
    this.player = player;
    this.actor = actor;
    const shop = INTERIOR_TYPES[type];
    this.items = Object.entries(shop.transactions);
    this.element.querySelector("header span").textContent = (preview ? "Preview · " : "") + shop.label;
    this.element.querySelector("h2").textContent = actor.name + " · " + actor.role;
    this.index = 0;
    this.pending = false;
    this.element.showModal();
    this.render(actor.greeting);
  }

  render(line) {
    this.element.querySelector("strong").textContent = "$" + this.player.money;
    this.element.querySelector("p").textContent = line;
    this.buttons = this.items.map(([,def], i) => {
      const button = document.createElement("button");
      const code = blockedPurchase(def,this.player);
      button.setAttribute("aria-disabled",String(!!code || def.price>this.player.money || this.pending));
      const price = document.createElement("b");
      price.textContent = feedback[code] || "$"+def.price;
      button.append(def.label + (def.alwaysServe && this.player.law.hp >= 100 ? " (no healing)" : ""),price);
      button.onclick = () => this.buy(i);
      return button;
    });
    this.element.querySelector("section").replaceChildren(...this.buttons);
    this.select(this.index);
  }

  select(index) {
    this.index = (index+this.items.length)%this.items.length;
    this.buttons.forEach((b,i) => b.setAttribute("aria-current",String(i===this.index)));
    this.buttons[this.index].focus({preventScroll:true});
    this.buttons[this.index].scrollIntoView({block:"nearest"});
  }

  buy(index) {
    if (this.pending) return;
    this.select(index);
    const [action,def] = this.items[index];
    const code = blockedPurchase(def,this.player) || (def.price>this.player.money && "INSUFFICIENT_FUNDS");
    if (code) return this.render(feedback[code]);
    this.pending = true;
    this.render("One moment…");
    if (!this.send(action,this.actor.id)) this.receive({ok:false,code:"TX_FAILED"});
  }

  receive(result) {
    if (!this.open) return;
    this.pending = false;
    this.render(interiorFeedback(result));
  }
}
