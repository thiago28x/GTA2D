import * as THREE from "three";
import { createGroundPad, createWorldBox, createWorldPolygonPrism } from "../geometry.js";
import { createConcreteTexture, createPixelMaterial, createShingleTexture } from "../textures.js";
import { createSignLettering } from "../world-sign.js";
import { viceLandmarkGroundShells } from "../../shared/vice-landmarks.js";

// All six face +Z. The short runs of faceted curvature survive the pixel
// pass, while the silhouettes and illuminated lettering read from the road.
function roundedPlan(w,d,r) {
  const x=w/2,z=d/2;
  return [[x-r,-z+r,-90],[x-r,z-r,0],[-x+r,z-r,90],[-x+r,-z+r,180]]
    .flatMap(([cx,cz,start])=>Array.from({length:5},(_,i)=>{
      const angle=(start+22.5*i)*Math.PI/180;
      return [cx+r*Math.cos(angle),cz+r*Math.sin(angle)];
    }));
}

function kit(recipe,textures) {
  const {main,lot}=recipe.viceLandmark;
  const g=new THREE.Group(),{w,d,h,x,z}=main;
  const front=z+d/2, back=z-d/2;
  g.userData.supportSize=[w,d,x,z];g.userData.fitFoundation=true;
  const paint=(color,glow=0)=>createPixelMaterial(color,glow?{emissive:color,emissiveIntensity:glow}:{});
  const material=palette=>Object.fromEntries(Object.entries(palette).map(([k,v])=>
    [k,Array.isArray(v)?paint(...v):paint(v)]));
  const add=(mesh,x,y,z,name="")=>{
    mesh.position.set(x,y,z);mesh.name=name;g.add(mesh);return mesh;
  };
  const box=(w,h,d,x,y,z,m,name)=>add(createWorldBox(w,h,d,m),x,y,z,name);
  const prism=(points,h,x,y,z,m,name)=>add(createWorldPolygonPrism(points,h,m),x,y,z,name);
  const round=(w,d,r,h,x,y,z,m,name)=>prism(roundedPlan(w,d,r),h,x,y,z,m,name);
  const face=(points,d,x,y,z,m,name="",yaw=0)=>{
    const mesh=prism(points.map(([px,py])=>[px,-py]),d,x,y,z,m,name);
    mesh.rotation.set(Math.PI/2,yaw,0,"YXZ");return mesh;
  };
  const label=(value,w,h,x,y,z,color="#fff1cf",yaw=0)=>{
    const mesh=add(createSignLettering(value,w,h,{color,depth:.026,compact:true}),x,y,z,value);
    mesh.rotation.y=yaw;return mesh;
  };
  const board=(value,w,h,x,y,z,mat,ink)=>{
    box(w,h,.12,x,y,z,mat);
    label(value,w*.88,h*.65,x,y,z+.073,ink);
  };
  const wrap=(extra,high,y,mat,name)=>{
    if(main.r) return round(w+extra,d+extra,main.r+extra/2,high,x,y,z,mat,name);
    return box(w+extra,high,d+extra,x,y+high/2,z,mat,name);
  };
  const pave=(color="#b9b9b0")=>{
    const tex=createConcreteTexture(color,recipe.seed);
    textures.push(tex);
    add(createGroundPad(lot[0],.10,lot[1],createPixelMaterial(tex),2.5),0,-.012,0,"Landmark parcel");
  };
  const tiles=color=>{
    const tex=createShingleTexture(color,recipe.seed,{contrast:.78});
    textures.push(tex);return createPixelMaterial(tex);
  };
  const pane=(w,h,x,y,z,frame,glass,highlight,yaw=0)=>{
    const part=new THREE.Group();
    part.position.set(x,y,z);part.rotation.y=yaw;g.add(part);
    const insert=(w,h,d,x,y,z,mat)=>{
      const mesh=createWorldBox(w,h,d,mat);
      mesh.position.set(x,y,z);part.add(mesh);
    };
    insert(w,h,.12,0,0,0,frame);
    insert(w-.13,h-.14,.038,0,0,.068,glass);
    insert(.057,h-.12,.036,0,0,.096,frame);
    if(highlight) insert(w-.17,.045,.025,0,h*.27,.097,highlight);
    return part;
  };
  const arch=(w,h,x,y,z,d,mat,name,yaw=0)=>{
    const r=w/2, lower=h-r;
    const points=[[-r,0],[r,0],...Array.from({length:9},(_,i)=>{
      const a=i*Math.PI/8; return [r*Math.cos(a),lower+r*Math.sin(a)];
    })];
    return face(points,d,x,y,z,mat,name,yaw);
  };
  const beam=(a,b,w,d,mat,name)=>{
    const delta=new THREE.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
    const mesh=box(w,delta.length(),d,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,mat,name);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());return mesh;
  };
  const taper=(r0,r1,h,x,y,z,mat,n=12,name)=>{
    const mesh=prism(Array.from({length:n},(_,i)=>[r0*Math.cos(i*2*Math.PI/n),r0*Math.sin(i*2*Math.PI/n)]),
      h,x,y,z,mat,name);
    const p=mesh.geometry.getAttribute("position");
    for(let i=0;i<p.count;i++){
      const f=THREE.MathUtils.lerp(1,r1/r0,p.getY(i)/h);
      p.setX(i,p.getX(i)*f);p.setZ(i,p.getZ(i)*f);
    }
    p.needsUpdate=true;mesh.geometry.computeVertexNormals();return mesh;
  };
  const planter=(rect,pot,soil,green)=>{
    const {w,d,x,z}=rect;
    box(w,.34,d,x,.21,z,pot);
    box(w-.15,.042,d-.13,x,.385,z,soil);
    for(const dx of [-.29,0,.29]) round(w*.25,d*.67,.14,.27,x+w*dx,.39,z,green);
  };
  const vents=(y,x,z,base,cover)=>{
    box(1.18,.34,.74,x,y+.17,z,base);
    box(1.27,.065,.83,x,y+.36,z,cover);
    for(const u of [-.33,-.11,.11,.33])box(.055,.15,.034,x+u,y+.16,z+.38,cover);
  };
  return {g,w,d,h,x,z,front,back,box,round,face,label,board,wrap,pave,tiles,pane,arch,beam,taper,planter,vents,material};
}

