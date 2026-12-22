import { gameText as t } from "./game-ui-locale.js";
import { WEAPONS, WEAPONS_BY_ID } from "../shared/weapons.js";

const STYLE_ID = "turbo-weapon-wheel-styles";

export const WEAPON_ICONS = {
  fists: `<svg viewBox="0 0 32 32" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14V9a2 2 0 0 1 4 0v4m0-5a2 2 0 0 1 4 0v5m0-4a2 2 0 0 1 4 0v5m0-2a2 2 0 0 1 3 1.7V19a7 7 0 0 1-7 7h-3a6 6 0 0 1-6-6v-4a2 2 0 0 1 1-1.7z"/></svg>`,
  knife: `<svg viewBox="0 0 32 32" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M26 6L12 20l-4-4L21 5c2-1 4-1 5 1z"/><path d="M12 20l-5 5-2-2 5-5"/><path d="M9 15l5 5"/></svg>`,
  bat: `<svg viewBox="0 0 32 32" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M25 5c1.5 1.5 1.2 3.8-.5 5.5L13 22l-3-3L21.5 7.5C23.2 5.8 24 4 25 5z"/><path d="M10 19l-4 4 2 2 4-4"/><path d="M5 24l2 2"/></svg>`,
  pistol: `<svg viewBox="0 0 32 32" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h20l2 3-2 2H14l-2 7H7l2-7H5z"/><path d="M14 17h4l-1 3h-3"/></svg>`,
  revolver: `<svg viewBox="0 0 32 32" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 13h24v3H16l-2 8H9l2-8H6l-2-1z"/><circle cx="15" cy="14" r="3"/><path d="M15 17h4l-1 3h-3"/></svg>`,
  smg: `<svg viewBox="0 0 32 32" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 13h22v4H18v7h-4v-7H9l-1 4H5l1-4H4z"/><path d="M26 14h3"/><path d="M9 10h8v3H9z"/></svg>`,
  shotgun: `<svg viewBox="0 0 32 32" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 16l5-2h20v3H14l-2 3H8l1-2-5 1z"/><path d="M14 14h11v-2H14"/></svg>`,
  rifle: `<svg viewBox="0 0 32 32" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 16l5-2h18v2h5v1h-5v1h-7l1 5h-3l-2-5H9l-2 3H4l1-3H2z"/><path d="M12 11h6v3h-6z"/></svg>`,
  sniper: `<svg viewBox="0 0 32 32" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 17l5-2h22v2H14l-2 4H9l1-3H2z"/><path d="M10 11h11v2H10z"/><path d="M13 13v2m5-2v2"/><path d="M21 17l2 4"/></svg>`,
  rpg: `<svg viewBox="0 0 32 32" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 13l3 2h16l5-2 3 3-3 3-5-2H6l-3 2z"/><path d="M12 17l-1 5h3l1-5m4 0v4"/></svg>`,
};

