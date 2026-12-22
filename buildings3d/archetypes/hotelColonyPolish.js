import * as THREE from "three";
import { createGroundPad } from "../geometry.js";
import { createConcreteTexture, createPixelMaterial } from "../textures.js";
import { createGlowMaterial } from "../props.js";
import { createSignPanel } from "../world-sign.js";

// A beached ocean liner and a neighborhood inn with a literal bay window.
// Static masonry, frames and joinery are authored in section, then emitted as
// one indexed mesh per finish. Glass and night-light finishes remain separate.
function shellKit(root) {
  const buckets = new Map();
  function face(points, mat) {
    let bucket = buckets.get(mat);
    if (!bucket) buckets.set(mat, bucket = { pos: [], norm: [], uv: [], idx: [] });
    const [a,b,c] = points;
    const ab = [b[0]-a[0],b[1]-a[1],b[2]-a[2]];
    const ac = [c[0]-a[0],c[1]-a[1],c[2]-a[2]];
    let nx = ab[1]*ac[2]-ab[2]*ac[1], ny = ab[2]*ac[0]-ab[0]*ac[2], nz = ab[0]*ac[1]-ab[1]*ac[0];
    const len = Math.hypot(nx,ny,nz);
    if (!len) return;
    nx/=len; ny/=len; nz/=len;
    const base = bucket.pos.length / 3;
    for (const [x,y,z] of points) {
      bucket.pos.push(x,y,z); bucket.norm.push(nx,ny,nz);
      if (Math.abs(ny)>.8) bucket.uv.push(x*.5,z*.5);
      else bucket.uv.push((x*nz-z*nx)*.5,y*.5);
    }
    for (let i=1;i<points.length-1;i++) bucket.idx.push(base,base+i,base+i+1);
  }
  // All footprints passed here are convex; normalize winding so bevels are
  // correctly lit on both the left and right sides of the street.
  function solid(outline,y0,y1,mat) {
    let area=0;
    for(let i=0;i<outline.length;i++){
      const a=outline[i], b=outline[(i+1)%outline.length]; area+=a[0]*b[1]-a[1]*b[0];
    }
    const poly=area<0 ? [...outline].reverse() : outline;
    const lo=poly.map(([x,z])=>[x,y0,z]), hi=poly.map(([x,z])=>[x,y1,z]);
    face(lo,mat); face([...hi].reverse(),mat);
    for(let i=0;i<poly.length;i++){
      const j=(i+1)%poly.length;
      face([lo[i],hi[i],hi[j],lo[j]],mat);
    }
  }
  function box(x,y,z,w,h,d,mat,angle=0) {
    const cs=Math.cos(angle),sn=Math.sin(angle);
    solid([[-w/2,-d/2],[w/2,-d/2],[w/2,d/2],[-w/2,d/2]]
      .map(([u,v])=>[x+cs*u+sn*v,z-sn*u+cs*v]), y-h/2,y+h/2,mat);
  }
  function sign(text,w,h,x,y,z,bg,ink,angle=0) {
    const g=createSignPanel(text,w,h,{bgColor:bg,textColor:ink,depth:.045});
    g.position.set(x,y,z); g.rotation.y=angle; root.add(g);
  }
  function disc(x,y,z,r,mat,sides=12) {
    const pts=Array.from({length:sides},(_,i)=>[x+r*Math.cos(i*2*Math.PI/sides),y+r*Math.sin(i*2*Math.PI/sides),z]);
    face(pts,mat);
  }
  function finish() {
    for(const [mat,b] of buckets){
      const g=new THREE.BufferGeometry();
      g.setAttribute("position",new THREE.Float32BufferAttribute(b.pos,3));
      g.setAttribute("normal",new THREE.Float32BufferAttribute(b.norm,3));
      g.setAttribute("uv",new THREE.Float32BufferAttribute(b.uv,2));
      g.setIndex(b.idx); g.computeBoundingSphere();
      const mesh=new THREE.Mesh(g,mat); mesh.name="Hotel finish: "+mat.name;
      mesh.castShadow=mesh.receiveShadow=true; root.add(mesh);
    }
  }
  return {face,solid,box,sign,disc,finish};
}