function nightclub(recipe,textures) {
  const k=kit(recipe,textures);
  const {g,front:f,back,w,d,h,z,box,round,face,label,wrap,pave,pane,taper,beam,planter,vents}=k;
  const {lounge:l,entryX:ex,columns,obstacles}=recipe.viceLandmark;
  const m=k.material({wall:"#484457",shadow:"#272637",charcoal:"#343041",roof:"#353247",
    stone:"#656172",frost:"#9ba9a6",glass:["#3d747a",.11],deepGlass:["#2f505c",.13],
    brass:"#987b61",rust:"#805962",pink:["#f8a7b4",.55],warm:["#ffd59a",.40],
    carpet:"#724050",plant:"#547469",soil:"#52545b"});
  pave("#979494");
  wrap(.12,.22,.024,m.stone,"Dark terrazzo plinth");
  wrap(0,h-.21,.21,m.wall,"Low stucco club volume");
  wrap(.16,.17,h-.05,m.charcoal,"Rear roof parapet");

  // The upper room is an offset volume, not a lit outline on the lower box.
  // It projects over the entrance and turns the street corner on its own pier.
  const lf=l.z+l.d/2, lr=l.x+l.w/2;
  const lower=h-.015, upper=lower+l.h;
  round(l.w+.05,l.d+.07,l.r+.025,.22,l.x,lower,l.z,m.shadow,"Cantilever underside");
  round(l.w,l.d,l.r,l.h-.31,l.x,lower+.22,l.z,m.deepGlass,"Wraparound upstairs lounge glass");
  round(l.w+.24,l.d+.21,l.r+.12,.26,l.x,upper-.15,l.z,m.charcoal,"Projecting lounge cap");
  round(l.w+.09,l.d+.08,l.r+.04,.53,l.x,lower+.21,l.z,m.roof,"Lounge sill");
  round(l.w+.08,l.d+.08,l.r+.04,.26,l.x,upper-.33,l.z,m.roof);
  const mullion=(x,z,a)=>{
    const metal=box(.115,1.53,.087,x,lower+1.42,z,m.brass);
    metal.rotation.y=a;
  };
  for(const u of [-2.87,-1.69,-.57,.55,1.67,2.79])mullion(l.x+u,lf+.031,0);
  for(const v of [-2.12,-.97,.18,1.33,2.17])mullion(lr+.029,l.z+v,Math.PI/2);
  for(const deg of [22.5,45,67.5]){
    const a=deg*Math.PI/180, r=l.r+.039;
    mullion(lr-l.r+r*Math.cos(a),lf-l.r+r*Math.sin(a),Math.PI/2-a);
  }
  for(const p of columns){
    box(p.w,lower-.08,p.d,p.x,(lower+.08)/2,p.z,m.shadow,"Concrete lounge support");
    box(p.w+.09,.16,p.d+.11,p.x,.115,p.z,m.stone);
  }

  const door=f+.14;
  box(3.37,2.86,.14,ex,1.51,f+.028,m.shadow,"Recessed corner entrance");
  for(const i of [-1,0,1])pane(.99,2.42,ex+i*1.013,1.34,door,m.charcoal,m.glass,m.warm);
  for(const s of [-1,1]){
    box(.34,3.03,.56,ex+s*1.85,1.55,f+.244,m.charcoal,"Entrance reveal");
    box(.075,.77,.12,ex+s*1.85,2.16,f+.544,m.warm);
  }
  box(3.91,.21,.64,ex,2.98,f+.25,m.shadow);
  box(3.19,.042,.18,ex,2.865,f+.45,m.warm,"Recessed canopy light");
  // A single warm pink sign sits on the dark upper sill instead of competing
  // with equalizer bars or neon piping around all four elevations.
  box(4.05,.52,.085,ex-.14,lower+.56,lf+.049,m.shadow);
  label(recipe.signText,3.76,.365,ex-.14,lower+.56,lf+.103,"#ffc3ce");
  box(4.07,.039,.028,ex-.14,lower+.297,lf+.107,m.pink);
  for(const x of [-5.88,-4.67,-3.46,-2.25,-1.04,.17]){
    box(.20,3.12,.19,x,1.77,f+.033,m.charcoal,"Vertical stucco bay");
    if(x<-.80)box(.75,.061,.030,x+.55,.73,f+.123,m.rust);
  }
  box(3.13,.58,.16,-3.19,2.75,f+.108,m.shadow);
  label("DANCE FLOOR",2.68,.24,-3.19,2.75,f+.205,"#c4b8af");
  for(const p of obstacles)planter(p,m.stone,m.soil,m.plant);
  box(2.73,.014,3.48,ex,.045,f+2.04,m.carpet,"Velvet-rope approach");
  for(const side of [-1,1]){
    const sx=ex+side*1.53;
    for(const dz of [.93,2.04,3.15]){
      taper(.113,.109,.04,sx,.038,f+dz,m.shadow,8);
      taper(.038,.027,.81,sx,.07,f+dz,m.brass,8);
      if(dz<3){
        beam([sx,.84,f+dz],[sx,.68,f+dz+.555],.045,.045,m.carpet);
        beam([sx,.68,f+dz+.555],[sx,.84,f+dz+1.11],.045,.045,m.carpet);
      }
    }
  }
  pane(1.08,2.12,-4.76,1.15,back-.076,m.charcoal,m.deepGlass,m.frost,Math.PI);
  for(const x of [-5.39,-2.13,.58])vents(h+.11,x,z-2.63,m.shadow,m.stone);
  return g;
}

