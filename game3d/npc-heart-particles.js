import * as THREE from "three";

const HEART_COLORS = ["#ff4f8b", "#ff7aa8", "#ff2f73"];
const HEART_LIFE_SECONDS = 1.35;
const RETAINED_MATERIAL_LIMIT = 32;
const DEFAULT_HEART_SCALE = 0.28;
const DEFAULT_DISGUST_SCALE = 0.36;

const HEART_PALETTE = {
  o: "#272136",
  x: "#ffffff",
};

const HEART_ROWS = [
  "................",
  "....ooo..ooo....",
  "...oxxxooxxxo...",
  "..oxxxxxxxxxxo..",
  "..oxxxxxxxxxxo..",
  "..oxxxxxxxxxxo..",
  "...oxxxxxxxxo...",
  "....oxxxxxxo....",
  ".....oxxxxo.....",
  "......oxxo......",
  ".......oo.......",
];

// Five crisp 16x16 pixel-art disgusted face emojis matching the heart aesthetic:
// nauseated, vomit, cringe, gross tongue-out, and side-eye unimpressed.
export const DISGUST_EMOJI_DEFS = Object.freeze([
  Object.freeze({
    id: "nauseated",
    palette: { o: "#272136", g: "#8fd657", s: "#63a939" },
    rows: [
      ".....oooooo.....",
      "...ooggggggoo...",
      "..oggggggggggo..",
      ".oggggggggggggo.",
      ".oggogggggogggo.",
      "ogggoogggooggggo",
      "ogggogggggoggggo",
      "oggggggggggggggo",
      "ogssggggggggssgo",
      "ogssggooooggssgo",
      "ogggooggggoogggo",
      ".oggggggggggggo.",
      ".ogggssssssgggo.",
      "..oggggggggggo..",
      "...ooggggggoo...",
      ".....oooooo.....",
    ],
  }),
  Object.freeze({
    id: "vomit",
    palette: { o: "#272136", y: "#ffd647", g: "#a8d955", v: "#4ec936", h: "#a2f564" },
    rows: [
      ".....oooooo.....",
      "...ooyyyyyyoo...",
      "..oyyyyyyyyyyo..",
      ".oyyyyyyyyyyyyo.",
      ".oyyoyyyyyyoyyo.",
      "oyyyyoyyyyoyyyyo",
      "oyyyoyyyyyyoyyyo",
      "oyyyyyyyyyyyyyyo",
      "oyggggooooggggyo",
      "oggggovvvvoggggo",
      "ogggovhvvvhogggo",
      ".oggovvvvhvoggo.",
      ".oooovhvvhvoooo.",
      "....ovvvvvvo....",
      "....ovhvvvho....",
      ".....oooooo.....",
    ],
  }),
  Object.freeze({
    id: "cringe",
    palette: { o: "#272136", y: "#ffd647", s: "#f0ab2c" },
    rows: [
      ".....oooooo.....",
      "...ooyyyyyyoo...",
      "..oyyyyyyyyyyo..",
      ".oyyyyyyyyyyyyo.",
      ".oyyoyyyyyyoyyo.",
      "oyyyyoyyyyoyyyyo",
      "oyyyoyyyyyyoyyyo",
      "oyyyyyyyyyyyyyyo",
      "oyyyyyyyyyyyyyyo",
      "oyyyoyyooyyoyyyo",
      "oyyyyooyyooyyyyo",
      ".oyyyyyyyyyyyyo.",
      ".oyyssssssssyyo.",
      "..oyssssssssyo..",
      "...ooyyyyyyoo...",
      ".....oooooo.....",
    ],
  }),
  Object.freeze({
    id: "gross",
    palette: { o: "#272136", y: "#ffd647", p: "#ff5989", l: "#ff96b5" },
    rows: [
      ".....oooooo.....",
      "...ooyyyyyyoo...",
      "..oyyyyyyyyyyo..",
      ".oyyyyyyyyyyyyo.",
      ".oyoyoyyyyoyoyo.",
      "oyyyoyyyyyyoyyyo",
      "oyyoyoyyyyoyoyyo",
      "oyyyyyyyyyyyyyyo",
      "oyyyyooooooyyyyo",
      "oyyyooppppooyyyo",
      "oyyyyopplpoyyyyo",
      ".oyyyoppppoyyyo.",
      ".oyyyyooooyyyyo.",
      "..oyyyyyyyyyyo..",
      "...ooyyyyyyoo...",
      ".....oooooo.....",
    ],
  }),
  Object.freeze({
    id: "unimpressed",
    palette: { o: "#272136", y: "#ffd647", w: "#ffffff" },
    rows: [
      ".....oooooo.....",
      "...ooyyyyyyoo...",
      "..oyyyyyyyyyyo..",
      ".oyyyyyyyyyyyyo.",
      ".oyyyyyyyyyyyyo.",
      "oyyooooyyooooyyo",
      "oyywwooyywwooyyo",
      "oyyyyyyyyyyyyyyo",
      "oyyyyyyyyyyyyyyo",
      "oyyyyyyooooyyyyo",
      "oyyyyoooyyyyyyyo",
      ".oyyyyyyyyyyyyo.",
      ".oyyyyyyyyyyyyo.",
      "..oyyyyyyyyyyo..",
      "...ooyyyyyyoo...",
      ".....oooooo.....",
    ],
  }),
]);

