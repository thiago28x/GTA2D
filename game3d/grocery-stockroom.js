import * as THREE from "three";
import { STOCKROOM, INTERIOR_ROOM } from "../shared/interiors.js";
import { InteriorFinishes } from "./interior-finishes.js";

export function buildStockroom(group, rear, finish, box) {
  const {partitionZ,backZ,doorX,opening,partition,walls,pallets} = STOCKROOM;
  const {width,wallHeight} = INTERIOR_ROOM;
  const part = finish.part.bind(finish);
  const ink = 0x262631, iron = 0x575963, yellow = 0xc99639;
  let seed = 617;
  const random = () => (seed = seed*16807%2147483647)/2147483647;

  // The shutter, frame and shop awning all lower with the cutaway.
  const trim = new InteriorFinishes("grocery",finish.skin);
  for (const {x,z,halfW} of partition) {
    part(halfW*2,.32,.29,iron,x,.16,z);
    part(halfW*2,.04,.32,ink,x,.34,z);
    rear.add(finish.wall(box(halfW*2,wallHeight,.3,finish.skin.wall,x,wallHeight/2,z)));
    trim.part(halfW*2,.07,.34,ink,x,wallHeight,z);
  }
  for (let i=-7; i<=7; i++) {
    const color = i%2 ? 0xffebb8 : 0x14685f;
    trim.part(.34,.12,.56,color,i*.34,2.54,-4.18);
    trim.part(.34,.19,.07,color,i*.34,2.41,-3.93);
    trim.part(.26,.06,.07,color,i*.34,2.29,-3.93);
  }
  for (const side of [-1,1]) {
    const x = doorX+side*(opening/2+.04);
    trim.part(.12,2.5,.44,ink,x,1.25,partitionZ-.15);
    trim.part(.07,2.4,.05,iron,x,1.2,partitionZ+.09);
    for (let i=0;i<4;i++) trim.part(.105,.12,.06,yellow,x,.15+i*.28,partitionZ+.11);
  }
  trim.part(opening+.32,.56,.49,ink,doorX,2.33,partitionZ-.15);
  for (let i=0;i<4;i++) trim.part(opening,.085,.04,iron,doorX,2.14+i*.12,partitionZ+.11);
  trim.part(.57,.1,.07,0xffd882,doorX,2.47,partitionZ+.13);
  trim.build(rear);
  part(opening,.025,.48,iron,doorX,.017,partitionZ-.15);
  for (let i=-3;i<=3;i++) part(.105,.015,.13,yellow,doorX+i*.19,.035,partitionZ+.04);

  // Patched concrete, mortar seams, damp streaks and worn traffic marks.
  function concrete(mesh,key,floor) {
    finish.coat(mesh,key,(r,w,h)=>{
      r(floor?"#636269":"#777780",0,0,w,h);
      const size = floor ? 19 : 8;
      for (let y=0;y<h;y+=size) {
        r("#26273599",0,y,w,1);
        for (let x=(y/size%2 && !floor ? -8:0);x<w;x+=16) {
          r("#32323e88",x,y,1,size);
          r(random()<.5?"#d0ccd011":"#211e301c",x+1,y+1,15,size-1);
        }
      }
      for (let i=0;i<w*h/18;i++) {
        const x=Math.floor(random()*w), y=Math.floor(random()*h);
        r(random()<.6?"#24222e38":"#d0c6ae24",x,y,1+Math.floor(random()*3),1);
      }
      for (let i=0;i<w/6;i++) {
        const x=Math.floor(random()*w), y=floor ? Math.floor(random()*h):0;
        for (let j=0;j<5;j++) {
          const len = Math.floor(random()*h*.55);
          r("#28282b32",x+j,y,floor ? 5 : 1,floor ? 2+j:len);
        }
      }
    });
    group.add(mesh);
  }
  const depth=partitionZ-backZ;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(width,depth),new THREE.MeshLambertMaterial());
  floor.rotation.x=-Math.PI/2;
  floor.position.set(0,.009,backZ+depth/2);
  floor.receiveShadow=true;
  concrete(floor,"concrete",true);
  for (const {x,z,halfW,halfD} of walls) {
    const side = halfD>halfW;
    const length=2*Math.max(halfW,halfD);
    const wall=box(length,wallHeight,.3,iron,x,wallHeight/2,z);
    if (side) wall.rotation.y=Math.PI/2;
    concrete(wall,"cinder",false);
    part(halfW*2,.08,halfD*2,ink,x,wallHeight,z);
  }
  // Rusty conduit, vents and two caged fluorescent strips.
  for (const y of [1.98,2.17]) part(width,.09,.12,0x584b47,0,y,backZ+.08);
  for (let x=-5;x<=5;x+=2) part(.09,.42,.2,iron,x,2.08,backZ+.13);
  for (const x of [-3.3,3.3]) {
    part(2,.25,.24,ink,x,2.32,backZ+.17);
    part(1.78,.105,.15,0xd6fafa,x,2.32,backZ+.32);
    const glow = new THREE.PointLight(0xb8e3ff,2.6,3.8,1.5);
    glow.position.set(x,2.1,backZ+.78);
    group.add(glow);
  }
  part(1.28,.91,.09,ink,.38,1.38,backZ+.08);
  for(let i=0;i<6;i++) part(1.15,.07,.12,iron,.38,1.04+i*.13,backZ+.15);
  for(const x of [-3.2,1.7]) {
    part(.66,.012,.46,ink,x,.02,-6.64);
    for(let i=-2;i<=2;i++) part(.055,.02,.4,iron,x+i*.12,.03,-6.64);
  }

  const cartons=[0x967c60,0x74665b,0x9a8974,0x706963,0x998265];
  for (const {x,z,tiers} of pallets) {
    part(1.34,.01,1.24,0x37353b,x,.02,z);
    for (const dx of [-.5,0,.5]) part(.16,.12,1.16,0x493832,x+dx,.075,z);
    for (let i=-2;i<=2;i++) part(1.26,.06,.19,0x725541,x,.16,z+i*.238);
    for (let level=0;level<tiers;level++) {
      for (const dx of [-.31,.31]) for (const dz of [-.29,.29]) {
        if (level===tiers-1 && random()<.21) continue;
        const cx=x+dx, cz=z+dz, y=.19+level*.53;
        const color=cartons[Math.floor(random()*cartons.length)];
        part(.60,.515,.56,color,cx,y+.258,cz);
        part(.115,.012,.57,0xb7a281,cx,y+.521,cz);
        part(.115,.14,.015,0xb7a281,cx,y+.45,cz+.282);
        part(.25,.135,.02,0xd4cfb8,cx+.09,y+.19,cz+.282);
        for(let i=0;i<3;i++) part(.025,.073,.025,ink,cx+.04+i*.05,y+.19,cz+.286);
      }
    }
  }
  // Discarded packing slips and torn tape in the aisle.
  for(let i=0;i<19;i++) {
    const x=random()*10-5, z=-7.4+random()*1.31;
    part(.09+random()*.22,.008,.06+random()*.1,i%3 ? 0x827764:0xbab6aa,x,.025,z);
  }
}
