import * as THREE from "three";
import { GATOR_ENCOUNTER } from "../../shared/gator-encounter.js";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createSignPanel } from "../world-sign.js";

const material = color => new THREE.MeshLambertMaterial({color,flatShading:true});
const glow = color => new THREE.MeshBasicMaterial({color,toneMapped:false});
const bank = [
  [-9.07,-4.86],[-7.54,-7.38],[-4.1,-8.04],[.4,-8.17],[4.85,-7.82],[8.7,-6.47],
  [9.25,-3.92],[8.05,-1.47],[6.52,.19],[2.0,.30],[-2.55,.24],[-6.55,.0],[-8.63,-1.37],
];

export function buildGatorEncounter() {
  const group = new THREE.Group();
  const {width,depth}=GATOR_ENCOUNTER;
  group.userData.supportSize=[width,depth,0,0];
  group.userData.fitFoundation=true;
  const concrete=material("#bcbaa5"), slate=material("#8b9085"), sand=material("#bbae82"),
    grass=material("#658269"), shore=material("#8f9466"), teal=material("#365f58"),
    dark=material("#193d3b"), ivory=material("#fff1bb"), coral=material("#e69869"),
    water=material("#275455"), shallows=material("#36685e"), spray=material("#60938c");
  const add=(geo,mat,x,y,z,name)=>{
    const node=new THREE.Mesh(geo,mat);node.position.set(x,y,z);
    node.castShadow=node.receiveShadow=true;if(name)node.name=name;group.add(node);return node;
  };
  const box=(w,h,d,x,y,z,mat,name)=>{
    const node=createWorldBox(w,h,d,mat);node.position.set(x,y,z);
    if(name)node.name=name;group.add(node);return node;
  };
  const cylinder=(r,h,n,x,y,z,mat,rt=r)=>add(new THREE.CylinderGeometry(rt,r,h,n),mat,x,y,z);
  const lump=(x,y,z,sx,sy,sz,mat,name)=>{
    const node=add(new THREE.IcosahedronGeometry(1,0),mat,x,y,z,name);
    node.scale.set(sx,sy,sz);return node;
  };
  const sign=(label,w,h,x,y,z,bg,fg)=>{
    const node=createSignPanel(label,w,h,{bgColor:bg,textColor:fg});node.position.set(x,y,z);group.add(node);return node;
  };
  function flat(points,y,mat,name){
    const outline=new THREE.Shape();
    points.forEach(([x,z],i)=>i?outline.lineTo(x,-z):outline.moveTo(x,-z));
    outline.closePath();
    const node=add(new THREE.ShapeGeometry(outline),mat,0,y,0,name);
    node.rotation.x=-Math.PI/2;node.castShadow=false;return node;
  }
  const scaleBank=(px,pz)=>bank.map(([x,z])=>[x*px,-3.92+(z+3.92)*pz]);
  const base=createGroundPad(width,.085,depth,sand,1.6);
  base.position.y=-.026;base.userData.keepPad=true;base.name="Roadside attraction lot";group.add(base);
  box(25.74,.023,14.2,0,.030,-3.61,grass);
  flat(bank,.051,shore,"Irregular pond bank");
  flat(scaleBank(.959,.949),.064,shallows,"Pond shallows");
  flat(scaleBank(.884,.852),.075,water,"Suspiciously empty pond");
  for(const [x,z,w] of [[-5.34,-3.3,.75],[4.82,-2.66,1.37],[-2.45,-5.32,1.05],[2.63,-6.30,.86],[3.14,-1.50,.61],[-5.85,-5.72,.78]]){
    const trace=box(w,.011,.046,x,.085,z,spray);trace.rotation.y=.11*Math.sin(x);
  }

  // One raised, concrete public viewing deck; the forecourt meets the deck flush.
  box(18.48,.15,4.36,0,.074,3.08,concrete,"Concrete observation deck");
  box(4.94,.012,5.84,0,.051,7.96,concrete,"Open public approach");
  box(4.94,.12,1.06,0,.085,5.58,concrete).rotation.x=-.088;
  for(const x of [-7,-3.52,3.52,7])box(.022,.008,4.19,x,.153,3.1,slate);
  box(18.32,.008,.028,0,.153,3.04,slate);
  const post=(x,z)=>box(.16,1.18,.16,x,.74,z,teal,"Guardrail post");
  for(const x of [-8.55,-6.12,-3.67,-1.23,1.23,3.67,6.12,8.55])post(x,1.03);
  for(const y of [.52,.79,1.23])box(17.26,.085,.11,0,y,1.03,y>1?dark:teal);
  for(const s of [-1,1]){
    post(s*8.57,2.24);
    for(const y of [.52,.79,1.23])box(.11,.085,1.26,s*8.57,y,1.65,y>1?dark:teal);
  }
  // Coin-operated scopes point toward nothing in particular.
  for(const x of [-4.58,4.58]){
    cylinder(.25,.08,10,x,.19,2.11,dark);
    cylinder(.081,1.15,8,x,.73,2.11,teal);
    box(.42,.19,.39,x,1.35,2.04,slate,"Coin-operated viewing scope");
    for(const side of [-1,1]){
      cylinder(.103,.13,8,x+side*.115,1.40,1.86,dark).rotation.x=Math.PI/2;
      cylinder(.098,.09,8,x+side*.115,1.40,2.26,dark).rotation.x=Math.PI/2;
    }
    box(.048,.055,.008,x+.03,1.26,2.244,dark);
  }
  sign("LOOK FOR RIPPLES",2.65,.38,0,.81,1.108,"#c1c3a0","#284847");

  // Tourist trap marquee with individually legible qualifiers.
  for(const x of [6.57,11.06]){
    box(.28,3.02,.27,x,1.52,7.68,teal);
    box(.4,.21,.43,x,.12,7.68,concrete);
  }
  box(7.19,1.82,.22,8.78,2.7,7.68,dark,"Gator Encounter marquee");
  box(7.25,.14,.27,8.78,3.65,7.68,coral);
  sign("GATOR ENCOUNTER",6.84,.80,8.78,2.94,7.807,"#163d3b","#fff0b0");
  sign("(PROBABLY)",4.33,.57,8.78,2.21,7.807,"#d6a86e","#173c3a");
  box(6.97,.059,.07,8.78,1.85,7.831,glow("#a3e8bd"));
  box(.185,1.32,.185,-3.30,.67,7.55,teal);
  sign("GATOR SIGHTINGS",2.73,.41,-3.30,1.21,7.66,"#163d3b","#fff5ce");
  sign("TODAY: 0",1.95,.49,-3.30,.77,7.667,"#e0b98a","#272c2b");

  const upper=material("#4b694c"), olive=material("#788057"), under=material("#b9a77d"),
    deep=material("#314c38"), scute=material("#47583b"), seam=material("#282f2a"),
    eye=material("#eab848");
  // A lifelike molded display, intentionally out of the water, with its seam
  // and exhibit plaque at sidewalk height. Three continuous custom lofts keep
  // the silhouette free of the seams of loosely intersecting body primitives.
  box(7.0,.27,2.30,-6.92,.151,6.18,slate,"Fiberglass display base");
  box(6.82,.065,2.12,-6.92,.309,6.18,concrete);
  function loft(rings,mat,name){
    const pos=[];
    const point=([x,y,z,h,d],i)=>[x,y+h*Math.sin(i*Math.PI/4),z+d*Math.cos(i*Math.PI/4)];
    for(let j=1;j<rings.length;j++)for(let i=0;i<8;i++){
      const a=point(rings[j-1],i),b=point(rings[j-1],i+1),c=point(rings[j],i),d=point(rings[j],i+1);
      pos.push(...a,...b,...c,...b,...d,...c);
    }
    const geo=new THREE.BufferGeometry();geo.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));
    geo.computeVertexNormals();mat.side=THREE.DoubleSide;
    return add(geo,mat,0,0,0,name);
  }
  loft([[-10.16,.40,5.76,0,0],[-9.83,.44,5.49,.09,.11],[-9.25,.52,5.43,.14,.17],
    [-8.66,.62,5.70,.23,.26],[-8.13,.68,6.05,.32,.37],[-7.48,.73,6.20,.42,.53],
    [-6.68,.74,6.21,.44,.59],[-5.99,.69,6.23,.36,.48],[-5.40,.65,6.23,.28,.36],
    [-5.03,.65,6.23,.22,.30],[-4.83,.65,6.23,0,0]],upper,"Fiberglass torso and tapered tail");
  loft([[-5.53,.67,6.23,0,0],[-5.18,.75,6.23,.29,.40],[-4.88,.80,6.24,.27,.46],
    [-4.51,.73,6.24,.21,.43],[-3.95,.67,6.24,.17,.36],[-3.55,.65,6.23,.10,.22],
    [-3.47,.64,6.23,0,0]],olive,"Broad low muzzle");
  loft([[-5.43,.58,6.23,0,0],[-4.99,.52,6.24,.135,.40],[-4.55,.51,6.24,.099,.39],
    [-3.85,.51,6.23,.077,.30],[-3.49,.53,6.23,.059,.20],[-3.44,.53,6.23,0,0]],under,"Pale molded lower jaw");
  for(const side of [-1,1]){
    for(const x of [-7.62,-5.74]){
      lump(x,.52,6.22+side*.43,.42,.19,.4,upper).rotation.y=-side*.43;
      lump(x+.30,.425,6.22+side*.68,.30,.11,.24,deep).rotation.y=side*.44;
      for(let j=0;j<3;j++)lump(x+.47,.39,6.22+side*(.54+.105*j),.135,.04,.04,olive);
    }
    lump(-4.94,1.001,6.24+side*.294,.235,.17,.195,upper);
    lump(-4.80,1.015,6.24+side*.424,.071,.066,.048,eye);
    box(.025,.069,.019,-4.80,1.019,6.24+side*.463,seam);
    lump(-3.71,.758,6.24+side*.126,.089,.034,.061,seam);
    const lip=box(1.07,.037,.027,-4.16,.601,6.24+side*.33,seam);
    lip.rotation.y=side*.18;
    for(let j=0;j<5;j++){
      const tooth=cylinder(.037,.082,4,-4.52+j*.161,.585,6.24+side*(.397-j*.025),ivory,.012);
      tooth.rotation.x=Math.PI;
    }
  }
  for(const [x,y,z,w] of [[-8.98,.708,5.52,.14],[-8.61,.845,5.71,.16],[-8.23,.988,5.99,.24],
     [-7.82,1.07,6.12,.28],[-7.41,1.16,6.19,.34],[-6.98,1.187,6.21,.38],[-6.54,1.18,6.22,.36],[-6.12,1.1,6.22,.31]]){
    for(const side of [-1,1])lump(x,y,z+side*w*.44,.18,.128,w*.46,scute,"Molded dorsal scute");
  }
  sign("100% AUTHENTIC*",3.49,.37,-7.24,.53,7.377,"#264841","#fff0b6");
  sign("*FIBERGLASS",2.39,.23,-7.24,.26,7.384,"#b7b38e","#294740");
  for(const [x,z] of [[-9.85,-2.34],[10.39,-4.56],[-9.64,-5.78],[8.19,-7.91]]){
    lump(x,.17,z,.54,.31,.48,slate);
    lump(x+.39,.10,z-.18,.31,.18,.29,shore);
  }
  for(const [x,z] of [[-7.8,-6.82],[-8.76,-3.3],[-6.1,-7.68],[7.58,-6.85],[8.85,-4.07],[7.52,-1.45]]){
    for(let j=0;j<4;j++){
      const reed=box(.051,.62-j*.082,.047,x-.145+j*.083,.33-j*.043,z+Math.sin(j)*.1,j%2?shore:teal);
      reed.rotation.z=(j-1.5)*.18;
      if(j%2)cylinder(.041,.14,5,x-.145+j*.083,.61-j*.071,z+Math.sin(j)*.1,coral);
    }
  }
  return group;
}
