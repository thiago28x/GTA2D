import * as THREE from "three";
import { SUNSHINE_STUNT_LOT, STUNT_FRONTS, STUNT_PROPS, stuntBraceXs } from "../../shared/sunshine-stunt-lot.js";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createSignPanel } from "../world-sign.js";

const surface=color=>new THREE.MeshLambertMaterial({color,flatShading:true});

export function buildSunshineStuntLot() {
  const root=new THREE.Group();
  const {width,depth,braceRun}=SUNSHINE_STUNT_LOT;
  root.userData.supportSize=[width,depth,0,0];
  root.userData.fitFoundation=true;
  const sand=surface("#c5ae8b"), street=surface("#424c5c"), dark=surface("#203248"),
    cream=surface("#ffe4ac"), windows=surface("#29445e"), glass=surface("#79bfc9"),
    pink=surface("#e67c85"), aqua=surface("#459f9b"), yellow=surface("#efb656"),
    plywood=surface("#b18057"), timber=surface("#694523"), ribs=surface("#d69d5f"),
    silver=surface("#778da2"), white=surface("#f9e7c5"), red=surface("#e45a49"), tape=surface("#f2be48"), black=surface("#302d37");
  const vec=(x,y,z)=>new THREE.Vector3(x,y,z);
  const box=(w,h,d,x,y,z,mat,name)=>{
    const mesh=createWorldBox(w,h,d,mat);
    mesh.position.set(x,y,z);
    if(name)mesh.name=name;
    root.add(mesh);return mesh;
  };
  const post=(a,b,thick,mat,name)=>{
    const axis=b.clone().sub(a);
    const mid=a.clone().lerp(b,.5);
    const m=box(thick,axis.length(),thick,mid.x,mid.y,mid.z,mat,name);
    m.quaternion.setFromUnitVectors(vec(0,1,0),axis.normalize());return m;
  };
  const sign=(s,w,h,x,y,z,bg,fg,reverse=false)=>{
    const m=createSignPanel(s,w,h,{bgColor:bg,textColor:fg,compact:true});
    m.position.set(x,y,z);if(reverse)m.rotation.y=Math.PI;
    root.add(m);return m;
  };
  const poly=(geo,mat,x,y,z)=>{
    const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;root.add(m);return m;
  };
  const pad=createGroundPad(width,.09,depth,sand,2.3);
  pad.position.y=-.025;pad.userData.keepPad=true;pad.name="Soundstage lot";root.add(pad);
  box(width-.13,.024,4.8,0,.035,3.41,street,"Fake street");
  box(23.35,.056,1.35,0,.061,.11,white,"Painted-sidewalk apron");
  box(width-.13,.023,.08,0,.053,5.77,cream);
  for(let i=-5;i<=5;i++)box(1.14,.013,.059,i*2.4,.053,3.35,cream);
  for(const x of [-11.57,11.57]){
    for(let i=0;i<5;i++)box(.33,.014,.71,x-.64+.32*i,.054,1.85,cream);
  }
  // Three flat scenic walls. All face the fake street; there are no rear rooms.
  for(const [idx,p] of STUNT_FRONTS.entries()){
    const {x,z,w,h,kind}=p,front=z+.186, back=z-.201;
    const wall=[aqua,pink,yellow][idx],band=[yellow,cream,red][idx];
    box(w,h,.33,x,h/2,z,plywood,"Bare plywood scenic wall");
    box(w-.08,h-.1,.042,x,h/2,front-.012,wall,"Painted false front");
    box(w+.17,.18,.34,x,h-.18,front-.04,band,"False parapet lip");
    box(w+.1,.13,.27,x,.13,front-.015,band);
    box(w+.16,.11,.26,x,2.32,front-.01,cream);
    const count=kind==="hotel"?4:3;
    for(let j=0;j<count;j++){
      const wx=x+(j-(count-1)/2)*(w/(count+.54));
      const window=(wy,ww,hh)=>{
        box(ww+.14,hh+.14,.06,wx,wy,front+.012,cream);
        box(ww,hh,.064,wx,wy,front+.043,windows);
        box(.08,hh-.05,.032,wx,wy,front+.10,glass);
        box(ww-.03,.062,.022,wx,wy-.16,front+.107,glass);
      };
      window(3.18,kind==="hotel"?.79:1.25,.98);
      if(kind==="hotel")window(4.69,.79,1.08);
    }
    box(2.06,1.90,.060,x,.99,front+.018,cream);
    box(1.81,1.76,.082,x,.94,front+.067,dark);
    box(.063,1.70,.037,x,.94,front+.134,silver);
    for(const s of [-1,1]){
      const xx=x+s*w*.31;
      box(1.12,1.42,.075,xx,.99,front+.057,windows);
      box(1.13,.070,.08,xx,.34,front+.088,glass);
      box(.081,.073,.075,x+s*.19,.91,front+.142,white);
    }
    if(kind!=="hotel"){
      for(let j=0;j<10;j++)box(w*.073,.13,.61,x+((j-4.5)*w*.073),2.22,front+.29,j%2?band:cream);
    }else{
      box(.28,1.01,.48,x,6.15,front+.15,cream);
      box(4.7,.23,.28,x,5.76,front+.12,cream);
    }
    const frontLabel=["STUDIO DINER","HOTEL MIRAGE","PAINTED MARKET"][idx];
    sign(frontLabel,w*.82,.53,x,kind==="hotel"?5.70:4.19,front+.17,"#21384a","#fff0cb");
    // Sheet joins, screw heads and exaggerated triangular timber jacks on the backstage side.
    for(const frac of [-.26,0,.26]){
      box(.038,h-.09,.048,x+w*frac,h/2,back, timber);
      for(let k=0;k<5;k++) box(.073,.058,.03,x+w*frac+.11,.35+k*(h-.7)/4,back-.031,cream);
    }
    for(const bx of stuntBraceXs(p)){
      const tip=vec(bx,h*.90,z-.30), heel=vec(bx,.19,z-braceRun-.12);
      box(.21,h*.94,.23,bx,h*.47,z-.23,timber);
      box(.25,.12,braceRun+.3,bx,.11,z-braceRun/2-.15,timber);
      post(heel,tip,.21,timber,"Exposed diagonal stage jack");
      post(vec(bx,1.14,z-.30),vec(bx,1.14,z-braceRun*.78),.13,ribs,"Stage jack tie");
      box(.36,.13,.32,bx,.09,z-braceRun-.13,black);
      box(.27,.064,.19,bx,.19,z-braceRun-.24,tape);
    }
    sign(["JUST PLYWOOD","NOT A REAL HOTEL","THAT SIDE IS FAKE"][idx],w*.67,.55,x,h-.77,back-.13,"#633f2b","#fff0d3",true);
  }
  // Freestanding, oversized clapperboard and small film camera on the foreground apron.
  for(const p of STUNT_PROPS.slice(0,2))box(p.w,2.94,p.d,p.x,1.51,p.z,dark);
  const marqueeX=(STUNT_PROPS[0].x+STUNT_PROPS[1].x)/2;
  sign("SUNSHINE",5.16,.68,marqueeX,3.04,6.01,"#22354a","#ffe295");
  sign("STUNT LOT",5.16,.66,marqueeX,2.37,6.01,"#22354a","#fff1cf");
  const clapper=box(5.3,.44,.25,marqueeX,3.69,5.88,dark,"Giant clapperboard");
  clapper.rotation.z=.11;
  for(let j=0;j<7;j++){
    const x=marqueeX-2.12+j*.71;
    const stripe=box(.33,.432,.037,x,3.69+(x-marqueeX)*.11,6.008,j%2?cream:dark);
    stripe.rotation.z=-.39;
  }
  const camera=STUNT_PROPS[2];
  for(const [a,b] of [[-.41,-.32],[.41,-.32],[0,.43]])post(vec(camera.x+a,.06,camera.z+b),vec(camera.x,1.19,camera.z),.11,silver);
  box(.61,.55,.70,camera.x,1.44,camera.z,dark,"Film camera");
  const lens=poly(new THREE.CylinderGeometry(.19,.23,.32,8),black,camera.x,1.47,camera.z-.47);
  lens.rotation.x=Math.PI/2;
  for(const dx of [-.17,.17]){
    const reel=poly(new THREE.CylinderGeometry(.22,.22,.09,9),silver,camera.x+dx,1.82,camera.z+.13);
    reel.rotation.z=Math.PI/2;
  }
  box(.69,.02,.07,camera.x, .055,camera.z+1.15,tape);
  box(.07,.02,.46,camera.x, .056,camera.z+1.15,tape);
  // The rear punchlines deserve their own angle. All props stay off the public center walk.
  const rain=STUNT_PROPS[3],crate=STUNT_PROPS[4];
  box(2.36,.18,1.12,rain.x,.16,rain.z,black,"Rain rig dolly");
  poly(new THREE.CylinderGeometry(.54,.57,1.14,9),aqua,rain.x-.64,.82,rain.z);
  poly(new THREE.TorusGeometry(.32,.083,6,11),yellow,rain.x+.61,.91,rain.z-.40).rotation.y=.1;
  post(vec(rain.x+.61,.29,rain.z),vec(rain.x+.61,1.55,rain.z),.14,silver);
  sign("RAIN MACHINE",2.43,.49,rain.x,1.74,rain.z-.61,"#274756","#fff2c7",true);
  box(1.96,.96,1.40,crate.x,.53,crate.z,plywood,"Prop crate");
  for(const s of [-1,1])box(.12,.99,1.44,crate.x+s*.64,.53,crate.z,ribs);
  sign("FOAM BRICKS",1.88,.39,crate.x,.67,crate.z-.75,"#65432d","#fff0c6",true);
  return root;
}
