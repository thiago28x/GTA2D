import { gameText as t, translateGameMarkup } from "./game-ui-locale.js";
import { routeMenuKey } from "./menu-keys.js";
import { WEAPON_ICONS } from "./weapon-wheel.js";
import { INTERIOR_TYPES } from "../shared/interiors.js";
import { blockedPurchase } from "../shared/interior-service.js";
import { WEAPONS, WEAPONS_BY_ID } from "../shared/weapons.js";
import { HAIR_STYLES, HAIR_COLORS, decodePlayerLook, withHairLook } from "../shared/player-look.js";

const feedback = {
  FULL_HP:"Full health", FULL_ARMOR:"Full armor", FULL_AMMO:"Ammo full", NEED_WEAPON:"Weapon required",
  ALREADY_OWNED:"Owned", INSUFFICIENT_FUNDS:"Not enough money", TOO_FAR:"Move closer to the counter.",
  RATE_LIMITED:"One moment, please.", TX_FAILED:"Checkout failed. Please try again.",
  STALE_VISIT:"Re-enter the shop to continue.",
};

const GEAR_ICONS = {
  armor: `<svg viewBox="0 0 32 32" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4l9 3v7c0 6.5-3.8 11.2-9 14-5.2-2.8-9-7.5-9-14V7l9-3z"/><path d="M12 13h8m-4-3v9"/></svg>`,
  ammo: `<svg viewBox="0 0 32 32" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 13l2-6 2 6v13H9V13z"/><path d="M15 11l2-6 2 6v15h-4V11z"/><path d="M21 13l2-6 2 6v13h-4V13z"/><path d="M7 26h20"/></svg>`,
};

const FIREARMS = WEAPONS.filter(w => w.category !== "melee");
const STAT_MAX = Object.freeze({
  damage: Math.max(...FIREARMS.map(w => w.damage * (w.pellets || 1))),
  fireRate: Math.max(...FIREARMS.map(w => w.fireRate)),
  range: Math.max(...FIREARMS.map(w => w.range)),
  spread: Math.max(...FIREARMS.map(w => w.spread)),
});

export function weaponShopStats(weaponId) {
  const w = WEAPONS_BY_ID[weaponId];
  if (!w) return null;
  const pellets = w.pellets || 1;
  const shotDamage = w.damage * pellets;
  const accuracy = Math.round(Math.max(12, Math.min(100, 100 - (w.spread / STAT_MAX.spread) * 85)));
  const dps = Math.round(shotDamage * w.fireRate);
  const traits = [];
  if (w.auto) traits.push("Full-Auto");
  else if (w.explosive) traits.push(`Splash ${w.splashRadius}m`);
  else if (pellets > 1) traits.push(`${pellets} Pellets`);
  else if (w.category === "sniper") traits.push("Precision");
  else traits.push("Semi");
  if (w.driveBy) traits.push("Drive-By");

  return {
    id: w.id,
    name: w.name,
    ammoType: w.ammoType,
    magSize: w.magSize,
    reserveMax: w.reserveMax,
    reloadSec: w.reloadSec,
    dps,
    traits,
    metrics: [
      {
        key: "damage",
        label: "DMG",
        fullLabel: "Damage",
        value: shotDamage,
        text: pellets > 1 ? `${w.damage}×${pellets}` : String(shotDamage),
        pct: Math.round((shotDamage / STAT_MAX.damage) * 100),
        unit: "",
        decimals: 0,
      },
      {
        key: "fireRate",
        label: "RATE",
        fullLabel: "Fire Rate",
        value: w.fireRate,
        text: `${w.fireRate.toFixed(1)}/s`,
        pct: Math.round((w.fireRate / STAT_MAX.fireRate) * 100),
        unit: "/s",
        decimals: 1,
      },
      {
        key: "range",
        label: "RANGE",
        fullLabel: "Range",
        value: w.range,
        text: `${w.range}m`,
        pct: Math.round((w.range / STAT_MAX.range) * 100),
        unit: "m",
        decimals: 0,
      },
      {
        key: "accuracy",
        label: "ACC",
        fullLabel: "Accuracy",
        value: accuracy,
        text: `${accuracy}%`,
        pct: accuracy,
        unit: "%",
        decimals: 0,
      },
    ],
  };
}

export function baselineFirearmId(loadout) {
  const selected = loadout?.selected;
  if (selected && WEAPONS_BY_ID[selected] && WEAPONS_BY_ID[selected].category !== "melee" && loadout?.weapons?.[selected]) {
    return selected;
  }
  if (loadout?.weapons?.pistol) return "pistol";
  const owned = Object.keys(loadout?.weapons || {}).find(id => WEAPONS_BY_ID[id]?.category !== "melee");
  return owned || "pistol";
}

