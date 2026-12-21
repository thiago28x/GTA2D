import * as THREE from "three";

const styles = {
  "turf-worn": { rgb: "255,0,0", strength: 0.83 },
  "turf-neat": { rgb: "0,255,0", strength: 0.90 },
  "turf-straw": { rgb: "0,0,255", strength: 0.88 },
};

export const isTurfSurface = (surface) => Object.hasOwn(styles, surface);

export function createTurfMask() {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = false;
  texture.generateMipmaps = false;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;

  function reset(x, z, w, h) {
    // This slow color variation needs only a small fraction of the beach mask resolution.
    const scale = Math.min(3, 1024 / Math.max(w, h));
    const width = Math.ceil(w * scale), height = Math.ceil(h * scale);
    if (canvas.width !== width || canvas.height !== height) {
      texture.dispose();
      canvas.width = width;
      canvas.height = height;
    }
    ctx.setTransform(width / w, 0, 0, height / h, -x * width / w, -z * height / h);
    ctx.clearRect(x - 1, z - 1, w + 2, h + 2);
    texture.needsUpdate = true;
  }

  function polygon({ erase, surface, points }) {
    if (points.length < 6) return;
    const { rgb, strength } = styles[surface];
    ctx.globalCompositeOperation = erase ? "destination-out" : "source-over";
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.closePath();
    ctx.lineJoin = "round";
    const edge = surface === "turf-worn"
      ? [[9,.06], [7,.08], [5,.13], [3.3,.18], [1.8,.27], [.6,.4]]
      : [[1.8,.10], [1.2,.14], [.6,.20]];
    for (const [width, amount] of edge) {
      ctx.lineWidth = width;
      ctx.strokeStyle = `rgba(${rgb},${amount * strength})`;
      ctx.stroke();
    }
    ctx.fillStyle = `rgba(${rgb},${strength})`;
    ctx.fill();
    texture.needsUpdate = true;
  }

  function segment(stroke, i) {
    const { rgb, strength } = stroke.blend && stroke.erase
      ? { rgb: "0,0,0", strength: 1 } : styles[stroke.surface];
    paintSoftSegment(ctx, stroke, i, rgb, strength);
    texture.needsUpdate = true;
  }

  return { texture, reset, polygon, segment };
}

// Composite a translucent stroke once so overlapping dabs don't turn a slow
// drag into a full-strength coat. Reuse a buffer sized to the painted area.
let layer;
export function paintSoftSegment(ctx, stroke, i, rgb, strength = 1) {
  const { points, radius, erase, opacity = 1 } = stroke;
  const operation = erase ? "destination-out" : "source-over";
  if (opacity === 1 || points.length === 2) {
    ctx.globalCompositeOperation = operation;
    drawDabs(ctx, points, radius, i, rgb, strength * opacity);
    return;
  }
  if (i !== 0) return;

  const { a, d, e, f } = ctx.getTransform();
  let left = ctx.canvas.width, top = ctx.canvas.height, right = 0, bottom = 0;
  for (let k = 0; k < points.length; k += 2) {
    const x = points[k] * a + e, y = points[k + 1] * d + f;
    left = Math.min(left, x - radius * a);
    right = Math.max(right, x + radius * a);
    top = Math.min(top, y - radius * d);
    bottom = Math.max(bottom, y + radius * d);
  }
  left = Math.max(0, Math.floor(left));
  top = Math.max(0, Math.floor(top));
  const width = Math.min(ctx.canvas.width, Math.ceil(right)) - left;
  const height = Math.min(ctx.canvas.height, Math.ceil(bottom)) - top;
  if (width <= 0 || height <= 0) return;
  layer ??= document.createElement("canvas");
  if (layer.width < width) layer.width = width;
  if (layer.height < height) layer.height = height;
  const paint = layer.getContext("2d");
  paint.resetTransform();
  paint.clearRect(0, 0, width, height);
  paint.setTransform(a, 0, 0, d, e - left, f - top);
  for (let k = 0; k < points.length; k += 2) {
    drawDabs(paint, points, radius, k, rgb, strength);
  }
  ctx.save();
  ctx.resetTransform();
  ctx.globalAlpha = opacity;
  ctx.globalCompositeOperation = operation;
  ctx.drawImage(layer, 0, 0, width, height, left, top, width, height);
  ctx.restore();
}

function drawDabs(ctx, points, radius, i, rgb, strength) {
  const x = points[i], z = points[i + 1];
  const dx = i ? x - points[i - 2] : 0, dz = i ? z - points[i - 1] : 0;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (radius * .65)));
  for (let j = 1; j <= steps; j++) {
    const px = x - dx * (1 - j / steps), pz = z - dz * (1 - j / steps);
    const tint = ctx.createRadialGradient(px, pz, radius * .19, px, pz, radius);
    tint.addColorStop(0, `rgba(${rgb},${strength})`);
    tint.addColorStop(.56, `rgba(${rgb},${strength * .75})`);
    tint.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = tint;
    ctx.fillRect(px - radius, pz - radius, radius * 2, radius * 2);
  }
}
