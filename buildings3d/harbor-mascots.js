import * as THREE from "three";
const art=new Map();
function texture(kind) {
  if(art.has(kind))return art.get(kind);
  if(kind==="gator"){
    // Same in-repo Turbo Vice gator used by the landing page.
    const url=new URL("../../assets/brand/turbo-vice-logo%20-full-size.webp",import.meta.url);
    const map=new THREE.TextureLoader().load(url.href);
    map.colorSpace=THREE.SRGBColorSpace;map.magFilter=THREE.NearestFilter;
    art.set(kind,map);return map;
  }
  // A sign-painter's panther: a graphic companion to the game's gator.
  // Transparent, so the shape is a roof cut-out rather than a square poster.
  const can=document.createElement("canvas");can.width=440;can.height=440;
  const c=can.getContext("2d");
  const outline="#292137";
  function shape(p,color,stroke=null,weight=7){
    const q=new Path2D(p);c.fillStyle=color;c.fill(q);
    if(stroke){c.lineJoin="round";c.lineWidth=weight;c.strokeStyle=stroke;c.stroke(q);}
  }
  function ellipse(x,y,a,b,color,stroke=null,angle=0){
    c.beginPath();c.ellipse(x,y,a,b,angle,0,Math.PI*2);c.fillStyle=color;c.fill();
    if(stroke){c.strokeStyle=stroke;c.lineWidth=7;c.stroke();}
  }
  shape("M31 196 97 57 202 46 385 82 416 267 349 371 222 401 64 336Z","#c68193",outline,10);
  shape("M48 245 85 100 175 52 312 61 405 179 383 274 289 381 133 368 63 313Z","#ca9d8d",outline,7);
  shape("M33 324 100 278 154 294 202 282 265 278 329 300 381 358 319 404 93 408Z","#477582",outline,11);
  shape("M156 306 181 260 264 262 291 314 225 376Z","#6d647f",outline,7);
  shape("M100 150 Q73 119 83 48 Q118 29 154 102 Q199 78 256 100 Q305 46 350 64 Q375 106 350 151 Q379 196 336 241 Q306 283 257 299 Q192 320 145 277 Q103 265 81 228 Q67 188 100 150Z","#524663",outline,12);
  shape("M101 120 100 59 Q126 60 142 107Z","#ad7690",outline,6);
  shape("M284 114 Q321 79 343 81 L339 126Z","#aa748b",outline,6);
  shape("M115 174 Q159 124 193 139 Q219 136 232 155 Q261 122 304 137 Q328 142 351 158 L338 184 Q346 222 305 236 L263 226 198 235 150 221Z","#685775");
  shape("M126 167 Q159 146 196 164 Q181 191 151 189Z","#edcc94",outline,6);
  shape("M248 162 Q278 140 323 152 Q303 181 271 184Z","#efd69f",outline,6);
  ellipse(170,168,7,15,"#31555d");ellipse(286,163,7,15,"#31555d");
  ellipse(169,164,3,4,"#f7e4c5");ellipse(285,158,3,4,"#f7e4c5");
  shape("M123 164 114 153 140 158 155 152 136 171ZM304 154 329 139 320 157 341 147 323 163Z",outline);
  shape("M153 219 Q174 187 214 196 Q243 186 292 194 Q322 202 312 222 Q284 250 251 250 Q221 254 193 245 Q166 241 153 219Z","#a7979e",outline,7);
  shape("M200 198 Q222 188 248 196 L261 208 Q246 228 229 225 Q213 223 200 198Z","#523649",outline,6);
  shape("M231 224 Q259 238 285 224 Q270 251 248 250 Q243 243 231 224Z","#573851");
  shape("M245 236 265 235 253 250Z","#f7dfbf");
  ellipse(99,238,13,19,"#d6aa59",outline,.23);
  ellipse(101,235,5,10,"#524663");
  shape("M78 130 Q95 111 164 104 Q222 96 292 114 Q318 121 338 133 Q312 134 290 128 Q212 111 157 120 Q92 137 78 130Z","#d99476",outline,6);
  shape("M181 119 Q200 55 249 55 Q298 53 310 127 Q239 114 181 119Z","#d99476",outline,7);
  shape("M251 65 Q279 76 296 110 L280 106 Q250 76 226 72Z","#edc5a0");
  shape("M54 306 74 303 79 284 87 304 108 306 87 315 81 335 74 315Z","#fae6ae",outline,4);
  shape("M354 106 368 107 372 91 380 106 397 106 381 115 376 130 369 114Z","#f2d997",outline,4);
  const map=new THREE.CanvasTexture(can);map.colorSpace=THREE.SRGBColorSpace;map.magFilter=THREE.NearestFilter;
  art.set(kind,map);return map;
}
export function harborMascot(kind,w,h){
  const map=texture(kind);
  const mat=new THREE.MeshLambertMaterial({map,alphaTest:.40,emissiveMap:map,emissive:"#ffe2ba",emissiveIntensity:.40,side:THREE.DoubleSide});
  mat.userData.nightGlow={seed:21,intensity:.82,dayBase:.53,flicker:false};
  return new THREE.Mesh(new THREE.PlaneGeometry(w,h),mat);
}
