// Holiday '26 sample room. Geometry and suit fittings only: no entitlements,
// prices or changes to the outfits used by live companions.
import * as THREE from "three";
import { buildNpc } from "./builders.js";
import { NPC_BODY_TYPES } from "./archetypes.js";
import { normalizeNpcConfig } from "./presets.js";

const styles = Object.freeze({
  "xmas-velvet-kiss": { name:"Velvet Kiss", muse:"diva_noite", hair:"bun", fabric:"#75182f", shoes:"#4a1325" },
  "xmas-champagne-christmas": { name:"Champagne Christmas", muse:"roxie", hair:"bob", fabric:"#d6a468", shoes:"#a46e45" },
  "xmas-mistletoe-muse": { name:"Mistletoe Muse", muse:"modelo_fashion", hair:"highPonytail", fabric:"#07634d", shoes:"#225546" },
});
const tau = Math.PI * 2;
const mix=(a,b,t)=>a+(b-a)*t;
const rounded = v => Math.sign(v)*Math.abs(v)**.64;

// All fixed panels in a finish share one draw. No individual sequins, berries
// or pleats spawn Mesh objects. Positions below are in the glam rig's hip frame.
class Tailor {
  constructor(group, palette) { this.group=group;this.palette=palette;this.bins=new Map(); }
  tri(key,a,b,c){
    if(!this.bins.has(key))this.bins.set(key,[]);
    this.bins.get(key).push(...a,...b,...c);
  }
  quad(key,a,b,c,d){this.tri(key,a,b,d);this.tri(key,b,c,d);}
  surface(key, a,b,n=24){
    for(let i=0;i<n;i++){
      const t=i*tau/n,u=(i+1)*tau/n;
      this.quad(typeof key==="function"?key(i,n):key,a(t),a(u),b(u),b(t));
    }
  }
  // Sweep a seam, binding or chain along authored 3D points.
  cord(key,points,r=.006,n=5){
    const v=points.map(p=>new THREE.Vector3(...p));
    const rings=v.map((p,i)=>{
      const d=v[Math.min(i+1,v.length-1)].clone().sub(v[Math.max(i-1,0)]).normalize();
      const u=new THREE.Vector3().crossVectors(d,Math.abs(d.z)>.9?new THREE.Vector3(1,0,0):new THREE.Vector3(0,0,1)).normalize();
      const w=new THREE.Vector3().crossVectors(d,u).normalize();
      return Array.from({length:n},(_,j)=>p.clone().addScaledVector(u,r*Math.cos(tau*j/n)).addScaledVector(w,r*Math.sin(tau*j/n)).toArray());
    });
    for(let i=1;i<rings.length;i++)for(let j=0;j<n;j++){
      const k=(j+1)%n;this.quad(key,rings[i-1][j],rings[i-1][k],rings[i][k],rings[i][j]);}
  }
  jewel(key,x,y,z,w,h,d){
    const a=[x-w,y,z],b=[x,y+h,z],c=[x+w,y,z],e=[x,y-h,z],f=[x,y,z+d],r=[x,y,z-d];
    for(const [p,q] of [[a,b],[b,c],[c,e],[e,a]]){this.tri(key,q,p,f);this.tri(key,p,q,r);}
  }
  make(){
    for(const [name,positions] of this.bins){
      const g=new THREE.BufferGeometry();
      g.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));g.computeVertexNormals();
      const m=new THREE.Mesh(g,this.palette[name]);m.name="Atelier • "+name;
      m.userData.part="holidayDress";m.castShadow=m.receiveShadow=true;this.group.add(m);
    }
  }
}
const ring=(w,d,y,{x=0,z=0,pleat=0,fold=8,phase=0}={})=>t=>{
  const f=1+pleat*Math.cos(t*fold+phase);
  return [x+w*rounded(Math.sin(t))*f,typeof y==="function"?y(t):y,z+d*rounded(Math.cos(t))*f];
};
const path=(fn,a,b,n=16)=>Array.from({length:n+1},(_,i)=>fn(mix(a,b,i/n)));
const shift=(p,x,y,z)=>[p[0]+x,p[1]+y,p[2]+z];
const std=(color,roughness=.78,metalness=0)=>new THREE.MeshStandardMaterial({
  color,roughness,metalness,flatShading:true,side:THREE.DoubleSide,
});
function panel(t,material,points,center) {
  for(let i=0;i<points.length;i++)t.tri(material,points[i],points[(i+1)%points.length],center);
}
function leaf(t,key,x,y,z,w,h,slant){
  const tip=[x+slant,y+h,z+.003],base=[x,y,z],l=[x+slant*.46-w,y+h*.48,z],r=[x+slant*.46+w,y+h*.48,z];
  panel(t,key,[base,l,tip,r],[x+slant*.46,y+h*.48,z+.012]);
}
function star(t,key,x,y,z,size,surface=0){
  const p=Array.from({length:8},(_,i)=>{
    const a=i*Math.PI/4,s=(i%2?.27:1)*size,dx=Math.sin(a)*s*.68;
    return [x+dx,y+Math.cos(a)*s,z+surface*dx];});
  panel(t,key,p,[x,y,z+.003]);
}

