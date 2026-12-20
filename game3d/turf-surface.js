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

  function segment({ radius, erase, surface, points }, i) {
    const { rgb, strength } = styles[surface];
    ctx.globalCompositeOperation = erase ? "destination-out" : "source-over";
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
    texture.needsUpdate = true;
  }

  return { texture, reset, polygon, segment };
}
