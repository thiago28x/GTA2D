import * as THREE from "three";
import { createPixelMaterial, finalizePixelTexture, shadeHex } from "../textures.js";

const INK = "#241b2c";
const PINK = "#f62988";
const GUM = "#ff75a8";
const BERRY = "#a91759";
const LIME = "#ddff69";

function mesh(parent, geometry, material, x=0, y=0, z=0) {
  const object = new THREE.Mesh(geometry, material);
  object.castShadow = object.receiveShadow = true;
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}

function makeLoft(rings, material, palette = null) {
  const colors = [];
  function tintPanel(c) {
    for(let i=0;i<6;i++) colors.push(c.r,c.g,c.b);
  }
  const positions = [], uv = [], indices = [];
  const count = rings[0].length;
  for (const ring of rings) for (const [x,y,z] of ring) {
    positions.push(x,y,z);
    uv.push(x / 1.32 + .66, z / .48 + .5);
  }
  for (let row = 0; row < rings.length - 1; row++) for (let j = 0; j < count; j++) {
    const a = row * count + j, b = row * count + (j+1)%count;
    indices.push(a,b,a+count,b,b+count,a+count);
    if (palette) tintPanel(palette[Math.min(j,count-1-j)]);
  }
  const front = positions.length/3-count;
  for (let j = 1; j < count-1; j++) {
    indices.push(0,j+1,j,front,front+j,front+j+1);
    if (palette) tintPanel(palette.at(-1));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);
  const faceted = geometry.toNonIndexed();
  geometry.dispose();
  if (palette) faceted.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  faceted.computeVertexNormals();
  return new THREE.Mesh(faceted,material);
}

function shell(body, sections, mat) {
  const rings = sections.map(([x,w,lower,side,deck]) => [
    [x,deck,0], [x,deck-.017,w*.75], [x,side,w], [x,lower+.045,w*.57],
    [x,lower,0], [x,lower+.045,-w*.57], [x,side,-w], [x,deck-.017,-w*.75],
  ]);
  const group = makeLoft(rings,mat);
  group.castShadow = group.receiveShadow = true;
  body.add(group);
  return group;
}

function leopardTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 96; canvas.height = 32;
  const c = canvas.getContext("2d");
  c.fillStyle = "#edb960";
  c.fillRect(0,0,96,32);
  const rosette = ["0011100","0110110","1100010","1100111","0100110","0011100"];
  for (let y=0;y<4;y++) for (let x=0;x<11;x++) {
    const sx = x*9 + (y%2)*4 - 3;
    const sy = y*8 + ((x*5+y*3)%3) - 2;
    c.fillStyle = "#a86236";
    c.fillRect(sx+2,sy+2,4,3);
    c.fillStyle = "#403027";
    for (let row=0;row<rosette.length;row++) for (let col=0;col<7;col++) {
      if (rosette[row][col] === "1") c.fillRect(sx+(x%2===0?col:6-col),sy+row,1,1);
    }
    c.fillRect(sx+7,sy+6,1,1);
  }
  return finalizePixelTexture(canvas);
}

function stickerTexture() {
  const canvas = document.createElement("canvas");
  canvas.width=144; canvas.height=32;
  const c=canvas.getContext("2d");
  c.fillStyle="#ffeb8e"; c.fillRect(0,0,144,32);
  c.strokeStyle="#291b27"; c.lineWidth=2; c.strokeRect(1,1,142,30);
  c.fillStyle="#291b27"; c.font="900 13px monospace"; c.textAlign="center";
  c.fillText("NO WAKE IS A",72,13);
  c.fillText("SUGGESTION",72,27);
  return finalizePixelTexture(canvas);
}

