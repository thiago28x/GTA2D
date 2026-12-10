import { WEAPONS, WEAPONS_BY_ID } from "../shared/weapons.js";

const STYLE_ID = "turbo-weapon-wheel-styles";

const WEAPON_ICONS = {
  fists: `<svg viewBox="0 0 32 32" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14V9a2 2 0 0 1 4 0v4m0-5a2 2 0 0 1 4 0v5m0-4a2 2 0 0 1 4 0v5m0-2a2 2 0 0 1 3 1.7V19a7 7 0 0 1-7 7h-3a6 6 0 0 1-6-6v-4a2 2 0 0 1 1-1.7z"/></svg>`,
  pistol: `<svg viewBox="0 0 32 32" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h20l2 3-2 2H14l-2 7H7l2-7H5z"/><path d="M14 17h4l-1 3h-3"/></svg>`,
  smg: `<svg viewBox="0 0 32 32" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 13h22v4H18v6h-4v-6H9l-1 4H5l1-4H4z"/><path d="M26 14h3"/><path d="M9 10h8v3H9z"/></svg>`,
  shotgun: `<svg viewBox="0 0 32 32" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 16l5-2h19v3H14l-2 3H8l1-2-5 1z"/><path d="M14 14h11v-2H14"/></svg>`,
  rifle: `<svg viewBox="0 0 32 32" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 16l5-2h18v2h5v1h-5v1h-7l1 5h-3l-2-5H9l-2 3H4l1-3H2z"/><path d="M12 11h6v3h-6z"/></svg>`,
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
      background: rgba(8, 12, 18, 0.34);
      backdrop-filter: blur(2px);
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.12s ease;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      user-select: none;
    }
    .weapon-wheel-overlay.open {
      opacity: 1;
      pointer-events: auto;
    }
    .weapon-wheel-ring {
      position: relative;
      width: 300px;
      height: 300px;
      border-radius: 50%;
      background: radial-gradient(circle, rgba(16, 22, 30, 0.25) 0%, rgba(16, 22, 30, 0.86) 44%, rgba(12, 16, 24, 0.94) 100%);
      border: 2px solid rgba(255, 255, 255, 0.18);
      box-shadow: 0 18px 50px rgba(0, 0, 0, 0.55);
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
      width: 112px;
      height: 112px;
      transform: translate(-50%, -50%);
      border-radius: 50%;
      background: rgba(14, 19, 27, 0.94);
      border: 1px solid rgba(246, 198, 103, 0.45);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      padding: 8px;
      pointer-events: none;
    }
    .weapon-wheel-center-name {
      color: #f6c667;
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    .weapon-wheel-center-ammo {
      margin-top: 3px;
      color: #eef2f6;
      font-size: 12px;
      font-variant-numeric: tabular-nums;
    }
    .weapon-wheel-center-hint {
      margin-top: 4px;
      color: #8f9cad;
      font-size: 9px;
    }
    .weapon-wheel-slot {
      position: absolute;
      left: 50%;
      top: 50%;
      width: 82px;
      height: 68px;
      margin-left: -41px;
      margin-top: -34px;
      border-radius: 10px;
      background: rgba(27, 36, 49, 0.9);
      border: 1px solid rgba(255, 255, 255, 0.18);
      color: #dce4ee;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 2px;
      cursor: pointer;
      padding: 4px;
      transition: transform 0.1s ease, background 0.1s ease, border-color 0.1s ease, color 0.1s ease;
    }
    .weapon-wheel-slot:hover,
    .weapon-wheel-slot.hovered {
      background: rgba(217, 107, 39, 0.34);
      border-color: #f6c667;
      color: #fff;
      transform: translate(var(--tx), var(--ty)) scale(1.08);
    }
    .weapon-wheel-slot.selected {
      background: rgba(217, 107, 39, 0.88);
      border-color: #ffe09e;
      color: #fff;
      box-shadow: 0 0 18px rgba(242, 148, 86, 0.45);
    }
    .weapon-wheel-slot-key {
      position: absolute;
      top: 3px;
      left: 6px;
      font-size: 9px;
      font-weight: 700;
      color: #f6c667;
      opacity: 0.9;
    }
    .weapon-wheel-slot.selected .weapon-wheel-slot-key {
      color: #fff;
    }
    .weapon-wheel-slot-name {
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.03em;
      text-transform: uppercase;
    }
    .weapon-wheel-slot-ammo {
      font-size: 9px;
      color: #b4c0cf;
      font-variant-numeric: tabular-nums;
    }
    .weapon-wheel-slot.selected .weapon-wheel-slot-ammo {
      color: #fff6df;
    }
  `;
  document.head.appendChild(style);
}

/**
 * Interactive radial weapon selector HUD overlay.
 * Hold Tab or Q to open, hover/click a wedge or press 1-5 to switch weapons.
 */
export class WeaponWheelUI {
  constructor({
    weapons = WEAPONS,
    selected = "pistol",
    parent = typeof document !== "undefined" ? document.body : null,
    onSelect = null,
    getAmmo = null,
    bindKeys = true,
  } = {}) {
    this.weapons = Array.isArray(weapons) && weapons.length ? weapons : WEAPONS;
    this.selected = WEAPONS_BY_ID[selected] ? selected : this.weapons[0].id;
    this.hovered = null;
    this.isOpen = false;
    this.onSelect = typeof onSelect === "function" ? onSelect : null;
    this.getAmmo = typeof getAmmo === "function" ? getAmmo : null;
    this.parent = parent;
    this.root = null;
    this.slotEls = new Map();
    this.centerNameEl = null;
    this.centerAmmoEl = null;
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
    overlay.setAttribute("aria-label", "Weapon Wheel");
    overlay.setAttribute("aria-hidden", "true");

    const ring = document.createElement("div");
    ring.className = "weapon-wheel-ring";

    const center = document.createElement("div");
    center.className = "weapon-wheel-center";
    const centerName = document.createElement("div");
    centerName.className = "weapon-wheel-center-name";
    const centerAmmo = document.createElement("div");
    centerAmmo.className = "weapon-wheel-center-ammo";
    const centerHint = document.createElement("div");
    centerHint.className = "weapon-wheel-center-hint";
    centerHint.textContent = "Click or 1-5";
    center.append(centerName, centerAmmo, centerHint);
    ring.appendChild(center);

    this.centerNameEl = centerName;
    this.centerAmmoEl = centerAmmo;

    const count = this.weapons.length;
    const radius = 104;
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
      keyBadge.textContent = String(weapon.wheelSlot ?? i + 1);

      const iconWrap = document.createElement("span");
      iconWrap.innerHTML = WEAPON_ICONS[weapon.id] || WEAPON_ICONS.pistol;

      const nameEl = document.createElement("span");
      nameEl.className = "weapon-wheel-slot-name";
      nameEl.textContent = weapon.name;

      const ammoEl = document.createElement("span");
      ammoEl.className = "weapon-wheel-slot-ammo";

      slot.append(keyBadge, iconWrap, nameEl, ammoEl);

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

      if (key >= "1" && key <= "9") {
        const slotIndex = Number(key) - 1;
        const targetWeapon = this.weapons[slotIndex];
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
      this.centerNameEl.textContent = previewWeapon.name;
    }
    if (this.centerAmmoEl) {
      this.centerAmmoEl.textContent = this._formatAmmo(previewWeapon);
    }

    for (const weapon of this.weapons) {
      const entry = this.slotEls.get(weapon.id);
      if (!entry) continue;
      entry.ammoEl.textContent = this._formatAmmo(weapon);
      entry.slot.classList.toggle("selected", weapon.id === this.selected);
      entry.slot.classList.toggle("hovered", weapon.id === this.hovered);
    }
  }

  open() {
    this.isOpen = true;
    this.hovered = null;
    if (this.root) {
      this.refresh();
      this.root.classList.add("open");
      this.root.setAttribute("aria-hidden", "false");
    }
  }

  close() {
    this.isOpen = false;
    this.hovered = null;
    this._activeHoldKey = null;
    if (this.root) {
      this.root.classList.remove("open");
      this.root.setAttribute("aria-hidden", "true");
    }
  }

  select(weaponId) {
    if (!WEAPONS_BY_ID[weaponId]) return false;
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
