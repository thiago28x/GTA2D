import * as THREE from "three";
import { REFERENCE_CAR_SPECS } from "../cars3d/reference-specs.js";
import { addElCaminoLamps, createElCaminoBody } from "../cars3d/el-camino.js";
import { shadeHex } from "../cars3d/textures.js";
import { buildShowWheels, disposeShowMeshes } from "../cars3d/show-models/coachwork.js";

const spec = REFERENCE_CAR_SPECS.elCamino;
const sides = [-1, 1];
const material = (color,extra={}) => new THREE.MeshStandardMaterial({color,roughness:.54,...extra});
const add = (parent,geometry,mat,x=0,y=0,z=0) => {
  const mesh = new THREE.Mesh(geometry,mat);
  mesh.position.set(x,y,z);
  parent.add(mesh);
  return mesh;
};
const box = (parent,mat,w,h,d,x,y,z) => add(parent,new THREE.BoxGeometry(w,h,d),mat,x,y,z);
function bar(parent,mat,r,a,b){
  const from=new THREE.Vector3(...a),to=new THREE.Vector3(...b);
  const axis=to.clone().sub(from),mid=from.lerp(to,.5);
  const mesh=add(parent,new THREE.CylinderGeometry(r,r,axis.length(),12),mat,mid.x,mid.y,mid.z);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize());
  return mesh;
}

