/**
 * Center-top HUD 3D blue chevron arrow that points along the active traced
 * route (mission objective or map waypoint), both driving and on foot.
 * Renders true 3D faceted geometry (extruded walls + ridged top facets +
 * perspective projection + directional shading) on a lightweight 2D canvas
 * so it uses zero extra WebGL contexts.
 */
import { TurnGuidance } from "./turn-guidance.js";

const CANVAS_W = 312;
const CANVAS_H = 240;
const SCALE = 87; // 3x scaled 3D chevron
const CAM_DIST = 4.6;
const PITCH = 0.72; // ~41° tilt so the extruded 3D side walls read clearly

// Chevron footprint in XZ (pointing toward -Z at angle = 0).
const RING = [
  [0.0, -1.0],     // 0: nose tip
  [0.82, 0.72],    // 1: right wing
  [0.0, 0.30],     // 2: rear notch
  [-0.82, 0.72],   // 3: left wing
];
const HALF_H = 0.16;
const RIDGE_Y = 0.30;
const RIDGE_PT = [0.0, RIDGE_Y, 0.08];

// Normalized directional light (upper-left-front).
const LIGHT = norm3([-0.42, 0.84, 0.34]);

function norm3([x, y, z]) {
  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

function sub3(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function cross3(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function dot3(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function rotY([x, y, z], a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [x * c + z * s, y, -x * s + z * c];
}

function rotX([x, y, z], a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [x, y * c - z * s, y * s + z * c];
}

function buildFaces() {
  const top = RING.map(([x, z]) => [x, HALF_H, z]);
  const bot = RING.map(([x, z]) => [x, -HALF_H, z]);
  const faces = [
    // Ridged top facets (outward +Y normal)
    { pts: [top[0], top[3], RIDGE_PT], kind: "top" },
    { pts: [top[0], RIDGE_PT, top[1]], kind: "top" },
    { pts: [top[3], top[2], RIDGE_PT], kind: "top" },
    { pts: [RIDGE_PT, top[2], top[1]], kind: "top" },
    // Bottom cap (outward -Y normal)
    { pts: [bot[0], bot[2], bot[3]], kind: "bottom" },
    { pts: [bot[0], bot[1], bot[2]], kind: "bottom" },
  ];
  for (let i = 0; i < RING.length; i++) {
    const j = (i + 1) % RING.length;
    // Outward-facing extruded wall quad
    faces.push({ pts: [top[i], top[j], bot[j], bot[i]], kind: "side" });
  }
  return faces;
}

const FACES = buildFaces();

export function chevronShadeColor(kind, normal, onFoot = false) {
  const ndl = Math.max(0, dot3(normal, LIGHT));
  const rim = Math.pow(1 - Math.abs(normal[2]), 2) * 0.14;
  // Half-vector specular for glossy 3D plastic/enamel feel.
  const half = norm3([LIGHT[0], LIGHT[1], LIGHT[2] + 1]);
  const spec = Math.pow(Math.max(0, dot3(normal, half)), 18) * (kind === "top" ? 0.42 : 0.18);

  let baseR = onFoot ? 96 : 37;
  let baseG = onFoot ? 185 : 99;
  let baseB = onFoot ? 250 : 235;
  let intensity = 0.42 + ndl * 0.62 + rim;
  if (kind === "top") {
    baseR = onFoot ? 147 : 59;
    baseG = onFoot ? 214 : 130;
    baseB = onFoot ? 255 : 246;
    intensity = 0.56 + ndl * 0.52 + rim;
  } else if (kind === "bottom") {
    baseR = onFoot ? 56 : 23;
    baseG = onFoot ? 130 : 58;
    baseB = onFoot ? 210 : 138;
    intensity = 0.35 + ndl * 0.25;
  }
  const r = Math.min(255, Math.round(baseR * intensity + 225 * spec));
  const g = Math.min(255, Math.round(baseG * intensity + 240 * spec));
  const b = Math.min(255, Math.round(baseB * intensity + 255 * spec));
  return `rgb(${r},${g},${b})`;
}

export class RouteChevron {
  constructor(nowText = "NOW") {
    this.guidance = new TurnGuidance();
    this.nowText = nowText;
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
      "#routeChevron span{position:absolute;top:183px;left:0;width:100%;text-align:center;" +
      "font:italic 900 40px/1.15 var(--th-display,sans-serif);color:white;paint-order:stroke fill;" +
      "-webkit-text-stroke:8px #17142b;text-shadow:0 5px #17142b}" +
      "#routeChevron .now{color:#ffc61a}" +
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

  _draw3D(angleRad, onFoot = false) {
    const { ctx, _dpr: dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);

    const cx = CANVAS_W * 0.5;
    const cy = CANVAS_H * 0.45;

    const projectedFaces = [];
    for (const face of FACES) {
      // Negate angle so +angle (right) rotates clockwise from top-down view.
      const camPts = face.pts.map((p) => rotX(rotY(p, -angleRad), PITCH));
      const e1 = sub3(camPts[1], camPts[0]);
      const e2 = sub3(camPts[2], camPts[0]);
      const normal = norm3(cross3(e1, e2));

      let avgZ = 0;
      for (const p of camPts) avgZ += p[2];
      avgZ /= camPts.length;

      // Backface cull relative to camera along +Z.
      if (normal[2] <= -0.02) continue;

      const screenPts = camPts.map(([px, py, pz]) => {
        const persp = CAM_DIST / (CAM_DIST - pz);
        return [cx + px * SCALE * persp, cy - py * SCALE * persp];
      });
      projectedFaces.push({ screenPts, normal, kind: face.kind, depth: avgZ });
    }

    projectedFaces.sort((a, b) => a.depth - b.depth);

    ctx.lineJoin = "round";
    for (const face of projectedFaces) {
      const { screenPts, normal, kind } = face;
      ctx.beginPath();
      for (let i = 0; i < screenPts.length; i++) {
        if (i === 0) ctx.moveTo(screenPts[i][0], screenPts[i][1]);
        else ctx.lineTo(screenPts[i][0], screenPts[i][1]);
      }
      ctx.closePath();
      ctx.fillStyle = chevronShadeColor(kind, normal, onFoot);
      ctx.fill();
      ctx.strokeStyle = kind === "top"
        ? "rgba(224, 242, 254, 0.72)"
        : "rgba(15, 23, 42, 0.32)";
      ctx.lineWidth = kind === "top" ? 2.2 : 1.8;
      ctx.stroke();
    }
  }

  // A bent arrow reads as "upcoming", unlike a diagonal bearing that
  // suggests driving across the block. Mirror a single silhouette for left.
  _drawBend(side, onFoot) {
    const { ctx, _dpr: dpr } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.translate(CANVAS_W / 2, 0);
    ctx.scale(side, 1);
    ctx.lineJoin = "round";
    const path = new Path2D();
    path.moveTo(-70, 164);
    path.lineTo(-70, 109);
    path.quadraticCurveTo(-70, 55, -14, 55);
    path.lineTo(8, 55);
    path.lineTo(8, 21);
    path.lineTo(87, 76);
    path.lineTo(8, 131);
    path.lineTo(8, 97);
    path.lineTo(-9, 97);
    path.quadraticCurveTo(-28, 97, -28, 116);
    path.lineTo(-28, 164);
    path.closePath();
    ctx.translate(0, 7);
    ctx.lineWidth = 10;
    ctx.strokeStyle = "#111936";
    ctx.stroke(path);
    ctx.fillStyle = "#123c99";
    ctx.fill(path);
    ctx.translate(0, -7);
    ctx.stroke(path);
    const fill = ctx.createLinearGradient(0, 22, 0, 165);
    fill.addColorStop(0, "#b9f2ff");
    fill.addColorStop(0.38, onFoot ? "#87deff" : "#589eff");
    fill.addColorStop(0.39, onFoot ? "#40bfff" : "#246ff2");
    fill.addColorStop(1, onFoot ? "#258cf2" : "#174cc6");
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

    const { turn, angle, now, distance } = cue;
    const bend = turn && !now ? Math.sign(turn.inX * turn.outZ - turn.inZ * turn.outX) : 0;
    const text = !turn ? "" : now ? this.nowText : Math.ceil(distance) + " m";
    if (text !== this._text) {
      this.label.textContent = this._text = text;
      this.label.classList.toggle("now", now);
    }
    if (!this._hasAngle || this._bend) {
      this._angle = angle;
    } else {
      const delta = Math.atan2(Math.sin(angle - this._angle), Math.cos(angle - this._angle));
      this._angle += delta * (1 - Math.exp(-10 * dt));
    }

    // The countdown is separate so a steady arrow costs no canvas work.
    const oldDpr = this._dpr;
    this._ensureSize();
    if (!this._hasAngle || bend !== this._bend || onFoot !== this._foot || oldDpr !== this._dpr ||
        (!bend && Math.abs(this._drawnAngle - this._angle) > 0.012)) {
      if (bend) this._drawBend(bend, onFoot);
      else this._draw3D(this._angle, onFoot);
      this._drawnAngle = this._angle;
      this._bend = bend;
      this._foot = onFoot;
    }
    this._hasAngle = true;
    if (this.el.hidden) this.el.hidden = false;
    return cue;
  }
}