// The neckline is the shared topological edge between actual cloth and skin.
// Replacing the flat default torso lets a raised shoulder, scallop or halter
// collar read as a real cut from all four directions.
function bodice(t,kind){
  const topY = kind===0 ? a=>.473+.13*Math.max(0,Math.sin(a))**2-.034*Math.max(0,-Math.cos(a)) :
    kind===1 ? a=>.455+.042*Math.abs(Math.sin(a*2))-.022*Math.max(0,-Math.cos(a)) :
    a=>.47+.117*Math.abs(Math.cos(a))**3;
  const width=a=>kind===2?mix(.204,.087,Math.abs(Math.cos(a))**3):.205;
  const upper=a=>[width(a)*rounded(Math.sin(a)),topY(a),.139*rounded(Math.cos(a))+.003];
  const chest=ring(.21,.145,.39,{z:.003}),waist=ring(.158,.112,.184);
  t.surface("silk",ring(.186,.124,.075),waist);
  t.surface("silk",waist,chest);
  t.surface("silk",chest,upper);
  const shoulder=ring(.206,.127,.61);
  t.surface("skin",upper,shoulder);
  t.surface("skin",shoulder,ring(.069,.060,.625));
  // A slight topstitched rolled edge catches the light even at game scale.
  t.cord(kind===1?"pale":"edge",path(upper,0,tau,36),kind===0?.007:.005);
  return {upper,waist};
}
function velvet(t){
  const {upper}=bodice(t,0);
  const waist=ring(.165,.118,.18),hip=ring(.229,.15,-.035),knee=ring(.234,.155,-.26);
  const hem=ring(.299,.224,a=>-.486-.07*Math.max(0,-Math.cos(a))+.073*Math.max(0,Math.sin(a)*Math.cos(a)*2),{z:-.018,pleat:.048,fold:6});
  t.surface("silk",hip,waist);t.surface("silk",knee,hip);
  t.surface(i=>i%4===2?"nap":"silk",hem,knee);
  t.surface("edge",a=>shift(hem(a),0,-.012,0),hem);
  // Bias-cut waterfall train: one folded outer panel cascading off the hip.
  const tail=[
    [.13,.14,-.073],[.242,.073,-.04],[.272,-.13,-.089],[.322,-.414,-.16],
    [.291,-.53,-.246],[.174,-.56,-.286],[.047,-.55,-.28],[-.11,-.53,-.235],[-.11,-.20,-.14],
  ];
  panel(t,"nap",tail,[.174,-.219,-.177]);
  t.cord("edge",tail.slice(2,8),.006);
  for(let i=0;i<3;i++) {
    const a=.063*i;
    t.cord(i===1?"nap":"edge",[
      [-.146,.284+a,.122],[-.075,.262+a,.137],[.024,.245+a,.14],[.117,.225+a*.62,.133],[.161,.211,.104],
    ],.0065);
  }
  // Faceted garnet camellia clasp with champagne centre on raised shoulder.
  const cx=.171,cy=.553,cz=.106;
  for(let i=0;i<6;i++){const a=tau*i/6;t.jewel("petal",cx+.026*Math.sin(a),cy+.026*Math.cos(a),cz+.006,.024,.023,.013);}
  t.jewel("gold",cx,cy,cz+.021,.015,.015,.009);
  // The shoulder actually wraps around the back rather than ending in a decal.
  t.cord("pale",path(a=>shift(upper(a),.001,.004,.001),.8,1.98,8),.0037);
  t.cord("edge",[[.156,.42,-.094],[.06,.355,-.141],[-.061,.29,-.133],[-.146,.237,-.11]],.009);
}
function champagne(t){
  bodice(t,1);
  // A fitted Art Deco sheath under two staggered, scalloped fan-flounces.
  const waist=ring(.161,.116,.203),hip=ring(.228,.153,-.012),under=ring(.249,.164,-.222);
  t.surface("silk",hip,waist);t.surface("silk",under,hip);
  for(const [y,w,d,shiftAngle] of [[-.20,.276,.194,0],[-.085,.252,.176,Math.PI/6]]){
    const top=ring(w*.81,d*.79,y+.122);
    const scallop=ring(w,d,a=>y-.027*(.5+.5*Math.cos(6*a+shiftAngle)),{pleat:.035,fold:6,phase:shiftAngle});
    t.surface(i=>i%4===1?"nap":"silk",scallop,top,36);
    t.surface("pale",a=>shift(scallop(a),0,-.011,0),scallop,36);
  }
  // Starburst beadwork on the fitted front: fan ribs and a few larger baguette stones.
  const fan=[[-.174,.435,.119],[-.101,.46,.146],[0,.443,.151],[.101,.46,.146],[.174,.435,.119]];
  for(let i=0;i<fan.length;i++)t.cord(i%2?"pale":"gold",[[0,.215,.124],[fan[i][0]*.55,.34,.146],fan[i]],.0052);
  t.jewel("gold",0,.207,.128,.035,.027,.008);
  for(let band=0;band<2;band++)for(let i=0;i<16;i++){
    const a=(i+.5*band)*tau/16, pos=ring(band?.234:.253,band?.163:.181,band?-.044:-.168)(a);
    const cos=Math.cos(a),sin=Math.sin(a),left=[Math.cos(a)*.011,0,-Math.sin(a)*.011];
    const c=shift(pos,.009*sin,0,.009*cos),rise=.02;
    const pts=[shift(c,0,rise,0),shift(c,...left),shift(c,0,-rise,0),shift(c,-left[0],0,-left[2])];
    panel(t,i%3===1?"pale":"gold",pts,shift(c,.005*sin,0,.005*cos));
  }
  star(t,"pale",-.106,.397,.149,.024);star(t,"pale",.137,.351,.143,.018);
  // Two soft champagne straps return to a rhinestone clasp between the shoulders.
  for(const s of [-1,1]){
    const ribbon=[ [s*.142,.48,.137],[s*.158,.554,.128],[s*.158,.615,.093],[s*.16,.615,-.069],[s*.15,.535,-.117],[s*.129,.434,-.132] ];
    for(let i=1;i<ribbon.length;i++)t.quad("pale",shift(ribbon[i-1],-.017,0,0),shift(ribbon[i-1],.017,0,0),shift(ribbon[i],.017,0,0),shift(ribbon[i],-.017,0,0));
  }
  t.cord("gold",[[-.12,.426,-.135],[0,.35,-.149],[.12,.426,-.135]],.006);
  t.jewel("pale",0,.349,-.15,.017,.03,.009);
}
function mistletoe(t){
  bodice(t,2);
  const waist=ring(.164,.12,.182),hip=ring(.226,.149,.018);
  const hem=ring(.274,.182,a=>-.34+.042*Math.sin(a)-.015*Math.cos(5*a),{pleat:.027,fold:5});
  t.surface("silk",hip,waist);t.surface(i=>i%5===0?"nap":"silk",hem,hip);
  t.surface("edge",a=>shift(hem(a),0,-.009,0),hem);
  // An overlapping asymmetric wrap fastens into an oversized folded sash on the hip.
  const top=ring(.23,.155,.03);
  const fall=a=>{const q=a/tau;return -.08-.32*Math.sin(q*Math.PI)**.9;};
  const apron=a=>ring(.279,.19,fall(a),{z:.003})(a-.98);
  const topAt=a=>top(a-.98);
  t.surface("nap",apron,topAt);
  t.cord("gold",path(apron,0,tau,32),.0045);
  // Follow the actual eased cross-section; a flat fan cut through the belly
  // at the centre and made a ragged black triangle at the normal 2px scale.
  const beltEdge=offset=>a=>{
    const y=.143+.033*Math.sin(a)+offset,k=(y-.018)/.164;
    return ring(mix(.226,.164,k)+.009,mix(.149,.120,k)+.010,y)(a);
  };
  t.surface("sash",beltEdge(-.026),beltEdge(.026),32);
  panel(t,"edge",[[.18,.17,.083],[.251,.166,.096],[.261,-.01,.117],[.286,-.174,.128],[.247,-.148,.151],[.219,-.175,.14],[.21,-.005,.119]],[.233,.046,.143]);
  const cx=.15,cy=.171,cz=.124;
  leaf(t,"gold",cx,cy,cz,.016,.064,-.063);leaf(t,"gold",cx,cy,cz+.002,.016,.05,.048);
  for(const [x,y] of [[-.014,0],[.014,.002],[0,-.016]])t.jewel("pale",cx+x,cy+y,cz+.015,.013,.013,.009);
  // Two lengths of fine gold neck chain, with a cut malachite drop.
  t.cord("gold",[[-.107,.593,.091],[-.079,.561,.132],[0,.519,.146],[.079,.561,.132],[.107,.593,.091]],.006);
  t.cord("gold",[[-.091,.59,.101],[-.061,.57,.135],[0,.555,.143],[.061,.57,.135],[.091,.59,.101]],.0039);
  t.jewel("gold",0,.503,.147,.019,.029,.008);t.jewel("jewel",0,.503,.156,.012,.02,.004);
  // Draped back with contrasting lining visible in the fold.
  const back=[[-.15,.47,-.127],[0,.383,-.176],[.15,.47,-.127],[.123,.384,-.146],[0,.299,-.174],[-.125,.387,-.15]];
  panel(t,"edge",back,[0,.372,-.179]);t.cord("nap",back.slice(0,3),.008);
}