function ensureStyles() {
  if (typeof document === "undefined") return;
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = `
    .weapon-wheel-overlay {
      position: fixed;
      inset: 0;
      z-index: 30;
      display: grid;
      place-items: center;
      background: rgba(23, 20, 43, 0.45);
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.12s ease;
      font-family: Verdana, Geneva, system-ui, sans-serif;
      user-select: none;
    }
    .weapon-wheel-overlay.open {
      opacity: 1;
      pointer-events: auto;
    }
    .weapon-wheel-ring {
      position: relative;
      width: 392px;
      height: 392px;
      border-radius: 50%;
      background: radial-gradient(circle, rgba(255, 246, 229, 0.55) 0%, #fff6e5 46%, #ffefc2 100%);
      border: 4px solid #23203a;
      box-shadow: 10px 10px 0 rgba(23, 20, 43, 0.55);
      transform: scale(0.92);
      transition: transform 0.12s ease;
    }
    .weapon-wheel-overlay.open .weapon-wheel-ring {
      transform: scale(1);
    }
    .weapon-wheel-center {
      position: absolute;
      left: 50%;
      top: 50%;
      width: 132px;
      height: 132px;
      transform: translate(-50%, -50%);
      border-radius: 50%;
      background: #23203a;
      border: 3px solid #ffc61a;
      box-shadow: 4px 4px 0 rgba(23, 20, 43, 0.5);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      padding: 10px;
      pointer-events: none;
    }
    .weapon-wheel-center-name {
      font-family: "Arial Black", Impact, sans-serif;
      font-style: italic;
      color: #ffc61a;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      line-height: 1.15;
    }
    .weapon-wheel-center-ammo {
      margin-top: 4px;
      color: #fff6e5;
      font-size: 12px;
      font-weight: 800;
      font-variant-numeric: tabular-nums;
    }
    .weapon-wheel-center-meta {
      margin-top: 3px;
      color: #12b5a5;
      font-size: 9px;
      text-transform: uppercase;
      letter-spacing: 0.04em;
    }
    .weapon-wheel-center-hint {
      margin-top: 4px;
      color: #b9b2cc;
      font-size: 9px;
    }
    .weapon-wheel-slot {
      position: absolute;
      left: 50%;
      top: 50%;
      width: 78px;
      height: 62px;
      margin-left: -39px;
      margin-top: -31px;
      border-radius: 0;
      clip-path: polygon(8px 0, 100% 0, calc(100% - 8px) 100%, 0 100%);
      background: #23203a;
      border: 0;
      color: #fff6e5;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 1px;
      cursor: pointer;
      padding: 4px;
      transition: transform 0.1s ease, background 0.1s ease, border-color 0.1s ease, color 0.1s ease;
    }
    .weapon-wheel-slot:disabled { opacity:.5; cursor:not-allowed; }
    .weapon-wheel-slot:hover,
    .weapon-wheel-slot.hovered {
      background: #ffc61a;
      color: #23203a;
      transform: translate(var(--tx), var(--ty)) scale(1.08);
      z-index: 2;
    }
    .weapon-wheel-slot.selected {
      background: #f43f7f;
      color: #fff;
      z-index: 1;
    }
    .weapon-wheel-slot-key {
      position: absolute;
      top: 3px;
      left: 6px;
      font-size: 9px;
      font-weight: 700;
      color: #ffc61a;
      opacity: 0.95;
    }
    .weapon-wheel-slot-driveby {
      position: absolute;
      top: 3px;
      right: 5px;
      font-size: 8px;
      font-weight: 700;
      color: #12b5a5;
      opacity: 0.9;
    }
    .weapon-wheel-slot.selected .weapon-wheel-slot-key,
    .weapon-wheel-slot.selected .weapon-wheel-slot-driveby {
      color: #fff;
    }
    .weapon-wheel-slot-name {
      font-family: "Arial Black", Impact, sans-serif;
      font-style: italic;
      font-size: 9px;
      font-weight: 700;
      letter-spacing: 0.03em;
      text-transform: uppercase;
    }
    .weapon-wheel-slot-ammo {
      font-size: 9px;
      color: #b9b2cc;
      font-variant-numeric: tabular-nums;
    }
    .weapon-wheel-slot.selected .weapon-wheel-slot-ammo {
      color: #fff6e5;
    }
  `;
  document.head.appendChild(style);
}

/**
 * Interactive radial weapon selector HUD overlay.
 * Hold Tab or Q to open, hover/click a wedge or press 1-9 / 0 to switch weapons.
 */
export class WeaponWheelUI {
  constructor({
    weapons = WEAPONS,
    selected = "pistol",
    parent = typeof document !== "undefined" ? document.body : null,
    onSelect = null,
    onOpen = null,
    onClose = null,
    getAmmo = null,
    bindKeys = true,
    owns = () => true,
    enabled = () => true,
  } = {}) {
    this.owns = owns;
    this.enabled = enabled;
    this.weapons = Array.isArray(weapons) && weapons.length ? weapons : WEAPONS;
    this.selected = WEAPONS_BY_ID[selected] ? selected : this.weapons[0].id;
    this.hovered = null;
    this.isOpen = false;
    this.onSelect = typeof onSelect === "function" ? onSelect : null;
    this.onOpen = typeof onOpen === "function" ? onOpen : null;
    this.onClose = typeof onClose === "function" ? onClose : null;
    this.getAmmo = typeof getAmmo === "function" ? getAmmo : null;
    this.parent = parent;
    this.root = null;
    this.slotEls = new Map();
    this.centerNameEl = null;
    this.centerAmmoEl = null;
    this.centerMetaEl = null;
    this._activeHoldKey = null;
    this._boundKeyDown = null;
    this._boundKeyUp = null;
    this._boundBlur = null;

    if (typeof document !== "undefined" && this.parent) {
      ensureStyles();
      this._buildDom();
      if (bindKeys) {
        this._bindKeyboard();
      }
    }
  }

