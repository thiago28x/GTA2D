/**
 * Fullscreen island map (M key). Top-down 2D canvas drawn from the actual
 * loaded region map data (terrain outline/holes/islets, walkways, authored
 * road network, building footprints) so editor map changes show up here
 * automatically. No traffic/vehicles. Name plates for missions, named NPCs
 * and enterable interiors (grocery stores etc.). Drag to pan, wheel to zoom.
 */
import { getRoadLayout } from "../shared/road-furniture.js";

/** Mix a hex color toward warm gray so footprints sit quietly on the land. */
function muteColor(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
  if (!m) return "#cfc4ae";
  const n = parseInt(m[1], 16);
  const mix = (c, g) => Math.round(c * 0.45 + g * 0.55);
  const r = mix((n >> 16) & 255, 207), g = mix((n >> 8) & 255, 196), b = mix(n & 255, 174);
  return `rgb(${r},${g},${b})`;
}

const PLATE_STYLES = {
  mission: { dot: "#f43f7f", bg: "rgba(67,10,32,0.92)", fg: "#ffd7e6", border: "#f43f7f" },
  npc: { dot: "#ffd166", bg: "rgba(46,36,8,0.92)", fg: "#ffe9b0", border: "#ffd166" },
  shop: { dot: "#4ade80", bg: "rgba(8,44,24,0.92)", fg: "#c8f7d8", border: "#4ade80" },
};

