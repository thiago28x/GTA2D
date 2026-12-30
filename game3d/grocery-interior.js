import {GROCERY_JUICE_MACHINE,GROCERY_PRODUCE_STAND} from "../shared/collection-venues.js";
import { GROCERY_LAYOUT } from "../shared/interiors.js";

// Floor-standing pieces cast contact shadows. Small stock and trim share
// the room's instanced detail batch so a full shelf stays cheap to draw.
export function stockGrocery(group, finish, box) {
  const { rackZ, rackDepth, bins } = GROCERY_LAYOUT;
  const part = finish.part.bind(finish);
  const wood = 0x945334, edge = 0xd79652, dark = 0x382639, teal = 0x14685f;
  const cream = 0xffebb8, cherry = 0xcc3445, gold = 0xffb729;
  const drinks = [0x2abfb5,0xe84c38,0xfea124,0x6bad4e,0x893b83];
  const floorPiece = (...args) => group.add(box(...args));

  function bottle(x,y,z,color) {
    part(.19,.27,.19,color,x,y+.135,z);
    part(.1,.085,.1,color,x,y+.3,z);
    part(.115,.04,.115,cream,x,y+.36,z);
    part(.198,.085,.198,cream,x,y+.14,z);
  }

  // A lit soda cooler and a dairy case, stocked behind the original handles.
  for (const x of [-4.9,4.9]) {
    floorPiece(1.8,2,.9,0xc2d7d9,x,1,-3.4);
    part(1.64,1.53,.05,0x34576c,x,1.07,-2.94);
    part(1.62,.18,.06,x<0 ? cherry : 0x278aaf,x,1.91,-2.93);
    part(1.52,.045,.06,0xc4ffff,x,1.8,-2.89);
    for (let row=0; row<3; row++) {
      const y = .39 + row*.47;
      for (let i=0; i<6; i++) {
        const cx = x+(i-2.5)*.26;
        const color = x<0 ? drinks[(row*2+(i>=3?1:0))%5] : [0x57a0de,0x72c58a,0xe78898][row];
        part(.2,.31,.05,x<0 ? color : cream,cx,y+.155,-2.89);
        part(.14,.055,.05,color,cx,y+.336,-2.89);
        part(.2,.1,.025,x<0 ? cream : color,cx,y+.16,-2.85);
      }
      part(1.6,.045,.08,0xd4faff,x,y,-2.87);
    }
    group.add(finish.glass(box(1.63,1.46,.05,0x76d6ff,x,1.07,-2.81)));
    part(.055,1.5,.05,dark,x,1.07,-2.77);
    for (const dx of [-.1,.1]) part(.05,.44,.08,0xe3f3fa,x+dx,1,-2.73);
  }

  const fruit = groceryFruit(part, cream);

  // Low six-bin produce island with a raised divider and price tickets.
  floorPiece(1.08,.45,rackDepth,teal,-2.2,.225,rackZ);
  for (let i=0; i<6; i++) {
    const z = rackZ+(i-2.5)*rackDepth/6;
    const color = [0x89539d,0xffcb32,0xd43b39,0x8ac83f,0xff8028,0xe54c42][i];
    part(1.1,.09,.64,wood,-2.2,.49,z);
    part(1.1,.15,.045,edge,-2.2,.6,z+.3);
    for (const side of [-1,1]) {
      part(.055,.16,.65,edge,-2.2+side*.52,.6,z);
      part(.04,.12,.2,cream,-2.2+side*.56,.55,z);
    }
    for (let col=-1; col<=1; col++) {
      for (const dz of [-.15,.15]) fruit(-2.2+col*.31,.53,z+dz,color);
    }
    fruit(-2.2,.73,z,color);
  }

  // Slatted bakery rack. Loaves have a darker crust and three flour scores.
  floorPiece(1.08,.36,rackDepth,wood,-4.4,.18,rackZ);
  for (const dx of [-.5,.5]) {
    for (const z of [-1.26,2.54]) part(.085,1.45,.085,wood,-4.4+dx,.73,z);
  }
  for (let tier=0; tier<3; tier++) {
    const y = .4+tier*.48;
    part(1.1,.085,rackDepth,edge,-4.4,y,rackZ);
    for (let i=0; i<9; i++) {
      if (tier===2 && i===5) continue;
      const z = rackZ+(i-4)*.43;
      const loaf = tier===1 ? 0xb55e29 : 0xe49934;
      part(.83,.15,.3,loaf,-4.4,y+.12,z);
      part(.68,.08,.23,0xf2af53,-4.4,y+.225,z);
      for (const dx of [-.21,0,.21]) part(.075,.02,.19,cream,-4.4+dx,y+.27,z);
    }
  }

  // Group snacks and drinks by flavor rather than scattering random colors.
  for (const x of [2.2,4.4]) {
    const soda = x>3;
    const trim = soda ? 0x266686 : cherry;
    floorPiece(1.1,.34,rackDepth,trim,x,.17,rackZ);
    part(.12,1.35,rackDepth,dark,x,.7,rackZ);
    for (let tier=0; tier<3; tier++) {
      const y = .37+tier*.5;
      part(1.1,.075,rackDepth,trim,x,y,rackZ);
      part(1.11,.035,rackDepth+.01,cream,x,y-.02,rackZ);
      for (const side of [-1,1]) {
        for (let i=0;i<8;i++) {
          if ((i+3*tier+side)%11===0) continue;
          const color = drinks[(Math.floor(i/2)+tier+(side>0?1:0))%5];
          const cx=x+side*.3, z=rackZ+(i-3.5)*.48;
          if (soda) {
            bottle(cx,y+.04,z-.12,color);
            bottle(cx,y+.04,z+.12,color);
          } else {
            group.add(finish.package(box(.41,.38,.42,color,cx,y+.23,z),color));
          }
        }
      }
    }
  }

  // Endcaps use hand-pixelled pictograms readable from the entrance.
  const signs = [
    [-4.4,1.03,wood,gold,["    xxx ","   xoxxx","  xxxoxx"," xxoxxx "," xxxox  ","  xxx   "]],
    [-2.2,.4,teal,cherry,["    oo  ","   o    "," xxxxxx ","xxxxxxxx"," xxxxxx ","  xxxx  "]],
    [2.2,.94,cherry,gold,[" xxxxxx ","  xxxx  "," xxxxxx "," xxooox ","  xxxx  "," xxxxxx "]],
    [4.4,.94,0x266686,0x34cbb7,["   xx   ","   xx   ","  xxxx  ","  oooo  ","  xxxx  ","  xxxx  "]],
  ];
  for (const [x,y,border,color,rows] of signs) {
    part(.92,.66,.065,border,x,y,2.62);
    part(.82,.56,.035,cream,x,y,2.66);
    rows.forEach((row,j)=>[...row].forEach((mark,i)=>{
      if (mark!==" ") part(.08,.08,.025,mark==="x"?color:dark,x+(i-3.5)*.08,y+(2.5-j)*.08,2.69);
    }));
  }

  groceryServiceFixtures(group, finish, box);
  // Low entrance bins keep the view of the register clear.
  for (const x of bins) {
    floorPiece(1.1,.48,.9,wood,x,.24,3.3);
    for (const y of [.14,.38]) part(1.12,.065,.92,edge,x,y,3.3);
    part(.38,.17,.035,cream,x,.31,3.78);
    for (const dx of [-.33,0,.33]) {
      for (const dz of [-.18,.18]) fruit(x+dx,.48,3.3+dz,x<0 ? 0xff8028 : 0x8ac83f);
    }
  }
}

