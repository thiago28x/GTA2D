import { gameText as t } from "./game-ui-locale.js";
/**
 * Fullscreen island map (M key): literal top-down render of the actual
 * island (orthographic overview camera in renderer.js), with traffic /
 * NPCs / vehicles hidden by main.js and SFX paused. This module is the
 * overlay layer: name plates for missions, named NPCs and enterable
 * interiors (grocery stores etc.), projected from world positions each
 * frame, plus drag-pan / scroll-zoom input forwarded to the camera.
 */

import { drawRoadApproach, drawRoadRoute, drawWaypointPin, hasRoadApproach, WAYPOINT_COLOR } from "./mission-nav.js";

const FILTER_LABELS = { mission: "Missions", ownedHome: "My Homes", npc: "NPCs", shop: "Shops", home: "Homes", civic: "Civic & Emergency" };
const HIDDEN_FILTERS = new Set(["home"]);
const CLICK_SLOP = 6;
const PIN_HIT_RADIUS = 11;

const PLATE_STYLES = {
  mission: { dot: "#f43f7f", bg: "rgba(67,10,32,0.92)", fg: "#ffd7e6", border: "#f43f7f" },
  npc: { dot: "#ffd166", bg: "rgba(46,36,8,0.92)", fg: "#ffe9b0", border: "#ffd166" },
  shop: { dot: "#4ade80", bg: "rgba(8,44,24,0.92)", fg: "#c8f7d8", border: "#4ade80" },
  home: { dot: "#a78bfa", bg: "rgba(33,19,62,0.92)", fg: "#ede9fe", border: "#a78bfa" },
  ownedHome: { dot: "#facc15", bg: "rgba(62,45,4,0.94)", fg: "#fef9c3", border: "#facc15" },
  civic: { dot: "#60a5fa", bg: "rgba(9,31,62,0.92)", fg: "#dbeafe", border: "#60a5fa" },
};

export class IslandMap {
  /**
   * @param {object} opts
   * @param {string} opts.title island name
   * @param {() => {missions:Array, npcs:Array, shops:Array, homes:Array, civic:Array, player:object}} opts.getMarkers
   * @param {(wx:number, wz:number) => [number, number]} opts.project world -> screen px
   * @param {() => number} opts.getZoom camera zoom (1 = whole island)
   * @param {(dx:number, dy:number) => void} opts.onPan drag delta in px
   * @param {(factor:number) => void} opts.onZoom wheel zoom factor
   * @param {(open:boolean)=>void} opts.onToggle
   * @param {() => {waypoint:object|null, route:Array|null}} opts.getNavigation
   * @param {(pin:object|null)=>void} opts.onWaypoint
   */
  constructor({ title, getMarkers, project, getZoom, onPan, onZoom, onToggle, getNavigation, onWaypoint }) {
    this.getMarkers = getMarkers;
    this.project = project;
    this.getZoom = getZoom;
    this.onPan = onPan;
    this.onZoom = onZoom;
    this.onToggle = onToggle || (() => {});
    this.getNavigation = getNavigation;
    this.onWaypoint = onWaypoint;
    this.filters = new Set(Object.keys(FILTER_LABELS).filter((kind) => !HIDDEN_FILTERS.has(kind)));
    this._hits = [];
    this.open = false;
    this._drag = null;
    this._raf = 0;

    const root = document.createElement("div");
    root.id = "islandMapOverlay";
    root.hidden = true;
    root.style.cssText =
      "position:fixed;inset:0;z-index:80;font-family:system-ui,sans-serif;pointer-events:none";
    const canvas = document.createElement("canvas");
    canvas.style.cssText =
      "position:absolute;inset:0;width:100%;height:100%;cursor:grab;touch-action:none;pointer-events:auto";
    root.appendChild(canvas);

    const titleEl = document.createElement("div");
    titleEl.style.cssText =
      "position:absolute;top:14px;left:16px;color:#fff;font-weight:800;font-size:22px;" +
      "text-shadow:0 2px 8px rgba(0,0,0,.55)";
    titleEl.textContent = title || t("Island Map");
    root.appendChild(titleEl);

    const hint = document.createElement("div");
    hint.style.cssText =
      "position:absolute;bottom:14px;left:16px;color:#fff;font-size:13px;font-weight:600;" +
      "text-shadow:0 1px 6px rgba(0,0,0,.7)";
    hint.textContent = t("Pick a pin to route / Drag to pan / Scroll to zoom / M or Esc to close");
    root.appendChild(hint);

    const controls = document.createElement("div");
    controls.style.cssText =
      "position:absolute;top:51px;left:16px;right:14px;display:flex;gap:6px;flex-wrap:wrap;" +
      "align-items:center;pointer-events:none";
    const makeButton = (label, color = "#fff") => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = t(label);
      button.style.cssText =
        "padding:6px 9px;border-radius:7px;border:1px solid;background:rgba(10,18,28,.84);" +
        "cursor:pointer;pointer-events:auto;font-weight:700;color:" + color;
      controls.appendChild(button);
      return button;
    };
    for (const [kind, label] of Object.entries(FILTER_LABELS)) {
      if (HIDDEN_FILTERS.has(kind)) continue;
      const filter = makeButton(label, PLATE_STYLES[kind].dot);
      filter.setAttribute("aria-pressed", "true");
      filter.addEventListener("click", () => {
        const enabled = !this.filters.has(kind);
        if (enabled) this.filters.add(kind);
        else this.filters.delete(kind);
        filter.setAttribute("aria-pressed", String(enabled));
        filter.style.opacity = enabled ? "" : "0.55";
        this.draw();
      });
    }

