import * as THREE from "three";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createBrickTexture, createConcreteTexture, createDrivewayTexture, createPixelMaterial } from "../textures.js";
import { createBulbMaterial, createFrontDoor, createNeonMaterial, createTrashCan } from "../props.js";
import { createSignLettering, createSignPanel } from "../world-sign.js";

function crescent(radius) {
  const shape = new THREE.Shape();
  const steps = 14;
  for (let i=0;i<=steps;i++) {
    const a = Math.PI/3 + (4*Math.PI/3)*i/steps;
    const x = Math.cos(a)*radius, y = Math.sin(a)*radius;
    if (!i) shape.moveTo(x,y);
    else shape.lineTo(x,y);
  }
  // Curve back toward the upper tip, leaving the crescent open to the right.
  for (let i=1;i<steps;i++) {
    const a = Math.PI*i/steps;
    shape.lineTo(radius*(.5-.69*Math.sin(a)), -Math.cos(a)*radius*Math.sqrt(3)/2);
  }
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape,{depth:.075,bevelEnabled:false});
}

/** A midnight-blue billiards dive; the door leads to the old pool-bar room. */
export function buildMidnightBar(recipe, textures) {
  const group = new THREE.Group();
  const cfg = recipe.bar, p = recipe.palette;
  const w=cfg.width, d=cfg.depth, h=cfg.wallHeight, slab=.15;
  const z=-cfg.lotDepth/2+.3+d/2, front=z+d/2;
  group.userData.supportSize=[w,d,0,z];
  group.userData.fitFoundation=true;

  const seeded=(make,color,offset)=>{
    const tex=make(color,recipe.seed+offset);
    textures.push(tex);
    return createPixelMaterial(tex);
  };
  const brick=seeded(createBrickTexture,p.wall,15);
  const walk=seeded(createConcreteTexture,p.foundation,17);
  const tarmac=seeded(createDrivewayTexture,"#494b56",24);
  const cap=createPixelMaterial(p.roofTrim);
  const roof=createPixelMaterial(p.roof);
  const brass=createPixelMaterial("#ad7b4d");
  const mauve=createPixelMaterial("#59364e");
  const mutedIvory=createPixelMaterial("#e4d9c3");
  const glow=createNeonMaterial("#db82ff",{intensity:.75});
  const amber=createBulbMaterial("#ffba70");

  const box=(ww,hh,dd,x,y,zz,mat,name)=>{
    const m=createWorldBox(ww,hh,dd,mat);
    m.position.set(x,y,zz);
    if(name) m.name=name;
    group.add(m);
    return m;
  };
  const pad=(ww,hh,dd,x,y,zz,mat)=>{
    const m=createGroundPad(ww,hh,dd,mat);
    m.position.set(x,y,zz);
    m.userData.parking=true;
    group.add(m);
  };

  // Small asphalt forecourt; stalls flank a marked pedestrian entrance.
  pad(cfg.lotWidth,.07,cfg.lotDepth,0,0,0,tarmac);
  pad(w+.36,.095,1.22,0,.046,front+.60,walk);
  for (const x of [-6.04,-3.58,-1.12,1.12,3.58,6.04]) {
    pad(.092,.008,3.5,x,.041,cfg.lotDepth/2-2.04,mutedIvory);
  }
  for(let zz=front+1.62;zz<cfg.lotDepth/2-.64;zz+=.73){
    pad(1.53,.008,.22,0,.041,zz,mutedIvory);
  }

  box(w+.15,slab,d+.16,0,slab/2,z,walk);
  box(w,h,d,0,slab+h/2,z,brick);
  box(w+.18,.24,d+.22,0,slab+h+.09,z,roof);
  box(w+.24,.16,d+.28,0,slab+h+.22,z,cap);
  // Stepped parapet and two warm bands read as an old neighborhood venue.
  box(w+.03,.14,.15,0,slab+h-.54,front+.06,mauve);
  box(w*.74,.45,.35,0,slab+h+.35,front+.02,brick);
  box(w*.74+.14,.13,.42,0,slab+h+.61,front+.02,cap);
  box(1.2,.39,.81,w*.32,slab+h+.41,z-1.14,cap);
  box(1.3,.08,.9,w*.32,slab+h+.63,z-1.14,roof);

  // Low, black canopy over the centered entry; no curb or post in the walk.
  box(3.67,.21,1.12,0,2.63,front+.54,cap);
  box(3.65,.07,.115,0,2.65,front+1.11,glow);
  for (const x of [-1.49,0,1.49]) box(.17,.067,.15,x,2.51,front+.70,amber);
  const door=createFrontDoor({width:1.40,height:2.16,doorColor:p.door,hasAwning:false});
  door.name="Midnight Bar front door";
  door.position.set(0,slab,front+.015);
  group.add(door);
  box(1.62,.124,.24,0,.082,front+.12,walk);

  // Frosted, amber-lit glass blocks along the wall, with heavy dark lintels.
  const glass=[
    createPixelMaterial("#986651",{emissive:"#783a24",emissiveIntensity:.42}),
    createPixelMaterial("#b08b66",{emissive:"#84532b",emissiveIntensity:.52}),
    createPixelMaterial("#81534c",{emissive:"#683329",emissiveIntensity:.35}),
  ];
  for (const center of [-3.49,3.49]) {
    box(2.61,1.48,.142,center,1.67,front+.051,cap);
    for(let i=0;i<8;i++) for(let j=0;j<4;j++) {
      box(.289,.271,.037,center+(i-3.5)*.304,1.67+(j-1.5)*.286,
        front+.137,glass[(i*7+j*j)%glass.length]);
    }
    box(2.74,.13,.23,center,.91,front+.095,mauve);
  }

  // Throwback porch bench and an ash-colored trash can, clear of the entry.
  box(1.42,.12,.44,-3.12,.44,front+.56,mauve);
  box(1.42,.30,.09,-3.12,.67,front+.38,cap);
  for(const x of [-3.66,-2.57]) box(.12,.36,.33,x,.24,front+.56,cap);
  const bin=createTrashCan("#373744");
  bin.position.set(w/2-.31,.10,front+.42);
  group.add(bin);

  const board=createSignPanel(cfg.signText,6.64,1.15,{
    bgColor:p.signBg,textColor:p.signText,depth:.20,twoSided:false,
  });
  board.name="Midnight Bar marquee";
  board.position.set(.68,slab+h+.68,front+.26);
  group.add(board);
  for(const s of [-1,1]) {
    box(6.81,.075,.227,.68,slab+h+.68+s*.576,front+.26,mauve);
    box(6.81,.029,.076,.68,slab+h+.68+s*.602,front+.396,glow);
  }
  for(const x of [-2.10,3.49]) box(.116,.32,.33,x,slab+h+.19,front+.16,cap);
  const moon=new THREE.Mesh(crescent(.67),glow);
  moon.name="Violet crescent";
  moon.position.set(-3.50,slab+h+.69,front+.36);
  moon.rotation.z=-.27;
  group.add(moon);

  // Small round billiards badge beside, rather than above, the main door.
  const back=new THREE.Mesh(new THREE.CylinderGeometry(.33,.33,.064,14),cap);
  back.rotation.x=Math.PI/2;
  back.position.set(3.63,2.81,front+.105);
  group.add(back);
  const disc=new THREE.Mesh(new THREE.CircleGeometry(.205,14),mutedIvory);
  disc.position.set(3.63,2.81,front+.139);
  group.add(disc);
  const eight=createSignLettering("8",.24,.31,{color:"#202033",depth:.003});
  eight.position.set(3.63,2.81,front+.140);
  group.add(eight);
  return group;
}