function cinema(recipe,textures) {
  const k=kit(recipe,textures);
  const {g,front:f,back,w,h,z,box,round,label,wrap,pave,pane,vents}=k;
  const l=recipe.viceLandmark.lobby, lf=l.z+l.d/2, side=l.x+l.w/2;
  const m=k.material({cream:"#f0d9b8",sand:"#c3a48d",shadow:"#ac806e",maroon:"#994d63",
    ivory:"#f9e5be",teal:"#356575",ink:"#324650",glass:["#577e86",.08],
    trim:"#b99174",mint:["#b4eedb",.43],amber:["#ffe4af",.42],red:["#ff9f9b",.22]});
  pave("#cab8a4");
  // Auditorium mass recedes both sideways and behind the corner lobby.
  wrap(.08,.19,.033,m.shadow);
  wrap(0,h-.18,.18,m.sand,"Setback cinema auditorium");
  wrap(.15,.23,h-.16,m.shadow,"Low auditorium roofline");
  for(const x of [-6.63,-5.10,-3.57,-2.04,-.51]){
    box(.14,4.09,.14,x,2.28,f+.033,m.shadow);
    box(1.23,.09,.10,x+.57,.95,f+.058,m.trim);
  }
  for(const dz of [-3.00,-1.00,1.02,3.08]){
    box(.15,4.15,.16,-1.56-w/2-.028,2.34,z+dz,m.shadow);
  }
  for(const [i,x] of [-5.72,-3.67].entries()){
    box(1.06,1.47,.12,x,1.74,f+.103,m.ink,"Auditorium poster case");
    box(.86,1.24,.038,x,1.74,f+.176,i?m.teal:m.maroon);
    box(.61,.47,.030,x,1.89,f+.205,i?m.mint:m.amber);
    label(i?"THE TIDE":"DOUBLE BILL",.79,.183,x,1.40,f+.232);
  }
  pane(1.24,2.09,-4.42,1.19,back-.046,m.shadow,m.ink,null,Math.PI);
  for(const x of [-5.16,-2.61,.17])vents(h+.085,x,z-2.03,m.shadow,m.trim);
  round(l.w,l.d,l.r,l.h-.15,l.x,.16,l.z,m.cream,"Rounded street-corner lobby");
  round(l.w+.14,l.d+.15,l.r+.07,.19,l.x,.03,l.z,m.teal);
  round(l.w+.24,l.d+.22,l.r+.12,.24,l.x,l.h-.13,l.z,m.ivory);
  round(l.w+.09,l.d+.12,l.r+.055,.09,l.x,l.h+.11,l.z,m.maroon);
  const loggia=3.79;
  round(l.w+.078,l.d+.078,l.r+.039,.85,l.x,loggia,l.z,m.glass,"Upper curved lobby glazing");
  const slender=(x,z,angle)=>{
    const part=box(.077,.82,.065,x,loggia+.42,z,m.trim);part.rotation.y=angle;
  };
  for(const x of [-2.65,-1.55,-.44,.69,1.81,2.80])slender(l.x+x,lf+.060,0);
  for(const dz of [-2.2,-1.05,.11,1.26,2.20])slender(side+.060,l.z+dz,Math.PI/2);
  for(const theta of [22.5,45,67.5]){
    const a=theta*Math.PI/180,r=l.r+.065;
    slender(side-l.r+r*Math.cos(a),lf-l.r+r*Math.sin(a),Math.PI/2-a);
  }
  // The curved canopy wraps three faces. It follows the lobby mass, so the
  // marquee is visible from either road rather than a floating flat sign.
  const mw=l.w+1.18,md=l.d+1.32,mr=l.r+.60;
  round(mw,md,mr,.22,l.x,2.77,l.z,m.teal,"Wraparound marquee soffit");
  round(mw+.06,md+.06,mr+.03,.048,l.x,2.98,l.z,m.amber);
  round(mw-.07,md-.07,mr-.035,.63,l.x,3.024,l.z,m.maroon,"Three-sided movie marquee");
  round(mw+.10,md+.10,mr+.05,.124,l.x,3.66,l.z,m.ivory);
  const signF=l.z+md/2,signR=l.x+mw/2;
  box(5.16,.47,.104,l.x,3.36,signF+.024,m.ink);
  label(recipe.signText,4.83,.329,l.x,3.36,signF+.091,"#ffe8b3");
  box(.103,.47,4.58,signR+.021,3.36,l.z,m.ink);
  label(recipe.signText,4.19,.324,signR+.089,3.36,l.z,"#ffe8b3",Math.PI/2);
  box(4.68,.43,.103,l.x,3.365,l.z-md/2-.021,m.ink);
  label("NOW SHOWING",4.16,.284,l.x,3.365,l.z-md/2-.086,"#ffe8b3",Math.PI);
  for(let i=0;i<13;i++){
    box(.069,.045,.069,l.x+(i-6)*.435,2.80,signF-.13,m.amber);
    box(.069,.045,.069,signR-.12,2.80,l.z+(i-6)*.385,m.amber);
  }

  // The ticket counter is tucked into the frontage, not a pair of islands
  // interrupting the sidewalk. Glass doors read below the marquee in motion.
  const tx=l.x-2.18;
  box(1.69,2.41,.095,tx,1.36,lf+.033,m.shadow,"Ticket alcove");
  pane(1.35,.94,tx,1.56,lf+.113,m.maroon,m.glass,m.amber);
  box(1.66,.10,.29,tx,1.029,lf+.25,m.trim);
  for(const s of [-1,1])box(.21,2.46,.34,tx+s*.85,1.35,lf+.204,m.cream);
  label("TICKETS",1.25,.18,tx,2.29,lf+.179);
  for(const dx of [-.74,.26,1.26,2.26])pane(.94,2.22,l.x+dx,1.22,lf+.061,m.teal,m.glass,m.mint);
  for(const dz of [1.58,.24,-1.10])pane(1.16,1.62,side+.037,1.65,l.z+dz,m.teal,m.glass,m.mint,Math.PI/2);
  const bx=side-1.30,bz=lf-.68;
  // The blade is anchored into the high lobby facade, with stepped fins
  // integrated through the roof instead of another independent pole.
  round(1.54,1.39,.30,4.06,bx,3.71,bz,m.maroon,"Integrated Deco cinema blade");
  round(.97,1.44,.28,4.29,bx,3.79,bz+.018,m.ivory);
  box(.65,3.12,.087,bx,5.98,bz+.772,m.teal);
  [..."CINEMA"].forEach((char,i)=>label(char,.49,.337,bx,7.17-i*.462,bz+.825,"#fff0c8"));
  for(const [j,dx] of [-.78,.78].entries())
    box(.138,3.11-j*.44,1.05,bx+dx,5.72-j*.20,bz+.064,m.ivory);
  return g;
}

