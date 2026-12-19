import * as THREE from "three";
import { FLAMINGO_TURF } from "../../shared/flamingo-turf.js";
import { createGroundPad, createWorldBox } from "../geometry.js";
import { createSignPanel } from "../world-sign.js";

const matte = color => new THREE.MeshLambertMaterial({color,flatShading:true});
const up = new THREE.Vector3(0,1,0);

export function buildFlamingoTurf() {
  const {lotWidth:w,lotDepth:d,yardDepth,yardZ,fence,flock,gold}=FLAMINGO_TURF;
  const g=new THREE.Group();
  g.userData.supportSize=[w,d,0,0];
  g.userData.fitFoundation=true;
  const sidewalk=matte("#c6bcaa"), seam=matte("#a9a08f"), border=matte("#a4614c"),
    tidy=matte("#6d9d43"), tidyLight=matte("#79a74a"), tidyDark=matte("#638f40"),
    dry=matte("#969d55"), dryA=matte("#a1a15d"), dryB=matte("#8c9250"),
    gap=matte("#766046"), fencePaint=matte("#eee2c7"), fenceShade=matte("#c7bd9f"),
    steel=matte("#9c8075"), eyeWhite=matte("#fff3d5"), ink=matte("#262936"),
    tile=matte("#684b31");
  const pink={
    neck:matte("#f881b8"), body:matte("#f76dac"), wing:matte("#cf437c"),
    sheen:matte("#ffc0d6"), tail:matte("#e1589a"), beak:matte("#f4caa2"),
    leg:matte("#c74f79"),
  };
  const brass={
    neck:matte("#edb745"), body:matte("#e6a52c"), wing:matte("#be7819"),
    sheen:matte("#ffe58e"), tail:matte("#d29020"), beak:matte("#fcdd77"),
    leg:matte("#ae7b2d"),
  };
  function mesh(geometry, material, x,y,z,name="",parent=g) {
    const m=new THREE.Mesh(geometry,material);
    m.position.set(x,y,z);m.name=name;m.castShadow=m.receiveShadow=true;parent.add(m);return m;
  }
  const box=(x,y,z,bw,h,bd,m,n,p)=>mesh(new THREE.BoxGeometry(bw,h,bd),m,x,y,z,n,p);
  const line=(a,b,r1,r2,mat,name,parent,segments=5)=>{
    const v0=new THREE.Vector3(...a),v1=new THREE.Vector3(...b),v=new THREE.Vector3().subVectors(v1,v0);
    const center=v0.clone().addScaledVector(v,.5);
    const m=mesh(new THREE.CylinderGeometry(r2,r1,v.length(),segments),mat,...center.toArray(),name,parent);
    m.quaternion.setFromUnitVectors(up,v.normalize());return m;
  };
  const bead=(x,y,z,sx,sy,sz,m,n,p,detail=0)=>{
    const b=mesh(new THREE.IcosahedronGeometry(1,detail),m,x,y,z,n,p);
    b.scale.set(sx,sy,sz);return b;
  };
  function plaque(text,x,y,z,bg,fg) {
    const panel=createSignPanel(text,.91,.25,{bgColor:bg,textColor:fg,depth:.035,compact:true});
    panel.position.set(x,y,z); panel.name=text;g.add(panel);return panel;
  }

  const pad=createGroundPad(w,.092,d,sidewalk,.66);
  pad.position.y=-.043;pad.name="Flush twin-yard sidewalk pad";
  pad.userData.keepPad=true;g.add(pad);
  for(const ix of [-1,1]) {
    const c=ix<0?tidy:dry;
    const x=ix*2.397;
    box(x,.016,yardZ,4.61,.039,yardDepth,c,
      ix<0?"Trimmed pink flock lawn":"Dry gold challenger lawn").castShadow=false;
    for(let z=-2;z<=1.58;z+=.565)
      box(x,.038,z,4.58,.004,.275,ix<0?tidyLight:dryA,"Mowing stripe").castShadow=false;
    for(let j=0;j<16;j++){
      const px=x+(Math.sin(j*5.4)+.021*j)*1.56,pz=-.41+Math.sin(j*1.85)*1.83;
      const p=box(px,.041,pz,.13+(j%4)*.065,.005,.061+(j%3)*.038,
        ix<0?tidyDark:dryB,"Scattered lawn fleck");
      p.rotation.y=j*.56;p.castShadow=false;
    }
    for(let j=0;j<16;j++){
      box(ix*(.16+j*.289),.035,1.853,.251,.054,.126,border,"Recessed yard edging").castShadow=false;
    }
  }
  for(const x of [-3.65,-2.25,-.82,.60,2.04,3.49])
    box(x,.009,2.244,.018,.012,1.001,seam,"Sidewalk expansion joint").castShadow=false;
  box(0,.029,fence[1],.14,.055,fence[3],gap,"Shared lot line");

  // White shared picket fence. It stops before the public sidewalk.
  const [fx,fz,,fd]=fence;
  for(const y of [.283,.626])
    box(fx,y,fz,.076,.083,fd,fenceShade,"Picket fence rail");
  for(let j=0;j<19;j++) {
    const z=fz+(j-9)*.204;
    const h=j%9===0?.966:.845;
    box(fx,h*.49,z,.088,h*.956,.121,fencePaint,"Painted white picket");
    const cap=mesh(new THREE.ConeGeometry(.083,.133,4),fencePaint,fx,h+.020,z,"Picket point");
    cap.rotation.y=Math.PI*.25;cap.scale.x=.77;
  }
  for(const z of [fz-1.81,fz,fz+1.81])
    box(fx,.481,z,.171,.935,.181,fenceShade,"Fence post");

  function lawnBird(x,z,heading,scale,material,index,isGold=false) {
    const bird=new THREE.Group();bird.position.set(x,.045,z);bird.rotation.y=heading;
    bird.scale.setScalar(scale);bird.name=isGold?"Gold lawn flamingo — the challenger":`Pink lawn flamingo ${index+1}`;
    g.add(bird);
    // Wire stakes and the lifted zigzag leg read like plastic lawn ornaments.
    line([-.10,-.026,-.043],[-.075,.635,-.041],.026,.023,material.leg,"Straight wire leg",bird);
    line([.07,.015,.072],[.062,.372,.072],.024,.020,material.leg,"Second wire stake",bird);
    line([.062,.34,.072],[.191,.439,.069],.026,.022,material.leg,"Bent wire leg",bird);
    line([.191,.439,.069],[.105,.620,.067],.022,.022,material.leg,"Bent wire leg",bird);
    box(-.116,.015,-.046,.145,.039,.073,steel,"Stake foot",bird);
    bead(-.015,.639,0,.405,.213,.18,material.body,"Faceted molded body",bird,1);
    const tail=bead(-.331,.680,0,.247,.092,.12,material.tail,"Tapered tail",bird);
    tail.rotation.z=-.31;
    for(const side of [-1,1]) {
      const wing=bead(-.103,.664,.129*side,.279,.130,.093,material.wing,"Stamped feather plate",bird);
      wing.rotation.z=-.15;
      const shine=bead(-.052,.729,.193*side,.167,.043,.021,material.sheen,"Molded highlight",bird);
      shine.rotation.z=-.12;
    }
    const neck=new THREE.CatmullRomCurve3([
      [.226,.663,0],[.366,.815,0],[.375,.975,0],[.303,1.098,0],[.343,1.235,0],[.456,1.294,0],
    ].map(p=>new THREE.Vector3(...p)),false,"centripetal");
    mesh(new THREE.TubeGeometry(neck,10,.064,6,false),material.neck,0,0,0,"S-neck",bird);
    bead(.475,1.288,0,.151,.114,.091,material.neck,"Head",bird,1);
    line([.539,1.279,0],[.671,1.251,0],.068,.048,material.beak,"Pale beak",bird);
    line([.665,1.252,0],[.738,1.179,0],.049,.010,ink,"Black bent bill tip",bird);
    for(const s of [-1,1]){
      bead(.505,1.313,.080*s,.048,.046,.021,eyeWhite,"Eye",bird);
      bead(.519,1.316,.094*s,.027,.028,.016,ink,"Pupil",bird);
    }
  }
  flock.forEach(([x,z,heading,scale],i)=>lawnBird(x,z,heading,scale,pink,i));
  lawnBird(...gold,Math.PI,1.11,brass,0,true);

  // A straight-backed lawn guild vs. its single gilded holdout.
  box(-3.72,.113,1.20,.73,.19,.14,tile,"Pink yard plaque stake");
  box(3.60,.113,1.20,.73,.19,.14,tile,"Gold yard plaque stake");
  plaque("FLOCK ONLY",-3.72,.286,1.25,"#83305b","#ffe3d9");
  plaque("MY LAWN",3.60,.286,1.25,"#835d24","#fff0ad");
  return g;
}
