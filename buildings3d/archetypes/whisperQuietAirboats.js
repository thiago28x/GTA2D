import * as THREE from "three";
import { createWorldBox } from "../geometry.js";
import { createPixelMaterial } from "../textures.js";
import { createSignPanel } from "../world-sign.js";
import { WHISPER_QUIET_AIRBOATS as plan } from "../../shared/whisper-quiet-airboats.js";

const reducedMotion = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)");

const palette = {
  gravel:"#8f8a75", pavers:"#b4a88c", wood:"#56a198", seam:"#36665e", rear:"#447b72",
  cream:"#f5ddb0", red:"#b64f3b", dark:"#243c3e", roof:"#778b76", light:"#b4be9b",
  glass:"#224852", gleam:"#459398", brown:"#78513a", plank:"#bd8754", brass:"#deb65a",
  cage:"#243c43", steel:"#758b8a", yellow:"#eeb84f", plugs:"#ecad30", coral:"#ea7656",
};

function roofRotor() {
  const blade = new THREE.Shape();
  blade.moveTo(.18,-.104); blade.lineTo(.58,-.19); blade.lineTo(1.27,-.14);
  blade.lineTo(1.39,-.06); blade.lineTo(1.37,.045); blade.lineTo(1.15,.11);
  blade.lineTo(.62,.13); blade.lineTo(.18,.092); blade.closePath();
  const source = new THREE.ExtrudeGeometry(blade, { depth:.085, bevelEnabled:false });
  const xyz = [], rgb = [];
  const light = new THREE.Color(palette.yellow), tip = new THREE.Color(palette.red);
  const attr = source.attributes.position;
  for (let arm=0; arm<3; arm++) {
    const a=arm*Math.PI*2/3, c=Math.cos(a), s=Math.sin(a);
    for (let i=0; i<attr.count; i++) {
      const x=attr.getX(i), y=attr.getY(i), z=attr.getZ(i);
      xyz.push(c*x-s*y, s*x+c*y, z-.0425);
      const tint = x>1.24 ? tip : light;
      rgb.push(tint.r,tint.g,tint.b);
    }
  }
  source.dispose();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(xyz,3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(rgb,3));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({vertexColors:true}));
  mesh.name = "Whisper Quiet Propeller";
  // Keep this one mesh out of static batching; shadow caster stays on the cage.
  mesh.renderOrder = 1;
  mesh.onBeforeRender = function () {
    const angle = reducedMotion?.matches ? .25 : .25 + (performance.now() * .0032) % (2*Math.PI);
    this.rotation.z = angle;
    this.updateMatrix();
    this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
  };
  return mesh;
}