    this.clearRoute = makeButton("Clear route", "#ddd6fe");
    this.clearRoute.hidden = true;
    this.clearRoute.addEventListener("click", () => this.selectWaypoint(null));
    this.routeStatus = document.createElement("div");
    this.routeStatus.setAttribute("role", "status");
    this.routeStatus.style.cssText =
      "color:#fff;background:rgba(10,18,28,.84);padding:6px 9px;border-radius:7px;font-size:13px";
    this.routeStatus.hidden = true;
    controls.appendChild(this.routeStatus);
    root.appendChild(controls);

    const close = document.createElement("button");
    close.type = "button";
    close.textContent = "✕";
    close.setAttribute("aria-label", t("Close map"));
    close.style.cssText =
      "position:absolute;top:12px;right:14px;width:40px;height:40px;border-radius:10px;" +
      "border:1px solid rgba(255,255,255,.5);background:rgba(10,18,28,.75);color:#fff;" +
      "font-size:18px;font-weight:800;cursor:pointer;pointer-events:auto";
    close.addEventListener("click", () => this.setOpen(false));
    root.appendChild(close);

    const style = document.createElement("style");
    style.textContent =
      "body.island-map-open > *:not(#islandMapOverlay):not(canvas){visibility:hidden!important}";
    document.head.appendChild(style);
    document.body.appendChild(root);
    this.root = root;
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");