function finishes(recipe,textures,street) {
  const paint=(name,color)=>{
    const m=createPixelMaterial(color); m.name=name; return m;
  };
  const plaster=(name,tint,salt)=>{
    const texture=createConcreteTexture(tint,(recipe.seed||701)+salt);
    textures.push(texture); return paint(name,texture);
  };
  const night=(name,tint,emissive,intensity)=>{
    const m=createGlowMaterial(tint,{emissive,intensity}); m.name=name; return m;
  };
  return {
    shell:plaster("sun-washed stucco",street?"#e8b69e":"#ece0c2",81),
    relief:paint("cream limestone",street?"#ffe3bd":"#fff0d4"),
    mid:paint("painted trim",street?"#7ba698":"#79bab0"),
    deep:paint("glazed plinth",street?"#306159":"#285761"),
    ink:paint("deep window reveal",street?"#343844":"#233a4c"),
    glass:paint("smoked glass",street?"#517681":"#416979"),
    bright:paint("reflected sea glass",street?"#84a5a0":"#83adaf"),
    honey:night("occupied room","#b9a18a","#ffcb83",.65),
    copper:paint("aged brass",street?"#bb8655":"#cb9662"),
    accent:paint("coral lacquer",street?"#b65f54":"#cf7968"),
    stone:plaster("terrazzo",street?"#c9ab99":"#cfbca5",35),
    tar:paint("weathered roof","#71807e"),
    tube:night("ivory marquee tube","#ffe1a4","#ffba80",.85),
    palm:paint("sea grape foliage",street?"#50785d":"#46785c"),
  };
}

// A projecting casing with a shaded reveal and an off-centre sliding sash.
// Offsets are local to the face so a paired window can turn the actual corner.
function casement(k,m,x,y,z,w,h,angle=0,warm=false,shade=true) {
  const co=Math.cos(angle), si=Math.sin(angle);
  const part=(u,v,n,sw,sh,sd,mat)=>k.box(x+co*u+si*n,y+v,z-si*u+co*n,sw,sh,sd,mat,angle);
  part(0,0,.017,w+.08,h+.09,.08,m.ink);
  part(-w*.215,0,.067,w*.49,h-.08,.03,warm?m.honey:m.glass);
  part(w*.26,0,.067,w*.37,h-.08,.03,warm?m.glass:m.bright);
  part(w*.04,0,.083,.055,h-.034,.037,m.relief);
  part(0,-h*.50-.040,.073,w+.16,.070,.168,m.relief);
  if(shade) part(0,h*.50+.08,.095,w+.24,.09,.25,m.mid);
}

function doubleDoor(k,m,x,y,z,w) {
  const h=1.29;
  k.box(x,y,z,w+.16,h+.15,.11,m.deep);
  for(const side of [-1,1]){
    k.box(x+side*w*.246,y,z+.071,w*.443,h-.12,.039,m.glass);
    k.box(x+side*w*.246,y+.37,z+.100,w*.44,.048,.040,m.copper);
    k.box(x+side*.118,y-.14,z+.120,.056,.24,.055,m.copper);
  }
  k.box(x,y-.58,z+.11,w-.052,.057,.070,m.copper);
}

