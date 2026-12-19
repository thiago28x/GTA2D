import * as THREE from "three";
import { signTrianglePositions } from "../buildings3d/sign-glyphs.js";

export const CHERRY_TRUCK_TOP = 3.36;

const CREAM = "#fff1dd";
const LOW_CREAM = "#e5c9b7";

// A repeating, hard-edged waffle grid reads on the cone without adding triangles.
function waffleTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 96;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#e3ad48";
  ctx.fillRect(0,0,64,96);
  ctx.lineWidth = 2;
  for (const d of [-1,1]) {
    for (let x=-96;x<162;x+=8) {
      ctx.strokeStyle = "#f8cf67";
      ctx.beginPath();
      ctx.moveTo(x+1,0); ctx.lineTo(x+1+d*96,96);
      ctx.stroke();
      ctx.strokeStyle = "#a87530";
      ctx.beginPath();
      ctx.moveTo(x-1,0); ctx.lineTo(x-1+d*96,96);
      ctx.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  return texture;
}

function addDome(root, x, y, z, cherryMat) {
  // Ribbed vanilla dome with a flat plinth, like the factory's rooftop scoops.
  const radial = [
    [0,0],[.34,0],[.40,.043],[.42,.082],[.385,.20],
    [.307,.30],[.191,.38],[.070,.416],[0,.420],
  ].map(([r,h])=>new THREE.Vector2(r,h));
  const g = new THREE.LatheGeometry(radial,12);
  const position = g.attributes.position, colors = [];
  const vanilla = ["#f5f1e9", "#e5dfd8", "#eee7dd", "#fbf4e6"].map(hex=>new THREE.Color(hex));
  for (let i=0;i<position.count;i++) {
    const ring=Math.floor(i/radial.length);
    const c=vanilla[(ring%12)%4];
    colors.push(c.r,c.g,c.b);
  }
  g.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  const dome = new THREE.Mesh(g,new THREE.MeshLambertMaterial({vertexColors:true,flatShading:true}));
  dome.name="Vanilla roof scoop";
  dome.position.set(x,y,z);
  dome.castShadow=true;
  root.add(dome);

  const cherry = new THREE.Mesh(new THREE.IcosahedronGeometry(.099,0),cherryMat);
  cherry.name = "Roof cherry";
  cherry.scale.y=.71;
  cherry.position.set(x+.025,y+.445,z);
  cherry.castShadow=true;
  root.add(cherry);
}

function addWordmark(root, halfWidth) {
  // Use the same glyph geometry as world signs but keep this on the car's render
  // layer. Separate faces prevent the passenger-side lettering reading backward.
  const geo = new THREE.BufferGeometry();
  const x = -.66;
  const positions = [];
  for (const [text,w,h,y] of [["CHERRY POPPERS",2.22,.286,1.114],["ICE CREAM",1.37,.195,.887]]) {
    const {verts} = signTrianglePositions(text,w,h,0,false);
    for (let i=0;i<verts.length;i+=3) {
      positions.push(x+verts[i],y+verts[i+1],halfWidth+.008);
    }
    // Mirroring X also reverses the normal so the opposite face reads correctly.
    for (let i=0;i<verts.length;i+=9) for (const j of [0,3,6]) {
      positions.push(x-verts[i+j],y+verts[i+j+1],-halfWidth-.008);
    }
  }
  geo.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  geo.computeVertexNormals();
  // Moving vehicles receive regular scene lighting, consistent with the painted cream belt.
  const mesh = new THREE.Mesh(geo,new THREE.MeshLambertMaterial({color:CREAM,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}));
  mesh.name="Cherry Poppers ice cream lettering";
  root.add(mesh);
}

export function addCherryPoppersTruck(bodyGroup, spec, textures) {
  const top = spec.bounds.yMax + .012;
  const cream = new THREE.MeshLambertMaterial({color:CREAM});
  const lip = new THREE.MeshLambertMaterial({color:"#ca8d3a"});
  const red = new THREE.MeshLambertMaterial({color:"#e63048",flatShading:true});
  const silver = new THREE.MeshLambertMaterial({color:"#adb5ba"});
  const dark = new THREE.MeshLambertMaterial({color:"#28272a"});
  const half = spec.width*.5;

  function box(name, dims, pos, mat) {
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(...dims),mat);
    mesh.name=name;
    mesh.position.set(...pos);
    mesh.castShadow=true;
    bodyGroup.add(mesh);
    return mesh;
  }

  const roofBase = box("Ice cream roof sign mount",[1.76,.068,1.48],[.085,top+.018,0],cream);
  roofBase.receiveShadow=true;

  // Giant upward-pointing waffle cone, like an inverted prop atop the van.
  const tex = waffleTexture();
  textures.push(tex);
  const axis = new THREE.Vector3(.335,.94,.063).normalize();
  const base = new THREE.Vector3(-.67,top+.13,-.115);
  const len = 1.59;
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(.019,.313,len,10,1),
    new THREE.MeshLambertMaterial({map:tex,flatShading:true}));
  cone.name = "Tilted waffle cone";
  cone.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis);
  cone.position.copy(base).addScaledVector(axis,len/2);
  cone.castShadow = true;
  bodyGroup.add(cone);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(.299,.34,.135,10),lip);
  collar.name="Waffle cone collar";
  collar.quaternion.copy(cone.quaternion);
  collar.position.copy(base).addScaledVector(axis,.116);
  bodyGroup.add(collar);

  addDome(bodyGroup,.33,top+.048,-.382,red);
  addDome(bodyGroup,.35,top+.048,.382,red);
  addWordmark(bodyGroup,half);

  // Steel bumpers, running skirt and tall commercial mirrors are physical mesh.
  box("Front bumper",[.13,.105,1.75],[1.831,.265,0],silver);
  box("Bumper black strip",[.018,.031,1.72],[1.898,.26,0],dark);
  box("Rear bumper",[.105,.109,1.74],[-1.888,.264,0],silver);
  box("Front plate",[.017,.055,.24],[1.909,.288,0],cream);
  for (const side of [-1,1]) {
    box("Mirror bracket",[.13,.052,.18],[1.206,1.148,side*(half+.071)],dark);
    box("Delivery van mirror",[.114,.235,.087],[1.262,1.177,side*(half+.132)],dark);
    box("Reflective mirror glass",[.016,.183,.064],[1.205,1.181,side*(half+.132)],silver);
  }
}