    canvas.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || this._drag) return;
      this._drag = { id: e.pointerId, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY, moved: false };
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener("pointermove", (e) => {
      const drag = this._drag;
      const { clientX: x, clientY: y } = e;
      if (!drag) {
        canvas.style.cursor = this.hitPin(x, y) ? "pointer" : "grab";
        return;
      }
      if (drag.id !== e.pointerId) return;
      if (!drag.moved && Math.hypot(x - drag.startX, y - drag.startY) < CLICK_SLOP) return;
      drag.moved = true;
      canvas.style.cursor = "grabbing";
      this.onPan(x - drag.x, y - drag.y);
      drag.x = x;
      drag.y = y;
    });
    canvas.addEventListener("pointerup", (e) => {
      const drag = this._drag;
      if (drag?.id !== e.pointerId) return;
      const pin = this.hitPin(e.clientX, e.clientY);
      this._drag = null;
      canvas.style.cursor = pin ? "pointer" : "grab";
      if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < CLICK_SLOP && pin) {
        this.selectWaypoint(pin);
      }
    });
    const endDrag = (e) => {
      if (this._drag?.id !== e.pointerId) return;
      this._drag = null;
      canvas.style.cursor = "grab";
    };
    canvas.addEventListener("pointercancel", endDrag);
    canvas.addEventListener("lostpointercapture", endDrag);
    canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      this.onZoom(Math.exp(-e.deltaY * 0.0012));
    }, { passive: false });
  }

  selectWaypoint(pin) {
    this.onWaypoint(pin && { x: pin.x, z: pin.z, name: pin.name });
    this.draw();
  }

  hitPin(x, y) {
    let nearest = null, distance = PIN_HIT_RADIUS;
    for (let i = this._hits.length - 1; i >= 0; i--) {
      const { pin, sx, sy, label } = this._hits[i];
      if (label && x >= label.x && x <= label.x + label.w && y >= label.y && y <= label.y + label.h) return pin;
      const d = Math.hypot(x - sx, y - sy);
      if (d < distance) { nearest = pin; distance = d; }
    }
    return nearest;
  }

  toggle() { this.setOpen(!this.open); }

  setOpen(open) {
    if (this.open === open) return;
    this.open = open;
    this.root.hidden = !open;
    document.body.classList.toggle("island-map-open", open);
    if (open) {
      const loop = () => {
        if (!this.open) return;
        this.draw();
        this._raf = requestAnimationFrame(loop);
      };
      loop();
    } else {
      cancelAnimationFrame(this._raf);
      this._drag = null;
      this.canvas.style.cursor = "grab";
    }
    this.onToggle(open);
  }

  draw() {
    const { canvas, ctx } = this;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = window.innerWidth, H = window.innerHeight;
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const { missions = [], npcs = [], shops = [], homes = [], ownedHomes = [], civic = [], player } = this.getMarkers();
    const zoom = this.getZoom();
    const { waypoint, objective, route } = this.getNavigation();
    const color = waypoint ? WAYPOINT_COLOR : undefined;
    drawRoadRoute(ctx, this.project, route, color);
    drawRoadApproach(ctx, this.project, route, waypoint ?? objective, color);
    this.clearRoute.hidden = this.routeStatus.hidden = !waypoint;
    if (waypoint) {
      const status = t(!route ? "No drivable route to " + waypoint.name
        : hasRoadApproach(route, waypoint) ? "Drive near " + waypoint.name + " · Continue on foot"
        : "Route to " + waypoint.name);
      if (this.routeStatus.textContent !== status) this.routeStatus.textContent = status;
    }
    this._hits.length = 0;

    if (player) {
      const [px, py] = this.project(player.x, player.z);
      const pulse = 1 + Math.sin(performance.now() / 280) * 0.18;
      ctx.save();
      ctx.translate(px, py);
      // Pulsing halo so the player pops out of the plate clutter.
      ctx.beginPath();
      ctx.arc(0, 0, 26 * pulse, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(59,130,246,0.22)";
      ctx.fill();
      ctx.strokeStyle = "rgba(147,197,253,0.85)";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.rotate(-(player.heading || 0) + Math.PI);
      ctx.scale(2 * pulse, 2 * pulse);
      ctx.fillStyle = "#3b82f6";
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.lineTo(7.5, 8);
      ctx.lineTo(-7.5, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    const plates = [
      ...missions.map((m) => ({ ...m, kind: "mission" })),
      ...shops.map((m) => ({ ...m, kind: "shop" })),
      ...homes.map((m) => ({ ...m, kind: "home" })),
      ...ownedHomes.map((m) => ({ ...m, kind: "ownedHome" })),
      ...civic.map((m) => ({ ...m, kind: "civic" })),
      // NPC plates only when zoomed in enough to read them; dots always.
      ...npcs.map((m) => ({ ...m, kind: "npc", plate: zoom >= 1.6 })),
    ];
    ctx.font = "700 12px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const visible = plates.filter((plate) => this.filters.has(plate.kind)).map((plate) => {
      const [sx, sy] = this.project(plate.x, plate.z);
      return { pin: plate, sx, sy, label: null };
    }).filter(({ sx, sy }) => sx >= -80 && sy >= -40 && sx <= W + 80 && sy <= H + 40);
    this._hits.push(...visible);
    const placed = [];
    for (const hit of visible) {
      const { pin: plate, sx, sy } = hit;
      if (plate.plate === false) continue;
      const style = PLATE_STYLES[plate.kind];
      const textW = ctx.measureText(plate.name).width + 14;
      const textH = 20;
      let box = null;
      for (let radius = 0; radius <= 10 && !box; radius++) {
        for (let row = -radius; row <= radius && !box; row++) {
          for (let column = -radius; column <= radius; column++) {
            if (Math.max(Math.abs(row), Math.abs(column)) !== radius) continue;
            const candidate = {
              x: sx + column * (textW / 2 + 22) - textW / 2,
              y: sy - 30 + row * 27,
              w: textW, h: textH,
            };
            if (candidate.x < 8 || candidate.x + textW > W - 8 ||
                candidate.y < 165 || candidate.y + textH > H - 38) continue;
            if (placed.some((b) => candidate.x < b.x + b.w + 4 &&
                candidate.x + textW + 4 > b.x && candidate.y < b.y + b.h + 4 &&
                candidate.y + textH + 4 > b.y)) continue;
            if (visible.some((other) =>
                other.sx >= candidate.x - 9 && other.sx <= candidate.x + textW + 9 &&
                other.sy >= candidate.y - 9 && other.sy <= candidate.y + textH + 9)) continue;
            box = candidate;
            break;
          }
        }
      }
      if (!box) continue;
      placed.push(box);
      hit.label = box;
      const endX = Math.max(box.x, Math.min(sx, box.x + box.w));
      const endY = Math.max(box.y, Math.min(sy, box.y + box.h));
      const distance = Math.hypot(endX - sx, endY - sy);
      if (distance > 9) {
        ctx.strokeStyle = style.border;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(sx + (endX - sx) * 7 / distance, sy + (endY - sy) * 7 / distance);
        ctx.lineTo(endX, endY);
        ctx.stroke();
      }
      ctx.fillStyle = style.bg;
      ctx.strokeStyle = style.border;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(box.x, box.y, textW, textH, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = style.fg;
      ctx.fillText(plate.name, box.x + textW / 2, box.y + textH / 2 + 0.5);
    }
    for (const { pin, sx, sy } of visible) {
      const style = PLATE_STYLES[pin.kind];
      if (pin.kind === "ownedHome") {
        // Gold disc + house glyph: your house, readable at any zoom.
        ctx.fillStyle = style.dot;
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sx, sy, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#422006";
        ctx.beginPath();
        ctx.moveTo(sx, sy - 6.5);
        ctx.lineTo(sx + 6, sy - 0.5);
        ctx.lineTo(sx + 4.2, sy - 0.5);
        ctx.lineTo(sx + 4.2, sy + 5.5);
        ctx.lineTo(sx + 1.4, sy + 5.5);
        ctx.lineTo(sx + 1.4, sy + 1.8);
        ctx.lineTo(sx - 1.4, sy + 1.8);
        ctx.lineTo(sx - 1.4, sy + 5.5);
        ctx.lineTo(sx - 4.2, sy + 5.5);
        ctx.lineTo(sx - 4.2, sy - 0.5);
        ctx.lineTo(sx - 6, sy - 0.5);
        ctx.closePath();
        ctx.fill();
        continue;
      }
      ctx.fillStyle = style.dot;
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(sx, sy, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    if (waypoint) drawWaypointPin(ctx, this.project, waypoint);
    else if (hasRoadApproach(route, objective)) drawWaypointPin(ctx, this.project, objective, 6, "#f43f7f");
  }
}
