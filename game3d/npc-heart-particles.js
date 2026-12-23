import * as THREE from "three";

const HEART_COLORS = ["#ff4f8b", "#ff7aa8", "#ff2f73"];
const HEART_LIFE_SECONDS = 1.35;
const RETAINED_MATERIAL_LIMIT = 32;

function createHeartTexture() {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const rows = [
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
  const offsetY = 2;
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === "o") {
        ctx.fillStyle = "#272136";
        ctx.fillRect(x, y + offsetY, 1, 1);
      } else if (ch === "x") {
        ctx.fillStyle = "#ffffff";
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

// Retain only inactive materials, never limit active hearts. New Sprite
// identities keep their original transparent sorting/insertion behavior and
// share Three's single sprite geometry. Same texture, palette, random
// distribution, scale, opacity, timing and world-space motion as before.
export class NpcHeartParticles {
  constructor(group, {
    texture = createHeartTexture(),
    random = () => Math.random(),
    maxFree = RETAINED_MATERIAL_LIMIT,
  } = {}) {
    this.group = group;
    this.texture = texture;
    this.random = random;
    this.maxFree = maxFree;
    this.active = [];
    this.free = [];
  }

  spawn(x, y, z, now) {
    if (!this.texture) return null;
    const rnd = this.random;
    const color = HEART_COLORS[Math.floor(rnd() * HEART_COLORS.length)];
    const mat = this.free.pop() ?? new THREE.SpriteMaterial({
      map: this.texture, color, transparent: true, opacity: 0.96, depthWrite: false,
    });
    mat.color.set(color);
    mat.opacity = 0.96;
    const sprite = new THREE.Sprite(mat);
    const ox = (rnd() - 0.5) * 0.44;
    const oz = (rnd() - 0.5) * 0.34;
    sprite.position.set(x + ox, y + 1.9 + rnd() * 0.16, z + oz);
    sprite.scale.set(0.28, 0.28, 1);
    this.group.add(sprite);
    this.active.push({
      sprite, mat, baseX: sprite.position.x, birth: now,
      swayPhase: rnd() * Math.PI * 2,
      swayAmp: 0.08 + rnd() * 0.08,
    });
    return sprite;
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
      const s = 0.28 * pop;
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
  }
}