function colony(k,m) {
  // Quarter-round bow faces the road. The slab above each glass belt throws
  // a real shadow across the deck below rather than painting dark lines on it.
  const hull=(xmin,xmax,rear,nose,r)=>{
    const pts=[[xmin,rear],[xmax,rear],[xmax,nose-r]];
    for(let i=1;i<=4;i++){const a=i*Math.PI/8;pts.push([xmax-r+r*Math.cos(a),nose-r+r*Math.sin(a)]);}
    return [...pts,[xmin,nose]];
  };
  const deck=hull(-3.60,3.60,-2.30,2.29,1.19);
  const upper=hull(-3.46,3.46,-2.23,2.13,1.06);
  const nose=hull(-3.30,3.31,-2.12,1.99,1.03);
  k.solid(hull(-3.51,3.47,-2.27,1.66,.86),0,1.50,m.deep);
  k.solid(deck,1.48,1.64,m.relief);
  k.solid(deck,1.64,1.73,m.mid);
  for (const [i,y] of [1.73,3.05].entries()) {
    k.solid(upper,y,y+.41,m.shell);
    k.solid(nose,y+.408,y+1.12,m.glass);
    k.solid(upper,y+1.115,y+1.239,m.shell);
    k.solid(deck,y+1.235,y+1.32,m.relief);
    // Brass sash posts follow the *five planes* of the wraparound glazing.
    const glY=y+.762;
    for (const x of [-2.99,-2.30,-1.60,-.89,-.18,.53,1.24,1.95]){
      k.box(x,glY,1.998,.055,.708,.042,m.relief);
      if(i===1 && (x===-.89||x===1.24)) k.box(x+.29,glY,2.004,.47,.64,.028,m.honey);
    }
    for(let j=0;j<=4;j++){
      const a=j*Math.PI/8, xx=3.31-1.03+1.03*Math.cos(a), zz=1.99-1.03+1.03*Math.sin(a);
      k.box(xx,glY,zz,.063,.71,.059,m.relief,Math.PI/2-a);
    }
    for(const side of [-1,1]) for(const z of [-1.74,-.94,-.13,.64]){
      k.box(side*(side<0?3.305:3.315),glY,z,.055,.70,.061,m.relief);
    }
    for(const x of [-2.90,-1.88,-.86,.16,1.18,2.20]){
      k.box(x,glY,-2.13,.064,.70,.043,m.mid);
    }
  }
  // A slim peach stair tower cuts through the cream liner. It has a genuine
  // silhouette and a stacked set of maritime port lights, not a floating sign.
  k.box(-2.55,2.58,1.75,1.23,5.16,1.17,m.accent);
  for(const dx of [-.56,.56])k.box(-2.55+dx,2.64,2.36,.083,5.02,.10,m.relief);
  for(const y of [2.26,3.53,4.74]){
    k.disc(-2.55,y,2.345,.277,m.copper,12);
    k.disc(-2.55,y,2.356,.206,y>4?m.honey:m.ink,12);
    k.box(-2.55,y,2.367,.032,.37,.025,m.copper);
  }
  k.box(-2.55,5.22,1.72,1.44,.14,1.43,m.relief);
  k.box(-2.55,5.48,1.64,.92,.39,.85,m.mid);
  k.box(-2.55,5.70,1.64,1.01,.08,.95,m.copper);
  // Sheltered rooftop bridge with real open air under its cantilever.
  k.solid(hull(-1.43,2.65,-1.39,1.36,.87),4.37,4.46,m.tar);
  k.solid(hull(-1.19,1.95,-1.17,.65,.55),4.46,5.08,m.deep);
  k.box(.14,4.83,.665,2.13,.33,.045,m.bright);
  for(const x of [-1.07,1.66])k.box(x,4.79,1.13,.079,.66,.079,m.copper);
  k.solid(hull(-1.37,2.25,-1.34,1.32,.65),5.09,5.22,m.relief);
  k.box(.58,5.44,-.58,.56,.43,.43,m.accent);
  k.box(.58,5.68,-.58,.65,.065,.52,m.ink);

  // The lobby sits back from the bow. A retired ship with no water beneath it
  // has one last advertised sailing, permanently postponed.
  doubleDoor(k,m,-.25,.75,1.685,1.40);
  casement(k,m,1.57,.90,1.665,1.25,.73,0,true,false);
  k.sign("COLONY",3.45,.57,.07,1.84,2.35,"#254b56","#fff0c9");
  k.box(.07,2.17,2.33,3.57,.070,.11,m.tube);
  k.box(.07,1.505,2.42,3.64,.12,.88,m.relief);
  k.box(.07,1.43,2.42,3.64,.050,.87,m.accent);
  for(const x of [-1.54,1.55])k.box(x,.736,2.73,.086,1.42,.086,m.copper);
  const standX=2.67, standZ=2.58;
  k.box(standX,.58,standZ,.11,1.12,.10,m.deep);
  k.sign("SAILINGS",1.12,.28,standX,.97,standZ+.078,"#284853","#fff0c8");
  k.sign("CANCELLED",1.12,.22,standX,.70,standZ+.078,"#814b45","#ffdfa9");
  // A terrazzo keel in the paving and a single low sea-grape trough on shore.
  k.solid([[-.92,2.27],[.79,2.27],[.46,3.91],[-.54,3.91]],.068,.080,m.deep);
  k.solid([[-.80,2.32],[.66,2.32],[.38,3.90],[-.45,3.90]],.080,.086,m.stone);
  k.box(-2.70,.20,2.89,1.62,.36,.51,m.relief);
  k.box(-2.70,.42,2.89,1.44,.22,.41,m.palm);
}

