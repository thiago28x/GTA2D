import * as THREE from "three";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createBulbMaterial, createFrontDoor, createNeonMaterial } from "../props.js";
import { createConcreteTexture, createDrivewayTexture, createPixelMaterial } from "../textures.js";
import { createSignPanel } from "../world-sign.js";

export function buildCluckTilDawn(recipe, textures) {
  const root = new THREE.Group();
  const { cluck: cfg, seed, palette } = recipe;
  const { width: w, depth: d, lotWidth, lotDepth } = cfg;
  const z = -lotDepth / 2 + .3 + d / 2, front = z + d / 2;
  root.userData.supportSize = [w, d, 0, z];
  root.userData.fitFoundation = true;
  const solid = color => createPixelMaterial(color);
  const tex = (make, color, n) => {
    const t = make(color, seed+n);
    textures.push(t);
    return createPixelMaterial(t);
  };
  const peach = tex(createConcreteTexture, palette.wall, 8);
  const apron = tex(createDrivewayTexture, "#545460", 9);
  const navy = solid("#252948"), tile = solid("#514568"), coral = solid("#e95c52");
  const ivory = solid("#fff1d1"), plum = solid("#723562"), glass = solid("#474763");
  const light = createBulbMaterial("#ffe4a4"), tube = createNeonMaterial("#ff7b58", {intensity:.9});
  const box = (x,y,zz,a,b,c,m) => {
    const o = createWorldBox(a,b,c,m); o.position.set(x,y,zz); root.add(o); return o;
  };
  const pad = (x,zz,a,b,m,y=0,h=.067) => {
    const o=createGroundPad(a,h,b,m);
    o.position.set(x,y,zz); o.userData.parking=true; o.userData.keepPad=true; root.add(o);
  };
  const mesh = (geometry, material, x,y,zz, name) => {
    const o=new THREE.Mesh(geometry,material); o.position.set(x,y,zz); o.castShadow=true;
    if(name)o.name=name; root.add(o); return o;
  };
  const poly = (geometry, material, x,y,zz, sx,sy,sz, name) => {
    const o=mesh(geometry,material,x,y,zz,name); o.scale.set(sx,sy,sz); return o;
  };
  const sign = (label, width,height,x,y,zz) => {
    const g=createSignPanel(label,width,height,{bgColor:"#292349",textColor:"#fff3c9",depth:.135});
    g.position.set(x,y,zz); root.add(g);
  };

  pad(0,0,lotWidth,lotDepth,apron);
  pad(0,front+.53,w+.55,1.06,peach,.044,.07);
  for(const x of [-6.2,-3.74,-1.28,1.28,3.74,6.2]) pad(x,5.15,.075,3.9,ivory,.046,.008);
  for(let i=0;i<7;i++) pad(0,front+1.39+i*1.03,1.5,.22,ivory,.046,.008);
  for(const x of [-6.5,6.5]) {
    pad(x,front+.13,1.15,2.45,tile,.041);
    for(let i=0;i<3;i++){
      const y=.42+.11*(i%2), zz=front-.55+i*.75;
      box(x,.24,zz,.55,.36,.52,navy);
      poly(new THREE.IcosahedronGeometry(1,0),solid(i%2?"#65846c":"#4d7160"),x,y+.19,zz,.31,.39,.34);
    }
  }

  // Slab and windows: the main shell is at the back of the parcel, not around the parking.
  box(0,.065,z,w,.13,d,navy);
  box(0,1.73,z,w,3.2,d,peach);
  box(0,2.99,z,w+.1,.28,d+.12,coral);
  box(0,3.46,z,w+.22,.25,d+.18,navy);
  box(0,3.67,z,w+.37,.19,d+.27,tile);
  box(0,3.78,front+.02,w+.02,.15,.37,coral);
  box(0,.58,front+.026,w-.16,.88,.067,tile);
  const fascia = box(0,2.67,front+.48,w+.3,.24,1.07,navy);
  fascia.name="Cantilevered diner canopy";
  box(0,2.64,front+1.029,w+.19,.073,.056,tube);
  for (const x of [-3.7,0,3.7]) box(x,2.53,front+.73,.22,.044,.25,light);
  const door=createFrontDoor({width:1.42,height:2.14,doorColor:"#3c344d",hasAwning:false});
  door.position.set(0,.13,front+.047); root.add(door);
  for (const x of [-3.12,3.12]){
    box(x,1.51,front+.07,3.5,1.48,.12,navy);
    for(let k=0;k<3;k++){
      const at=x+(k-1)*1.106;
      box(at,1.53,front+.143,1.045,1.28,.055,glass);
      box(at,1.92,front+.177,.958,.065,.014,solid("#836c7f"));
      box(at,1.35,front+.178,.96,.096,.016,light);
    }
    box(x,.787,front+.185,3.62,.115,.33,ivory);
  }
  sign("WALK UP",1.44,.24,-3.12,2.30,front+.23);
  sign("OPEN LATE",1.68,.28,3.12,2.30,front+.23);

  // Stepped roof marquee and the illuminated fried-chicken bucket.
  box(0,3.99,front-.12,8.5,.64,.46,navy);
  box(0,4.35,front-.13,8.69,.14,.54,coral);
  sign("CLUCK 'TIL DAWN",7.55,.83,0,4.04,front+.17);
  box(2.68,3.92,z-1.92,1.18,.32,.88,tile);
  box(-3.26,3.92,z-1.41,1.46,.29,.76,tile);

  const bucketZ=z+.06;
  const mint=solid("#416b69"), cream=solid("#fff2d4"), amber=solid("#f5a833");
  const bucket = mesh(new THREE.CylinderGeometry(1.53,1.09,1.48,14),coral,0,4.50,bucketZ,"Glowing rooftop bucket");
  bucket.geometry.rotateY(Math.PI/14);
  for(let i=0;i<14;i++) {
    const a=(i+.5)*Math.PI*2/14;
    box(Math.sin(a)*1.295,4.49,bucketZ+Math.cos(a)*1.295,.115,1.22,.057,cream).rotation.set(.235,a,0,"YXZ");
  }
  mesh(new THREE.CylinderGeometry(1.135,1.12,.095,14),navy,0,3.76,bucketZ);
  mesh(new THREE.CylinderGeometry(1.60,1.57,.142,14),light,0,5.23,bucketZ,"Illuminated bucket rim");
  mesh(new THREE.CylinderGeometry(1.46,1.51,.045,14),plum,0,5.307,bucketZ);
  sign("CLUCK",1.50,.42,0,4.67,bucketZ+1.43);

  const ico = () => new THREE.IcosahedronGeometry(1,1);
  const small = () => new THREE.IcosahedronGeometry(1,0);
  const feathers=solid("#f7dcb1"), shade=solid("#dca86d"), red=solid("#cb4947"), ink=solid("#222136");
  poly(ico(), feathers, 0,5.53,bucketZ,.92,.68,.70,"Sleeping rooster body");
  poly(small(), shade, -.57,5.48,bucketZ+.29,.42,.33,.41).rotation.z=-.22;
  poly(small(), shade, .58,5.48,bucketZ+.27,.42,.33,.41).rotation.z=.22;
  poly(ico(), ivory, .02,6.04,bucketZ+.22,.63,.63,.53,"Rooster head");
  poly(small(), red, .035,5.78,bucketZ+.710,.16,.235,.15,"Wattle");
  const beak=mesh(new THREE.ConeGeometry(.176,.46,5),amber,.033,6.025,bucketZ+.883,"Rooster beak");
  beak.rotation.x=Math.PI/2;
  for(const x of [-.245,.245]) {
    const lid=box(x,6.16,bucketZ+.695,.206,.048,.048,ink);
    lid.rotation.z=x<0?-.15:.15;
    box(x*1.12,6.214,bucketZ+.691,.067,.045,.051,ink).rotation.z=x<0?-.72:.72;
  }
  // The cap bends over one side; its broad cuff preserves the silhouette at a distance.
  mesh(new THREE.CylinderGeometry(.53,.58,.16,11),mint,.014,6.48,bucketZ+.19,"Nightcap cuff");
  const hatA=poly(small(),navy,-.085,6.76,bucketZ+.19,.54,.44,.50,"Midnight-blue nightcap");
  hatA.rotation.z=.63;
  poly(small(),navy,-.44,6.976,bucketZ+.15,.42,.24,.34).rotation.z=-.33;
  poly(small(),amber,-.76,6.89,bucketZ+.14,.185,.185,.185,"Nightcap pompom");
  const pin=box(-.095,6.757,bucketZ+.64,.105,.105,.040,amber); pin.rotation.z=.785;
  box(.166,6.687,bucketZ+.608,.053,.053,.031,light).rotation.z=Math.PI/4;
  return root;
}