const colors=[
  {silk:["#761930",.95,.02],nap:["#a6314b",.95,.02],edge:["#9c3c4f",.72,.07],petal:["#bd3a53",.7,.05]},
  {silk:["#ce9c66",.47,.29],nap:["#aa754c",.56,.24],edge:["#97674c",.6,.18]},
  {silk:["#126b56",.45,.15],nap:["#208069",.51,.12],edge:["#12604d",.56,.09],sash:["#459678",.55,.14],jewel:["#36ad86",.28,.25]},
];
const makePalette=(i,skin,overrides)=>Object.fromEntries(Object.entries({
  ...colors[i],skin:[skin,.87,0],gold:[i===1?"#bf8b46":"#d5ad68",.4,.4],pale:[i===1?"#fff0bc":"#f3dbc1",.47,.22],
  ...overrides,
}).map(([k,args])=>[k,std(...args)]));
const designers=[velvet,champagne,mistletoe], ids=Object.keys(styles);

// Reuse a specific companion by passing {wearer: presetId | npcConfig}.
// A fresh normal NPC rig keeps the original face, skin and hair; this factory
// changes only wardrobe. The underlying unmodified preset stays in the catalog.
export function buildHolidayDress(id, {wearer=null,scale,articulated=true,paletteOverrides,shoes}={}) {
  if(!Object.hasOwn(styles,id))return null;
  const spec=styles[id],i=ids.indexOf(id);
  const original=normalizeNpcConfig(wearer??spec.muse);
  if(original.body!=="woman"&&original.body!=="glam")throw new RangeError("Holiday dress needs a woman or glam NPC body");
  const npc=buildNpc({...original,topStyle:"shirtless",bottomStyle:"bikiniBottom",
    topColor:spec.fabric,bottomColor:original.skin,shoesColor:shoes??spec.shoes,shoesStyle:"heels",
    hair:wearer?original.hair:spec.hair,hat:"none",glasses:"none",bowColor:null,
    earrings:false,necklace:false,handbagColor:null,
  },{scale,articulated});
  const arch=NPC_BODY_TYPES[original.body], group=npc.group, {parts}=npc;
  group.name=spec.name+" • Vice ’26";
  // Replace only the default pelvis and torso, never any limb/hinge geometry.
  for(const child of parts.bodyPivot.children)if(child.isMesh&&["top","bottom"].includes(child.userData.part))child.visible=false;
  const palette=makePalette(i,original.skin,paletteOverrides), seamGroup=new THREE.Group();
  seamGroup.name=spec.name+" garment";parts.bodyPivot.add(seamGroup);
  const tailor=new Tailor(seamGroup,palette);
  designers[i](tailor);tailor.make();
  const h=(arch.pelvis.h+arch.torso.h-.01)/.62;
  // Map the sample-room block to either rig. The hem is measured relative
  // to leg length while bodice and neckline fit the shoulders independently.
  for(const mesh of seamGroup.children) {
    const pos=mesh.geometry.attributes.position;
    for(let j=0;j<pos.count;j++)pos.setXYZ(j,
      pos.getX(j)*arch.torso.w/.42,
      pos.getY(j)*(pos.getY(j)<0?parts.hipY/.68:h),
      pos.getZ(j)*arch.torso.d/.25);
    pos.needsUpdate=true;mesh.geometry.computeVertexNormals();
  }
  // Fold the lower fabric to the lap, then down around the knees. The
  // bodice and jewelry keep their original fit. Build one deformation only
  // when this outfit first sits; standing/walking restores the exact mesh.
  let seatPanels;
  parts.seatDrape=(pitch,shin,weight)=>{
    if(weight>0&&!seatPanels){
      seatPanels=[];
      const thigh=arch.leg.upperH-.014;
      const a=-pitch,ca=Math.cos(a),sa=Math.sin(a);
      const cb=Math.cos(shin),sb=Math.sin(shin);
      for(const mesh of seamGroup.children){
        const geo=mesh.geometry,src=geo.attributes.position,fold=src.clone();
        let changed=false;
        for(let j=0;j<src.count;j++){
          const y=src.getY(j),z=src.getZ(j),v=.038-y;
          if(v<=0)continue;
          const blend=Math.min(1,v/.095),u=Math.min(v,thigh),l=v-u;
          // Keep the front panel over the thighs, not beneath them, and
          // gather the back seam close to the knee above the seat apron.
          const hy=.038-u*ca-l*cb, hz=u*sa-l*sb;
          const t=Math.min(1,Math.max(0,(v-thigh+.055)/.13));
          const cross=z*(z<0?.49:.81);
          fold.setXYZ(j,src.getX(j),mix(y,hy+cross*sa*(1-t),blend),
            mix(z,hz+cross*mix(.66,cb,t),blend));
          changed=true;
        }
        if(!changed)continue;
        const normals=geo.clone();normals.setAttribute("position",fold);normals.computeVertexNormals();
        geo.morphAttributes.position=[fold];geo.morphAttributes.normal=[normals.attributes.normal];
        normals.dispose();mesh.updateMorphTargets();seatPanels.push(mesh);
      }
    }
    for(const mesh of seatPanels??[])mesh.morphTargetInfluences[0]=weight;
  };
  const earrings=new THREE.Group();parts.headPivot.add(earrings);
  const earringsBatch=new Tailor(earrings,palette);
  for(const sign of [-1,1]){
    const x=sign*(arch.head.w/2+.01),y=-.083,z=.047;
    earringsBatch.jewel("gold",x,y,z,.015,.016,.017);
    earringsBatch.cord("gold",[[x,y-.01,z],[x+sign*.011,y-.045,z]],.005);
    if(i===2){
      leaf(earringsBatch,"gold",x,y-.105,z,.016,.056,sign*.018);
      earringsBatch.jewel("pale",x,y-.115,z,.013,.015,.012);
    }else earringsBatch.jewel(i===0?"petal":"pale",x+sign*.011,y-.063,z,.015,i===0?.022:.03,.015);
  }
  earringsBatch.make();
  // A model-room stance keeps the arm clear of the fold at the waist.
  parts.leftArmPivot.rotation.z=.17;parts.rightArmPivot.rotation.z=-.13;
  parts.leftArmPivot.rotation.x=-.12;parts.rightArmPivot.rotation.x=.04;
  if(parts.leftElbow)parts.leftElbow.rotation.x=-.15;
  parts.headPivot.rotation.y=-.055;
  let disposed=false;
  return {...npc,group,garment:seamGroup,meta:{...npc.meta,seasonalId:id,name:spec.name},dispose(){
    if(disposed)return;disposed=true;
    npc.dispose(); // Disposes all attached geometries, not cached NPC materials.
    for(const m of Object.values(palette))m.dispose();
  }};
}
