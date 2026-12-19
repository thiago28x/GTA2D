import * as THREE from "three";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createConcreteTexture, createPixelMaterial } from "../textures.js";
import { createSignPanel } from "../world-sign.js";

/** A Florida walk-up sherbet stand whose rooftop snowman cannot cope with the heat. */
export function buildBrainFreezeBureau(recipe, textures) {
  const group = new THREE.Group();
  const { width:w, depth:d, wallHeight:h, lotWidth, lotDepth } = recipe.sherbetKiosk;
  const z = -(lotDepth-d)/2+.24;
  const front = z+d/2;
  group.userData.supportSize = [w,d,0,z];
  group.userData.fitFoundation = true;

  const solid = c => createPixelMaterial(c);
  const concrete = (c,n) => {
    const t=createConcreteTexture(c,recipe.seed+n); textures.push(t);
    return createPixelMaterial(t);
  };
  const shell=concrete("#ffc8b7",11), pavement=concrete("#ebc5ad",13);
  const violet=solid("#4c3266"), plum=solid("#774b93"), aqua=solid("#398b81");
  const mint=solid("#9be2be"), peach=solid("#f28b91"), ivory=solid("#fff7dc");
  const snow=solid("#f7ffff"), ice=solid("#b8e1eb"), pink=solid("#ed527a");
  const orange=solid("#ff8b45"), coal=solid("#2e263b");
  const glass=createPixelMaterial("#382432",{emissive:"#d47663",emissiveIntensity:.23});
  const box=(a,b,c,x,y,zz,m,n="")=>{
    const g=createWorldBox(a,b,c,m); g.position.set(x,y,zz);
    g.name=n; group.add(g); return g;
  };
  const mesh=(geo,mat,x,y,zz,n="")=>{
    const m=new THREE.Mesh(geo,mat); m.position.set(x,y,zz); m.name=n;
    m.castShadow=true; m.receiveShadow=true; group.add(m); return m;
  };
  const orb=(r,x,y,zz,sx,sy,sz,mat=snow,n="")=>{
    const m=mesh(new THREE.SphereGeometry(r,12,7),mat,x,y,zz,n);
    m.scale.set(sx,sy,sz); return m;
  };
  const sign=(s,a,b,x,y,zz,bg,ink)=>{
    const m=createSignPanel(s,a,b,{bgColor:bg,textColor:ink,depth:.084});
    m.position.set(x,y,zz); group.add(m); return m;
  };

  const pad=createGroundPad(lotWidth,.052,lotDepth,pavement);
  pad.name="Open walk-up forecourt"; group.add(pad);
  box(w,h,d,0,h/2+.052,z,shell,"Sherbet kiosk shell");
  box(w+.06,.23,d+.06,0,.16,z,aqua);
  box(w+.30,.15,d+.30,0,h+.08,z,plum);
  box(w+.38,.067,d+.38,0,h+.19,z,mint);
  for (const side of [-1,1]) {
    box(.16,2.92,.18,side*(w/2-.05),1.52,front+.025,mint);
    box(.08,.18,1.85,side*(w/2+.012),.90,z,peach);
  }

  // Open forecourt and recessed-look dispensing window, with no freestanding obstacles.
  const cx=-.31;
  box(3.37,1.33,.075,cx,1.64,front+.052,aqua,"Service window surround");
  box(3.10,1.09,.083,cx,1.64,front+.101,glass);
  box(.052,1.06,.067,cx,1.64,front+.151,ivory);
  box(3.34,.115,.44,cx,1.02,front+.213,ivory,"Walk-up counter");
  box(3.13,.42,.04,cx,.75,front+.084,plum);
  for(let k=0;k<9;k++){
    const x=cx+(k-4)*.359;
    const stripe=box(.36,.067,.76,x,2.46,front+.413,k%2?mint:ivory);
    stripe.rotation.x=.14;
    box(.36,.145,.064,x,2.39,front+.771,k%2?mint:ivory);
  }
  box(.79,1.91,.063,2.07,1.04,front+.049,violet,"Staff door");
  box(.084,.084,.061,1.79,1.03,front+.092,ivory);
  sign("SCOOPS",.82,.27,2.07,2.28,front+.083,"#fff0d1","#452b5b");
  for (const [x,c] of [[1.88,pink],[2.07,mint],[2.26,orange]])
    orb(.08,x,.78,front+.091,1,1,.26,c);

  // Sign has dedicated pixel glyphs and room above the text for the actual melting silhouette.
  const signY=3.39, signZ=front+.31;
  box(4.99,1.01,.20,0,signY,signZ-.066,mint,"Marquee border");
  sign("BRAIN FREEZE",4.84,.56,0,signY+.075,signZ+.065,"#49305d","#fff7dc");
  sign("BUREAU",4.84,.36,0,signY-.310,signZ+.065,"#49305d","#a6ffe2");
  const drip = new THREE.Shape();
  drip.moveTo(-2.34,.13);
  for(const [x,y] of [[-1.92,.20],[-1.54,.16],[-1.19,.29],[-.64,.37],[-.16,.29],[.37,.38],[.93,.27],[1.43,.25],[1.88,.19],[2.30,.22],[2.30,-.08],[2.07,-.15],[1.93,-.38],[1.81,-.40],[1.75,-.16],[1.45,-.08],[.91,-.07],[.68,-.18],[.50,-.16],[.34,-.04],[-.03,-.09],[-.45,-.04],[-1.19,-.12],[-1.43,-.29],[-1.63,-.29],[-1.72,-.12],[-1.94,-.13],[-2.34,-.09]]) drip.lineTo(x,y);
  drip.closePath();
  mesh(new THREE.ExtrudeGeometry(drip,{depth:.085,bevelEnabled:false}),snow,0,signY+.68,signZ+.13,"Snow dripping over marquee");

  const sz=signZ-.12;
  orb(1,-.37,3.91,sz,1.65,.22,.65,ice,"Melted puddle");
  orb(1,-.39,4.18,sz-.10,1.30,.50,.72,snow,"Slumped snowman belly");
  orb(.72,-.62,4.85,sz-.12,1.02,.87,.92,snow,"Sweating snowman head");
  const scarf=mesh(new THREE.TorusGeometry(.55,.112,5,11),pink,-.61,4.52,sz-.05,"Pink scarf");
  scarf.rotation.x=1.61; scarf.rotation.z=-.10;
  box(.22,.48,.09,.04,4.31,sz+.52,pink,"Dangling scarf tail").rotation.z=-.34;
  for(const [x,y,zz] of [[-.89,4.98,sz+.49],[-.41,5.015,sz+.53],[-.69,4.79,sz+.56],[-.62,4.75,sz+.62],[-.50,4.74,sz+.61],[-.38,4.79,sz+.56]])
    orb(.067,x,y,zz,1,1,1,coal);
  const nose=mesh(new THREE.ConeGeometry(.109,.39,6),orange,-.58,4.88,sz+.66,"Drooping carrot nose");
  nose.rotation.x=Math.PI/2+.26; nose.rotation.z=.13;
  const hat = mesh(new THREE.CylinderGeometry(.39,.44,.39,9),violet,-.80,5.49,sz-.12,"Crooked top hat");
  hat.rotation.z=.22;
  const brim=mesh(new THREE.CylinderGeometry(.57,.57,.075,9),plum,-.77,5.32,sz-.12);
  brim.rotation.z=.22;
  orb(.14,.08,4.94,sz+.41,.55,1.2,.48,ice,"Sweat drop");
  for (const [la,lb,lz] of [[-1.85,3.61,.15],[1.85,3.51,.14]])
    orb(.10,la,lb,signZ+lz,.59,1.37,.42,ice,"Falling snow droplet");
  return group;
}
