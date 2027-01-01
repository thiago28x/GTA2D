// The one arcade cabinet mesh + screen, reused by every interior that places
// one (Split Decision Lanes, the neon bar, catalog furniture). The recipe
// paints through the shared Batch api ({box,sphere,cyl}); bar interiors adapt
// their instanced Workshop to the same api, so there is exactly one cabinet.
import * as THREE from "three";
import { arcadeCabinet, arcadeGame, arcadeScreenRect } from "../shared/arcade-cabinets.js";

const ink = "#302b3e", shadow = "#493744", gold = "#ecd29c", rose = "#ba7481",
  chrome = "#b6c6bd", glass = "#88acae", brass = "#c09a68";
const glowing = { glow: .76 };
const stripes = [rose, "#427f81", "#71678d", gold];

export function buildArcadeCabinet(b, p) {
  const { w, d, h } = p;
  const C = (w1, h1, d1, x, y, z, c, o) => b.box(w1 * w, h1 * h, d1 * d, x * w, y * h, z * d, c, o);
  const col = arcadeGame(p.variant).color;
  C(.98, .076, .94, 0, .038, 0, ink);
  C(.90, .48, .91, 0, .29, -.025, col);
  C(.93, .418, .71, 0, .748, -.103, col);
  C(.964, .112, .73, 0, .934, -.08, shadow);
  C(.809, .082, .042, 0, .944, .288, ink);
  for (const s of [-1, 1]) {
    C(.041, .381, .029, s * .405, .749, .263, gold, glowing);
    C(.022, .30, .05, s * .34, .313, .438, chrome);
  }
  C(.73, .253, .039, 0, .748, .271, ink);
  C(.62, .206, .026, 0, .748, .303, glass, { glow: .58 });
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * .13;
    C(.049, .045, .015, x, .757 + (i % 2) * .03, .332, i % 2 ? rose : gold, glowing);
  }
  C(.822, .086, .312, 0, .554, .342, chrome, { rotX: .09 });
  b.cyl(.047, .052, .067, -w * .21, h * .608, d * .40, ink);
  b.cyl(.015, .015, .093, -w * .21, h * .648, d * .40, brass, { rotZ: .16 });
  b.sphere(.036, .036, .036, -w * .214, h * .682, d * .40, rose);
  for (let i = 0; i < 4; i++)
    b.cyl(.031, .031, .022, w * (.045 + (i % 2) * .147), h * .608, d * (.32 + Math.floor(i / 2) * .19), stripes[i], glowing);
  C(.28, .15, .045, 0, .29, .427, shadow);
  C(.135, .018, .020, 0, .323, .46, chrome);
}

// Adapt a bar Workshop (instanced parts, hex colors) to the Batch api above.
export function workshopArcadePainter(shop) {
  const hex = color => parseInt(String(color).replace("#", ""), 16);
  return {
    box: (w, h, d, x, y, z, color, o = {}) =>
      shop.part(o.glow ? "lit" : "box", x, y, z, w, h, d, hex(color), o.rotY ?? 0, o.rotZ ?? 0, o.rotX ?? 0),
    sphere: (rx, ry, rz, x, y, z, color) =>
      shop.part("ball", x, y, z, rx * 2, ry * 2, rz * 2, hex(color)),
    cyl: (top, bottom, h, x, y, z, color, o = {}) => {
      const diameter = Math.max(top, bottom) * 2;
      shop.part(o.glow ? "litRound" : "round", x, y, z, diameter, h, diameter, hex(color), o.rotY ?? 0, o.rotZ ?? 0, o.rotX ?? 0);
    },
  };
}

// --- Screens ---------------------------------------------------------------
// Each cabinet gets a pixel canvas on its glass. Idle cabinets run attract
// mode for their variant; while the player plays one, main.js swaps in the
// minigame painter for that cabinet only.
export const ARCADE_SCREEN_W = 96, ARCADE_SCREEN_H = 54;

function poly(c, points, color) {
  c.fillStyle = color;
  c.beginPath();
  points.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
  c.closePath();
  c.fill();
}
function disc(c, x, y, r, color) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
}