/** Low-poly straddle craft with +X forward and a .30 m local waterline. */
export function buildWakeComplaint(body, ctx) {
  const main = ctx.color || PINK;
  const pink=new THREE.Color(main);
  const gum=createPixelMaterial(ctx.color ? shadeHex(main, 0.16) : GUM);
  const lower=createPixelMaterial(ctx.color ? shadeHex(main, -0.22) : BERRY);
  const dark=createPixelMaterial(INK), lime=createPixelMaterial(LIME);
  const box=(mat,w,h,d,x,y,z)=>mesh(body,new THREE.BoxGeometry(w,h,d),mat,x,y,z);
  // A continuous chine, bumper and deck replace three intersecting shells.
  const rows = [
    [-1.06,.307,.255,.40,.522],[-.89,.379,.194,.419,.546],
    [-.63,.416,.169,.432,.566],[-.28,.434,.155,.45,.585],
    [.09,.432,.157,.465,.608],[.32,.418,.166,.476,.634],
    [.62,.359,.185,.485,.648],[.88,.276,.236,.495,.624],
    [1.031,.155,.327,.498,.589],[1.093,.046,.399,.494,.549],
  ];
  const rings=rows.map(([x,w,k,r,t])=>{
    const side=[[t-.016,w*.74],[r+.021,w*.988],[r+.012,w],[r-.016,w],
      [r-.029,w*.962],[k+(r-k)*.47,w*.77],[k+.019,w*.28]];
    return [[x,t,0],...side.map(([y,z])=>[x,y,z]),[x,k,0],
      ...side.reverse().map(([y,z])=>[x,y,-z])];
  });
  const hull=makeLoft(rings,createPixelMaterial("#ffffff",{vertexColors:true}),
    [pink,pink,dark.color,dark.color,dark.color,lower.color,lower.color,lower.color]);
  hull.castShadow=hull.receiveShadow=true;
  body.add(hull);
  shell(body,[[.235,.143,.56,.633,.67],[.43,.231,.572,.677,.757],
    [.65,.21,.596,.674,.741],[.88,.124,.592,.624,.652],[.96,.071,.573,.61,.624]],gum);
  const saddle=leopardTexture(), sticker=stickerTexture();
  ctx.textures.push(saddle,sticker);
  // Single formed saddle, same riding position as the standard ski.
  shell(body,[[-.91,.17,.515,.65,.684],[-.77,.22,.52,.677,.708],[-.31,.22,.54,.69,.742],[.10,.19,.555,.645,.719],[.31,.119,.565,.616,.67]],dark);
  shell(body,[[-.895,.158,.659,.67,.692],[-.76,.20,.680,.689,.729],[-.31,.202,.699,.724,.763],[.10,.178,.661,.70,.74],[.292,.112,.626,.63,.676]],createPixelMaterial(saddle));
  // Rubber foot mats; ribbing sits on top rather than in the waterline.
  for(const s of [-1,1]) {
    const mat=box(dark,.92,.028,.09,-.27,.58,s*.264);
    mat.rotation.z=.054;
    for(let i=0;i<6;i++)box(lower,.021,.01,.076,-.64+i*.145,.579+i*.0078,s*.264);
    // Wrap the decal onto the sloping shoulder, including the turn at the seat.
    const label=new THREE.BufferGeometry(), vertices=[], uv=[];
    for(const [x,w,k,r,t] of rows.slice(2,5)) {
      const u=(x+.63)/.72;
      for(const [y,z,v] of [[r+.021,w*.988,0],[t-.016,w*.74,1]]) {
        vertices.push(x,y+.003,s*(z+.004));
        uv.push(s>0 ? u : 1-u,v);
      }
    }
    label.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
    label.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
    label.setIndex([0,2,1,1,2,3,2,4,3,3,4,5]);
    const stickerMesh=mesh(body,label,new THREE.MeshBasicMaterial({map:sticker,toneMapped:false,side:THREE.DoubleSide}));
    stickerMesh.castShadow=stickerMesh.receiveShadow=false;
    for(let i=0;i<3;i++) {
      const vent=box(i===0?lime:dark,.029,.017,.104,.509+i*.063,.735-i*.005,s*.112);
      vent.rotation.set(s*.11,s*.26,-.078);
    }
  }
  // Angled steering cage and ribbed throttle grips.
  const column=box(dark,.073,.23,.073,.392,.777,0);
  column.rotation.z=.26;
  const dash=box(gum,.194,.095,.197,.376,.885,0);
  dash.rotation.z=.22;
  box(dark,.093,.028,.128,.395,.935,0);
  box(lime,.054,.016,.083,.390,.95,0);
  const handle=mesh(body,new THREE.CylinderGeometry(.022,.022,.63,7),dark,.346,.956,0);
  handle.rotation.x=Math.PI/2;
  for(const s of [-1,1]) {
    const grip=mesh(body,new THREE.CylinderGeometry(.031,.031,.116,8),dark,.345,.956,s*.281);
    grip.rotation.x=Math.PI/2;
    box(lime,.049,.045,.028,.345,.956,s*.34);
  }
  // Jet nozzle and lime rear boarding loop.
  const nozzle=mesh(body,new THREE.CylinderGeometry(.088,.10,.158,10),dark,-1.064,.35,0);
  nozzle.rotation.z=Math.PI/2;
  mesh(body,new THREE.CylinderGeometry(.064,.064,.013,10),lower,-1.146,.35,0).rotation.z=Math.PI/2;
  box(dark,.15,.031,.43,-.968,.548,0);
  box(lime,.026,.027,.19,-1.048,.573,0);
  for(const s of [-1,1]) box(lime,.088,.028,.023,-1.014,.574,s*.09);
}
