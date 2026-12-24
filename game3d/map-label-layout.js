// Keep the original radius, row and column search precedence. Precompute
// only its perimeter slots rather than retesting every ring's interior.
const LABEL_SLOTS = [];
for (let radius = 0; radius <= 10; radius++) {
  for (let row = -radius; row <= radius; row++) {
    for (let column = -radius; column <= radius; column++) {
      if (Math.max(Math.abs(row), Math.abs(column)) === radius) LABEL_SLOTS.push([row, column]);
    }
  }
}

// The label/pin hit predicates remain exact. In crowded views, sorting
// already-projected pin Xs once lets each candidate skip unrelated columns
// without allocating screen-cell keys inside the search loop.
function lowerBoundX(hits, x) {
  let left = 0, right = hits.length;
  while (left < right) {
    const middle = (left + right) >>> 1;
    if (hits[middle].sx < x) left = middle + 1;
    else right = middle;
  }
  return left;
}

/** Update visible hits with exact non-overlapping label boxes, keeping the
 * original order, priority and layout around every visible pin. */
export function placeMapLabels(visible, width, height, measureName) {
  const placed = [];
  const dense = visible.length >= 32;
  const pins = dense ? [...visible].sort((a,b) => a.sx - b.sx) : visible;
  const textH = 20;
  const rightEdge = width - 8;
  const bottomEdge = height - 38;
  for (const hit of visible) {
    hit.label = null;
    const { pin, sx, sy } = hit;
    if (pin.plate === false || !Number.isFinite(sx) || !Number.isFinite(sy)) continue;
    const textW = measureName(pin.name) + 14;
    if (!Number.isFinite(textW) || textW > width - 16 || textH > bottomEdge - 165) continue;
    const xStep = textW / 2 + 22;
    const xStart = sx - textW / 2;
    const yStart = sy - 30;
    for (const [row, column] of LABEL_SLOTS) {
      // Keep the addition/subtraction order identical to the old layout.
      const x = column === 0 ? xStart : sx + column * xStep - textW / 2;
      const y = yStart + row * 27;
      const right = x + textW, bottom = y + textH;
      if (x < 8 || right > rightEdge || y < 165 || bottom > bottomEdge) continue;
      let blocked = false;
      for (let i = 0; i < placed.length; i++) {
        const b = placed[i];
        if (x < b.x + b.w + 4 && right + 4 > b.x && y < b.y + b.h + 4 && bottom + 4 > b.y) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;
      const minX = x - 9, minY = y - 9, maxX = right + 9, maxY = bottom + 9;
      for (let i = dense ? lowerBoundX(pins, minX) : 0; i < pins.length; i++) {
        const p = pins[i];
        if (dense && p.sx > maxX) break;
        if (p.sx >= minX && p.sx <= maxX && p.sy >= minY && p.sy <= maxY) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;
      const box = { x, y, w: textW, h: textH };
      hit.label = box;
      placed.push(box);
      break;
    }
  }
}
