import { TurnGuidance } from "./turn-guidance.js";

const CANVAS_W = 312;
const CANVAS_H = 240;
const DRIVING = { highlight: "#589eff", face: "#246ff2", base: "#174cc6" };
const WALKING = { highlight: "#87deff", face: "#40bfff", base: "#258cf2" };

export function chevronPalette(onFoot) {
  return onFoot ? WALKING : DRIVING;
}

// Project a chunky arrow onto a tilted plane. The stem makes the tail
// unmistakable even when the route points back toward the camera.
const POINTER = [[0, -106], [80, 4], [32, 4], [32, 83], [-32, 83], [-32, 4], [-80, 4]];

function drawPointer(ctx, angle, onFoot) {
  const c = Math.cos(angle), s = Math.sin(angle);
  const points = POINTER.map(([x, z]) => {
    const depth = x * s + z * c;
    const scale = 1 / (1 - depth / 415);
    return [(x * c - z * s) * scale, 90 + depth * 0.65 * scale];
  });
  const top = new Path2D();
  ctx.lineWidth = 10;
  ctx.strokeStyle = "#111936";
  for (let i = 0; i < points.length; i++) {
    const [x, y] = points[i];
    const [nx, ny] = points[(i + 1) % points.length];
    if (i) top.lineTo(x, y);
    else top.moveTo(x, y);
    if (nx >= x) continue; // Only the edges facing the camera expose a wall.
    const wall = new Path2D();
    wall.moveTo(x, y);
    wall.lineTo(nx, ny);
    wall.lineTo(nx, ny + 16);
    wall.lineTo(x, y + 16);
    wall.closePath();
    ctx.stroke(wall);
    ctx.fillStyle = ny > y ? "#123c99" : onFoot ? "#1671cb" : "#10348d";
    ctx.fill(wall);
  }
  top.closePath();
  ctx.stroke(top);
  return top;
}

const HUD_HIDE_DIST_DRIVING = 16;
const HUD_HIDE_DIST_FOOT = 7;

export class RouteChevron {
  constructor() {
    this.guidance = new TurnGuidance();
    this.bend = new Path2D("M-70 164 V109 Q-70 55 -14 55 H8 V21 L87 76 L8 131 V97 H-9 Q-28 97 -28 116 V164 Z");
    const el = document.createElement("div");
    el.id = "routeChevron";
    el.hidden = true;
    el.setAttribute("aria-hidden", "true");
    el.style.cssText =
      `position:fixed;width:${CANVAS_W}px;height:${CANVAS_H}px;pointer-events:none;z-index:40;`;

    const canvas = document.createElement("canvas");
    canvas.style.cssText = `display:block;width:${CANVAS_W}px;height:${CANVAS_H}px;`;
    el.appendChild(canvas);
    this.label = document.createElement("span");
    el.appendChild(this.label);

    const style = document.createElement("style");
    style.textContent =
      "#routeChevron{top:16px;left:50%;transform:translateX(-50%);transform-origin:top center}" +
      "#routeChevron span{position:absolute;top:196px;left:0;width:100%;text-align:center;" +
      "font:italic 900 40px/1.15 var(--th-display,sans-serif);color:white;paint-order:stroke fill;" +
      "-webkit-text-stroke:8px #17142b;text-shadow:0 5px #17142b}" +
      "body.touch-device #routeChevron{top:max(var(--hud-edge,6px),env(safe-area-inset-top));transform:translateX(-50%) scale(0.38)}" +
      "@media (max-width:900px),(max-height:520px){" +
      "#routeChevron{top:max(6px,env(safe-area-inset-top));transform:translateX(-50%) scale(0.38)}}" +
      "#routeChevron[hidden]," +
      "body.island-map-open #routeChevron," +
      "body.game-ui-hidden #routeChevron," +
      "body.wake-cinematic #routeChevron{display:none!important}";
    document.head.appendChild(style);
    document.body.appendChild(el);

    this.el = el;
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.compact = window.matchMedia("(max-width:900px),(max-height:520px)");
    this._dpr = 0;
    this._angle = 0;
    this._hasAngle = false;
  }

  _ensureSize() {
    const compact = this.compact.matches || document.body.classList.contains("touch-device");
    const dpr = Math.min(compact ? 1 : 2, window.devicePixelRatio || 1);
    if (this._dpr === dpr) return;
    this._dpr = dpr;
    this.canvas.width = Math.round(CANVAS_W * dpr);
    this.canvas.height = Math.round(CANVAS_H * dpr);
  }

  _draw(angle, bend, onFoot) {
    const { ctx, _dpr: dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.translate(CANVAS_W / 2, 0);
    ctx.lineJoin = "round";

    let path = this.bend;
    if (bend) {
      ctx.scale(bend, 1);
      ctx.translate(0, 7);
      ctx.lineWidth = 10;
      ctx.strokeStyle = "#111936";
      ctx.stroke(path);
      ctx.fillStyle = "#123c99";
      ctx.fill(path);
      ctx.translate(0, -7);
      ctx.stroke(path);
    } else {
      path = drawPointer(ctx, angle, onFoot);
    }

    const palette = chevronPalette(onFoot);
    const fill = ctx.createLinearGradient(0, 22, 0, 165);
    fill.addColorStop(0, "#b9f2ff");
    fill.addColorStop(0.38, palette.highlight);
    fill.addColorStop(0.39, palette.face);
    fill.addColorStop(1, palette.base);
    ctx.fillStyle = fill;
    ctx.fill(path);
    ctx.strokeStyle = "#d6f5ff";
    ctx.lineWidth = 3;
    ctx.stroke(path);
  }

  update({ dt, route, roadStart = 0, x, z, speed, azimuth, onFoot }) {
    const cue = this.guidance.update(route, roadStart, x, z, Math.abs(speed), onFoot, azimuth);
    if (!cue) {
      if (!this.el.hidden) this.el.hidden = true;
      this._hasAngle = false;
      return null;
    }

    // Hide the large HUD arrow on the final meters before the destination, where
    // the ground chevrons and green dashed bay indicator are already right ahead.
    const end = route?.at(-1);
    const distToEnd = end ? Math.hypot(end[0] - x, end[1] - z) : Infinity;
    const hideDist = onFoot ? HUD_HIDE_DIST_FOOT : HUD_HIDE_DIST_DRIVING;
    if (!cue.turn && distToEnd <= hideDist) {
      if (!this.el.hidden) this.el.hidden = true;
      this._hasAngle = false;
      return cue;
    }

    const { turn, angle, now } = cue;
    const bend = turn && !now ? Math.sign(turn.inX * turn.outZ - turn.inZ * turn.outX) : 0;
    // Distance countdown disabled for now.
    // this.label.textContent = turn && !now ? Math.ceil(cue.distance) + " m" : "";
    if (!this._hasAngle || this._bend) {
      this._angle = angle;
    } else {
      const delta = Math.atan2(Math.sin(angle - this._angle), Math.cos(angle - this._angle));
      this._angle += delta * (1 - Math.exp(-10 * dt));
    }

    // A steady arrow costs no canvas work.
    const oldDpr = this._dpr;
    this._ensureSize();
    if (!this._hasAngle || bend !== this._bend || onFoot !== this._foot || oldDpr !== this._dpr ||
        (!bend && Math.abs(this._drawnAngle - this._angle) > 0.012)) {
      this._draw(this._angle, bend, onFoot);
      this._drawnAngle = this._angle;
      this._bend = bend;
      this._foot = onFoot;
    }
    this._hasAngle = true;
    if (this.el.hidden) this.el.hidden = false;
    return cue;
  }
}