export function paintArcadeAttract(c, w, h, time, variant, index = 0) {
  const t = time + index * .71;
  c.fillStyle = "#28324d";
  c.fillRect(0, 0, w, h);
  if (variant === "racer") {
    poly(c, [[w * .40, 7], [w * .60, 7], [w * .93, h - 1], [w * .06, h - 1]], "#69758a");
    for (let i = 0; i < 6; i++) {
      const y = (i * 7 + t * 9) % h, sz = 1 + y * .1;
      c.fillStyle = "#f6d6a3";
      c.fillRect(w / 2 - sz * .5, y, sz, 1 + y * .09);
    }
    c.fillStyle = "#d39587";
    c.fillRect(w * .46 + Math.sin(t) * 6, h * .65, 7, 9);
    c.fillStyle = "#a9deca";
    c.fillRect(w * .46 + Math.sin(t) * 6 + 1, h * .65 + 2, 5, 3);
  } else if (variant === "fruit") {
    const palette = ["#d28a8e", "#f4cd86", "#79cbae"];
    for (let i = 0; i < 8; i++) {
      const x = 4 + i * 7, y = 8 + (i * 4 + Math.floor(t * 4)) % 25;
      disc(c, x, y, 2, palette[i % 3]);
      c.fillStyle = "#a6dc8a";
      c.fillRect(x, y - 3, 3, 1);
    }
    disc(c, w / 2 + Math.sin(t * 1.5) * 13, h - 8, 4, "#f2ce9c");
  } else {
    for (let i = 0; i < 16; i++) {
      c.fillStyle = "#c5c8ad";
      c.fillRect((i * 7) % w, (i * 9 + t * 8) % h, 1, 1);
    }
    for (let i = 0; i < 5; i++)
      poly(c, [[6 + i * 12 + Math.sin(t) * 2, 11], [9 + i * 12 + Math.sin(t) * 2, 17], [3 + i * 12 + Math.sin(t) * 2, 17]], "#8cc6b0");
    const x = w / 2 + Math.sin(t * .9) * 18;
    poly(c, [[x, h - 10], [x + 4, h - 4], [x - 4, h - 4]], "#e5a1a0");
    c.fillStyle = "#e8d2a1";
    c.fillRect(x, h - 12 - ((t * 14) % 20), 1, 3);
  }
  c.fillStyle = "#d5c89d";
  c.font = "bold 5px sans-serif";
  c.textAlign = "left";
  c.fillText(String(Math.floor(t * 3) % 9999).padStart(4, "0"), 2, 6);
}

// placements: raw props/fixtures; returns the screen controller main.js and
// the interiors share. cabinets are normalized records (shared/arcade-cabinets).
export function buildArcadeScreens(parent, placements) {
  const cabinets = placements.map(p => arcadeCabinet(p));
  if (!cabinets.length) return null;
  const root = new THREE.Group();
  root.name = "Arcade cabinet screens";
  parent.add(root);
  const geometry = new THREE.PlaneGeometry(1, 1);
  const screens = cabinets.map((cabinet, index) => {
    const canvas = document.createElement("canvas");
    canvas.width = ARCADE_SCREEN_W;
    canvas.height = ARCADE_SCREEN_H;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.generateMipmaps = false;
    texture.minFilter = texture.magFilter = THREE.NearestFilter;
    const material = new THREE.MeshBasicMaterial({ map: texture, toneMapped: false });
    const rect = arcadeScreenRect(cabinet);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.scale.set(rect.width, rect.height, 1);
    mesh.position.set(0, rect.y, rect.z);
    const holder = new THREE.Group();
    holder.position.set(cabinet.x, cabinet.y, cabinet.z);
    holder.rotation.y = cabinet.heading;
    holder.add(mesh);
    root.add(holder);
    return { cabinet, index, ctx, texture, material, painter: null, stamp: -1 };
  });
  let begin = null;
  return {
    cabinets,
    // painter(ctx,w,h) replaces attract mode on one cabinet; null restores it.
    setPainter(cabinet, painter) {
      const screen = screens.find(s => s.cabinet === cabinet);
      if (screen) { screen.painter = painter; screen.stamp = -1; }
    },
    update(time) {
      if (!Number.isFinite(time)) return;
      if (begin === null) begin = time;
      const elapsed = time - begin;
      for (const screen of screens) {
        if (screen.painter) {
          screen.painter(screen.ctx, ARCADE_SCREEN_W, ARCADE_SCREEN_H);
          screen.texture.needsUpdate = true;
          continue;
        }
        const stamp = Math.floor(elapsed * 8);
        if (stamp === screen.stamp) continue;
        screen.stamp = stamp;
        paintArcadeAttract(screen.ctx, ARCADE_SCREEN_W, ARCADE_SCREEN_H,
          elapsed, screen.cabinet.variant, screen.index);
        screen.texture.needsUpdate = true;
      }
    },
    dispose() {
      root.removeFromParent();
      geometry.dispose();
      for (const s of screens) { s.material.dispose(); s.texture.dispose(); }
    },
  };
}