export function compareWeaponStats(weaponId, baseId) {
  const target = weaponShopStats(weaponId);
  if (!target) return null;
  const base = baseId && baseId !== weaponId ? weaponShopStats(baseId) : null;
  const metrics = target.metrics.map((metric, i) => {
    const baseMetric = base ? base.metrics[i] : null;
    const rawDiff = baseMetric ? metric.value - baseMetric.value : 0;
    const diff = metric.decimals ? Number(rawDiff.toFixed(metric.decimals)) : Math.round(rawDiff);
    const sign = diff > 0 ? "+" : "";
    const deltaText = !baseMetric
      ? ""
      : diff === 0
        ? "Same"
        : `${sign}${metric.decimals ? diff.toFixed(metric.decimals) : diff}${metric.unit}`;
    return {
      ...metric,
      basePct: baseMetric ? baseMetric.pct : metric.pct,
      diff,
      deltaText,
      trend: !baseMetric || diff === 0 ? "flat" : diff > 0 ? "up" : "down",
    };
  });
  return {
    target,
    base,
    sameWeapon: !base,
    dpsDelta: base ? target.dps - base.dps : 0,
    metrics,
  };
}

export function interiorFeedback(result) {
  return t(result.ok ? (result.line || "Already processed.") : (feedback[result.code] || "Unavailable right now."));
}

function formatAmmoSummary(ammoList) {
  return ammoList
    .map(({ weaponId, amount }) => `${WEAPONS_BY_ID[weaponId]?.name || weaponId} +${amount}`)
    .join(" · ");
}