  _buildDom() {
    const overlay = document.createElement("div");
    overlay.className = "weapon-wheel-overlay";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-label", t("Weapon Wheel"));
    overlay.setAttribute("aria-hidden", "true");

    const ring = document.createElement("div");
    ring.className = "weapon-wheel-ring";

    const center = document.createElement("div");
    center.className = "weapon-wheel-center";
    const centerName = document.createElement("div");
    centerName.className = "weapon-wheel-center-name";
    const centerAmmo = document.createElement("div");
    centerAmmo.className = "weapon-wheel-center-ammo";
    const centerMeta = document.createElement("div");
    centerMeta.className = "weapon-wheel-center-meta";
    const centerHint = document.createElement("div");
    centerHint.className = "weapon-wheel-center-hint";
    centerHint.textContent = t("Click or 1-9, 0");
    center.append(centerName, centerAmmo, centerMeta, centerHint);
    ring.appendChild(center);

    this.centerNameEl = centerName;
    this.centerAmmoEl = centerAmmo;
    this.centerMetaEl = centerMeta;

    const count = this.weapons.length;
    const radius = count > 6 ? 148 : 108;
    for (let i = 0; i < count; i++) {
      const weapon = this.weapons[i];
      const angle = -Math.PI / 2 + (i / count) * Math.PI * 2;
      const tx = Math.cos(angle) * radius;
      const ty = Math.sin(angle) * radius;

      const slot = document.createElement("button");
      slot.type = "button";
      slot.className = "weapon-wheel-slot";
      slot.dataset.weaponId = weapon.id;
      slot.style.setProperty("--tx", `${tx.toFixed(1)}px`);
      slot.style.setProperty("--ty", `${ty.toFixed(1)}px`);
      slot.style.transform = `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px)`;

      const keyBadge = document.createElement("span");
      keyBadge.className = "weapon-wheel-slot-key";
      keyBadge.textContent = weapon.hotkey ?? String(weapon.wheelSlot ?? i + 1);

      const iconWrap = document.createElement("span");
      iconWrap.innerHTML = WEAPON_ICONS[weapon.id] || WEAPON_ICONS.pistol;

      const nameEl = document.createElement("span");
      nameEl.className = "weapon-wheel-slot-name";
      nameEl.textContent = t(weapon.shortName || weapon.name);

      const ammoEl = document.createElement("span");
      ammoEl.className = "weapon-wheel-slot-ammo";

      slot.append(keyBadge, iconWrap, nameEl, ammoEl);

      if (weapon.driveBy) {
        const dbBadge = document.createElement("span");
        dbBadge.className = "weapon-wheel-slot-driveby";
        dbBadge.textContent = "DB";
        dbBadge.title = "Usable on bikes, ATVs & open vehicles";
        slot.append(dbBadge);
      }

      slot.addEventListener("pointerenter", () => {
        this.hovered = weapon.id;
        this.refresh();
      });
      slot.addEventListener("pointerleave", () => {
        if (this.hovered === weapon.id) {
          this.hovered = null;
          this.refresh();
        }
      });
      slot.addEventListener("click", (e) => {
        e.stopPropagation();
        this.select(weapon.id);
        this.close();
      });

      ring.appendChild(slot);
      this.slotEls.set(weapon.id, { slot, ammoEl });
    }

    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) {
        this.close();
      }
    });

    overlay.appendChild(ring);
    this.parent.appendChild(overlay);
    this.root = overlay;
    this.refresh();
  }

  _bindKeyboard() {
    this._boundKeyDown = (e) => {
      if (!this.enabled()) return;
      const tag = e.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      const key = e.key.toLowerCase();
      if (key === "tab" || key === "q") {
        e.preventDefault();
        if (!this.isOpen) {
          this._activeHoldKey = key;
          this.open();
        }
        return;
      }

      if ((key >= "1" && key <= "9") || key === "0") {
        const targetWeapon = this.weapons.find((w) => w.hotkey === key)
          || this.weapons[key === "0" ? 9 : Number(key) - 1];
        if (targetWeapon) {
          this.select(targetWeapon.id);
          if (this.isOpen) this.close();
        }
      }
    };

    this._boundKeyUp = (e) => {
      const key = e.key.toLowerCase();
      if (this.isOpen && (key === this._activeHoldKey || key === "tab" || key === "q")) {
        if (this.hovered) {
          this.select(this.hovered);
        }
        this._activeHoldKey = null;
        this.close();
      }
    };

    this._boundBlur = () => {
      this._activeHoldKey = null;
      if (this.isOpen) this.close();
    };

    window.addEventListener("keydown", this._boundKeyDown);
    window.addEventListener("keyup", this._boundKeyUp);
    window.addEventListener("blur", this._boundBlur);
  }

  _formatAmmo(weapon) {
    if (!this.owns(weapon.id)) return "LOCKED";
    if (weapon.infiniteAmmo) return "∞";
    if (!this.getAmmo) return `${weapon.magSize}/${weapon.reserveMax}`;
    const ammo = this.getAmmo(weapon.id);
    if (!ammo) return `${weapon.magSize}/${weapon.reserveMax}`;
    return `${ammo.mag}/${ammo.reserve}`;
  }

  refresh() {
    if (!this.root) return;
    const previewId = this.hovered || this.selected;
    const previewWeapon = WEAPONS_BY_ID[previewId] || this.weapons[0];

    if (this.centerNameEl) {
      this.centerNameEl.textContent = t(previewWeapon.name);
    }
    if (this.centerAmmoEl) {
      this.centerAmmoEl.textContent = this._formatAmmo(previewWeapon);
    }
    if (this.centerMetaEl) {
      const tags = [previewWeapon.tier || previewWeapon.category];
      if (previewWeapon.driveBy) tags.push("DRIVE-BY");
      if (previewWeapon.explosive) tags.push("EXPLOSIVE");
      this.centerMetaEl.textContent = tags.map(tag => t(tag)).join(" • ");
    }

    for (const weapon of this.weapons) {
      const entry = this.slotEls.get(weapon.id);
      if (!entry) continue;
      entry.slot.disabled = !this.owns(weapon.id);
      entry.ammoEl.textContent = this._formatAmmo(weapon);
      entry.slot.classList.toggle("selected", weapon.id === this.selected);
      entry.slot.classList.toggle("hovered", weapon.id === this.hovered);
    }
  }

  cycle(delta = 1) {
    const available = this.weapons.filter(w => this.owns(w.id));
    if (!available.length) return false;
    const idx = available.findIndex(w => w.id === this.selected);
    return this.select(available[(idx + delta + available.length) % available.length].id);
  }

  open() {
    if (!this.enabled() || this.isOpen) return;
    this.isOpen = true;
    this.hovered = null;
    if (this.root) {
      this.refresh();
      this.root.classList.add("open");
      this.root.setAttribute("aria-hidden", "false");
    }
    this.onOpen?.();
  }

  close() {
    const wasOpen = this.isOpen;
    this.isOpen = false;
    this.hovered = null;
    this._activeHoldKey = null;
    if (this.root) {
      this.root.classList.remove("open");
      this.root.setAttribute("aria-hidden", "true");
    }
    if (wasOpen) this.onClose?.();
  }

  select(weaponId) {
    if (!this.enabled() || !this.owns(weaponId) || !WEAPONS_BY_ID[weaponId]) return false;
    const changed = this.selected !== weaponId;
    this.selected = weaponId;
    this.refresh();
    if (this.onSelect) {
      this.onSelect(weaponId, changed);
    }
    return true;
  }

  getSelected() {
    return this.selected;
  }

  destroy() {
    if (typeof window !== "undefined") {
      if (this._boundKeyDown) window.removeEventListener("keydown", this._boundKeyDown);
      if (this._boundKeyUp) window.removeEventListener("keyup", this._boundKeyUp);
      if (this._boundBlur) window.removeEventListener("blur", this._boundBlur);
    }
    this._boundKeyDown = null;
    this._boundKeyUp = null;
    this._boundBlur = null;
    if (this.root && this.root.parentNode) {
      this.root.parentNode.removeChild(this.root);
    }
    this.root = null;
    this.slotEls.clear();
  }
}
