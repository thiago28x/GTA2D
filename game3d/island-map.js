/**
 * Fullscreen island map (M key): literal top-down render of the actual
 * island (orthographic overview camera in renderer.js), with traffic /
 * NPCs / vehicles hidden by main.js and SFX paused. This module is the
 * overlay layer: name plates for missions, named NPCs and enterable
 * interiors (grocery stores etc.), projected from world positions each
 * frame, plus drag-pan / scroll-zoom input forwarded to the camera.
 */

const PLATE_STYLES = {
  mission: { dot: "#f43f7f", bg: "rgba(67,10,32,0.92)", fg: "#ffd7e6", border: "#f43f7f" },
  npc: { dot: "#ffd166", bg: "rgba(46,36,8,0.92)", fg: "#ffe9b0", border: "#ffd166" },
  shop: { dot: "#4ade80", bg: "rgba(8,44,24,0.92)", fg: "#c8f7d8", border: "#4ade80" },
};

export class IslandMap {
  /**
   * @param {object} opts
   * @param {string} opts.title island name
   * @param {() => {missions:Array, npcs:Array, shops:Array, player:object}} opts.getMarkers
   * @param {(wx:number, wz:number) => [number, number]} opts.project world -> screen px
   * @param {() => number} opts.getZoom camera zoom (1 = whole island)
   * @param {(dx:number, dy:number) => void} opts.onPan drag delta in px
   * @param {(factor:number) => void} opts.onZoom wheel zoom factor
   * @param {(open:boolean)=>void} opts.onToggle
   */
  constructor({ title, getMarkers, project, getZoom, onPan, onZoom, onToggle }) {
    this.getMarkers = getMarkers;
    this.project = project;
    this.getZoom = getZoom;
    this.onPan = onPan;
    this.onZoom = onZoom;
    this.onToggle = onToggle || (() => {});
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
    titleEl.textContent = title || "Island Map";
    root.appendChild(titleEl);

    const hint = document.createElement("div");
    hint.style.cssText =
      "position:absolute;bottom:14px;left:16px;color:#fff;font-size:13px;font-weight:600;" +
      "text-shadow:0 1px 6px rgba(0,0,0,.7)";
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
      this._drag = { x: e.clientX, y: e.clientY };
      canvas.setPointerCapture(e.pointerId);
      canvas.style.cursor = "grabbing";
    });
    canvas.addEventListener("pointermove", (e) => {
      if (!this._drag) return;
      this.onPan(e.clientX - this._drag.x, e.clientY - this._drag.y);
      this._drag = { x: e.clientX, y: e.clientY };
    });
    const endDrag = () => { this._drag = null; canvas.style.cursor = "grab"; };
    canvas.addEventListener("pointerup", endDrag);
    canvas.addEventListener("pointercancel", endDrag);
    canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      this.onZoom(Math.exp(-e.deltaY * 0.0012));
    }, { passive: false });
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

    const { missions = [], npcs = [], shops = [], player } = this.getMarkers();
    const zoom = this.getZoom();

    if (player) {
      const [px, py] = this.project(player.x, player.z);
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

    const plates = [
      ...missions.map((m) => ({ ...m, kind: "mission" })),
      ...shops.map((m) => ({ ...m, kind: "shop" })),
      // NPC plates only when zoomed in enough to read them; dots always.
      ...npcs.map((m) => ({ ...m, kind: "npc", plate: zoom >= 1.6 })),
    ];
    ctx.font = "700 12px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const placed = [];
    for (const plate of plates) {
      const [sx, sy] = this.project(plate.x, plate.z);
      if (sx < -80 || sy < -40 || sx > W + 80 || sy > H + 40) continue;
      const style = PLATE_STYLES[plate.kind];
      ctx.fillStyle = style.dot;
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(sx, sy, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (plate.plate === false) continue;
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