export class InteriorMenu {
  constructor(send, hooks = {}) {
    this.send = send;
    this.hooks = hooks; // barber: { getLook, previewLook }
    this.shopType = "";
    this.hasWeapons = false;
    this.previewIndex = null;
    this.element = document.createElement("dialog");
    this.element.className = "shop-menu";
    this.element.setAttribute("aria-label", t("Shop counter"));
    this.element.innerHTML = `
      <header><span></span><strong></strong><button type="button" aria-label="Close">×</button></header>
      <h2></h2><p role="status"></p><div class="shop-body"><aside class="shop-compare" hidden></aside><section></section></div>
      <footer>↑ ↓ or Q to browse · E to confirm · Esc to close</footer>`;
    document.body.append(this.element);
    translateGameMarkup(this.element);
    const style = document.createElement("style");
    style.textContent = `
      dialog.shop-menu, dialog.shop-menu * { box-sizing: border-box; }
      dialog.shop-menu {
        position: fixed;
        inset: 0;
        margin: auto;
        width: min(470px, 94vw);
        max-width: 96vw;
        max-height: 90vh;
        max-height: 90dvh;
        padding: 18px 20px 16px;
        border: 2px solid #65557e;
        border-radius: 12px;
        background: #19172afc;
        color: #fff3d7;
        font: 14px/1.4 system-ui, -apple-system, sans-serif;
        box-shadow: 0 16px 48px #130b2899;
        overflow: hidden;
      }
      dialog.shop-menu[open] {
        display: flex;
        flex-direction: column;
      }
      dialog.shop-menu[data-has-weapons="true"] {
        width: min(650px, 95vw);
        height: 90vh;
        height: 90dvh;
      }
      dialog.shop-menu::backdrop { background: #130b2866; }

      dialog.shop-menu header {
        flex: none;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      dialog.shop-menu header span {
        color: #ffbd59;
        font: 800 13px/1.2 ui-monospace, monospace;
        text-transform: uppercase;
        letter-spacing: 1px;
      }
      dialog.shop-menu header strong {
        color: #67ecd3;
        font: 800 16px/1.2 ui-monospace, monospace;
        margin-left: auto;
      }
      dialog.shop-menu.shop-menu header button {
        flex: none;
        width: 34px;
        height: 30px;
        padding: 0;
        display: grid;
        place-items: center;
        cursor: pointer;
        border: 1px solid #493f66;
        border-radius: 6px;
        clip-path: none;
        transform: none;
        background: #2c2742;
        color: #fff3d7;
        font: 700 18px/1 system-ui, sans-serif;
        text-transform: none;
        letter-spacing: 0;
      }
      dialog.shop-menu.shop-menu header button:hover,
      dialog.shop-menu.shop-menu header button:focus-visible {
        background: #ffc61a;
        border-color: #ffc61a;
        color: #1c182e;
        transform: none;
        outline: none;
      }

      dialog.shop-menu h2 {
        flex: none;
        font: 800 22px/1.15 system-ui, sans-serif;
        color: #fff3d7;
        margin: 8px 0 2px;
      }
      dialog.shop-menu p[role="status"] {
        flex: none;
        margin: 0 0 10px;
        color: #ded3ea;
        font-size: 13px;
        min-height: 19px;
      }

      .shop-body {
        flex: 1 1 auto;
        min-height: 0;
        display: flex;
        flex-direction: column;
      }

      .shop-compare {
        flex: none;
        margin-bottom: 10px;
        padding: 10px 12px;
        border-radius: 9px;
        border: 1px solid #4a3f69;
        background: linear-gradient(180deg, #26213c 0%, #1e1a31 100%);
        min-height: 114px;
        display: flex;
        flex-direction: column;
        justify-content: center;
        gap: 8px;
      }
      .shop-compare[hidden] { display: none; }
      .shop-compare-head {
        display: flex;
        align-items: center;
        gap: 10px;
        min-width: 0;
      }
      .shop-compare-icon {
        flex: none;
        width: 48px;
        height: 38px;
        border-radius: 7px;
        background: #141122;
        border: 1px solid #493f66;
        color: #ffc61a;
        display: grid;
        place-items: center;
      }
      .shop-compare-icon svg { width: 32px; height: 32px; display: block; }
      .shop-compare-title {
        flex: 1 1 auto;
        min-width: 0;
      }
      .shop-compare-title strong {
        display: block;
        color: #fff3d7;
        font: 800 14px/1.2 system-ui, sans-serif;
        text-transform: uppercase;
        letter-spacing: 0.03em;
      }
      .shop-compare-meta {
        margin-top: 2px;
        color: #c7bcd9;
        font: 600 11px/1.3 ui-monospace, monospace;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .shop-compare-vs {
        flex: none;
        padding: 3px 8px;
        border-radius: 999px;
        background: #151224;
        border: 1px solid #4d426d;
        color: #ffcf6e;
        font: 700 11px/1.2 ui-monospace, monospace;
        white-space: nowrap;
      }
      .shop-compare-grid {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 10px;
      }
      .shop-compare-stat {
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .shop-compare-stat-row {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 4px;
        font: 700 11px/1.1 ui-monospace, monospace;
      }
      .shop-compare-stat-label { color: #a79bc0; }
      .shop-compare-stat-val { color: #fff3d7; }
      .shop-compare-delta {
        font: 700 10px/1.1 ui-monospace, monospace;
      }
      .shop-compare-delta.up { color: #67ecd3; }
      .shop-compare-delta.down { color: #ff7a98; }
      .shop-compare-delta.flat { color: #9c91b5; }
      .shop-compare-track {
        position: relative;
        height: 6px;
        border-radius: 999px;
        background: #120f20;
        overflow: hidden;
      }
      .shop-compare-fill {
        position: absolute;
        top: 0;
        bottom: 0;
        left: 0;
        border-radius: 999px;
        background: #ffbd59;
      }
      .shop-compare-gain {
        position: absolute;
        top: 0;
        bottom: 0;
        background: #67ecd3;
      }
      .shop-compare-loss {
        position: absolute;
        top: 0;
        bottom: 0;
        background: #f43f7f75;
      }
      .shop-compare-tick {
        position: absolute;
        top: 0;
        bottom: 0;
        width: 2px;
        background: #fff3d7;
        transform: translateX(-1px);
      }
      .shop-compare-note {
        display: flex;
        flex-wrap: wrap;
        gap: 6px 12px;
        color: #d7cce8;
        font: 600 12px/1.35 system-ui, sans-serif;
      }
      .shop-compare-chip {
        padding: 2px 7px;
        border-radius: 5px;
        background: #141122;
        border: 1px solid #3c3457;
        color: #c9bedc;
        font: 600 11px/1.25 ui-monospace, monospace;
      }
      .shop-compare-chip.owned { border-color: #2f7b75; color: #67ecd3; }
      .shop-compare-chip.locked { border-color: #6b3b4e; color: #ff9bb1; }

      dialog.shop-menu section {
        flex: 1 1 auto;
        min-height: 0;
        display: flex;
        flex-direction: column;
        gap: 6px;
        overflow-y: auto;
        overflow-x: hidden;
        padding: 2px 6px 2px 0;
        scrollbar-width: thin;
        scrollbar-color: #65557e #19172a;
      }
      dialog.shop-menu section::-webkit-scrollbar { width: 8px; height: 0; }
      dialog.shop-menu section::-webkit-scrollbar-track { background: #141122; border-radius: 999px; }
      dialog.shop-menu section::-webkit-scrollbar-thumb { background: #5a4c73; border-radius: 999px; }
      dialog.shop-menu section::-webkit-scrollbar-thumb:hover { background: #776596; }

      .shop-group-label {
        flex: none;
        margin: 6px 0 0;
        padding: 0 2px;
        color: #a99cc4;
        font: 800 10px/1.2 ui-monospace, monospace;
        text-transform: uppercase;
        letter-spacing: 0.12em;
      }
      .shop-group-label:first-child { margin-top: 0; }

      dialog.shop-menu.shop-menu section button {
        flex: none;
        width: 100%;
        min-height: 44px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 9px 12px;
        text-align: left;
        cursor: pointer;
        border: 1px solid #3b3454;
        border-radius: 8px;
        clip-path: none;
        transform: none;
        background: #26223a;
        color: #fff3d7;
        font: 600 14px/1.25 system-ui, sans-serif;
        text-transform: none;
        letter-spacing: 0;
        transition: background 0.1s ease, border-color 0.1s ease;
      }
      dialog.shop-menu.shop-menu section button:hover,
      dialog.shop-menu.shop-menu section button:focus-visible {
        background: #332c4d;
        border-color: #ffc61a;
        color: #fff3d7;
        transform: none;
        outline: none;
      }
      dialog.shop-menu.shop-menu section button[aria-current="true"] {
        background: #3d2f52;
        border-color: #ffbd59;
        box-shadow: inset 3px 0 0 #ffc61a;
        color: #fff3d7;
      }
      dialog.shop-menu.shop-menu section button[aria-disabled="true"] {
        background: #201d32;
        border-color: #312b47;
        color: #c2b7d4;
      }
      dialog.shop-menu.shop-menu section button[aria-disabled="true"][aria-current="true"],
      dialog.shop-menu.shop-menu section button[aria-disabled="true"]:hover {
        background: #2e2845;
        border-color: #c99b49;
        color: #e2d8f0;
      }

      .shop-item-thumb {
        flex: none;
        width: 48px;
        height: 42px;
        border-radius: 7px;
        background: #161326;
        border: 1px solid #3f385c;
        color: #ffdf8c;
        display: grid;
        place-items: center;
      }
      .shop-item-thumb.gear {
        height: 36px;
        color: #67ecd3;
      }
      .shop-item-thumb svg {
        width: 32px;
        height: 32px;
        display: block;
      }
      dialog.shop-menu section button[aria-current="true"] .shop-item-thumb {
        border-color: #ffbd59;
        background: #1d1831;
      }
      dialog.shop-menu section button[aria-disabled="true"] .shop-item-thumb {
        opacity: 0.78;
      }

      .shop-item-main {
        flex: 1 1 auto;
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 5px;
      }
      .shop-item-top {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 5px 7px;
        min-width: 0;
      }
      .shop-item-name {
        font: 800 14px/1.2 system-ui, sans-serif;
        text-transform: uppercase;
        letter-spacing: 0.03em;
        color: #fff3d7;
      }
      dialog.shop-menu section button[aria-disabled="true"] .shop-item-name {
        color: #c7bcd9;
      }
      .shop-item-tag {
        padding: 1px 6px;
        border-radius: 4px;
        background: #171426;
        border: 1px solid #41385e;
        color: #cfc4e3;
        font: 700 10px/1.35 ui-monospace, monospace;
        text-transform: uppercase;
        white-space: nowrap;
      }
      .shop-item-tag.accent {
        border-color: #2f7b75;
        color: #67ecd3;
      }
      .shop-item-sub {
        color: #b7abc9;
        font: 500 12px/1.25 system-ui, sans-serif;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .shop-item-stats {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 8px;
      }
      .shop-stat {
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 3px;
      }
      .shop-stat-head {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        gap: 4px;
        font: 700 10px/1 ui-monospace, monospace;
      }
      .shop-stat-head span:first-child { color: #9c91b5; }
      .shop-stat-head span:last-child { color: #efe4ff; }
      .shop-stat-bar {
        height: 4px;
        border-radius: 999px;
        background: #141122;
        overflow: hidden;
      }
      .shop-stat-fill {
        display: block;
        height: 100%;
        border-radius: 999px;
      }
      .shop-stat-fill.damage { background: #ff865c; }
      .shop-stat-fill.fireRate { background: #ffc61a; }
      .shop-stat-fill.range { background: #56d8f5; }
      .shop-stat-fill.accuracy { background: #67ecd3; }

      .shop-item-price {
        flex: none;
        min-width: 72px;
        text-align: right;
        color: #67ecd3;
        font: 800 13px/1.2 ui-monospace, monospace;
        white-space: nowrap;
      }
      dialog.shop-menu section button[data-state="unaffordable"] .shop-item-price {
        color: #ff9c8a;
      }
      dialog.shop-menu section button[data-state="already_owned"] .shop-item-price {
        color: #67ecd3;
        opacity: 0.85;
      }
      dialog.shop-menu section button[data-state="need_weapon"] .shop-item-price,
      dialog.shop-menu section button[data-state="full_ammo"] .shop-item-price,
      dialog.shop-menu section button[data-state="full_armor"] .shop-item-price,
      dialog.shop-menu section button[data-state="full_hp"] .shop-item-price {
        color: #b4a9c9;
      }

      dialog.shop-menu footer {
        flex: none;
        font: 12px/1.3 system-ui, sans-serif;
        margin-top: 10px;
        padding-top: 8px;
        border-top: 1px solid #352e4d;
        color: #bcb0cf;
      }

      @media (max-width: 560px) {
        dialog.shop-menu { padding: 14px; }
        .shop-item-stats,
        .shop-compare-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        .shop-compare-meta { white-space: normal; }
        .shop-compare-vs { display: none; }
      }

      @media (pointer: coarse) {
        dialog.shop-menu footer { display: none; }
        dialog.shop-menu.shop-menu header button {
          width: 42px;
          height: 40px;
          font-size: 20px;
        }
      }

      @media (max-height: 520px) and (min-width: 580px) {
        dialog.shop-menu {
          max-height: 94vh;
          max-height: 94dvh;
          padding: 10px 14px;
        }
        dialog.shop-menu[data-has-weapons="true"] {
          width: min(780px, 96vw);
          height: 94vh;
          height: 94dvh;
        }
        dialog.shop-menu h2 { font-size: 16px; margin: 4px 0 1px; }
        dialog.shop-menu p[role="status"] { font-size: 12px; margin-bottom: 6px; min-height: 16px; }
        dialog.shop-menu[data-has-weapons="true"] .shop-body {
          display: grid;
          grid-template-columns: minmax(0, 1.45fr) minmax(220px, 0.95fr);
          gap: 10px;
          align-items: stretch;
        }
        dialog.shop-menu[data-has-weapons="true"] section { order: 1; }
        dialog.shop-menu[data-has-weapons="true"] .shop-compare {
          order: 2;
          margin-bottom: 0;
          min-height: 0;
          justify-content: flex-start;
          overflow-y: auto;
        }
        dialog.shop-menu[data-has-weapons="true"] .shop-compare-head { flex-wrap: wrap; }
        dialog.shop-menu[data-has-weapons="true"] .shop-compare-meta { white-space: normal; }
        dialog.shop-menu[data-has-weapons="true"] .shop-compare-grid {
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 8px;
        }
        dialog.shop-menu[data-has-weapons="true"] .shop-item-stats {
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 4px 8px;
        }
        dialog.shop-menu footer { margin-top: 6px; padding-top: 5px; }
      }
      /* Barber picker docks left so the player mesh stays visible for preview. */
      dialog.shop-menu[data-shop="barber"] {
        margin-left: 18px; margin-right: auto;
        width: min(430px, 92vw);
      }
      @media (max-width: 760px) {
        dialog.shop-menu[data-shop="barber"] { margin-left: auto; margin-right: auto; }
      }
      .barber-label { font: 800 12px/1.2 ui-monospace, monospace; text-transform: uppercase;
        letter-spacing: 1px; color: #ffbd59; margin: 10px 0 6px; }
      .barber-styles { display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: 6px; }
      .barber-styles button, .barber-confirm {
        cursor: pointer; border: 1px solid #493f66; border-radius: 8px;
        background: #2c2742; color: #fff3d7; padding: 8px 6px;
        font: 700 13px/1.2 system-ui, sans-serif; text-transform: none; letter-spacing: 0;
      }
      .barber-styles button[aria-current="true"] { background: #ffc61a; color: #1c182e; border-color: #ffc61a; }
      .barber-colors { display: flex; flex-wrap: wrap; gap: 8px; }
      dialog.shop-menu .barber-colors button {
        width: 34px !important; height: 34px !important; flex: none;
        border-radius: 50%; cursor: pointer;
        border: 2px solid #493f66; padding: 0;
      }
      .barber-colors button[aria-current="true"] { border-color: #ffc61a; box-shadow: 0 0 0 2px #ffc61a66; }
      dialog.shop-menu.shop-menu section button.barber-confirm { width: 100%; margin-top: 14px; padding: 14px;
        font-size: 19px; font-weight: 800; text-align: center;
        background: linear-gradient(180deg, #a8eec0, #7fd99e);
        color: #123524; border-color: #7fd99e;
        box-shadow: 0 4px 14px #7fd99e44; }
      dialog.shop-menu.shop-menu section button.barber-confirm:hover { background: linear-gradient(180deg, #bdf3cd, #8fe3ab); }
      .barber-confirm[aria-disabled="true"] { opacity: .45; cursor: default; }
    `;
    document.head.append(style);
    this.compareEl = this.element.querySelector(".shop-compare");
    this.listEl = this.element.querySelector("section");
    this.element.querySelector("header button").onclick = () => this.cancel();
    this.element.addEventListener("cancel", e => { if (this.pending) e.preventDefault(); });
    this.listEl.addEventListener("pointerleave", () => {
      if (this.previewIndex != null) {
        this.previewIndex = null;
        this.renderCompare(this.index);
      }
    });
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
  close() {
    if (this.isBarber && !this.barberConfirmed) this.hooks.previewLook?.(null);
    this.element.close();
  }

  show(type, actor, player, preview=false) {
    this.shopType = type;
    this.player = player;
    this.actor = actor;
    const shop = INTERIOR_TYPES[type];
    this.items = Object.entries(shop.transactions);
    this.hasWeapons = this.items.some(([, def]) => Boolean(def.weaponId));
    this.element.dataset.shop = type;
    this.element.dataset.hasWeapons = String(this.hasWeapons);
    this.compareEl.hidden = !this.hasWeapons;
    this.element.querySelector("header span").textContent = (preview ? t("Preview:") + " " : "") + t(shop.label);
    this.element.querySelector("h2").textContent = actor.name + " · " + t(actor.role);
    this.index = 0;
    this.previewIndex = null;
    this.pending = false;
    this.isBarber = type === "barber";
    this.barberConfirmed = false;
    if (this.isBarber) {
      const look = decodePlayerLook(this.hooks.getLook?.() || "");
      this.barberBase = { hair: look?.hair ?? null, hairColor: look?.hairColor ?? null };
      this.barberPick = { ...this.barberBase };
    }
    this.element.showModal();
    this.render(actor.greeting);
  }

  _buildWeaponButton(def, i) {
    const button = document.createElement("button");
    button.type = "button";
    const stats = weaponShopStats(def.weaponId);

    const thumb = document.createElement("span");
    thumb.className = "shop-item-thumb";
    thumb.setAttribute("aria-hidden", "true");
    thumb.innerHTML = WEAPON_ICONS[def.weaponId] || WEAPON_ICONS.pistol;

    const main = document.createElement("span");
    main.className = "shop-item-main";

    const top = document.createElement("span");
    top.className = "shop-item-top";
    const name = document.createElement("span");
    name.className = "shop-item-name";
    name.textContent = t(def.label);
    top.append(name);

    if (stats) {
      for (const trait of stats.traits) {
        const tag = document.createElement("span");
        tag.className = "shop-item-tag" + (trait === "Drive-By" ? " accent" : "");
        tag.textContent = t(trait);
        top.append(tag);
      }
      const magTag = document.createElement("span");
      magTag.className = "shop-item-tag";
      magTag.textContent = t(`Mag ${stats.magSize}`);
      top.append(magTag);
    }

    main.append(top);

    if (stats) {
      const grid = document.createElement("span");
      grid.className = "shop-item-stats";
      for (const m of stats.metrics) {
        const cell = document.createElement("span");
        cell.className = "shop-stat";
        cell.innerHTML = `
          <span class="shop-stat-head"><span>${m.label}</span><span>${m.text}</span></span>
          <span class="shop-stat-bar"><span class="shop-stat-fill ${m.key}" style="width:${m.pct}%"></span></span>`;
        grid.append(cell);
      }
      main.append(grid);
    }

    const price = document.createElement("b");
    price.className = "shop-item-price";
    button.append(thumb, main, price);
    this._bindRowEvents(button, def, price, i);
    return button;
  }

  _buildGearButton(def, i) {
    const button = document.createElement("button");
    button.type = "button";

    if (this.hasWeapons) {
      const thumb = document.createElement("span");
      thumb.className = "shop-item-thumb gear";
      thumb.setAttribute("aria-hidden", "true");
      thumb.innerHTML = def.armor ? GEAR_ICONS.armor : GEAR_ICONS.ammo;

      const main = document.createElement("span");
      main.className = "shop-item-main";
      const name = document.createElement("span");
      name.className = "shop-item-name";
      name.textContent = t(def.label);
      const sub = document.createElement("span");
      sub.className = "shop-item-sub";
      if (def.armor) {
        const cur = Math.round(this.player.armor || 0);
        sub.textContent = t(`Restores +${def.armor} armor · Current ${cur}/100`);
      } else if (def.ammo) {
        sub.textContent = t(formatAmmoSummary(def.ammo));
      }
      main.append(name, sub);

      const price = document.createElement("b");
      price.className = "shop-item-price";
      button.append(thumb, main, price);
      this._bindRowEvents(button, def, price, i);
      return button;
    }

    const label = document.createElement("span");
    label.className = "shop-item-name";
    label.textContent = t(def.label + (def.alwaysServe && this.player.law.hp >= 100 ? " (no healing)" : ""));
    const price = document.createElement("b");
    price.className = "shop-item-price";
    button.append(label, price);
    this._bindRowEvents(button, def, price, i);
    return button;
  }

  _bindRowEvents(button, def, priceEl, i) {
    const code = blockedPurchase(def, this.player);
    const unaffordable = !code && def.price > this.player.money;
    button.dataset.state = code ? code.toLowerCase() : (unaffordable ? "unaffordable" : "available");
    button.setAttribute("aria-disabled", String(Boolean(code || unaffordable || this.pending)));
    priceEl.textContent = t(feedback[code] || ("$" + def.price));
    button.onclick = () => this.buy(i);
    if (this.hasWeapons) {
      button.addEventListener("pointerenter", () => {
        this.previewIndex = i;
        this.renderCompare(i);
      });
    }
  }

  renderCompare(index) {
    if (!this.hasWeapons || !this.items?.length) return;
    const entry = this.items[index];
    if (!entry) return;
    const [, def] = entry;

    if (def.weaponId) {
      const baseId = baselineFirearmId(this.player?.loadout);
      const cmp = compareWeaponStats(def.weaponId, baseId);
      if (!cmp) return;
      const { target, base, sameWeapon, dpsDelta, metrics } = cmp;
      const owned = Boolean(this.player?.loadout?.weapons?.[def.weaponId]);
      const dpsSign = dpsDelta > 0 ? "+" : "";
      const dpsSuffix = !sameWeapon && dpsDelta !== 0 ? ` (${dpsSign}${dpsDelta})` : "";
      const metaParts = [
        `${target.dps} DPS${dpsSuffix}`,
        `Mag ${target.magSize}`,
        `Reload ${target.reloadSec.toFixed(1)}s`,
        `Ammo ${target.ammoType}`,
      ];
      const badgeText = sameWeapon
        ? "Currently Equipped"
        : `${owned ? "Owned · " : ""}vs ${base.name}`;

      this.compareEl.innerHTML = `
        <div class="shop-compare-head">
          <span class="shop-compare-icon" aria-hidden="true">${WEAPON_ICONS[def.weaponId] || WEAPON_ICONS.pistol}</span>
          <div class="shop-compare-title">
            <strong>${target.name}</strong>
            <div class="shop-compare-meta">${metaParts.join(" · ")}</div>
          </div>
          <span class="shop-compare-vs">${badgeText}</span>
        </div>
        <div class="shop-compare-grid">
          ${metrics.map(m => {
            const minPct = Math.min(m.pct, m.basePct);
            const gainLeft = m.basePct;
            const gainWidth = Math.max(0, m.pct - m.basePct);
            const lossLeft = m.pct;
            const lossWidth = Math.max(0, m.basePct - m.pct);
            return `
              <div class="shop-compare-stat">
                <div class="shop-compare-stat-row">
                  <span class="shop-compare-stat-label">${m.label}</span>
                  <span class="shop-compare-stat-val">${m.text}</span>
                </div>
                <div class="shop-compare-track">
                  <span class="shop-compare-fill" style="width:${minPct}%"></span>
                  ${gainWidth > 0 ? `<span class="shop-compare-gain" style="left:${gainLeft}%;width:${gainWidth}%"></span>` : ""}
                  ${lossWidth > 0 ? `<span class="shop-compare-loss" style="left:${lossLeft}%;width:${lossWidth}%"></span>` : ""}
                  ${!sameWeapon ? `<span class="shop-compare-tick" style="left:${m.basePct}%"></span>` : ""}
                </div>
                <span class="shop-compare-delta ${m.trend}">${sameWeapon ? "Baseline" : m.deltaText}</span>
              </div>`;
          }).join("")}
        </div>`;
      translateGameMarkup(this.compareEl);
      return;
    }

    if (def.armor) {
      const cur = Math.round(this.player.armor || 0);
      this.compareEl.innerHTML = `
        <div class="shop-compare-head">
          <span class="shop-compare-icon" aria-hidden="true">${GEAR_ICONS.armor}</span>
          <div class="shop-compare-title">
            <strong>${def.label}</strong>
            <div class="shop-compare-meta">Absorbs incoming gunfire before your health takes hits</div>
          </div>
          <span class="shop-compare-vs">Armor ${cur}/100</span>
        </div>
        <div class="shop-compare-note">
          <span class="shop-compare-chip ${cur >= 100 ? "owned" : ""}">${cur >= 100 ? "Already full" : `Restores +${100 - cur} armor`}</span>
        </div>`;
      translateGameMarkup(this.compareEl);
      return;
    }

    if (def.ammo) {
      const chips = def.ammo.map(({ weaponId, amount }) => {
        const w = WEAPONS_BY_ID[weaponId];
        const state = this.player?.loadout?.weapons?.[weaponId];
        if (!state) {
          return `<span class="shop-compare-chip locked">${w?.name || weaponId}: Not owned (+${amount})</span>`;
        }
        const reserve = Math.round(state.reserve || 0);
        const max = w?.reserveMax ?? reserve;
        return `<span class="shop-compare-chip owned">${w?.name || weaponId}: ${reserve}/${max} (+${amount})</span>`;
      }).join("");
      this.compareEl.innerHTML = `
        <div class="shop-compare-head">
          <span class="shop-compare-icon" aria-hidden="true">${GEAR_ICONS.ammo}</span>
          <div class="shop-compare-title">
            <strong>${def.label}</strong>
            <div class="shop-compare-meta">Refills reserve ammunition for compatible owned firearms</div>
          </div>
          <span class="shop-compare-vs">$${def.price}</span>
        </div>
        <div class="shop-compare-note">${chips}</div>`;
      translateGameMarkup(this.compareEl);
    }
  }

  render(line) {
    if (this.isBarber) return this.renderBarber(line);
    this.element.querySelector("strong").textContent = "$" + this.player.money;
    this.element.querySelector("p").textContent = t(line);
    const nodes = [];
    this.buttons = [];
    let addedWeaponHeader = false;
    let addedGearHeader = false;

    this.items.forEach(([, def], i) => {
      if (this.hasWeapons) {
        if (def.weaponId && !addedWeaponHeader) {
          const heading = document.createElement("div");
          heading.className = "shop-group-label";
          heading.textContent = t("Firearms");
          nodes.push(heading);
          addedWeaponHeader = true;
        } else if (!def.weaponId && !addedGearHeader) {
          const heading = document.createElement("div");
          heading.className = "shop-group-label";
          heading.textContent = t("Armor & Ammunition");
          nodes.push(heading);
          addedGearHeader = true;
        }
      }
      const button = def.weaponId ? this._buildWeaponButton(def, i) : this._buildGearButton(def, i);
      this.buttons.push(button);
      nodes.push(button);
    });

    this.listEl.replaceChildren(...nodes);
    translateGameMarkup(this.listEl);
    this.select(this.index);
  }

  select(index) {
    if (this.isBarber || !this.items?.length) return;
    this.index = (index+this.items.length)%this.items.length;
    this.previewIndex = null;
    this.buttons.forEach((b,i) => b.setAttribute("aria-current",String(i===this.index)));
    this.buttons[this.index].focus({preventScroll:true});
    this.buttons[this.index].scrollIntoView({block:"nearest", inline:"nearest"});
    this.renderCompare(this.index);
  }

  buy(index) {
    if (this.isBarber) return this.confirmBarber();
    if (this.pending) return;
    this.select(index);
    const [action,def] = this.items[index];
    const code = blockedPurchase(def,this.player) || (def.price>this.player.money && "INSUFFICIENT_FUNDS");
    if (code) return this.render(feedback[code]);
    this.pending = true;
    this.render("One moment…");
    if (!this.send(action,this.actor.id)) this.receive({ok:false,code:"TX_FAILED"});
  }

  renderBarber(line) {
    this.element.querySelector("footer").textContent =
      t("Click a style or color · E to confirm · Esc to close");
    this.element.querySelector("strong").textContent = "$" + this.player.money;
    this.element.querySelector("p").textContent = t(line);
    const price = this.items[0]?.[1]?.price ?? 25;
    const changed = this.barberPick.hair !== this.barberBase.hair
      || this.barberPick.hairColor !== this.barberBase.hairColor;
    const afford = price <= this.player.money;
    const nodes = [];
    const label = (text) => {
      const el = document.createElement("div");
      el.className = "barber-label"; el.textContent = t(text); return el;
    };
    nodes.push(label("Hair style"));
    const styles = document.createElement("div");
    styles.className = "barber-styles";
    for (const [id, name] of HAIR_STYLES) {
      const b = document.createElement("button");
      b.type = "button"; b.textContent = t(name);
      b.setAttribute("aria-current", String(this.barberPick.hair === id));
      b.onclick = () => this.pickBarber({ hair: id });
      styles.append(b);
    }
    nodes.push(styles, label("Hair color"));
    const colors = document.createElement("div");
    colors.className = "barber-colors";
    for (const color of HAIR_COLORS) {
      const b = document.createElement("button");
      b.type = "button"; b.style.background = color;
      b.setAttribute("aria-label", color);
      b.setAttribute("aria-current", String(this.barberPick.hairColor === color));
      b.onclick = () => this.pickBarber({ hairColor: color });
      colors.append(b);
    }
    nodes.push(colors);
    const confirm = document.createElement("button");
    confirm.type = "button"; confirm.className = "barber-confirm";
    confirm.textContent = !changed ? t("Pick a style or color")
      : !afford ? t("Not enough money") : t(`Get this cut · $${price}`);
    confirm.setAttribute("aria-disabled", String(!changed || !afford || this.pending));
    confirm.onclick = () => this.confirmBarber();
    nodes.push(confirm);
    this.buttons = [];
    this.listEl.replaceChildren(...nodes);
  }

  pickBarber(pick) {
    if (this.pending) return;
    Object.assign(this.barberPick, pick);
    const preview = withHairLook(this.hooks.getLook?.() || "", this.barberPick);
    if (preview) this.hooks.previewLook?.(preview);
    this.renderBarber(this.actor.greeting);
  }

  confirmBarber() {
    if (this.pending) return;
    const price = this.items[0]?.[1]?.price ?? 25;
    const changed = this.barberPick.hair !== this.barberBase.hair
      || this.barberPick.hairColor !== this.barberBase.hairColor;
    if (!changed) return;
    if (price > this.player.money) return this.renderBarber(feedback.INSUFFICIENT_FUNDS);
    this.pending = true;
    this.renderBarber("One moment…");
    const extra = {};
    if (this.barberPick.hair !== null) extra.hair = this.barberPick.hair;
    if (this.barberPick.hairColor !== null) extra.hairColor = this.barberPick.hairColor;
    if (!this.send("haircut", this.actor.id, extra)) {
      this.receive({ ok: false, code: "TX_FAILED" });
    }
  }

  receive(result) {
    if (!this.open) return;
    this.pending = false;
    if (this.isBarber) {
      if (result.ok) {
        this.barberConfirmed = true;
        this.barberBase = { ...this.barberPick };
      } else {
        this.barberPick = { ...this.barberBase };
        this.hooks.previewLook?.(null);
      }
      return this.renderBarber(interiorFeedback(result));
    }
    this.render(interiorFeedback(result));
  }
}