function aquarium(recipe,textures) {
  const k=kit(recipe,textures);
  const {g,front:f,w,h,z,box,round,face,label,wrap,pave,pane,beam,planter,vents}=k;
  const spec=recipe.viceLandmark,t=spec.tankWing,e=spec.entryRecess;
  const m=k.material({shell:"#b5c8bc",roof:"#8ca59f",sand:"#cec3a9",white:"#e0e9d9",
    tide:"#488c91",ink:"#284958",riser:"#537977",gasket:"#284956",
    glass:["#39768c",.08],upperGlass:["#79b5b6",.09],deepBlue:"#376376",wave:"#70a7a5",
    spring:"#9bd5c4",warm:["#e9dea8",.38],fish:"#9ecfc0",reef:"#4b8482",
    slate:"#5f8185",plant:"#597d69",soil:"#6b746a"});
  pave("#b8c3b9");

  // Leave a real void in the grade-level shell. Wide, flat paving runs
  // uninterrupted across the old mouth location and back to the glass line.
  const entryZ=f-e.d;
  for(const p of viceLandmarkGroundShells(spec)){
    box(p.w,h-.13,p.d,p.x,h*.5+.055,p.z,m.shell,"Aquarium main wall");
  }
  wrap(.12,.18,h-.15,m.roof,"Setback public hall roof");
  for(const x of [-5.61,-2.01]){
    box(.30,2.71,.11,x,1.39,entryZ+.045,m.riser);
  }
  for(const dx of [-1.63,-.55,.55,1.63])
    pane(1.05,2.44,e.x+dx,1.31,entryZ+.085,m.ink,m.glass,m.spring);
  box(4.42,.011,4.48,e.x,.046,f+1.05,m.sand,"Level walk to the recessed doors");
  for(const s of [-1,1]){
    box(.059,.012,4.41,e.x+s*2.30,.047,f+1.00,m.wave);
    const lamp=box(.12,.27,.108,e.x+s*2.17,2.42,entryZ+.111,m.warm);
    lamp.castShadow=false;
  }

  // A shallow curved plate shades the lobby. It is an architectural motif,
  // not obstructive sculpture: all of it is above head height.
  const profile=Array.from({length:12},(_,i)=>{
    const x=(i/11-.5)*6.64;
    return [x,3.19+.22*Math.sin((i/11-.15)*Math.PI*1.58)+.08*Math.cos(i/11*Math.PI*3)];
  });
  const startZ=entryZ-.032, canopyD=2.89;
  const strip=profile.concat([...profile].reverse().map(([x,y])=>[x,y-.23]));
  face(strip,canopyD,e.x,0,startZ,m.white,"Shallow wave entrance canopy");
  for(let i=1;i<profile.length;i++){
    const [a,ay]=profile[i-1],[b,by]=profile[i];
    beam([e.x+a,ay-.03,startZ+canopyD+.019],[e.x+b,by-.03,startZ+canopyD+.019],.060,.063,m.wave);
  }
  box(4.43,.697,.104,e.x,3.68,f+.061,m.ink);
  label(recipe.signText,3.76,.325,e.x,3.79,f+.134,"#d8eee2");
  label("AQUARIUM",2.38,.169,e.x,3.497,f+.134,"#adcfc1");

  // A rounded glass tank bay, distinct from the low entrance gallery.
  // Layered trims and lighter top glazing read as glass even without bloom.
  const tf=t.z+t.d/2,tr=t.x+t.w/2;
  round(t.w,t.d,t.r,t.h-.25,t.x,.17,t.z,m.deepBlue,"Curved tank gallery");
  round(t.w+.055,t.d+.064,t.r+.031,2.20,t.x,1.13,t.z,m.glass,"Continuous blue viewing glass");
  round(t.w+.066,t.d+.075,t.r+.035,.44,t.x,2.90,t.z,m.upperGlass);
  round(t.w+.17,t.d+.18,t.r+.085,.28,t.x,.041,t.z,m.riser);
  round(t.w+.10,t.d+.10,t.r+.05,.17,t.x,1.02,t.z,m.tide,"Tank window sill");
  round(t.w+.16,t.d+.16,t.r+.08,.33,t.x,3.30,t.z,m.white,"Deep window head");
  round(t.w+.27,t.d+.26,t.r+.135,.22,t.x,t.h-.155,t.z,m.roof,"Rounded roof rim");
  round(t.w+.16,t.d+.17,t.r+.080,.15,t.x,t.h-.025,t.z,m.shell);
  const glassJoint=(x,z,a)=>{
    const mull=box(.084,2.20,.083,x,2.21,z,m.gasket);mull.rotation.y=a;
  };
  for(const dx of [-2.39,-1.20,0,1.20,2.39])glassJoint(t.x+dx,tf+.049,0);
  for(const dz of [-1.80,-.53,.74,1.96])glassJoint(tr+.048,t.z+dz,Math.PI/2);
  for(const deg of [22.5,45,67.5]){
    const a=deg*Math.PI/180,r=t.r+.066;
    glassJoint(tr-t.r+r*Math.cos(a),tf-t.r+r*Math.sin(a),Math.PI/2-a);
  }
  // A few muted silhouettes on the glazing suggest an aquarium from the
  // street. They’re façade graphics rather than a rendered tank interior.
  const fish=[[-.28,0],[-.44,.18],[-.43,-.17],[-.25,-.05],[-.08,-.12],[.25,-.067],[.36,0],[.22,.084],[-.07,.12]];
  for(const [x,y,sz,s] of [[1.93,2.29,.83,1],[3.07,1.92,.59,-1],[4.57,2.53,1.15,-1],[5.33,2.23,.56,1]]){
    face(fish.map(([u,v])=>[u*sz*s,v*sz]),.011,x,y,tf+.038,m.fish,"Subtle fish frit");
  }
  for(const x of [1.34,2.44,4.14,5.55]){
    face([[-.34,0],[-.16,.30],[-.04,.15],[.06,.38],[.12,.11],[.26,.19],[.29,0]],
      .011,x,1.20,tf+.037,m.reef,"Etched reef border");
  }

  // Keep one small shark emblem by the entry as a nod to the original idea.
  const mx=-7.24,mz=f+.071;
  box(1.83,.99,.091,mx,2.25,mz,m.tide,"Ceramic shark emblem");
  face([[-.70,-.02],[-.49,.07],[-.38,.13],[-.19,.13],[.02,.38],
    [.005,.15],[.27,.12],[.53,.02],[.67,.21],[.65,-.16],[.48,-.060],
    [.23,-.13],[.04,-.16],[-.11,-.27],[-.09,-.112],[-.48,-.097]],
    .028,mx,2.31,mz+.058,m.white,"Ceramic side-profile shark");
  box(1.27,.035,.025,mx,1.933,mz+.084,m.spring);
  for(const p of spec.obstacles)planter(p,m.tide,m.soil,m.plant);
  for(const x of [-6.55,-2.89,.76])vents(h+.085,x,z-1.21,m.riser,m.roof);
  return g;
}

