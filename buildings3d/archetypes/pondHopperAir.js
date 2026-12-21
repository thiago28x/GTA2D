import { addWaterContacts } from "../water-contact.js";
import * as THREE from "three";
import { buildSpecialVehicle } from "../../cars3d/special-vehicles.js";
import { POND_HOPPER_AIR, POND_HOPPER_HANGARS } from "../../shared/pond-hopper-air.js";
import { OCEAN_SURFACE_Y } from "../../shared/island-math.js";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createSignPanel } from "../world-sign.js";

const finish = color => new THREE.MeshLambertMaterial({color, flatShading:true});

export function buildPondHopperAir(recipe) {
  const root = new THREE.Group();
  const site = POND_HOPPER_AIR;
  root.userData.supportSize = [site.width,site.apronDepth,0,site.apronZ];
  // No grade lifting: the decorative aircraft and pilings use the regular
  // pier and ocean elevations. Place this preset with the apron inland.
  const concrete=finish("#bdb6a4"), stripe=finish("#faf0be"), ochre=finish("#e7a14c"),
    blue=finish("#366d77"), faded=finish("#7b9b9e"), zinc=finish("#a5b6b3"),
    pale=finish("#e8dbc2"), dark=finish("#263b49"), glass=finish("#437d8b"),
    rust=finish("#a25c43"), steel=finish("#536269"), wood=finish("#80583c"),
    boardA=finish("#ad805c"), boardB=finish("#987253"), rope=finish("#efd198"),
    orange=finish("#ee773a"), white=finish("#f4e9c9"), algae=finish("#587360"),
    bark=finish("#9a7350"), leafA=finish("#508754"), leafB=finish("#87a361");
  const v=(x,y,z)=>new THREE.Vector3(x,y,z);
  function mesh(g,mat,x=0,y=0,z=0,name=""){
    const m=new THREE.Mesh(g,mat);m.name=name;m.position.set(x,y,z);
    m.castShadow=m.receiveShadow=true;root.add(m);return m;
  }
  function box(w,h,d,x,y,z,mat,name=""){
    const m=createWorldBox(w,h,d,mat);m.name=name;m.position.set(x,y,z);root.add(m);return m;
  }
  function beam(a,b,w,mat,name="",depth=w){
    const axis=b.clone().sub(a), mid=a.clone().lerp(b,.5);
    const m=box(w,axis.length(),depth,mid.x,mid.y,mid.z,mat,name);
    m.quaternion.setFromUnitVectors(v(0,1,0),axis.normalize());return m;
  }
  function sign(s,w,h,x,y,z,bg,fg,back=false){
    const m=createSignPanel(s,w,h,{bgColor:bg,textColor:fg,compact:true});
    m.position.set(x,y,z);if(back)m.rotation.y=Math.PI;
    root.add(m);return m;
  }
  // Corrugation and dock boards reuse one painted box in both the Studio and world
  // without moving the apron, deck heights, or any separately authored collision.
  const repeats=[];
  function trim(w,h,d,x,y,z,mat,roll=0){
    repeats.push({w,h,d,x,y,z,color:mat.color,roll});
  }
  function addRepeats(){
    const instances=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),finish("#ffffff"),repeats.length);
    const matrix=new THREE.Matrix4(), orientation=new THREE.Quaternion(), axis=v(0,0,1);
    const point=v(0,0,0), size=v(0,0,0);
    repeats.forEach(({w,h,d,x,y,z,color,roll},i)=>{
      matrix.compose(point.set(x,y,z),orientation.setFromAxisAngle(axis,roll),size.set(w,h,d));
      instances.setMatrixAt(i,matrix);
      instances.setColorAt(i,color);
    });
    instances.name="Pond Hopper batched roof ribs, door slats and dock planks";
    instances.castShadow=instances.receiveShadow=true;
    instances.computeBoundingBox();
    instances.computeBoundingSphere();
    root.add(instances);
  }
  function gable(w,h,d,x,y,z,mat){
    const shape=new THREE.Shape();
    shape.moveTo(-w/2,0);shape.lineTo(w/2,0);shape.lineTo(0,h);shape.closePath();
    const geo=new THREE.ExtrudeGeometry(shape,{depth:d,bevelEnabled:false});
    geo.translate(0,0,-d/2);
    return mesh(geo,mat,x,y,z,"Corrugated roof gable");
  }

  const apron=createGroundPad(site.width,.10,site.apronDepth,concrete,2.1);
  apron.position.set(0,-.025,site.apronZ);
  apron.userData.keepPad=true;root.add(apron);
  const lip=box(site.width,.13,.42,0,-.015,site.shoreZ+.22,zinc,"Seawall coping");
  lip.receiveShadow=true;
  box(site.width,.83,.34,0,-.43,site.shoreZ+.13,steel,"Seawall face");
  // Open center walk and painted parking on the landside apron.
  for(const s of [-1,1]){
    for(let i=0;i<3;i++)box(.088,.018,2.5,s*(2.26+i*2.05),.040,5.84,stripe);
    box(4.10,.018,.09,s*4.31,.041,7.10,stripe);
  }
  for(let i=0;i<5;i++)box(.73,.018,.19,0,.043,1.12+i*.78,stripe);

  for(const [n,{x,z,w,d,h}] of POND_HOPPER_HANGARS.entries()){
    const facade=n?blue:faded, roof=n?zinc:blue, front=z+d/2, back=z-d/2, peak=.82;
    box(w,h,d,x,h/2,z,facade,"Hangar shell");
    box(w+.08,.14,d+.08,x,.08,z,dark);
    gable(w,peak,d,x,h,z,facade);
    const hw=w/2+.21, tilt=Math.atan2(peak,hw), run=Math.hypot(hw,peak);
    for(const s of [-1,1]){
      box(run,.112,d+.46,x+s*hw/2,h+peak/2+.026,z,roof).rotation.z=-s*tilt;
      for(let j=0;j<14;j++){
        trim(run,.044,.055,x+s*hw/2,h+peak/2+.092,z-d*.49+j*d*.98/13,n?faded:zinc,-s*tilt);
      }
      const edgeX=x+s*(w/2+.016);
      for(let j=0;j<12;j++)trim(.054,h-.24,.102,edgeX,h/2,z-d*.46+j*d*.92/11,n?faded:zinc);
    }
    box(.15,.105,d+.52,x,h+peak+.111,z,ochre,"Roof ridge");
    box(w+.04,.13,.20,x,h-.12,front+.036,ochre);
    box(w+.04,.12,.20,x,h-.12,back-.036,ochre);
    for(const s of [-1,1]){
      box(.14,h-.14,.18,x+s*(w/2-.08),h/2,front,steel);
      box(.14,h-.14,.18,x+s*(w/2-.08),h/2,back,steel);
    }
    const doorX=x+(n?-.25:.20),doorW=w*.70;
    box(doorW+.25,h*.79,.13,doorX,h*.395,front+.064,dark);
    box(doorW,h*.73,.099,doorX,h*.38,front+.138,n?faded:pale,"Rolled hangar door");
    for(let j=1;j<=9;j++)trim(doorW,.044,.042,doorX,h*.071*j,front+.201,n?steel:zinc);
    box(doorW,.094,.041,doorX,.20,front+.213,steel);
    box(.11,h*.70,.064,doorX,h*.379,front+.21,steel);
    box(.29,.067,.082,doorX+.14,1.07,front+.26,ochre);
    box(1.43,.85,.067,x,h*.53,back-.06,dark);
    box(1.26,.68,.078,x,h*.53,back-.104,glass);
    box(.05,.70,.052,x,h*.53,back-.158,zinc);
    sign(n?"HANGAR 02":"HANGAR 01",w*.49,.40,x,h+.28,front+.16,"#29464d","#f9e5a5");
    sign(n?"FUEL & SERVICE":"FLOAT CHECK",w*.67,.38,x,h+.27,back-.17,"#29464d","#f9e5a5",true);
    for(const s of [-1,1])box(.17,.23,.21,x+s*(w*.39),2.0,front+.16,ochre);
  }
  // High airfield sign spans the center, with clearance below it.
  for(const x of [-1.31,1.31])box(.15,3.06,.16,x,1.53,4.55,steel,"Marquee post");
  box(6.27,1.00,.21,0,3.23,4.55,dark,"Marquee body");
  sign("POND HOPPER AIR",6.08,.86,0,3.23,4.674,"#19323e","#ffebac");
  sign("POND HOPPER AIR",6.08,.86,0,3.23,4.426,"#19323e","#ffebac",true);
  sign("FLOATPLANE SERVICE",3.35,.33,0,2.61,4.651,"#30636b","#fff4ca");
  // Dock top is the same -0.06 m as the standard wooden pier.
  const {x:dx,z:dz,w:dw,d:dd}=site.dock;
  box(dw,.13,dd,dx,-.178,dz,wood,"Dock stringers");
  const count=Math.ceil(dd/.31);
  for(let i=0;i<count;i++){
    trim(dw,.065,dd/count-.014,dx,-.093,dz-dd/2+(i+.5)*dd/count,i%3?boardA:boardB);
  }
  const supports = [];
  for(const s of [-1,1])for(const z of [-2.52,-4.71,-6.86,-8.27]){
    const x=dx+s*(dw/2-.14);
    supports.push({ x, z, width: .21, depth: .21, top: .155, bottom: -1.595 });
    box(.21,1.75,.21,x,-.72,z,wood,"Driven timber pile");
    box(.223,.18,.223,x,OCEAN_SURFACE_Y+.025,z,algae);
    if(z===-4.71||z===-8.27){
      box(.15,.11,.19,x,.009,z,steel,"Mooring cleat");
      box(.23,.054,.075,x,.066,z,steel);
    }
  }
  box(dw,.075,.86,dx,-.045,site.shoreZ+.19,boardA,"Flush access bridge");
  for(let i=0;i<4;i++)box(.18,.022,.23,dx-.42+i*.28,.014,site.shoreZ+.53,ochre);
  addWaterContacts(root, supports);
  sign("FLOAT DOCK",2.08,.39,2.08,.79,-1.26,"#264e59","#fff0bc",true);
  box(.12,1.10,.12,2.07,.55,-1.17,wood);

  // No entity or rotor animation is registered for the tied-up aircraft.
  const plane=buildSpecialVehicle("seaplane").group;
  plane.name="Moored static seaplane";
  plane.position.set(site.plane.x,OCEAN_SURFACE_Y-site.plane.floatline,site.plane.z);
  root.add(plane);
  const tie1=v(dx+dw/2-.1,.09,-4.71),tie2=v(dx+dw/2-.1,.09,-6.86);
  beam(tie1,v(1.90,-.49,-5.23),.033,rope,"Forward mooring line");
  beam(tie2,v(1.91,-.52,-6.81),.033,rope,"Aft mooring line");
  for(const z of [-5.0,-6.56]){
    mesh(new THREE.CylinderGeometry(.11,.11,.32,7),dark,1.15,-.21,z,"Dock bumper");
  }

  // Angled spar supports and orange-striped cloth wrapping the palm crown.
  const px=site.palm.x,pz=site.palm.z;
  const steps=[[px,.03,pz],[px-.13,1.13,pz+.20],[px-.43,2.34,pz+.25],[px-.75,3.37,pz+.17]];
  for(let j=1;j<steps.length;j++)beam(v(...steps[j-1]),v(...steps[j]),.32-j*.04,bark,"Bent palm trunk");
  const center=v(...steps.at(-1));
  for(let i=0;i<9;i++) {
    const a=Math.PI*2*i/9, dx=Math.cos(a),dz=Math.sin(a), span=1.37+(i%3)*.16;
    const reach=center.clone().add(v(dx*span,-.43+(i%2)*.20,dz*span));
    const lift=center.clone().lerp(reach,.50).add(v(0,.36,0));
    const side=v(-dz*.28,0,dx*.28);
    const verts=[center,lift.clone().add(side),lift, lift,lift.clone().add(side),reach,
      center,lift,lift.clone().sub(side),lift,lift.clone().sub(side),reach];
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.Float32BufferAttribute(verts.flatMap(p=>p.toArray()),3));g.computeVertexNormals();
    const mat=(i%2?leafA:leafB).clone();mat.side=THREE.DoubleSide;
    mesh(g,mat,0,0,0,"Palm frond");
  }
  const poleX=px-1.59,poleZ=pz+.04;
  box(.083,3.58,.083,poleX,1.79,poleZ,steel,"Bent windsock mast");
  const ring=mesh(new THREE.TorusGeometry(.205,.047,6,11),orange,poleX+.10,3.52,poleZ,"Windsock hoop");
  ring.rotation.y=Math.PI/2;
  const cloth=[[poleX+.115,3.52,poleZ],[px-.99,3.52,pz+.10],[px-.69,3.37,pz+.14],
    [px-.53,3.04,pz+.28],[px-.70,2.86,pz+.32]];
  for(let i=1;i<cloth.length;i++){
    const a=v(...cloth[i-1]),b=v(...cloth[i]),d=b.clone().sub(a), mid=a.clone().lerp(b,.5);
    const m=mesh(new THREE.CylinderGeometry(.197-i*.032,.231-i*.032,d.length()+.02,7,1,true),
      i%2?orange:white,mid.x,mid.y,mid.z,"Tangled windsock cloth");
    m.quaternion.setFromUnitVectors(v(0,1,0),d.normalize());
  }
  // Studio supplies context only; the actual island renders its own ocean.
  if(recipe.studioPreview){
    const water=box(site.width,.035,8.66,0,OCEAN_SURFACE_Y-.018,site.shoreZ-4.33,finish("#368ba0"),"Studio water");
    water.castShadow=false;
    const ripple=finish("#63abb1");
    for(const [x,z,w] of [[-5.2,-3.4,1.34],[-7,-5.3,.91],[-3.9,-7.1,1.36],[5.3,-8.7,.85],[7.4,-5.76,1.11],[-2.1,-8.45,.84],[6.8,-3.35,.71]]){
      const fleck=box(w,.011,.036,x,OCEAN_SURFACE_Y+.009,z,ripple);fleck.castShadow=false;
    }
  }
  addRepeats();
  return root;
}
