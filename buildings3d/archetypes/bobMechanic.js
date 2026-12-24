import * as THREE from "three";
import { BOB_PERSONNEL_DOOR } from "../../shared/service-exterior-entries.js";
import { createWorldBox } from "../geometry.js";
import { createPixelMaterial } from "../textures.js";
import { createSignPanel, createSignLettering } from "../world-sign.js";

// A small 1970s Florida independent repair shop. All solid geometry stays
// inside the original workshop body; the left personnel entrance remains
// aligned with the existing mission/collection doorstep.
export function buildBobMechanic(recipe) {
  const g = new THREE.Group();
  const {width:w, depth:d, wallHeight:h} = recipe.commercial;
  const f = d/2, base=.13, top=base+h;
  g.userData.supportSize=[w,d];
  g.userData.fitFoundation=true;
  const m = createPixelMaterial, pal=recipe.palette;
  const plaster=m(pal.wall), ivory=m("#f8edcf"), teal=m(pal.roofTrim), dark=m("#293b3f"),
    brick=m("#a4513c"), gold=m("#deb06a"), concrete=m("#96938a"),
    roof=m(pal.roof), metal=m(pal.bayDoor), glass=m("#42616a"), reflection=m("#88a6a5"),
    rubber=m("#292c2d"), lamp=m("#ffe5b1",{emissive:"#ffc785",emissiveIntensity:.4});
  const box=(W,H,D,x,y,z,mat,name="")=>{const a=createWorldBox(W,H,D,mat);a.position.set(x,y,z);a.name=name;g.add(a);return a;};
  const sign=(txt,W,H,x,y,z,bg,ink="#fff0ce",yaw=0)=>{const s=createSignPanel(txt,W,H,{bgColor:bg,textColor:ink,depth:.07});s.position.set(x,y,z);s.rotation.y=yaw;g.add(s);};
  const letter=(txt,W,H,x,y,z,ink)=>{const s=createSignLettering(txt,W,H,{color:ink,depth:.02});s.position.set(x,y,z);g.add(s);};
  const slab=box(w+.12,base,d+.12,0,base/2,0,concrete,"Concrete plinth");slab.userData.footing="slab";
  box(w,h,d,0,base+h/2,0,plaster,"Workshop shell");
  box(w+.06,.55,.08,0,base+.275,f+.025,teal);
  box(w+.08,.085,.09,0,.74,f+.034,brick);
  box(w+.20,.19,d+.20,0,top+.02,0,teal,"Flat roof cornice");
  box(w+.28,.075,d+.24,0,top+.15,0,ivory);
  box(w-.20,.12,d-.20,0,top+.16,0,roof);
  // Stepped roadside fascia: a bold, readable name and understated trim.
  box(w-.28,.78,.30,0,top+.37,f-.23,teal,"Raised sign fascia");
  box(w-.15,.08,.39,0,top+.80,f-.23,ivory);
  box(w-1.06,.075,.37,0,top+.03,f-.18,brick);
  sign("BOB'S GARAGE",5.94,.68,.14,top+.39,f+.02,pal.signBg,pal.signText);
  // An old radial tire and hubcap logo, fixed to the fascia, no floating props.
  const tire=new THREE.Mesh(new THREE.TorusGeometry(.32,.105,6,14),rubber);
  tire.position.set(-3.45,top+.39,f+.075);g.add(tire);
  const hub=new THREE.Mesh(new THREE.CylinderGeometry(.225,.225,.10,12),metal);
  hub.rotation.x=Math.PI/2;hub.position.set(-3.45,top+.39,f+.11);g.add(hub);
  for(let i=0;i<5;i++){
    const a=i*Math.PI*2/5;
    const bolt=new THREE.Mesh(new THREE.CylinderGeometry(.032,.032,.035,6),dark);
    bolt.rotation.x=Math.PI/2;bolt.position.set(-3.45+Math.cos(a)*.137,top+.39+Math.sin(a)*.137,f+.176);g.add(bolt);
  }
  // A single full-sized roll-up service bay and separate glass-front office.
  const bx=-.45,bw=3.27,bh=2.55;
  box(bw+.25,bh+.15,.12,bx,base+bh/2,f+.046,dark,"Garage bay frame");
  box(bw,bh,.08,bx,base+bh/2,f+.12,metal,"Steel roll-up shutter");
  for(let y=.18;y<bh-.08;y+=.19)box(bw-.075,.029,.035,bx,base+y,f+.175,roof);
  box(bw-.09,.17,.054,bx,base+.12,f+.19,dark);
  box(.36,.048,.075,bx,base+.32,f+.21,dark);
  box(bw+.29,.16,.23,bx,base+bh+.10,f+.13,ivory);
  for(const x of [bx-bw/2-.20,bx+bw/2+.20]){
    box(.12,.56,.14,x,base+.28,f+.08,gold);
    for(const y of [.12,.37])box(.13,.09,.15,x,base+y,f+.095,dark);
  }
  // The actual pedestrian door shares the old mission's local x and +Z face.
  const doorX=w*BOB_PERSONNEL_DOOR.lateralFraction;
  box(.99,2.15,.10,doorX,base+1.075,f+.045,dark,"Personnel entrance frame");
  box(.85,2.03,.065,doorX,base+1.015,f+.105,teal);
  box(.65,.78,.025,doorX,base+1.38,f+.155,glass);
  box(.58,.044,.04,doorX,base+1.48,f+.176,reflection);
  box(.065,.20,.075,doorX+.30,base+.94,f+.18,gold);
  sign("OFFICE",.92,.24,doorX,base+2.30,f+.15,"#334b48");
  box(.60,.11,.18,doorX,base+2.58,f+.11,lamp);
  // Parts counter showroom window, sun-faded red trim and a tiny service list.
  const wx=2.78;
  box(1.83,1.34,.12,wx,base+1.58,f+.065,dark);
  box(1.68,1.19,.065,wx,base+1.58,f+.13,glass);
  for(const x of [wx-.28,wx+.28])box(.045,1.22,.045,x,base+1.58,f+.18,ivory);
  box(1.79,.07,.18,wx,base+.92,f+.14,ivory);
  box(.37,.14,.028,wx-.57,base+1.98,f+.172,reflection);
  sign("PARTS",1.66,.37,wx,base+2.46,f+.14,"#9c4837");
  letter("OIL  TIRES",1.51,.20,wx,base+.35,f+.109,"#fff0ce");
  // Side and back: small high workshop windows, lintels, painted kick plates.
  for(const side of [-1,1]){
    box(.08,.49,d-.08,side*(w/2+.025),base+.245,0,teal);
    box(.09,.08,d-.04,side*(w/2+.034),.74,0,brick);
    for(const z of [-1.58,.22]){
      box(.10,.77,1.26,side*(w/2+.022),base+2.10,z,dark);
      box(.045,.64,1.13,side*(w/2+.095),base+2.10,z,glass);
      box(.045,.68,.045,side*(w/2+.13),base+2.10,z,ivory);
      box(.14,.07,1.34,side*(w/2+.07),base+1.68,z,ivory);
    }
    sign("AUTO REPAIR",2.85,.42,side*(w/2+.075),base+2.82,-.01,"#334b48","#fff0ce",side*Math.PI/2);
  }
  box(w-.12,.53,.08,0,base+.265,-f-.025,teal);
  for(const x of [-2.18,2.18]){
    box(1.46,.67,.10,x,base+2.16,-f-.025,dark);
    box(1.31,.54,.06,x,base+2.16,-f-.095,glass);
    box(.05,.55,.04,x,base+2.16,-f-.135,ivory);
  }
  box(1.28,.40,.93,2.55,top+.42,-1.25,metal,"Rooftop air unit");
  for(let x=2.09;x<3.07;x+=.17)box(.06,.28,.045,x,top+.42,-.76,dark);
  box(2.20,.11,1.13,-.95,top+.28,-.65,dark,"Workshop skylight curb");
  box(2.04,.15,.97,-.95,top+.39,-.65,glass);
  for(const x of [-1.50,-.95,-.40])box(.042,.18,1.02,x,top+.41,-.65,metal);
  return g;
}