export class IslandMap {
  /**
   * @param {object} opts
   * @param {object} opts.regionMap loaded island map JSON
   * @param {Array} opts.footprints world building footprints [{x,z,w,d,color}]
   * @param {() => {missions:Array, npcs:Array, shops:Array, player:object}} opts.getMarkers
   *   missions/npcs/shops: [{x, z, name}], player: {x, z, heading}
   * @param {(open:boolean)=>void} opts.onToggle
   */
  constructor({ regionMap, footprints, getMarkers, onToggle }) {
    this.regionMap = regionMap;
    this.footprints = footprints || [];
    this.getMarkers = getMarkers;
    this.onToggle = onToggle || (() => {});
    this.open = false;
    this.scale = 3; // px per world unit
    this.centerX = 0;
    this.centerZ = 0;
    this._drag = null;

    const root = document.createElement("div");
    root.id = "islandMapOverlay";
    root.hidden = true;
    root.style.cssText =
      "position:fixed;inset:0;z-index:80;background:#1d7f8c;font-family:system-ui,sans-serif";
    const canvas = document.createElement("canvas");
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;cursor:grab;touch-action:none";
    root.appendChild(canvas);

    const title = document.createElement("div");
    title.style.cssText =
      "position:absolute;top:14px;left:16px;color:#fff;font-weight:800;font-size:22px;" +
      "text-shadow:0 2px 8px rgba(0,0,0,.55);pointer-events:none";
    title.textContent = regionMap?.name || "Island Map";
    root.appendChild(title);

    const hint = document.createElement("div");
    hint.style.cssText =
      "position:absolute;bottom:14px;left:16px;color:#e8fbff;font-size:13px;font-weight:600;" +
      "text-shadow:0 1px 6px rgba(0,0,0,.6);pointer-events:none";
    hint.innerHTML =
      '<span style="color:#f43f7f">●</span> Missions &nbsp;' +
      '<span style="color:#ffd166">●</span> NPCs &nbsp;' +
      '<span style="color:#4ade80">●</span> Shops &nbsp;' +
      '<span style="color:#3b82f6">▲</span> You &nbsp;·&nbsp; Drag to pan · Scroll to zoom · M / Esc to close';
    root.appendChild(hint);

    const close = document.createElement("button");
    close.type = "button";
    close.textContent = "✕";
    close.setAttribute("aria-label", "Close map");
    close.style.cssText =
      "position:absolute;top:12px;right:14px;width:40px;height:40px;border-radius:10px;" +
      "border:1px solid rgba(255,255,255,.5);background:rgba(10,18,28,.75);color:#fff;" +
      "font-size:18px;font-weight:800;cursor:pointer";
    close.addEventListener("click", () => this.setOpen(false));
    root.appendChild(close);

    document.body.appendChild(root);
    this.root = root;
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");

    canvas.addEventListener("pointerdown", (e) => {
      this._drag = { x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(e.pointerId);
      canvas.style.cursor = "grabbing";
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!this._drag) return;
      this.centerX -= (e.clientX - this._drag.x) / this.scale;
      this.centerZ -= (e.clientY - this._drag.y) / this.scale;
      this._drag = { x: e.clientX, y: e.clientY };
      this.draw();
    });
    const endDrag = () => { this._drag = null; canvas.style.cursor = "grab"; };
    canvas.addEventListener("pointerup", endDrag);
    canvas.addEventListener("pointercancel", endDrag);
    canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left, my = e.clientY - rect.top;
      const [wx, wz] = this.screenToWorld(mx, my);
      this.scale = Math.max(0.7, Math.min(14, this.scale * Math.exp(-e.deltaY * 0.0012)));
      // Keep the world point under the cursor pinned.
      this.centerX = wx - (mx - canvas.width / 2) / this.scale;
      this.centerZ = wz - (my - canvas.height / 2) / this.scale;
      this.draw();
    }, { passive: false });
    window.addEventListener("resize", () => { if (this.open) this.draw(); });
  }

  toggle() { this.setOpen(!this.open); }

  setOpen(open) {
    if (this.open === open) return;
    this.open = open;
    this.root.hidden = !open;
    if (open) {
      // Fit the whole island (from the loaded terrain outline) on open.
      const poly = this.regionMap?.terrain?.polygon || [];
      if (poly.length >= 3) {
        let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
        for (const [x, z] of poly) {
          minX = Math.min(minX, x); maxX = Math.max(maxX, x);
          minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
        }
        this.centerX = (minX + maxX) / 2;
        this.centerZ = (minZ + maxZ) / 2;
        this.scale = Math.max(0.7, Math.min(
          window.innerWidth / (maxX - minX + 30),
          window.innerHeight / (maxZ - minZ + 30)));
      }
      this.draw();
    }
    this.onToggle(open);
  }

  worldToScreen(wx, wz) {
    return [
      this.canvas.width / 2 + (wx - this.centerX) * this.scale,
      this.canvas.height / 2 + (wz - this.centerZ) * this.scale,
    ];
  }

  screenToWorld(sx, sy) {
    return [
      this.centerX + (sx - this.canvas.width / 2) / this.scale,
      this.centerZ + (sy - this.canvas.height / 2) / this.scale,
    ];
  }

  draw() {
    const { canvas, ctx } = this;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const W = window.innerWidth, H = window.innerHeight;
    const toScreen = (wx, wz) => [
      W / 2 + (wx - this.centerX) * this.scale,
      H / 2 + (wz - this.centerZ) * this.scale,
    ];

    // Water: soft vertical gradient, deeper at the edges
    const water = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.2, W / 2, H / 2, Math.max(W, H) * 0.75);
    water.addColorStop(0, "#5fb6c4");
    water.addColorStop(0.55, "#3d9db2");
    water.addColorStop(1, "#257d95");
    ctx.fillStyle = water;
    ctx.fillRect(0, 0, W, H);

    const terrain = this.regionMap?.terrain;
    const traceRing = (ring) => {
      if (!Array.isArray(ring) || ring.length < 3) return;
      ring.forEach(([x, z], i) => {
        const [sx, sy] = toScreen(x, z);
        if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
      });
      ctx.closePath();
    };
    // Land (authored outline + holes + islets from the loaded map)
    ctx.beginPath();
    traceRing(terrain?.polygon);
    for (const hole of terrain?.holes ?? []) traceRing(hole);
    for (const [outer, ...holes] of terrain?.islets ?? []) {
      traceRing(outer);
      for (const hole of holes) traceRing(hole);
    }
    // Depth contour rings around the coast (stroke the outline fat + faint)
    for (const [ringW, alpha] of [[26, 0.10], [15, 0.13], [7, 0.16]]) {
      ctx.strokeStyle = `rgba(230,250,252,${alpha})`;
      ctx.lineWidth = ringW;
      ctx.stroke();
    }
    // Sand rim, then land
    ctx.strokeStyle = "#ecd9a8";
    ctx.lineWidth = Math.max(3, this.scale * 2.2);
    ctx.stroke();
    ctx.fillStyle = "#a9c46a";
    ctx.fill("evenodd");
    ctx.strokeStyle = "rgba(120,100,60,0.35)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Walkways
    ctx.strokeStyle = "rgba(240,230,200,0.8)";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const walk of terrain?.walkways ?? []) {
      ctx.beginPath();
      (walk.points || []).forEach(([x, z], i) => {
        const [sx, sy] = toScreen(x, z);
        if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
      });
      ctx.lineWidth = Math.max(1.5, (walk.width || 1.6) * this.scale);
      ctx.stroke();
    }

    // Authored road network (same samples the 3D scene builds)
    for (const { samples, width } of getRoadLayout(this.regionMap).sampledRoads) {
      ctx.beginPath();
      samples.forEach(([x, z], i) => {
        const [sx, sy] = toScreen(x, z);
        if (i === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
      });
      ctx.strokeStyle = "rgba(255,252,240,0.9)";
      ctx.lineWidth = Math.max(2, width * this.scale + 2.5);
      ctx.stroke();
      ctx.strokeStyle = "#7a808c";
      ctx.lineWidth = Math.max(1.5, width * this.scale);
      ctx.stroke();
      if (this.scale >= 1.3) {
        ctx.strokeStyle = "rgba(255,214,120,0.85)";
        ctx.lineWidth = 1.4;
        ctx.setLineDash([7, 7]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // Building footprints
    for (const fp of this.footprints) {
      const [sx, sy] = toScreen(fp.x, fp.z);
      const w = Math.max(2, (fp.w || 4) * this.scale);
      const d = Math.max(2, (fp.d || 4) * this.scale);
      if (sx < -w || sy < -d || sx > W + w || sy > H + d) continue;
      ctx.fillStyle = muteColor(fp.color || "#d8cfc0");
      ctx.strokeStyle = "rgba(90,80,60,0.4)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.rect(sx - w / 2, sy - d / 2, w, d);
      ctx.fill();
      ctx.stroke();
    }

    const { missions = [], npcs = [], shops = [], player } = this.getMarkers();

    // Player arrow
    if (player) {
      const [px, py] = toScreen(player.x, player.z);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(-(player.heading || 0) + Math.PI);
      ctx.fillStyle = "#3b82f6";
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.lineTo(7.5, 8);
      ctx.lineTo(-7.5, 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Name plates with greedy declutter (nudge down until no overlap)
    const plates = [
      ...missions.map((m) => ({ ...m, kind: "mission" })),
      ...shops.map((m) => ({ ...m, kind: "shop" })),
      // NPC plates only when zoomed in enough to read them; dots always.
      ...npcs.map((m) => ({ ...m, kind: "npc", plate: this.scale >= 1.1 })),
    ];
    ctx.font = "700 12px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const placed = [];
    for (const plate of plates) {
      const [sx, sy] = toScreen(plate.x, plate.z);
      if (sx < -80 || sy < -40 || sx > W + 80 || sy > H + 40) continue;
      const style = PLATE_STYLES[plate.kind];
      // Dot at the exact spot
      ctx.fillStyle = style.dot;
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(sx, sy, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (plate.plate === false) continue;
      // Plate above the dot, nudged to avoid collisions
      const textW = ctx.measureText(plate.name).width + 14;
      const textH = 20;
      let py = sy - 20;
      for (let tries = 0; tries < 7; tries++) {
        const box = { x: sx - textW / 2, y: py - textH / 2, w: textW, h: textH };
        const hit = placed.some((b) =>
          box.x < b.x + b.w && box.x + box.w > b.x && box.y < b.y + b.h && box.y + box.h > b.y);
        if (!hit) { placed.push(box); break; }
        py -= textH + 3;
        if (tries === 6) placed.push(box);
      }
      ctx.fillStyle = style.bg;
      ctx.strokeStyle = style.border;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(sx - textW / 2, py - textH / 2, textW, textH, 6);
      ctx.fill();
      ctx.stroke();
      // Leader line if nudged away
      if (py < sy - 26) {
        ctx.strokeStyle = style.border;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(sx, py + textH / 2);
        ctx.lineTo(sx, sy - 6);
        ctx.stroke();
      }
      ctx.fillStyle = style.fg;
      ctx.fillText(plate.name, sx, py + 0.5);
    }
  }
}