/** Side frosting, panels and stripes, painted onto the original wheel-arch extrusion. */
export function paintCherryPoppersSide(ctx,w,h,px,py,palette) {
  const sideBase = py(.71);
  ctx.fillStyle=palette.bodyLight;
  ctx.fillRect(0,Math.round(sideBase),w,Math.max(3,Math.round(h*.095)));
  ctx.fillRect(0,Math.round(py(.50)),w,1);
  ctx.fillStyle=palette.bodyDark;
  ctx.fillRect(0,Math.round(py(.46)),w,h);
  ctx.fillStyle=palette.body;
  ctx.fillRect(0,Math.round(py(.42)),w,Math.max(1,Math.round(h*.05)));

  // Subtle darker outline of the delivery hatch, without hiding the side graphic.
  ctx.strokeStyle=palette.bodyDark;
  ctx.lineWidth=1;
  ctx.strokeRect(Math.round(px(-1.61))+.5,Math.round(py(1.33))+.5,
    Math.round(px(.425)-px(-1.61)),Math.round(py(.81)-py(1.33)));
  ctx.fillStyle=palette.bodyDark;
  ctx.fillRect(Math.round(px(.52)),Math.round(py(.88)),1,Math.round(py(.48)-py(.88)));

  ctx.fillStyle=palette.roof || CREAM;
  const x0=Math.round(px(-1.85)), x1=Math.round(px(1.215));
  ctx.fillRect(0,0,x1,Math.round(h*.079));
  for(let x=x0;x<x1;x++){
    const t=(x-x0)/Math.max(1,x1-x0);
    const height=h*(.092+.031*Math.max(0,Math.sin(t*72+1))**2
      +.148*Math.max(0,Math.cos(t*31+2.1))**22);
    ctx.fillRect(x,0,1,Math.round(height));
  }
  const badgeX = Math.round(px(.68)), badgeY=Math.round(py(.80));
  ctx.fillStyle=LOW_CREAM;
  ctx.fillRect(badgeX-2,badgeY,5,4);
  ctx.fillStyle="#ba2442";
  ctx.fillRect(badgeX-1,badgeY+1,3,2);
  ctx.fillStyle="#efe2c8";
  ctx.fillRect(Math.round(px(1.54)),Math.round(py(.61)),4,2);
}

export function paintCherryPoppersWindshield(ctx,w,y0,y1,palette) {
  // It has two upright panes and a cream brow, not generic continuous glass.
  ctx.fillStyle=palette.body;
  ctx.fillRect(0,y0,w,y1-y0);
  ctx.fillStyle=palette.roof || CREAM;
  for(let x=0;x<w;x++) ctx.fillRect(x,y0,1,2+(x%6===2 || x%6===3 ? 1 : 0));
  for (const offset of [1,12]) {
    ctx.fillStyle="#282a2e";
    ctx.fillRect(offset,y0+4,w/2-1,y1-y0-4);
    ctx.fillStyle=palette.glass;
    ctx.fillRect(offset+1,y0+5,w/2-3,y1-y0-6);
    ctx.fillStyle=palette.glassHighlight;
    ctx.fillRect(offset+2,y0+5,3,1);
    ctx.fillRect(offset+1,y0+6,1,4);
  }
  ctx.fillStyle="#eea44c";
  for(const x of [3,8,14,20]) ctx.fillRect(x,y0+1,1,1);
}