export function groceryServiceFixtures(group, finish, box) {
  const floorPiece = (...args) => group.add(box(...args));
  const part = finish.part.bind(finish);
  const cream = 0xffebb8;
  const fruit = groceryFruit(part, cream);
  // A compact fresh-juice machine on the entrance wall. Its shared fixture
  // dimensions are also used by the authoritative collision/interaction.
  const juice=GROCERY_JUICE_MACHINE,jx=juice.x,jz=juice.z;
  floorPiece(juice.w,juice.h,juice.d,0xeccda0,jx,juice.h/2,jz);
  part(juice.w*.92,.51,.06,0x286867,jx,1.13,jz-juice.d/2-.013);
  part(.50,.16,.065,0xe7a332,jx,1.31,jz-juice.d/2-.045);
  for(let j=0;j<3;j++){
    part(.14,.12,.07,[0xf3d45b,0xf18f4c,0x7eb67b][j],jx+(j-1)*.19,1.10,jz-juice.d/2-.053);
    part(.11,.26,.07,0xffd580,jx+(j-1)*.19,.87,jz-juice.d/2-.053);
  }
  part(.54,.36,.08,0x455e5a,jx,.48,jz-juice.d/2-.03);
  part(.56,.075,.22,0xb2c0a4,jx,.29,jz-juice.d/2-.12);
  part(.07,.11,.16,0xe4e7cc,jx,.68,jz-juice.d/2-.10);
  // Dedicated produce intake desk away from the main register.
  const intake=GROCERY_PRODUCE_STAND,ix=intake.x,iz=intake.z;
  floorPiece(intake.w,.74,intake.d,0x53775b,ix,.37,iz);
  part(intake.w,.095,intake.d,0xd8b17a,ix,.78,iz);
  part(.68,.27,.035,0x355d43,ix,.51,iz-intake.d/2-.023);
  part(.52,.06,.06,0xf3e5b1,ix,.51,iz-intake.d/2-.052);
  part(.44,.09,.33,0x9d7544,ix,.88,iz+.02);
  fruit(ix-.12,.92,iz,0xf4a533);fruit(ix+.12,.92,iz,0x85b65b);
}

function groceryFruit(part, cream) {
  // Coarse fruit clusters with stepped highlights and a little green leaf.
  return function fruit(x,y,z,color) {
    part(.23,.17,.23,color,x,y+.09,z);
    part(.17,.055,.17,color,x,y+.2,z);
    part(.065,.02,.055,cream,x-.04,y+.234,z+.04);
    part(.1,.045,.06,0x307539,x+.05,y+.25,z-.035);
  };
}