function bodyKit(body, o, trim, accent, paint) {
  if(o.kit==="stock")return;
  const fins=o.kit==="track";
  const spoiler=box(body,trim,fins?.31:.21,.046,fins?1.69:1.58,1.785,.195,0);
  spoiler.rotation.z=-.035;
  box(body,accent,.026,.016,fins?1.68:1.56,1.888,.185,0);
  const rear=box(body,trim,.226,.065,1.48,-1.82,.173,0);
  rear.rotation.z=-.12;
  if(fins)for(const z of [-.48,-.22,0,.22,.48])box(body,trim,.24,.105,.021,-1.848,.183,z);
  for(const s of sides){
    box(body,trim,1.58,.064,o.kit==="wide"?.154:.092,0,.176,s*.754);
    box(body,accent,1.53,.014,.025,0,.178,s*(o.kit==="wide"?.841:.802));
    if(fins)box(body,trim,.22,.106,.024,1.779,.217,s*.825).rotation.z=.14;
  }
  if(o.kit!=="wide")return;
  const archMat=paint.clone();archMat.side=THREE.DoubleSide;
  for(const s of sides)for(const {x,y} of spec.wheels){
    const pos=[], ix=[];
    for(let i=0;i<=12;i++){
      const a=i*Math.PI/12;
      for (const [r,w,base] of [[.334,.782,.194],[.295,.879,.191],[.270,.863,.207]]){
        pos.push(x+r*Math.cos(a),Math.max(base,y+r*Math.sin(a)),s*w);
      }
      if(i)for(let j=0;j<2;j++){const n=(i-1)*3+j;ix.push(n,n+3,n+4,n,n+4,n+1);}
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute("position",new THREE.Float32BufferAttribute(pos,3));geo.setIndex(ix);geo.computeVertexNormals();
    add(body,geo,archMat);
    for(let i=1;i<8;i++){
      const a=i*Math.PI/8;
      const rivet=add(body,new THREE.SphereGeometry(.010,6,4),trim,x+.315*Math.cos(a),y+.315*Math.sin(a),s*.841);
      rivet.scale.z=.4;
    }
  }
}

function hoodPart(body, o, trim, accent) {
  if(o.hood==="vents"){
    for(const s of sides){
      const panel=box(body,trim,.457,.018,.263,1.215,.644,s*.334);
      panel.rotation.z=-.047;
      for(let i=0;i<4;i++){
        const slat=box(body,accent,.029,.016,.219,1.056+.102*i,.658-.005*i,s*.334);
        slat.rotation.z=-.14;
      }
    }
  }else if(o.hood==="scoop"){
    const outline=new THREE.Shape();
    outline.moveTo(.797,.664);outline.lineTo(1.441,.640);outline.lineTo(1.386,.816);
    outline.lineTo(1.274,.829);outline.lineTo(.869,.700);outline.closePath();
    const mold=new THREE.ExtrudeGeometry(outline,{depth:.405,bevelSize:.009,bevelThickness:.009,bevelSegments:1});
    mold.translate(0,0,-.2025);
    add(body,mold,accent);
    const intake=box(body,trim,.018,.121,.332,1.424,.728,0);intake.rotation.z=.303;
    for(const z of [-.084,.084]){
      box(body,accent,.020,.115,.018,1.435,.729,z).rotation.z=.303;
    }
  }
}

function bedParts(body, o, paint, accent, chrome, trim, stripes) {
  const extra = [];
  if(o.bed==="rollbar"){
    for(const s of sides){
      box(body,trim,.16,.024,.121,-.709,.652,s*.62);
      bar(body,chrome,.031,[-.709,.653,s*.62],[-.704,1.078,s*.593]);
      bar(body,chrome,.031,[-.704,1.078,s*.593],[-.704,1.131,s*.532]);
      bar(body,chrome,.025,[-1.243,.55,s*.568],[-.704,1.035,s*.585]);
    }
    bar(body,chrome,.031,[-.704,1.131,-.532],[-.704,1.131,.532]);
    const lampMat=material("#ffa738",{emissive:"#ffaf32",emissiveIntensity:.12,roughness:.33});
    for(const z of [-.353,-.119,.119,.353]){
      bar(body,trim,.076,[-.751,1.202,z],[-.675,1.202,z]);
      bar(body,lampMat,.060,[-.677,1.202,z],[-.659,1.202,z]);
    }
    extra.push(lampMat);
  }else if(o.bed==="tonneau"){
    box(body,trim,1.237,.026,1.327,-1.102,.644,0);
    box(body,paint,1.218,.025,1.297,-1.102,.663,0);
    for(const [z,w] of stripes)box(body,accent,1.212,.004,w,-1.102,.677,z);
    box(body,chrome,.068,.014,.136,-1.644,.679,0);
  }
  if(o.wing==="duck"){
    const blade=box(body,accent,.172,.027,1.482,-1.798,.681,0);
    blade.rotation.z=-.20;
    box(body,trim,.108,.041,1.416,-1.77,.648,0);
  }else if(o.wing!=="stock"){
    const double=o.wing==="twin", h=double?.397:.297;
    for(const s of sides){
      const z=.594*s;
      box(body,trim,.138,.031,.112,-1.674,.645,z);
      bar(body,trim,.029,[-1.646,.646,z],[-1.748,.648+h,z]);
      box(body,accent,.259,double?.162:.105,.024,-1.753,.652+h+(double?.043:0),s*.775);
    }
    box(body,trim,.26,.038,1.55,-1.75,.655+h,0).rotation.z=-.08;
    if(double)box(body,accent,.190,.025,1.55,-1.735,.755+h,0).rotation.z=-.08;
  }
  return extra;
}

export function buildCaminbroShopCar(setup,styles,drawGraphic,plate) {
  const o=setup.options;
  const group=new THREE.Group(),body=new THREE.Group();
  group.name="elCamino";body.name="sprung body";group.add(body);
  const paint=new THREE.MeshPhysicalMaterial({color:styles.paint,...styles.finish});
  const accent=material(styles.accent,{metalness:.26,roughness:.36});
  const chrome=material("#b7c0c8",{metalness:.63,roughness:.34});
  const trim=material("#202732",{metalness:.27,roughness:.53});
  const palette={...spec.palette,
    body:styles.paint,bodyLight:shadeHex(styles.paint,.09),bodyDark:shadeHex(styles.paint,-.14,.3),accent:styles.accent,
  };
  if(o.bed==="liner")Object.assign(palette,{bedFloor:"#353d46",bedDark:"#202630"});
  const glass=o.glass==="stock" ? null : styles.glass;
  const graphics=o.vinyl==="stock" ? null : (ctx,panel)=>drawGraphic(ctx,o.vinyl,styles.accent,setup.number,panel);
  body.add(createElCaminoBody({...spec,palette},[],{glass,graphics,hood:o.hood,bed:o.bed,lens:styles.lens,finish:styles.finish},o.decal));
  const stripes=o.vinyl==="twin" ? [[-.094,.081],[.094,.081]] : [[0,.526],[-.338,.024],[.338,.024]];
  bodyKit(body,o,trim,accent,paint);
  hoodPart(body,o,trim,accent);
  const markerLights=bedParts(body,o,paint,accent,chrome,trim,stripes);

  const lamps=new THREE.Group();
  lamps.name="Caminbro preview lamps";lamps.rotation.y=Math.PI/2;body.add(lamps);
  const lensMat=material(styles.lens,{emissive:styles.lens,emissiveIntensity:1.18,roughness:.21});
  const brakeMat=material("#f22336",{emissive:"#f22336",emissiveIntensity:.31});
  const indicatorMat=material("#e9922d"),reverseMat=material("#e8dcbc");
  addElCaminoLamps(lamps,{lensMat,brakeMat,indicatorMat,reverseMat});

  const plateFace=add(body,new THREE.PlaneGeometry(.273,.111),material("#fff",{map:plate,roughness:.73}),-1.921,.270,0);
  plateFace.rotation.y=-Math.PI/2;
  const wheels=buildShowWheels(group,{
    family:"caminbro",axles:spec.wheels.map(w=>[w.x,w.radius]),
    stations:spec.wheels.map(w=>[w.x,spec.width/2]),wheelFace:.681,spokes:5,
  },o,styles);
  body.traverse(m=>{if(m.isMesh){m.castShadow=m.parent!==lamps;m.receiveShadow=true;}});
  for(const wheel of wheels)wheel.traverse(m=>{if(m.isMesh)m.castShadow=m.receiveShadow=true;});
  function lights(on){
    lamps.visible=on;
    for(const mat of markerLights)mat.emissiveIntensity=on?1.08:.12;
  }
  function dispose(){
    disposeShowMeshes(group,[paint,accent,chrome,trim]);
  }
  return {group,bodyGroup:body,wheels,lights,dispose,length:spec.length,width:spec.width};
}
