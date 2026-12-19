import * as THREE from "three";
import { FUTURE_LUXURY_CONDOS as C } from "../../shared/future-luxury-condos.js";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createConcreteTexture, createPixelMaterial } from "../textures.js";
import { createSignLettering, createSignPanel } from "../world-sign.js";

export function buildFutureLuxuryCondos(recipe, textures) {
  const root = new THREE.Group();
  root.userData.supportSize = [C.lotW, C.lotD];
  root.userData.fitFoundation = true;
  const paint = c => createPixelMaterial(c);
  const clay = createConcreteTexture("#a49371", recipe.seed || 92035);
  textures.push(clay);
  const wood = ["#937453","#a98962","#765f47","#b69872","#93795e"].map(paint);
  const darkWood = paint("#594b3e"), grey = paint("#787a70"), zinc = paint("#adab9f");
  const toiletBlue = paint("#32858b"), toiletDark = paint("#265a65"), toiletPale=paint("#b3d5c6");
  const goatCream = paint("#e6d4ac"), goatShade = paint("#bda278"), goatBrown=paint("#7c5e45");
  const coal = paint("#2e2828"), amber=paint("#e99344"), stone=paint("#b9ab89");

  function box(p,w,h,d,x,y,z,m,name) {
    const b=createWorldBox(w,h,d,m);
    b.position.set(x,y,z);
    if(name) b.name=name;
    p.add(b);
    return b;
  }
  function beam(p,a,b,w,d,m) {
    const o=new THREE.Vector3(...a), delta=new THREE.Vector3(...b).sub(o);
    const mid=o.addScaledVector(delta,.5);
    const mesh=box(p,w,delta.length(),d,mid.x,mid.y,mid.z,m);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());
    return mesh;
  }
  function cone(p,r1,r2,h,x,y,z,m,points=7) {
    const mesh=new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,h,points),m);
    mesh.position.set(x,y,z);
    mesh.castShadow=true; mesh.receiveShadow=true;
    p.add(mesh);
    return mesh;
  }
  function facet(p,rx,ry,rz,x,y,z,m) {
    const mesh=new THREE.Mesh(new THREE.IcosahedronGeometry(1,0),m);
    mesh.scale.set(rx,ry,rz); mesh.position.set(x,y,z);
    mesh.castShadow=true; mesh.receiveShadow=true;
    p.add(mesh);
    return mesh;
  }

  const slab=createGroundPad(C.lotW,.068,C.lotD,createPixelMaterial(clay),3.3);
  slab.userData.keepPad=true;
  slab.position.y=-.025;
  root.add(slab);
  // Compacted dirt and thin tracks, not collision.
  const tracks=[paint("#827153"), paint("#9a8666")];
  for(const side of [-1,1]) for(let i=0;i<10;i++) {
    const strip=box(root,.18+.04*(i%3),.009,.63,4.53+side*.60-i*.125,.018,3.5-i*.75,tracks[i%2]);
    strip.rotation.y=.16;
  }
  for (const [i,[x,z]] of [[-5.4,-3.4],[-2.1,-3.8],[4.6,-3.3],[-5.6,.8],[2.8,1.5],[1.9,-3.5],[3.8,-1.5],[-4.6,-.66]].entries()) {
    const rubble=facet(root,.23+(i%3)*.08,.072,.19,x,.03,z,i%2?stone:grey);
    rubble.rotation.y=i*.78;
  }

  // Rented fence faces the street (+Z); shared collider leaves the right access clear.
  for(let i=0;i<24;i++) {
    const h=2.72+[.03,.10,-.04,.02][i%4];
    const x=C.fenceMinX+(i+.5)*(C.fenceMaxX-C.fenceMinX)/24;
    box(root,.407,h,.112,x,h/2,C.fenceZ,wood[(i*7+3)%wood.length],"Weathered fence plank");
    if(i%2===0) {
      box(root,.022,.22,.013,x-.073,.27+(i%5)*.285,C.fenceZ+.063,wood[(i+2)%5]);
      box(root,.022,.025,.015,x+.09,2.56,C.fenceZ+.067,zinc);
    }
  }
  for(const x of [-6.4,-3.98,-1.48,1.01,3.5]) {
    box(root,.15,2.83,.20,x,1.42,C.fenceZ-.091,darkWood);
    beam(root,[x,1.56,C.fenceZ-.21],[x,.07,C.fenceZ-.83],.105,.10,darkWood);
  }
  for (const y of [.39,1.84,2.57]) box(root,10,.10,.11,-1.45,y,C.fenceZ-.102,darkWood);

  // Original billboard illustration built as flat color geometry: pastel pool decks,
  // reflected glass, colored balconies, palms and backlit water. No stock imagery.
  const art = new THREE.Group();
  art.name="Original illustrated luxury development banner";
  art.position.set(-1.48,1.57,C.fenceZ+.087);
  root.add(art);
  const flat = (color) => new THREE.MeshBasicMaterial({color,toneMapped:false});
  const cream=flat("#fff1c9"), ink=flat("#1a3441"), sky=flat("#8accca"), sea=flat("#6babb1");
  const architectural=[flat("#ffdbb7"),flat("#d8decb"),flat("#ffc3a8")];
  const glass=[flat("#387985"),flat("#6ea7ae"),flat("#b2d7c7")];
  const gold=flat("#f1ba62"), greenery=flat("#408d70"), greeneryDark=flat("#2e6155");
  const plate=(w,h,x,y,z,m) => box(art,w,h,.006,x,y,z,m);
  plate(8.65,2.30,0,0,0,cream);
  plate(8.48,2.11,0,0,.008,sky);
  plate(8.48,.44,0,-.82,.014,sea);
  const sun = cone(art,.29,.29,.004,2.98,.43,.018,gold,10);
  sun.rotation.x=Math.PI/2;
  for(const [i,[x,w,h]] of [[-1.62,1.60,1.16],[-.22,1.55,1.48],[1.10,1.50,1.01]].entries()) {
    const y=-.86+h/2;
    plate(w,h,x,y,.025,architectural[i]);
    plate(w*.91,.10,x,y+h/2+.035,.033,cream);
    for(let j=0;j<4;j++) {
      const yj=y+h/2-.17-j*.195;
      plate(w*.76,.108,x,yj,.036,glass[(i+j)%3]);
      plate(w*.91,.036,x,yj-.077,.039,cream);
      for(let k=-1;k<=1;k++) plate(.021,.11,x+k*.29,yj,.040,sea);
    }
  }
  // Broad illustration palms read at far distance.
  for(const [x,y] of [[-2.98,-.55],[2.26,-.64],[3.65,-.70]]) {
    const palm=plate(.069,.54,x,y+.20,.051,ink); palm.rotation.z=-.16;
    for(let i=-2;i<3;i++) {
      const f=plate(.31,.049,x+.11*i,y+.49-.037*Math.abs(i),.054,i%2?greenery:greeneryDark);
      f.rotation.z=-.35*i;
    }
  }
  for(const [i,x] of [-3.2,-2.18,1.95,3.64].entries()) plate(.70-i*.05,.019,x,-.906+i*.048,.042,cream);
  plate(8.48,.46,0,.813,.061,ink);
  const main=createSignLettering("FUTURE LUXURY CONDOS",8.21,.402,{color:"#fff3ce",depth:.076});
  main.position.y=.813; art.add(main);
  plate(3.04,.236,2.57,-.868,.063,ink);
  const sub=createSignLettering("RESERVE YOUR VIEW",2.87,.184,{color:"#fff3ce",depth:.078});
  sub.position.set(2.57,-.868,0); art.add(sub);
  for(const x of [-4.23,4.23]) for(const y of [-1.07,1.08]) plate(.085,.085,x,y,.10,zinc);
  const open=createSignPanel("SITE ACCESS",1.18,.27,{bgColor:"#4f5145",textColor:"#fff1ce",depth:.05});
  open.position.set(2.79,.263,C.fenceZ+.097);
  root.add(open);

  // The "actual" amenities: a single sun-faded chemical toilet and a grouchy goat.
  const tx=C.toiletX, tz=C.toiletZ;
  box(root,1.25,.145,1.28,tx,.082,tz,toiletDark,"Portable toilet skid");
  box(root,1.12,1.91,1.14,tx,1.04,tz,toiletBlue,"Portable toilet");
  box(root,1.24,.17,1.27,tx,2.06,tz,toiletPale,"Molded toilet roof");
  box(root,.94,.09,.99,tx,2.173,tz,toiletPale);
  // Door is aimed at the reveal camera on the lot side (−Z).
  box(root,.81,1.68,.046,tx,.99,tz-.586,toiletDark);
  box(root,.703,1.589,.042,tx,.99,tz-.623,toiletBlue);
  for(const x of [-.37,.37]) for(const y of [.44,1.48]) box(root,.056,.088,.054,tx+x,y,tz-.663,zinc);
  box(root,.11,.052,.045,tx+.234,1.04,tz-.679,zinc);
  for(let i=0;i<7;i++) {
    box(root,.028,.22,.031,tx-.17+i*.054,1.65,tz-.659,toiletDark);
    box(root,.042,1.45,.24,tx+.573,.98,tz-.44+i*.147,i%3===0?toiletDark:toiletBlue);
  }
  const wc=createSignPanel("WC",.32,.22,{bgColor:"#d0dac2",textColor:"#243d49",depth:.038});
  wc.position.set(tx,1.34,tz-.66); wc.rotation.y=Math.PI; root.add(wc);

  const goat = new THREE.Group();
  goat.name="Static grumpy lot goat";
  goat.position.set(C.goatX,.017,C.goatZ);
  root.add(goat);
  facet(goat,.54,.30,.30,-.08,.61,0,goatCream);
  facet(goat,.31,.27,.27,-.39,.57,0,goatShade);
  facet(goat,.25,.27,.23,.34,.66,0,goatCream);
  const neck=facet(goat,.21,.31,.18,.44,.81,0,goatCream);
  neck.rotation.z=-.36;
  facet(goat,.24,.205,.162,.60,1.044,0,goatCream);
  facet(goat,.218,.122,.143,.757,.948,0,goatShade);
  const chin=cone(goat,.064,.016,.142,.713,.819,0,goatBrown,5);
  chin.rotation.z=-.12;
  const tail=facet(goat,.21,.085,.085,-.63,.82,0,goatCream);
  tail.rotation.z=-.59;
  for(const s of [-1,1]) {
    const ear=facet(goat,.072,.073,.196,.488,1.108,s*.178,goatBrown);
    ear.rotation.x=s*.29;
    // Horns bend backwards away from a flattened, unimpressed brow.
    beam(goat,[.535,1.161,s*.093],[.455,1.314,s*.111],.074,.064,goatBrown);
    beam(goat,[.455,1.314,s*.111],[.385,1.388,s*.123],.046,.043,goatShade);
    box(goat,.068,.033,.022,.652,1.066,s*.149,coal);
    const brow=box(goat,.12,.026,.027,.644,1.093,s*.153,goatBrown);
    brow.rotation.z=.28;
    box(goat,.035,.027,.022,.86,.96,s*.082,coal);
    for(const x of [-.38,.25]) {
      const lean=x<0?-.095:.065;
      beam(goat,[x,.51,s*.179],[x+lean,.275,s*.183],.10,.09,goatShade);
      beam(goat,[x+lean,.275,s*.183],[x+lean+.048,.079,s*.194],.071,.075,goatCream);
      box(goat,.142,.078,.11,x+lean+.067,.046,s*.196,coal);
    }
  }
  // One crushed citrus-colored caution marker lying away from the driveway.
  const fallen=cone(root,.06,.14,.34,-4.64,.15,-3.11,amber,6);
  fallen.rotation.z=1.24;
  return root;
}
