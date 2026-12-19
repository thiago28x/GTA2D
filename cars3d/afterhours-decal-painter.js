import { getAfterhoursDecal } from "../shared/afterhours-decals.js";

const sprites = new Map();
export function afterhoursDecalCanvas(id) {
  const decal=getAfterhoursDecal(id);
  if(!decal) return null;
  if(sprites.has(id)) return sprites.get(id);
  const canvas=document.createElement("canvas");
  canvas.width=Math.max(...decal.rows.map(row=>row.length));
  canvas.height=decal.rows.length;
  const ctx=canvas.getContext("2d");
  decal.rows.forEach((row,y)=>[...row].forEach((key,x)=>{
    if(key===".") return;
    ctx.fillStyle=decal.colors[key];
    ctx.fillRect(x,y,1,1);
  }));
  sprites.set(id,canvas);
  return canvas;
}

// Paint into the existing body atlas instead of adding billboard planes.
// Rectangles are authored in atlas units (not fixed output texels).
export function paintAfterhoursDecal(ctx,id,x,y,width,height) {
  const sprite=afterhoursDecalCanvas(id);
  if(!sprite) return;
  ctx.save();
  ctx.imageSmoothingEnabled=false;
  ctx.drawImage(sprite,x-width/2,y-height/2,width,height);
  ctx.restore();
}

export function afterhoursDecalThumb(id, className) {
  const sprite=afterhoursDecalCanvas(id);
  if(!sprite) return null;
  const canvas=document.createElement("canvas");
  canvas.width=sprite.width;canvas.height=sprite.height;
  canvas.className=className;
  canvas.setAttribute("aria-hidden","true");
  canvas.getContext("2d").drawImage(sprite,0,0);
  return canvas;
}
