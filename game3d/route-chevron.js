/**
 * Center-top HUD blue chevron that points along the active traced driving
 * road route (mission objective or map waypoint). Only shown while driving.
 */
import { routeGuidancePoint } from "./mission-nav.js";

const ARRIVAL_HIDE_DISTANCE = 6;

export class RouteChevron {
  constructor() {
    const el = document.createElement("div");
    el.id = "routeChevron";
    el.hidden = true;
    el.setAttribute("aria-hidden", "true");
    el.style.cssText =
      "position:fixed;top:20px;left:50%;transform:translateX(-50%);" +
      "width:56px;height:56px;display:flex;align-items:center;justify-content:center;" +
      "pointer-events:none;z-index:40;" +
      "filter:drop-shadow(0 3px 8px rgba(0,0,0,0.55));";

    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 64 64");
    svg.setAttribute("width", "52");
    svg.setAttribute("height", "52");
    svg.style.cssText = "display:block;transform-origin:50% 50%;will-change:transform;";
    svg.innerHTML =
      '<defs>' +
        '<linearGradient id="routeChevronGrad" x1="0%" y1="0%" x2="0%" y2="100%">' +
          '<stop offset="0%" stop-color="#60a5fa"/>' +
          '<stop offset="100%" stop-color="#2563eb"/>' +
        '</linearGradient>' +
      '</defs>' +
      '<path d="M32 6 L56 46 L32 36 L8 46 Z" ' +
        'fill="url(#routeChevronGrad)" stroke="#eff6ff" stroke-width="3.5" ' +
        'stroke-linejoin="round"/>';
    el.appendChild(svg);

    const style = document.createElement("style");
    style.textContent =
      "#routeChevron[hidden]," +
      "body.island-map-open #routeChevron," +
      "body.game-ui-hidden #routeChevron," +
      "body.wake-cinematic #routeChevron," +
      "body.mobile-portrait-blocked #routeChevron{display:none!important}";
    document.head.appendChild(style);
    document.body.appendChild(el);

    this.el = el;
    this.arrow = svg;
    this._angle = 0;
    this._hasAngle = false;
  }

  update({ dt = 0.016, visible = false, route = null, x = 0, z = 0, speed = 0, azimuth = 0 }) {
    if (!visible || !route || route.length < 2) {
      if (!this.el.hidden) this.el.hidden = true;
      this._hasAngle = false;
      return;
    }

    const lookahead = Math.max(12, Math.min(28, 12 + Math.abs(speed) * 0.45));
    const target = routeGuidancePoint(route, x, z, lookahead);
    if (!target || target.remaining < ARRIVAL_HIDE_DISTANCE) {
      if (!this.el.hidden) this.el.hidden = true;
      this._hasAngle = false;
      return;
    }

    const dx = target.x - x;
    const dz = target.z - z;
    // Camera ground basis from GameRenderer (azimuth=0 faces North/-Z).
    const fwdX = -Math.sin(azimuth);
    const fwdZ = -Math.cos(azimuth);
    const rightX = Math.cos(azimuth);
    const rightZ = -Math.sin(azimuth);
    const localForward = dx * fwdX + dz * fwdZ;
    const localRight = dx * rightX + dz * rightZ;
    const targetAngle = Math.atan2(localRight, localForward);

    if (!this._hasAngle) {
      this._angle = targetAngle;
      this._hasAngle = true;
    } else {
      const delta = Math.atan2(Math.sin(targetAngle - this._angle), Math.cos(targetAngle - this._angle));
      const lerp = 1 - Math.exp(-10 * Math.max(0.001, dt));
      this._angle += delta * lerp;
    }

    const deg = (this._angle * 180) / Math.PI;
    this.arrow.style.transform = `rotate(${deg.toFixed(1)}deg)`;
    if (this.el.hidden) this.el.hidden = false;
  }
}