function socialClub(recipe,textures) {
  const k=kit(recipe,textures);
  const {g,front:f,w,z,h,box,round,face,label,board,wrap,pave,tiles,pane,arch,beam,taper,vents}=k;
  const m=k.material({coral:"#d77e74",cream:"#f2dbb2",yellow:"#efd07d",yellowDark:"#c9a963",
    brick:"#ab574d",jade:"#368075",turq:"#70beaa",sea:"#417e87",shade:"#384c57",
    glass:["#516671",.12],gold:"#cda76d",warm:["#ffc77c",.50],iron:"#37534c",
    soil:"#6c4e42",terra:"#b47a5b",leaf:"#5b805a",pink:["#f39b99",.51]});
  const tile=tiles("#b75947");
  pave("#c8ae83");
  wrap(.10,.20,.044,m.brick);
  wrap(0,h-.21,.20,m.coral,"Coral social-club shell");
  wrap(.21,.19,h-.06,m.cream,"Projecting cornice");
  wrap(.14,.052,h+.128,m.jade);
  for(const s of [-1,1]) {
    box(.14,4.85,.15,s*5.34,2.65,f+.052,m.cream);
    for(const dz of [-2.38,-.28,1.80]) pane(1.22,1.36,s*(w/2+.034),4.12,z+dz,m.cream,m.glass,m.warm,s*Math.PI/2);
  }
  const cx=[-3.40,0,3.40];
  const balconyZ=f+.63;
  box(10.54,.16,1.47,0,3.25,balconyZ,m.jade,"Wrought-iron street balcony");
  box(10.53,.079,.08,0,4.14,balconyZ+.70,m.iron);
  box(10.40,.059,.068,0,3.60,balconyZ+.70,m.iron);
  for(let i=0;i<29;i++){
    const x=(i-14)*.357;
    box(.037,.84,.052,x,3.732,balconyZ+.70,m.iron);
    if(i%3===1) {
      const ornament=box(.172,.172,.045,x,3.78,balconyZ+.744,m.gold);
      ornament.rotation.z=Math.PI/4;
    }
  }
  for(const x of cx) {
    arch(1.63,1.56,x,3.36,f+.041,.086,m.cream,"Upper French doors");
    arch(1.43,1.41,x,3.39,f+.136,.063,m.jade);
    arch(1.16,1.22,x,3.48,f+.202,.027,m.glass);
    box(.053,1.26,.041,x,4.10,f+.244,m.jade);
    for(const s of [-1,1]) {
      box(.28,1.19,.069,x+s*.92,4.06,f+.127,m.turq);
      for(let i=0;i<7;i++)box(.23,.027,.041,x+s*.92,3.64+i*.135,f+.181,m.jade);
    }
  }
  const rowZ=recipe.viceLandmark.columns[0].z;
  for(const p of recipe.viceLandmark.columns) {
    box(p.w,2.49,p.d,p.x,1.30,p.z,m.yellow,"Loggia column");
    box(p.w+.12,.16,p.d+.12,p.x,.17,p.z,m.brick);
    box(p.w+.17,.15,p.d+.16,p.x,2.52,p.z,m.cream);
  }
  for(const x of cx){
    // Thick arches modeled as a light lintel above a clear walking passage.
    const radius=1.49, span=11;
    for(let i=0;i<span;i++){
      const a=i*Math.PI/span,b=(i+1)*Math.PI/span;
      const point=(angle,r)=>[Math.cos(angle)*r,Math.sin(angle)*r];
      face([point(a,radius),point(b,radius),point(b,radius-.18),point(a,radius-.18)],
        .24,x,1.18,rowZ-.10,i%3===1?m.cream:m.yellow,"Open arcade arch");
    }
  }
  box(10.96,.47,1.89,0,2.86,2.38,m.yellowDark);
  box(11.02,.13,1.98,0,3.126,2.38,m.cream);
  const roof=box(11.38,.15,1.08,0,3.16,3.25,tile,"Tiled loggia canopy");
  roof.rotation.x=.29;
  box(11.41,.075,.11,0,3.01,3.76,m.brick);
  for(const dx of [-3.40,0,3.40]) {
    box(.25,.135,.28,dx,2.577,rowZ-.23,m.warm);
    if(dx===0)pane(1.92,2.18,0,1.20,f+.076,m.jade,m.glass,m.turq);
    else pane(2.04,1.24,dx,1.54,f+.082,m.cream,m.glass,m.turq);
  }
  box(1.96,.09,.37,-3.40,.96,f+.20,m.jade,"Cafecito window ledge");
  label("CAFECITO",1.63,.225,-3.40,2.29,f+.17);
  board(recipe.signText,4.61,.61,0,5.21,f+.123,m.jade,"#fff2c6");
  box(4.15,.052,.042,0,4.87,f+.20,m.pink);
  // Outside domino tables only. No enterable rooms or minigame.
  for(const {w,d,x,z} of recipe.viceLandmark.dominoTables) {
    box(w,.084,d,x,.77,z,m.jade,"Patio domino table");
    for(const s of [-1,1]) {
      box(.10,.72,.10,x+s*.37,.384,z+.37,m.iron);
      box(.10,.72,.10,x+s*.37,.384,z-.37,m.iron);
      const chairZ=z+s*.74;
      box(.42,.057,.42,x,.432,chairZ,m.yellowDark);
      box(.43,.405,.063,x,.637,chairZ+s*.183,m.iron);
    }
    for(let i=0;i<6;i++) {
      const tile=box(.064,.025,.136,x+(i-2.5)*.106,.823,z+(i%2)*.12,m.cream);
      tile.rotation.y=i%2?-.43:.17;
      box(.018,.008,.018,x+(i-2.5)*.106,.839,z+(i%2)*.12+.031,m.shade);
    }
  }
  for(const x of [-5.64,5.64]) {
    taper(.29,.36,.39,x,.052,5.53,m.terra,8);
    taper(.36,.29,.06,x,.426,5.53,m.soil,8);
    for(const s of [-1,0,1])beam([x,.51,5.53],[x+s*.27,.99,5.56+s*.15],.14,.15,m.leaf);
    vents(h+.15,x*.70,z-1.66,m.brick,m.cream);
  }
  return g;
}
function bowling(recipe,textures) {
  const k=kit(recipe,textures);
  const {g,front:f,w,d,h,z,box,round,face,label,board,wrap,pave,pane,beam,taper,vents}=k;
  const m=k.material({blue:"#426d7d",dusk:"#2d4155",ink:"#242d42",gray:"#a3acaf",
    coral:"#dd6e64",cream:"#e8dcbd",chrome:"#bdbcb0",glass:["#476a7c",.15],
    turquoise:["#78f6cc",.72],pink:["#ff858e",.74],lemon:["#ffd273",.62],
    tire:"#343647",white:"#f7e7ce",red:"#ba434f"});
  pave("#a9b2ae");
  wrap(.09,.28,.04,m.dusk);
  wrap(0,h-.28,.28,m.blue,"Wide bowling hall");
  wrap(.15,.17,1.02,m.dusk);
  const fold=w/4;
  for(let i=0;i<4;i++){
    const x=(i-1.5)*fold,wd=fold/2;
    const profile=[[-wd,0],[-wd,.09],[wd,.70],[wd,0]];
    face(profile,d+.33,x,h-.071,z-d/2-.165,i%2?m.gray:m.chrome,"Folded bowling hall roof");
    const wt=Math.hypot(fold,.61);
    const cap=box(wt,.114,d+.53,x,h+.29,z,m.dusk);
    cap.rotation.z=Math.atan2(.61,fold);
    box(.095,.26,d+.53,x+wd,h+.63,z,m.gray);
  }
  for(const s of [-1,1]) {
    for(const x of [4.93,6.37,7.80]){
      pane(1.19,.79,s*x,1.89,f+.101,m.dusk,m.glass,m.turquoise);
      box(1.28,.09,.18,s*x,1.45,f+.106,m.cream);
    }
    for(const dz of [-2.97,-.94,1.09,3.12]) pane(1.33,.59,s*(w/2+.049),2.48,z+dz,m.ink,m.glass,m.lemon,s*Math.PI/2);
  }
  // Project the Googie shelter over the walk and repeat its upturned
  // profile in the transom instead of ending on a rectangular shopfront.
  const edge=f+2.54;
  face([[-4.45,0],[-3.71,.57],[2.76,.55],[4.92,1.12],[4.06,.19]],
    2.45,0,2.68,f+.083,m.coral,"Deep Googie boomerang canopy");
  beam([-4.41,2.72,edge],[4.08,2.90,edge],.072,.080,m.pink);
  beam([2.79,3.228,edge],[4.92,3.80,edge],.064,.080,m.turquoise);
  box(5.69,.025,2.28,0,.046,f+1.27,m.cream);
  face([[-2.72,.14],[2.72,.14],[2.72,2.78],[.91,2.43],[-2.72,2.30]],
    .115,0,0,f+.064,m.ink,"Angled bowling entry surround");
  face([[-2.54,.20],[2.54,.20],[2.54,2.63],[.91,2.31],[-2.54,2.19]],
    .052,0,0,f+.188,m.glass,"Stepped entry transom glass");
  for(const x of [-2.12,-1.09,-.36,.36,1.09,2.12]){
    const top=x>.91?2.31+(x-.91)*.195:2.19+(x+2.54)*.0348;
    box(.067,top-.20,.063,x,(top+.20)/2,f+.256,m.cream);
  }
  for(const x of [-.71,.71]){
    pane(.66,1.96,x,1.19,f+.224,m.cream,m.glass,m.turquoise);
    box(.054,.27,.082,x+Math.sign(x)*.23,1.11,f+.348,m.chrome);
  }
  beam([-2.58,2.19,f+.263],[.91,2.31,f+.263],.056,.06,m.chrome);
  beam([.91,2.31,f+.263],[2.54,2.63,f+.263],.056,.06,m.chrome);
  label("LANES",2.22,.295,-.21,2.986,edge+.037,"#fff2cb");
  const p=recipe.viceLandmark.signBase;
  round(p.w,p.d,.18,.32,p.x,.042,p.z,m.dusk);
  taper(.24,.19,2.40,p.x,.34,p.z,m.gray,10,"Bowling sign pylon");
  const pin=[[.27,0],[.52,.14],[.64,.71],[.54,1.30],[.33,1.82],[.26,2.11],[.29,2.31],[.39,2.62],[.34,2.92],[.18,3.08],[.07,3.15]];
  for(let i=1;i<pin.length;i++) {
    const [[a,y],[b,yy]]=[pin[i-1],pin[i]];
    taper(a,b,yy-y,p.x,2.60+y,p.z,i===6||i===8?m.red:m.white,14,"Oversized bowling pin");
  }
  const sz=p.z+.49;
  face([[-1.99,-.44],[-1.60,.49],[1.83,.54],[2.27,-.15],[1.60,-.58]],
    .20,p.x+.55,2.45,sz,m.ink,"Roadside bowling marquee");
  label(recipe.signText,3.44,.321,p.x+.60,2.52,sz+.22,"#fff0c3");
  label("BOWLING",2.05,.208,p.x+.54,2.12,sz+.224,"#86f5dc");
  for(let i=0;i<9;i++) box(.079,.074,.071,p.x-1.03+i*.384,2.88,sz+.21,i%2?m.pink:m.lemon);
  for(const x of [-4.3,4.3]){
    for(const s of [-1,1])box(.079,.012,2.32,x+s*.96,.065,f+2.63,m.cream);
    box(1.92,.012,.075,x,.066,f+1.47,m.cream);
  }
  vents(h+.18,4.5,z-2.93,m.ink,m.gray);
  return g;
}