function laurel(k,m) {
  // Two asymmetric masses share one covered entrance. The left-hand suite
  // projects over the lobby on a faceted bay; the opposite wing is stepped
  // back, so the brass/cypress flower crown reads cleanly against the sky.
  const front=1.55;
  k.box(0,.80,-.36,7.20,1.60,3.87,m.deep);
  k.box(0,.12,1.69,7.04,.19,.25,m.stone);
  const bay=[[-3.54,-2.27],[.27,-2.27],[.27,1.51],[-.39,2.25],[-2.85,2.25],[-3.54,1.55]];
  const eye=[[-3.62,-2.31],[.35,-2.31],[.35,1.54],[-.35,2.35],[-2.89,2.35],[-3.62,1.58]];
  const upper=[[-3.40,-2.19],[.16,-2.19],[.16,1.40],[-.48,2.11],[-2.75,2.11],[-3.40,1.45]];
  k.solid(eye,1.56,1.73,m.relief);
  k.solid(bay,1.73,4.60,m.shell);
  k.solid(eye,3.04,3.16,m.relief);
  k.solid(eye,4.58,4.73,m.relief);
  k.solid(upper,4.73,4.94,m.accent);
  // Vertically extruded slab with a raised half-octagon above the suite.
  k.solid([[-2.98,-1.15],[-.43,-1.15],[-.43,.92],[-.85,1.42],[-2.51,1.42],[-2.98,.93]],4.94,5.48,m.deep);
  k.box(-1.72,5.47,.12,2.66,.13,1.82,m.copper);
  const facet=Math.atan2(.74,.66);
  for(const [i,y] of [2.38,3.82].entries()){
    casement(k,m,-1.62,y,2.26,1.77,.83,0,i===1,false);
    casement(k,m,-.054,y,1.885,.65,.78,facet,false,false);
    casement(k,m,-3.20,y,1.92,.66,.78,-.79,i===0,false);
    // Shutters have full thickness, alternating cutwork/ribs and a shadow gap.
    for(const side of [-1,1]){
      const x=-1.62+side*1.08;
      k.box(x,y,2.325,.235,.87,.095,m.deep);
      for(const dy of [-.22,.02,.26]) k.box(x,y+dy,2.382,.179,.069,.051,m.mid);
    }
  }
  k.box(1.90,2.89,-.30,3.32,2.66,3.92,m.shell);
  k.box(1.90,4.29,-.30,3.46,.15,4.04,m.mid);
  k.box(2.12,4.55,-.37,2.54,.39,3.29,m.relief);
  k.box(2.12,4.78,-.37,2.67,.10,3.38,m.tar);
  for(const [i,y] of [2.20,3.58].entries()){
    for(const x of [1.22,2.62]) casement(k,m,x,y,1.67,.87,.72,0,x>2 && i===0);
    for(const z of [-1.38,.02,.94]) casement(k,m,3.57,y,z,.63,.65,Math.PI/2,z===.02 && i===1,false);
    for(const z of [-1.36,.12]) casement(k,m,-3.55,y,z,.73,.70,-Math.PI/2,false,false);
    for(const x of [-2.60,-1.13,.99,2.55])casement(k,m,x,y,-2.28,.83,.63,Math.PI,x===.99 && i===0,false);
  }
  // A glazed fan over an offset sign pylon: carved laurel leaves, not a generic
  // tall sign fin. Five long blades read at driving distance; the veins do not.
  k.box(.35,3.12,1.71,.73,3.10,.64,m.accent);
  k.box(.35,4.65,1.75,1.02,.18,.78,m.copper);
  k.box(.35,4.99,1.75,.74,.54,.53,m.deep);
  const leaf=(x,y,dx,dy,w,z,mat)=>{
    const len=Math.hypot(dx,dy),nx=-dy/len*w/2,ny=dx/len*w/2;
    const points=[[x,y,z],[x+dx*.48-nx,y+dy*.48-ny,z],[x+dx,y+dy,z],[x+dx*.48+nx,y+dy*.48+ny,z]];
    k.face(points,mat);
    k.face([...points].reverse().map(([px,py,pz])=>[px,py,pz-.035]),mat);
  };
  for(const [dx,dy,w] of [[-.72,.53,.25],[-.44,.82,.29],[0,1.04,.34],[.44,.82,.29],[.72,.53,.25]]){
    leaf(.35,4.92,dx,dy,w,2.052,m.copper);
    leaf(.35+dx*.075,4.92+dy*.075,dx*.79,dy*.79,w*.61,2.070,m.mid);
  }
  k.disc(.35,4.95,2.089,.129,m.relief,10);
  doubleDoor(k,m,.67,.74,front+.04,1.42);
  casement(k,m,-2.04,.85,front+.035,1.62,.78,0,true,false);
  casement(k,m,2.51,.85,front+.035,1.31,.78,0,false,false);
  // The shadow under the folded marquee, and a small concierge desk in the
  // recess, carry the alley-side view even when the road hides the lettering.
  k.solid([[-1.10,1.62],[2.17,1.62],[2.45,2.16],[2.20,2.74],[-1.14,2.74],[-1.31,2.26]],1.56,1.72,m.relief);
  k.solid([[-1.12,1.66],[2.15,1.66],[2.37,2.13],[2.15,2.66],[-1.10,2.66],[-1.24,2.22]],1.49,1.56,m.copper);
  k.sign("LAUREL BAY",3.22,.53,.53,1.97,2.735,"#294b49","#fff1c4");
  k.box(.53,2.28,2.72,3.31,.057,.098,m.tube);
  k.box(-1.05,.75,2.39,.12,1.49,.12,m.mid);
  k.box(2.11,.75,2.39,.12,1.49,.12,m.mid);
  k.box(-2.69,.57,2.13,.75,1.06,.40,m.accent);
  k.box(-2.69,1.12,2.15,.84,.09,.48,m.copper);
  k.sign("BAY SUITE",1.37,.29,-2.21,1.82,2.388,"#7f554a","#ffebc8");
  k.sign("THE ONLY BAY",1.37,.23,-2.21,1.53,2.386,"#354b49","#ffebc8");
  k.box(.65,.078,2.65,1.63,.040,1.78,m.stone);
}

export function buildColonyPolish(recipe,textures) {
  const street=recipe.hotel?.frontage==="street", w=recipe.hotel?.width||7.2, d=recipe.hotel?.depth||4.6;
  const root=new THREE.Group();
  root.userData.supportSize=[w,d];
  const m=finishes(recipe,textures,street), k=shellKit(root);
  const pad=createGroundPad(w+5.5,.12,d+4.65,m.stone);
  pad.position.set(0,-.06,1.53); root.add(pad);
  const walk=createGroundPad(w+5.5,.16,1.10,m.relief);
  walk.position.set(0,-.02,d/2+2.2); root.add(walk);
  if(street) laurel(k,m); else colony(k,m);
  k.finish();
  return root;
}