export function buildWhisperQuietAirboats() {
  const g = new THREE.Group();
  g.userData.previewMotion = true;
  const m = Object.fromEntries(Object.entries(palette).map(([k,c]) => [k,createPixelMaterial(c)]));
  const add = (w,h,d,k,x,y,z,p=g) => {
    const part = createWorldBox(w,h,d,m[k]); part.position.set(x,y,z); p.add(part); return part;
  };
  const cylinder = (rt,rb,h,k,x,y,z,sides=10,p=g) => {
    const part = new THREE.Mesh(new THREE.CylinderGeometry(rt,rb,h,sides),m[k]);
    part.position.set(x,y,z); part.castShadow=true; p.add(part); return part;
  };
  const sign = (text,w,h,x,y,z,bg=palette.dark,ink=palette.cream) => {
    const p=createSignPanel(text,w,h,{bgColor:bg,textColor:ink,depth:.08});
    p.position.set(x,y,z); g.add(p); return p;
  };
  const { cabin:c, barrel:b, board:s } = plan;
  const front=c.z+c.d/2;
  add(plan.lotW,.09,plan.lotD,"gravel",0,.045,0).userData.groundPad=true;
  add(3.54,.018,5.38,"pavers",0,.095,2.93).userData.groundPad=true;
  for(let i=0; i<8; i++) add(3.48,.012,.025,"gravel",0,.108,.68+i*.65);
  add(c.w,2.67,c.d,"wood",0,1.425,c.z);
  add(c.w+.10,.22,c.d+.10,"brown",0,.20,c.z);
  for(let i=0;i<24;i++) {
    const x=-4.59+i*.4;
    add(.026,2.23,.025,"seam",x,1.45,front+.016);
    add(.028,2.23,.025,"seam",x,1.45,c.z-c.d/2-.017);
  }
  for(const x of [-4.80,4.80]) {
    add(.13,2.51,.15,"cream",x,1.46,front+.037);
    for(let i=0;i<12;i++) add(.024,2.23,.026,"seam",x+Math.sign(x)*.019,1.45,c.z-2.32+i*.42);
    const windowSide = new THREE.Group(); windowSide.position.set(x,1.47,c.z); windowSide.rotation.y=Math.sign(x)*Math.PI/2; g.add(windowSide);
    add(1.87,1.0,.09,"cream",0,0,0,windowSide);
    add(1.66,.81,.04,"glass",0,0,.056,windowSide);
    for (const z of [-.51,0,.51]) add(.05,.85,.045,"cream",z,0,.083,windowSide);
  }

  const pitch=.162, slopeD=(c.d/2+.37)/Math.cos(pitch);
  for(const a of [-1,1]) {
    const slope=new THREE.Group();
    slope.position.set(0,2.71+Math.sin(pitch)*slopeD/2,c.z+a*2.86/2);
    slope.rotation.x=a*pitch; g.add(slope);
    add(c.w+.62,.17,slopeD,"roof",0,0,0,slope);
    for(let i=0;i<30;i++) add(.04,.035,slopeD-.041,i%5===0?"light":"rear",-5.00+i*.344,.093,0,slope);
    add(c.w+.71,.115,.14,"cream",0,-.016,a*slopeD*.50,slope);
  }
  add(c.w+.55,.16,.22,"red",0,3.205,c.z);
  for(const x of [-4.81,4.81]) {
    // Close the attic triangle instead of leaving visible gaps under the pitched sheet.
    const cap=new THREE.Shape();
    cap.moveTo(-2.48,0); cap.lineTo(2.48,0); cap.lineTo(0,.390); cap.closePath();
    const plate=new THREE.Mesh(new THREE.ExtrudeGeometry(cap,{depth:.12,bevelEnabled:false}),m.wood);
    plate.position.set(x-.05,2.73,c.z); plate.rotation.y=Math.PI/2; g.add(plate);
  }

  // Centre door faces the open apron; the counter and loud barrel sit to either side.
  add(1.64,2.13,.12,"cream",0,1.18,front+.065);
  add(1.42,1.97,.09,"red",0,1.15,front+.13);
  add(1.08,1.08,.035,"glass",0,1.47,front+.196);
  add(.052,1.08,.040,"cream",0,1.47,front+.230);
  add(1.09,.043,.040,"cream",0,1.47,front+.230);
  add(.055,.17,.08,"brass",.54,.96,front+.209);
  add(2.51,1.12,.11,"cream",-2.75,1.58,front+.071);
  add(2.29,.89,.06,"glass",-2.75,1.57,front+.136);
  add(.065,.90,.045,"cream",-2.75,1.57,front+.182);
  add(2.56,.09,.49,"plank",-2.75,1.01,front+.19);
  add(2.25,1.06,.10,"cream",2.79,1.57,front+.055);
  add(2.08,.87,.045,"glass",2.79,1.57,front+.132);
  for(const x of [2.10,2.79,3.48]) add(.052,.89,.044,"cream",x,1.57,front+.172);
  for(let i=0;i<11;i++) {
    const strip=add(.267,.10,.67,i%2?"cream":"red",-4.02+i*.267,2.25,front+.32);
    strip.rotation.x=.17;
  }
  sign("TOUR TICKETS",2.16,.29,-2.75,.80,front+.074,palette.dark);
  for(const x of [-.97,.97]) {
    add(.106,.23,.106,"dark",x,2.045,front+.128);
    add(.107,.16,.11,"yellow",x,2.06,front+.204);
  }

  // Tall, braced sign behind a giant advertising propeller. Grey cage stays still.
  add(8.64,.96,.19,"cream",0,3.19,front+.071);
  sign("WHISPER QUIET",8.24,.66,0,3.29,front+.215);
  sign("AIRBOATS",2.96,.30,0,2.47,front+.156,palette.red);
  const fan = new THREE.Group();
  fan.position.set(0,5.35,front-.13); g.add(fan);
  for(const s of [-1,1]) {
    const leg=add(.17,2.04,.20,"cage",s*.98,-1.14,-.07,fan);
    leg.rotation.z=-s*.27;
    const tie=add(.16,1.72,.16,"steel",s*.67,-.88,-.44,fan);
    tie.rotation.x=.68;
  }
  const tube = (rad,width,k,z) => {
    const ring=new THREE.Mesh(new THREE.TorusGeometry(rad,width,5,28),m[k]);
    ring.position.z=z; ring.castShadow=true; fan.add(ring);
  };
  tube(1.61,.105,"cage",-.26);
  tube(1.61,.093,"cage",.32);
  for(let i=0;i<12;i++) {
    const a=i*Math.PI/6;
    add(.076,.077,.57,"steel",1.60*Math.cos(a),1.60*Math.sin(a),.03,fan);
  }
  tube(1.08,.037,"steel",.333);
  tube(.57,.032,"steel",.339);
  for(let i=0;i<6;i++) {
    const rib=add(1.56,.062,.052,"cage",.804*Math.cos(i*Math.PI/3),.804*Math.sin(i*Math.PI/3),.342,fan);
    rib.rotation.z=i*Math.PI/3;
  }
  const rotor=roofRotor(); fan.add(rotor);
  const hub=cylinder(.23,.24,.32,"steel",0,0,.13,12,fan); hub.rotation.x=Math.PI/2;
  const button=cylinder(.13,.15,.115,"red",0,0,.347,10,fan); button.rotation.x=Math.PI/2;

  // Barrel is open, filled to the rim with individually visible foam pairs.
  cylinder(.47,.40,.85,"brown",b.x,.515,b.z);
  cylinder(.47,.47,.052,"dark",b.x,.29,b.z);
  cylinder(.49,.49,.049,"dark",b.x,.83,b.z);
  cylinder(.41,.41,.022,"plank",b.x,.945,b.z);
  const rim=new THREE.Mesh(new THREE.TorusGeometry(.43,.048,5,12),m.brown);
  rim.rotation.x=Math.PI/2; rim.position.set(b.x,.96,b.z); g.add(rim);
  for(let i=0;i<23;i++) {
    const a=i*2.39996323, r=.356*Math.sqrt((i+.5)/23);
    const plug=cylinder(.059,.049,.17,i%5?"plugs":"coral",b.x+r*Math.cos(a),1.005+i%3*.012,b.z+r*Math.sin(a),5);
    plug.rotation.x=i*.63; plug.rotation.z=.34+i*.48;
  }
  sign("FREE",.65,.22,b.x,.698,b.z+.47,palette.yellow,palette.dark);
  sign("EARPLUGS",.83,.24,b.x,.43,b.z+.46,palette.yellow,palette.dark);
  add(.09,1.15,.10,"brown",s.x-.31,.65,s.z);
  add(.09,1.15,.10,"brown",s.x+.31,.65,s.z);
  sign("TOURS",.79,.33,s.x,.994,s.z+.049,palette.dark);
  return g;
}
