import * as THREE from "three";

// Joint, shadow, midtone, light, glint. Colors precede room lighting.
const palettes = {
  tikiBar:    [0x62342d, 0x945131, 0xb8723e, 0xc88146, 0xe6a85a],
  fishBar:    [0x423944, 0x685756, 0x8f7965, 0xa38c72, 0xbba389],
  neonBar:    [0x161322, 0x211932, 0x302742, 0x413451, 0x564365],
  bar:        [0x432938, 0x603840, 0x724335, 0x804e39, 0x996146],
  surf:       [0x987463, 0xb59375, 0xcaa77d, 0xd6b78d, 0xe6c99a],
  barber:     [0x5a4044, 0x785449, 0x916752, 0xa4775d, 0xba9071],
  diner:      [0x536779, 0x738d9b, 0x89a6ae, 0xcac6b8, 0xdad8cb],
  donut:      [0xbc8992, 0xd6a1a5, 0xe6b8b4, 0xefd6c4, 0xf7e3d4],
  sevenEleven:[0x849f9e, 0x9dabac, 0xc2cdc5, 0xd4d7c9, 0xe6eadc],
  grocery:    [0x988e7c, 0xb2aa92, 0xccc2a6, 0xd6caad, 0xe5d8ba],
  ammuNation: [0x4c4958, 0x666572, 0x80818b, 0x898b93, 0x999ca5],
};

export function interiorFloor(type, width, depth) {
  const palette = palettes[type] ?? palettes.grocery;
  const w = Math.round(width * 16);
  const h = Math.round(depth * 16);
  const pixels = new Uint8Array(w * h * 4);
  function paint(x, y, ink, length = 1) {
    if (y < 0 || y >= h) return;
    const c = palette[ink];
    for (let i = Math.max(0, x); i < Math.min(w, x + length); i++) {
      const p = (y * w + i) * 4;
      pixels[p] = c >> 16;
      pixels[p + 1] = c >> 8;
      pixels[p + 2] = c;
      pixels[p + 3] = 255;
    }
  }

  if (["bar", "surf", "barber", "tikiBar", "fishBar"].includes(type)) {
    // Stagger the joints and leave stretches of clear wood between knots.
    const offsets = [0, 21, 8, 33, 13, 27, 4];
    for (let y = 0, row = 0; y < h; y += 8, row++) {
      for (let x = -offsets[row % offsets.length], col = 0; x < w; x += 48, col++) {
        const n = row * 17 + col * 31;
        const base = n % 5 < 2 ? 3 : 2;
        paint(x, y, 0, 48);
        for (let j = 1; j < 8; j++) {
          paint(x, y + j, 0);
          paint(x + 1, y + j, base, 47);
        }
        paint(x + 1, y + 1, 4, 9 + n % 29);
        paint(x + 2, y + 6, 1);
        paint(x + 32, y + 5, 1, 4 + n % 11);
        paint(x + 35, y + 4, base + 1, 8);
        const k = x + 6 + n % 15;
        paint(k - 3, y + 3, 1, 6);
        if (n % 4 === 0) {
          paint(k + 3, y + 4, 1, 5);
          paint(k + 4, y + 5, 0, 3);
          paint(k + 3, y + 6, 4, 5);
          paint(k + 8, y + 3, 1, 3);
        }
      }
    }
  } else {
    const size = type === "ammuNation" ? 24 : 12;
    for (let y = 0; y < h; y += size) {
      for (let x = 0; x < w; x += size) {
        const light = ((x + y) / size) % 2;
        paint(x, y, 1, size);
        for (let j = 1; j < size; j++) {
          paint(x, y + j, 1);
          paint(x + 1, y + j, 2 + light, size - 1);
        }
        paint(x + 1, y + 1, 3 + light, size - 2);
        if (type === "ammuNation") {
          for (const dx of [2, size - 2])
            for (const dy of [2, size - 2]) paint(x + dx, y + dy, 0);
        }
      }
    }
  }
  const map = new THREE.DataTexture(pixels, w, h);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = map.minFilter = THREE.NearestFilter;
  map.needsUpdate = true;
  return map;
}

// Stamp cool contact shadows into the floor once per room. Combining by
// maximum coverage keeps overlapping legs from producing black patches.
export function shadeInteriorFloor(map, furniture, centerZ = 0) {
  const { width, height, data } = map.image;
  const mask = new Float32Array(width * height);
  for (const mesh of furniture) {
    const shape = mesh.geometry?.parameters;
    if (!shape || mesh.position.y <= 0 || !shape.height) continue;
    const { x, y, z } = mesh.position;
    if (y - shape.height / 2 > .58 || shape.height > 2.4) continue;
    const rx = (shape.width / 2 || shape.radiusBottom || 0) * 16;
    const rz = (shape.depth / 2 || shape.radiusBottom || 0) * 16;
    if (!rx || !rz) continue;
    const cx = width / 2 + x * 16;
    const cy = height / 2 - (z - centerZ) * 16;
    for (let j = Math.max(0, Math.floor(cy-rz-4)); j < Math.min(height, cy+rz+4); j++) {
      for (let i = Math.max(0, Math.floor(cx-rx-4)); i < Math.min(width, cx+rx+4); i++) {
        const dx = Math.max(0, Math.abs(i+.5-cx)-rx);
        const dz = Math.max(0, Math.abs(j+.5-cy)-rz);
        const p = j * width + i;
        mask[p] = Math.max(mask[p], .45 - .12 * Math.hypot(dx,dz));
      }
    }
  }
  const tint = [29, 18, 52];
  for (let p = 0; p < mask.length; p++) {
    const edge = Math.min(p % width, width-1-p%width, Math.floor(p/width), height-1-Math.floor(p/width));
    const amount = Math.max(mask[p], .4 - edge*.055);
    if (!amount) continue;
    for (let channel = 0; channel < 3; channel++) {
      const i = 4*p + channel;
      data[i] = Math.round(data[i] + (tint[channel] - data[i]) * amount);
    }
  }
}
