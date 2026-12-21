import * as THREE from "three";

// Shared with the Afterhours garage. Stock cars stay on their cheap material.
export function paintFinishSettings(finish, tint) {
  if (finish === "matte") return {metalness:.05,roughness:.84,clearcoat:0,envMapIntensity:.35};
  if (finish === "metallic") return {metalness:.60,roughness:.30,clearcoat:.55,clearcoatRoughness:.16,envMapIntensity:1.1};
  if (finish === "pearl") return {metalness:.30,roughness:.34,clearcoat:1,clearcoatRoughness:.10,iridescence:1,
    iridescenceIOR:1.7,iridescenceThicknessRange:[180,400],sheen:.65,sheenColor:new THREE.Color(tint),envMapIntensity:1.1};
  if (finish === "chrome") return {metalness:.88,roughness:.17,clearcoat:1,clearcoatRoughness:.10,envMapIntensity:1.85};
  return {metalness:.09,roughness:.54,clearcoat:.4,clearcoatRoughness:.26,envMapIntensity:.65};
}

let reflection;
function reflectionTexture() {
  if (reflection) return reflection;
  // Shared, tiny equirectangular light rig; paid finishes see reflections
  // on the road without dynamic cubemap renders or per-car textures.
  const w=64,h=32, rgba=new Uint8Array(w*h*4);
  for(let y=0;y<h;y++) for(let x=0;x<w;x++){
    const sky=y<h*.57, offset=(y*w+x)*4;
    const light = sky && y>=3 && y<=9 && ((x>=9&&x<=22)||(x>=43&&x<=60));
    const bounce = y>=18 && y<=20 && x>7 && x<29;
    const base=light?[255,249,224]:bounce?[167,130,118]:sky?[136,166,198]:[66,57,64];
    rgba.set([...base,255],offset);
  }
  reflection=new THREE.DataTexture(rgba,w,h);
  reflection.mapping=THREE.EquirectangularReflectionMapping;
  reflection.colorSpace=THREE.SRGBColorSpace;
  reflection.minFilter=reflection.magFilter=THREE.LinearFilter;
  reflection.needsUpdate=true;
  return reflection;
}
export function roadFinishSettings(finish, tint="#e1a5d3") {
  const settings = paintFinishSettings(finish, tint);
  if (finish && finish !== "stock") settings.envMap=reflectionTexture();
  return settings;
}
