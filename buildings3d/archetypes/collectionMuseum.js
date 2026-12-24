import * as THREE from 'three';
import {COLLECTION_MUSEUM as M} from '../../shared/collection-museum.js';
import {createWorldBox,createGroundPad} from '../geometry.js';
import {createPixelMaterial} from '../textures.js';
import {createSignLettering} from '../world-sign.js';

// Coastal 1960s natural-history museum: limestone, bronze, sea glass, and
// circular porthole motifs. The actual double entrance is centred on +Z.
export function buildCollectionMuseum(){
  const g=new THREE.Group(),{width:w,depth:d,offsetZ:z,wallHeight:h}=M,f=z+d/2;
  g.userData.supportSize=[w,d,0,z];g.userData.fitFoundation=true;
  const matte=c=>createPixelMaterial(c),cream=matte('#e3d7b8'), ivory=matte('#f8ead1'), limestone=matte('#b9af99'),teal=matte('#376e73'),sea=matte('#78a7a0'),bronze=matte('#b58e58'),dark=matte('#34464b'),roof=matte('#a8b4a9'),green=matte('#6d9165');
  const glass=createPixelMaterial('#477783',{emissive:'#366f73',emissiveIntensity:.24}),lamp=createPixelMaterial('#fff0b9',{emissive:'#ffd58a',emissiveIntensity:.5});
  const bx=(W,H,D,x,y,Z,m)=>{const a=createWorldBox(W,H,D,m);a.position.set(x,y,Z);g.add(a);return a;};
  const disc=(r,t,x,y,Z,m)=>{const a=new THREE.Mesh(new THREE.CylinderGeometry(r,r,t,12),m);a.rotation.x=Math.PI/2;a.position.set(x,y,Z);g.add(a);return a;};
  const sign=(txt,W,H,x,y,Z)=>{const a=createSignLettering(txt,W,H,{color:'#f6ebd0',depth:.02});a.position.set(x,y,Z);g.add(a);};
  const pad=createGroundPad(M.lotW,.055,M.lotD,limestone);pad.position.y=.012;g.add(pad);
  bx(w,.14,d,0,.07,z,limestone);bx(w,h,d,0,h/2+.14,z,cream);
  bx(w+.15,.08,d+.16,0,.25,z,teal);bx(w+.30,.17,d+.28,0,h+.14,z,ivory);bx(w+.39,.09,d+.34,0,h+.27,z,sea);bx(w-.2,.15,d-.2,0,h+.36,z,roof);
  for(const side of [-1,1]){
    const X=side*4.1;
    bx(3.40,.55,.22,X,3.13,f+.07,teal);
    // Three circular marine-inspired windows with stepped bronze trim.
    for(let i=-1;i<=1;i++){
      const x=X+i*.98;
      disc(.43,.085,x,2.10,f+.045,bronze);disc(.352,.090,x,2.10,f+.10,glass);disc(.305,.018,x,2.1,f+.16,sea);
      bx(.50,.048,.05,x-.04,2.28,f+.18,ivory);bx(.035,.60,.06,x,2.1,f+.18,teal);
    }
    bx(3.4,.105,.18,X,1.40,f+.095,sea);
    bx(3.28,.63,.08,X,.85,f+.07,teal);
    for(let i=0;i<6;i++)bx(.46,.04,.028,X-1.34+i*.53,.86+(i%2)*.09,f+.125,sea,{ });
    bx(.35,3.18,.28,side*5.72,1.74,f+.02,ivory);
    for(const zz of [z-2.9,z-.3,z+2.4]){
      bx(.12,1.36,1.72,side*(w/2+.025),2.0,zz,teal);bx(.04,1.24,1.58,side*(w/2+.115),2.0,zz,glass);
      bx(.05,1.24,.06,side*(w/2+.15),2.0,zz,bronze);
    }
  }
  // Central stepped parapet, projecting breezeway and actual glazed doors.
  bx(4.68,.68,.62,0,3.67,f-.14,teal);bx(4.42,.12,.65,0,4.08,f-.14,ivory);
  bx(3.66,.34,.59,0,4.22,f-.14,sea);bx(3.75,.07,.63,0,4.43,f-.14,ivory);
  sign('ASTER COAST',4.17,.39,0,3.69,f+.21);
  bx(3.65,.39,.14,0,3.18,f+.095,teal);sign('MUSEUM',2.76,.31,0,3.18,f+.18);
  bx(2.55,2.62,.12,0,1.45,f+.065,bronze);bx(2.36,2.44,.11,0,1.40,f+.145,dark);
  for(const a of [-1,1]){
    bx(1.08,2.28,.045,a*.56,1.42,f+.215,glass);bx(.087,2.34,.083,a*.58,1.40,f+.26,teal);
    bx(.09,.26,.087,a*.18,1.16,f+.28,bronze);
    bx(.26,2.76,.27,a*1.83,1.52,f+.24,ivory);bx(.15,.33,.15,a*1.83,2.2,f+.42,lamp);
  }
  bx(4.19,.19,.96,0,2.96,f+.36,ivory);bx(4.27,.075,.14,0,2.88,f+.85,sea);
  bx(3.50,.09,1.00,0,.09,f+.42,limestone);
  // Low facade planters leave a generous central accessible approach.
  for(const s of [-1,1]){
    bx(3.03,.26,.60,s*4.12,.15,f+.35,teal);bx(2.96,.05,.53,s*4.12,.30,f+.35,dark);
    for(let i=0;i<5;i++){const bush=new THREE.Mesh(new THREE.DodecahedronGeometry(.22,0),green);bush.scale.set(1.1,.88,.87);bush.position.set(s*4.12+(i-2)*.52,.46,f+.35);g.add(bush);}
  }
  // Roof skylights and a tiny vent make the top-down silhouette intentional.
  for(const s of [-1,1]){bx(2.56,.12,1.73,s*3.4,h+.43,z+.1,limestone);bx(2.32,.22,1.48,s*3.4,h+.55,z+.1,glass);for(let i=0;i<3;i++)bx(.05,.13,1.5,s*3.4+(i-1)*.63,h+.66,z+.1,bronze);}
  bx(1.6,.41,1.27,0,h+.59,z-2.65,sea);for(let i=0;i<5;i++)bx(.13,.25,.07,-.58+i*.29,h+.59,z-3.32,dark);
  return g;
}
