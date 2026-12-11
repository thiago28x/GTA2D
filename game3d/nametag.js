import * as THREE from "three";

/** Floating username tag (sprite). Returns a THREE.Sprite; call .userData.dispose() to free it. */
export function createNameTag(text, { level = null, y = 2.6, color = "#ffffff" } = {}) {
  const label = level != null ? `${text}  Lv${level}` : String(text || "");
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 48;
  const ctx = canvas.getContext("2d");
  ctx.font = "bold 22px Verdana, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const w = Math.min(248, ctx.measureText(label).width + 20);
  ctx.fillStyle = "rgba(20,16,46,0.72)";
  ctx.fillRect((256 - w) / 2, 6, w, 36);
  ctx.fillStyle = color;
  ctx.fillText(label, 128, 25, 236);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(3.2, 0.6, 1);
  sprite.position.y = y;
  sprite.renderOrder = 999;
  sprite.userData.dispose = () => {
    tex.dispose();
    mat.dispose();
  };
  return sprite;
}