import * as THREE from "three";

const activeTags = new Set();
const _tmpVec = new THREE.Vector3();
let overlayEl = null;

function ensureOverlay() {
  if (overlayEl) return overlayEl;
  overlayEl = document.createElement("div");
  overlayEl.id = "nametag-overlay";
  Object.assign(overlayEl.style, {
    position: "fixed",
    inset: "0",
    pointerEvents: "none",
    overflow: "hidden",
    zIndex: "5",
  });
  document.body.appendChild(overlayEl);
  return overlayEl;
}

export function isObjectVisible(obj) {
  let cur = obj;
  while (cur) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  return true;
}

// A detached Three group can retain its own child/parent chain, but has
// no rendered position. Don't project its old transform to a DOM overlay.
export function isNameTagVisible(anchor) {
  for (let cur = anchor; cur; cur = cur.parent) {
    if (!cur.visible) return false;
    if (cur.isScene) return true;
  }
  return false;
}

export function syncNamedNpcNameTags(tags, bodies, entries, makeTag = createNameTag) {
  const seen = new Set();
  for (const body of bodies) {
    const group = entries.get(body.id)?.built?.group;
    if (!group) continue;
    seen.add(body.id);
    const prior = tags.get(body.id);
    const side = body.inVehicle && (body.storyPassenger || body.companionId) ? 1 : 0;
    if (prior?.parent === group) {
      if (prior.userData) prior.userData.side = side;
      continue;
    }
    if (prior) {
      prior.userData.dispose?.();
      prior.removeFromParent();
    }
    const tag = makeTag(body.name, {
      y: 2.05, color: body.tier === 2 ? "#ffd166" : "#a7f3ea", maxDist: 16,
    });
    if (tag.userData) tag.userData.side = side;
    group.add(tag);
    tags.set(body.id, tag);
  }
  // A hidden story passenger/cinematic actor can disappear completely from
  // NpcRenderer and later return with a new root. Remove old overlay entries,
  // not merely their 3D body, so the next sync recreates exactly one tag.
  for (const [id, tag] of tags) {
    if (seen.has(id)) continue;
    tag.userData.dispose?.();
    tag.removeFromParent();
    tags.delete(id);
  }
}

/**
 * Floating username tag rendered as a crisp HTML overlay element anchored to a THREE.Object3D.
 * Returns the anchor THREE.Object3D; call .userData.dispose() to remove the DOM element.
 */
export function createNameTag(text, { level = null, title = null, y = 2.6, color = "#ffffff", maxDist = null } = {}) {
  const container = ensureOverlay();

  const el = document.createElement("div");
  el.className = "th-nametag";
  Object.assign(el.style, {
    position: "absolute",
    left: "0",
    top: "0",
    display: "none",
    padding: "2px 7px",
    borderRadius: "4px",
    background: "rgba(18, 22, 34, 0.78)",
    borderLeft: `6px solid ${color}`,
    color,
    fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
    fontSize: "12px",
    fontWeight: "700",
    lineHeight: "1.25",
    letterSpacing: "0.01em",
    whiteSpace: "nowrap",
    textShadow: "0 1px 2px rgba(0, 0, 0, 0.9)",
    willChange: "transform",
    userSelect: "none",
  });

  const nameSpan = document.createElement("span");
  nameSpan.textContent = String(text || "");
  el.appendChild(nameSpan);

  const lvSpan = document.createElement("span");
  lvSpan.className = "th-nametag-lv";
  lvSpan.style.marginLeft = "3px";
  lvSpan.style.fontWeight = "600";
  el.appendChild(lvSpan);
  const renderLevel = (lv, rankTitle) => {
    lvSpan.textContent = lv != null ? ` Lv${lv}${rankTitle ? ` ${rankTitle}` : ""}` : "";
  };
  renderLevel(level, title);

  container.appendChild(el);

  const anchor = new THREE.Object3D();
  anchor.position.y = y;

  const entry = { anchor, el, maxDist, lastX: NaN, lastY: NaN, lastSide: 0 };
  activeTags.add(entry);

  anchor.userData.setLevelTitle = renderLevel;
  anchor.userData.dispose = () => {
    activeTags.delete(entry);
    el.remove();
  };

  return anchor;
}

// Reused by world speech; the vector is now in normalized screen space.
export function projectOverlayPoint(point, camera) {
  point.project(camera);
  return Number.isFinite(point.x) && Number.isFinite(point.y) && point.z >= -1 && point.z <= 1;
}

const SIDE_OFFSET_PX = 16;

export function nameTagTransform(x, y, side = 0) {
  if (side < 0) return `translate3d(${x - SIDE_OFFSET_PX}px, ${y}px, 0) translate(-100%, -50%)`;
  if (side > 0) return `translate3d(${x + SIDE_OFFSET_PX}px, ${y}px, 0) translate(0%, -50%)`;
  return `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
}

/** Projects all active name tags into screen space and updates their DOM positions. */
export function updateNameTags(camera, origin = null) {
  if (!camera || activeTags.size === 0) return;
  const w = window.innerWidth;
  const h = window.innerHeight;

  for (const entry of activeTags) {
    const { anchor, el, maxDist } = entry;
    if (!isNameTagVisible(anchor)) {
      if (el.style.display !== "none") el.style.display = "none";
      continue;
    }

    anchor.getWorldPosition(_tmpVec);
    if (maxDist != null && origin) {
      const dx = _tmpVec.x - origin.x;
      const dz = _tmpVec.z - origin.z;
      if (dx * dx + dz * dz > maxDist * maxDist) {
        if (el.style.display !== "none") el.style.display = "none";
        continue;
      }
    }
    if (!projectOverlayPoint(_tmpVec, camera)) {
      if (el.style.display !== "none") el.style.display = "none";
      continue;
    }

    const x = Math.round((_tmpVec.x * 0.5 + 0.5) * w);
    const y = Math.round((-_tmpVec.y * 0.5 + 0.5) * h);
    const side = anchor.userData?.side || 0;

    if (el.style.display !== "block") el.style.display = "block";
    if (x !== entry.lastX || y !== entry.lastY || side !== entry.lastSide) {
      el.style.transform = nameTagTransform(x, y, side);
      entry.lastX = x;
      entry.lastY = y;
      entry.lastSide = side;
    }
  }
}