function chapel(recipe,textures) {
  const k=kit(recipe,textures);
  const {g,x,w,d,h,z,front:f,back,box,round,face,label,board,wrap,pave,tiles,pane,arch,beam,taper}=k;
  const m=k.material({cream:"#ede0c0",ivory:"#fcf0d0",stucco:"#d4bd96",stone:"#b89977",
    roof:"#9e4c42",gable:"#af5e4b",walk:"#d0ad86",earth:"#8c7455",grass:"#7f8a59",
    wood:"#664d3e",dark:"#453f3c",ocean:["#4b797c",.16],shine:["#fac591",.45],
    brass:"#b99358",gray:"#adae98",iron:"#484b3f",sage:"#506a4f",leaf:"#71875b"});
  pave("#c6b797");
  const tiled=tiles("#a75945");
  wrap(.13,.23,.028,m.stone,"Chapel plinth");
  wrap(0,h-.20,.20,m.cream,"Spanish Revival nave");
  wrap(.16,.13,h-.13,m.ivory);
  const roofRise=1.62;
  face([[-w/2,0],[w/2,0],[0,roofRise]],d,x,h-.055,back,m.gable,"Nave gable");
  const angle=Math.atan2(roofRise,w/2);
  for(const s of [-1,1]) {
    const roof=box(Math.hypot(w/2,roofRise)+.29,.158,d+.62,x+s*w/4,h+roofRise*.50+.057,z,tiled,"Clay tile roof");
    roof.rotation.z=-s*angle;
    for(const dz of [-2.89,.03,2.73]) {
      const wx=x+s*(w/2+.041),wy=1.41;
      arch(.87,1.86,wx,wy,z+dz,.061,m.stone,"Arched chapel window",s*Math.PI/2);
      arch(.65,1.67,wx+s*.066,wy+.077,z+dz,.052,m.ocean,"Colored chapel glass",s*Math.PI/2);
      box(.051,1.27,.045,wx+s*.123,wy+.69,z+dz,m.ivory);
    }
    box(1.01,.12,d+.57,x+s*(w/2-.31),h-.008,z,m.roof);
  }
  box(.23,.13,d+.56,x,h+roofRise+.108,z,m.roof);
  arch(2.46,3.27,x,.12,f+.031,.17,m.ivory,"Scalloped chapel entry");
  arch(1.88,2.78,x,.163,f+.207,.08,m.wood,"Closed double wooden doors");
  box(.055,2.36,.054,x,1.37,f+.308,m.dark);
  for(const s of [-1,1]){
    for(const dx of [.20,.46,.72])box(.027,1.91,.035,x+s*dx,1.25,f+.301,m.gable);
    box(.071,.18,.078,x+s*.21,1.29,f+.318,m.brass);
    box(.111,.31,.17,x+s*1.53,2.17,f+.19,m.shine);
  }
  round(3.05,1.08,.17,.12,x,.035,f+.35,m.stone,"Chapel steps");
  round(2.83,.66,.17,.09,x,.15,f+.25,m.ivory);
  const circle=Array.from({length:12},(_,i)=>[Math.cos(i*Math.PI/6),Math.sin(i*Math.PI/6)]);
  face(circle.map(([u,v])=>[u*.55,v*.55]),.069,x,4.55,f+.039,m.ivory,"Rose window surround");
  face(circle.map(([u,v])=>[u*.43,v*.43]),.049,x,4.55,f+.112,m.ocean,"Rose window");
  for(let i=0;i<6;i++) {
    const a=i*Math.PI/3;
    beam([x,4.55,f+.168],[x+.42*Math.cos(a),4.55+.42*Math.sin(a),f+.168],.055,.047,m.stucco);
  }
  const cross=(x,y,z,w,h,m,name)=>{
    box(w*.24,h,.16,x,y+h/2,z,m,name);
    box(w,h*.18,.16,x,y+h*.64,z,m);
  };
  cross(x,h+roofRise+.126,f-.06,.64,.94,m.brass,"Nave ridge cross");

  const t=recipe.viceLandmark.tower, towerFront=t.z+t.d/2;
  box(t.w,6.40,t.d,t.x,3.24,t.z,m.cream,"Chapel bell tower");
  for(const yy of [.23,3.82,4.57,6.42])box(t.w+.19,.14,t.d+.20,t.x,yy,t.z,m.stone);
  for(const s of [-1,1]){
    arch(1.08,1.37,t.x+s*(t.w/2+.031),4.85,t.z,.087,m.ivory,"Bell tower side arch",s*Math.PI/2);
    arch(.86,1.22,t.x+s*(t.w/2+.13),4.87,t.z,.047,m.dark,"Bell tower recess",s*Math.PI/2);
  }
  arch(1.52,1.53,t.x,4.78,towerFront+.032,.086,m.ivory,"Open-looking belfry arch");
  arch(1.22,1.39,t.x,4.79,towerFront+.127,.054,m.dark);
  beam([t.x,6.05,towerFront+.212],[t.x,5.60,towerFront+.212],.095,.09,m.brass);
  taper(.39,.26,.31,t.x,5.26,towerFront+.203,m.brass,10,"Belfry bell");
  taper(.43,.38,.077,t.x,5.194,towerFront+.203,m.brass,10);
  taper(.078,.065,.12,t.x,5.12,towerFront+.204,m.dark,8);
  round(2.48,2.63,.26,.13,t.x,6.40,t.z,m.roof);
  taper(1.37,.987,.31,t.x,6.52,t.z,m.roof,8,"Terracotta cupola base");
  taper(.99,.68,.43,t.x,6.82,t.z,m.roof,8);
  taper(.69,.15,.51,t.x,7.24,t.z,m.gable,8,"Terracotta cupola");
  cross(t.x,7.72,t.z,.59,.85,m.brass,"Tower cross");
  board(recipe.signText,2.85,.35,t.x-.26,1.68,towerFront+.108,m.stucco,"#48382f");

  // Real gaps in short courtyard and cemetery walls, with no giant lot collider.
  const wall=(p,cemetery)=>{
    const {w,d,x,z}=p;
    box(w,cemetery?.71:.87,d,x,cemetery?.40:.48,z,m.stucco,"Low stone enclosure");
    box(w+.09,.075,d+.09,x,cemetery?.782:.948,z,m.ivory);
    if(d>1.0)for(let zz=z-d/2+.48;zz<z+d/2-.11;zz+=.64)
      box(.025,.28,.38,x+w/2+.009,.40,zz,m.stone);
  };
  recipe.viceLandmark.courtWalls.forEach(p=>wall(p,false));
  recipe.viceLandmark.cemeteryWalls.forEach(p=>wall(p,true));
  box(5.51,.019,9.21,6.28,.053,2.02,m.grass,"Cemetery greensward");
  box(1.62,.023,9.18,6.25,.068,2.15,m.walk,"Graveyard path");
  box(2.30,.018,5.72,x,.054,5.48,m.walk,"Chapel court walk");
  for(let i=0;i<11;i++) box(2.31,.012,.028,x,.066,2.85+i*.515,m.earth);
  for(const [i,p] of recipe.viceLandmark.graves.entries()){
    box(p.w,.11,p.d,p.x,.13,p.z,m.stone);
    box(p.w-.09,.071,p.d-.12,p.x,.216,p.z,m.gray);
    const nz=p.z-p.d*.32;
    if(i%3===1)cross(p.x,.248,nz,.42,.69,m.gray,"Cemetery cross");
    else arch(.52,.65,p.x,.25,nz-.09,.16,m.gray,"Weathered headstone");
    if(i%2===0) box(.16,.067,.14,p.x+.09,.28,p.z+.15,m.sage);
  }
  for(const [tx,tz] of [[-6.42,4.43],[.20,4.83],[8.55,-1.78],[8.57,4.34]]) {
    taper(.105,.08,1.81,tx,.05,tz,m.wood,7);
    taper(.50,.25,.64,tx,1.42,tz,m.sage,7);
    taper(.40,.035,1.37,tx,1.86,tz,m.leaf,7,"Court cypress");
  }
  return g;
}

const builders={badInfluence:nightclub,matineeVice:cinema,deepEndAquarium:aquarium,
  clubMarea:socialClub,splitDecisionLanes:bowling,santaPalomaChapel:chapel};

export function buildViceLandmark(recipe,textures=[]) {
  return builders[recipe.viceLandmarkKey](recipe,textures);
}