function createPixelTexture(rows, palette, offsetY = 0) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const color = palette[row[x]];
      if (color) {
        ctx.fillStyle = color;
        ctx.fillRect(x, y + offsetY, 1, 1);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

function createHeartTexture() {
  return createPixelTexture(HEART_ROWS, HEART_PALETTE, 2);
}

function createDisgustTextures() {
  if (typeof document === "undefined") return [];
  const textures = [];
  for (const def of DISGUST_EMOJI_DEFS) {
    const tex = createPixelTexture(def.rows, def.palette, 0);
    if (tex) textures.push(tex);
  }
  return textures;
}

// Retain only inactive materials, never limit active particles. New Sprite
// identities keep their original transparent sorting/insertion behavior and
// share Three's single sprite geometry. Same texture, palette, random
// distribution, scale, opacity, timing and world-space motion as before.
export class NpcHeartParticles {
  constructor(group, {
    texture = createHeartTexture(),
    disgustTextures = createDisgustTextures(),
    random = () => Math.random(),
    maxFree = RETAINED_MATERIAL_LIMIT,
  } = {}) {
    this.group = group;
    this.texture = texture;
    this.disgustTextures = Array.isArray(disgustTextures) ? disgustTextures.filter(Boolean) : [];
    this.random = random;
    this.maxFree = maxFree;
    this.active = [];
    this.free = [];
  }

  _spawnSprite(map, color, x, y, z, now, {
    spreadX = 0.44,
    spreadZ = 0.34,
    scale = DEFAULT_HEART_SCALE,
  } = {}) {
    if (!map) return null;
    const rnd = this.random;
    let mat = this.free.pop();
    if (mat) {
      if (mat.map !== map) {
        mat.map = map;
        mat.needsUpdate = true;
      }
      mat.color.set(color);
      mat.opacity = 0.96;
    } else {
      mat = new THREE.SpriteMaterial({
        map, color, transparent: true, opacity: 0.96, depthWrite: false,
      });
    }
    const sprite = new THREE.Sprite(mat);
    const ox = (rnd() - 0.5) * spreadX;
    const oz = (rnd() - 0.5) * spreadZ;
    sprite.position.set(x + ox, y + 1.9 + rnd() * 0.16, z + oz);
    sprite.scale.set(scale, scale, 1);
    this.group.add(sprite);
    this.active.push({
      sprite, mat, baseX: sprite.position.x, birth: now, baseScale: scale,
      swayPhase: rnd() * Math.PI * 2,
      swayAmp: 0.08 + rnd() * 0.08,
    });
    return sprite;
  }

  spawn(x, y, z, now, options = {}) {
    if (!this.texture) return null;
    const colors = options?.colors?.length ? options.colors : HEART_COLORS;
    const color = colors[Math.floor(this.random() * colors.length)];
    return this._spawnSprite(this.texture, color, x, y, z, now, {
      spreadX: options?.spreadX ?? 0.44,
      spreadZ: options?.spreadZ ?? 0.34,
      scale: options?.scale ?? DEFAULT_HEART_SCALE,
    });
  }

  spawnDisgust(x, y, z, now, options = {}) {
    if (!this.disgustTextures.length) return null;
    const tex = this.disgustTextures[Math.floor(this.random() * this.disgustTextures.length)];
    return this._spawnSprite(tex, "#ffffff", x, y, z, now, {
      spreadX: options?.spreadX ?? 0.32,
      spreadZ: options?.spreadZ ?? 0.24,
      scale: options?.scale ?? DEFAULT_DISGUST_SCALE,
    });
  }

  update(now, dt) {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const h = this.active[i];
      const age = now - h.birth;
      if (age >= HEART_LIFE_SECONDS) {
        this.group.remove(h.sprite);
        if (this.free.length < this.maxFree) this.free.push(h.mat);
        else h.mat.dispose();
        this.active.splice(i, 1);
        continue;
      }
      const t = age / HEART_LIFE_SECONDS;
      h.sprite.position.y += dt * 0.85;
      h.sprite.position.x = h.baseX + Math.sin(age * 4.5 + h.swayPhase) * h.swayAmp;
      const pop = t < 0.2 ? 0.65 + (t / 0.2) * 0.55 : 1.2 - (t - 0.2) * 0.25;
      const s = h.baseScale * pop;
      h.sprite.scale.set(s, s, 1);
      h.mat.opacity = t < 0.55 ? 0.96 : Math.max(0, 0.96 * (1 - (t - 0.55) / 0.45));
    }
  }

  clear() {
    for (const h of this.active) {
      this.group.remove(h.sprite);
      h.mat.dispose();
    }
    for (const mat of this.free) mat.dispose();
    this.active.length = 0;
    this.free.length = 0;
  }

  dispose() {
    this.clear();
    this.texture?.dispose();
    this.texture = null;
    for (const tex of this.disgustTextures) tex?.dispose();
    this.disgustTextures.length = 0;
  }
}
