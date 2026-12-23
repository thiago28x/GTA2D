import * as THREE from "three";
import { HOLIDAY_2026, holiday2026Asset } from "../shared/holiday-2026-catalog.js";
import { buildHoliday2026Mesh } from "./holiday-2026-meshes.js";

const $=id=>document.getElementById(id), canvas=$("viewport");
const renderer=new THREE.WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:"low-power"});
renderer.setPixelRatio(1);
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.outputColorSpace=THREE.SRGBColorSpace;
const scene=new THREE.Scene();
const camera=new THREE.OrthographicCamera(-1,1,1,-1,.02,500);
const hemi=new THREE.HemisphereLight("#e0f0ff","#8c9a78",2.0), sun=new THREE.DirectionalLight("#fff0d0",2.7), fill=new THREE.DirectionalLight("#b6c9ff",.7), key=new THREE.DirectionalLight("#fff1dc",0);
sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);sun.shadow.normalBias=.015;sun.shadow.bias=-.0001;
scene.add(hemi,sun,fill,key,sun.target,key.target);
const ground=new THREE.Mesh(new THREE.PlaneGeometry(1000,1000),new THREE.MeshLambertMaterial({color:"#98b2a2"}));
ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground);
const stage=new THREE.Group();scene.add(stage);
const lighting={
 day:{sky:"#b7d7dc",ground:"#a2b69d",skyLight:"#e2f2ff",groundLight:"#8e9c82",hemi:1.85,sun:"#fff0d0",power:2.6,fill:"#b6c9ee",fillPower:.65},
 dusk:{sky:"#574d78",ground:"#5e6573",skyLight:"#e29bc3",groundLight:"#7170a2",hemi:1.45,sun:"#ffad75",power:2.8,fill:"#8db4ef",fillPower:.9},
 night:{sky:"#141e3a",ground:"#35485b",skyLight:"#7997e1",groundLight:"#6b668b",hemi:.75,sun:"#c8d8ff",power:1.6,fill:"#729add",fillPower:.45},
};
let model=null,asset=null,bounds=null,center=new THREE.Vector3(),radius=1,az=.96,elev=.35,zoom=1,pixel=2,spinning=false,frame=0,request=0,last=0,light="day";
const setLight=name=>{
 light=name;const l=lighting[name];
 scene.background=new THREE.Color(l.sky);ground.material.color.set(l.ground);hemi.color.set(l.skyLight);hemi.groundColor.set(l.groundLight);hemi.intensity=l.hemi;sun.color.set(l.sun);sun.intensity=l.power;fill.color.set(l.fill);fill.intensity=l.fillPower;
 key.color.set(name==="day"?"#fff2dc":name==="dusk"?"#ffc2a7":"#a0baff");
 key.intensity=asset?.kind==="home"?0:asset?.kind==="car"?(name==="day"?1.65:name==="dusk"?1.0:.42):(name==="day"?.85:name==="dusk"?.55:.3);
 for(const b of document.querySelectorAll("[data-light]")) b.setAttribute("aria-pressed",String(b.dataset.light===name));
 draw();
};
function draw(){
 if(!model||!bounds)return;
 const rect=$("viewportWrap").getBoundingClientRect(),w=Math.max(1,Math.floor(rect.width/pixel)),h=Math.max(1,Math.floor(rect.height/pixel));
 if(canvas.width!==w||canvas.height!==h)renderer.setSize(w,h,false);
 const aspect=w/h;
 camera.position.copy(center).addScaledVector(new THREE.Vector3(Math.sin(az)*Math.cos(elev),Math.sin(elev),Math.cos(az)*Math.cos(elev)),radius*2+15);
 camera.lookAt(center);camera.updateMatrixWorld(true);
 let wx=0,hy=0;
 for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z]){
  const p=new THREE.Vector3(x,y,z).applyMatrix4(camera.matrixWorldInverse);
  wx=Math.max(wx,Math.abs(p.x));hy=Math.max(hy,Math.abs(p.y));
 }
 const half=Math.max(wx/aspect,hy)*1.11/zoom;
 Object.assign(camera,{left:-half*aspect,right:half*aspect,top:half,bottom:-half,near:.02,far:radius*6+70});
 camera.updateProjectionMatrix();
 renderer.render(scene,camera);
}
function frameLights(){
 const r=Math.max(radius,1);
 sun.target.position.copy(center);key.target.position.copy(center);sun.position.copy(center).add(new THREE.Vector3(-1,1.8,1.2).multiplyScalar(r*2));fill.position.copy(center).add(new THREE.Vector3(1,.9,-1.3).multiplyScalar(r*2));key.position.copy(center).add(new THREE.Vector3(2,2.3,2).multiplyScalar(r*2));
 Object.assign(sun.shadow.camera,{left:-r*1.4,right:r*1.4,top:r*1.4,bottom:-r*1.4,near:.05,far:r*8+20});
 sun.shadow.camera.updateProjectionMatrix();
 sun.shadow.normalBias=Math.max(.006,r*.003);
 ground.position.set(center.x,bounds.min.y-.012,center.z);
}
function measure(group){
 let total=0,meshes=0;
 group.traverse(obj=>{if(obj.isMesh){meshes++;const g=obj.geometry;total+=Math.floor((g.index?.count??g.attributes.position?.count??0)/3)*(obj.isInstancedMesh?obj.count:1);}});
 return {total,meshes};
}
function resetView(){
 az=asset?.kind==="car"?.98:asset?.kind==="dress"?.26:.75;elev=asset?.kind==="dress"?.12:.33;zoom=1;draw();
}
function release(instance){
 if(!instance)return;
 instance.group?.removeFromParent();
 instance.dispose?.();
}
async function select(id){
 const next=holiday2026Asset(id);if(!next)return;
 const ticket=++request;
 $("loading").hidden=false;$("loading").textContent="Loading model…";
 asset=next;
 for(const b of document.querySelectorAll("[data-asset]"))b.setAttribute("aria-pressed",String(b.dataset.asset===id));
 $("modelTitle").textContent=asset.name;$("modelDescription").textContent=asset.line;
 const category={car:"CAR",home:"PROPERTY",dress:"OUTFIT"}[asset.kind];
 $("modelType").textContent=category+" / "+String(HOLIDAY_2026.indexOf(asset)+1).padStart(2,"0");$("triangles").textContent="—";
 try{
  const built=await buildHoliday2026Mesh(id);
  if(ticket!==request){release(built);return}
  if(!built?.group?.isObject3D||typeof built.dispose!=="function")throw Error("Invalid mesh interface");
  release(model);model=built;stage.add(model.group);
  model.group.updateMatrixWorld(true);
  bounds=new THREE.Box3().setFromObject(model.group,true);
  if(bounds.isEmpty()||![bounds.min.x,bounds.min.y,bounds.max.z].every(Number.isFinite))throw Error("Invalid model bounds");
  bounds.getCenter(center);radius=bounds.getSize(new THREE.Vector3()).length()/2;
  const {total,meshes}=measure(model.group);
  if(!total||!meshes)throw Error("Empty model geometry");
  $("triangles").textContent=total.toLocaleString("en-US");
  canvas.dataset.model=id;canvas.dataset.triangles=String(total);
  frameLights();setLight(light);resetView();$("loading").hidden=true;
  history.replaceState(null,"","#"+id);
 }catch(error){if(ticket===request){$("loading").textContent="Unable to load "+next.name+": "+error.message;console.error(error);}}
}
for(const [kind,label] of [["car","Cars / 4"],["home","Properties / 3"],["dress","Partner outfits / 3"]]){
 const title=document.createElement("h3");title.className="category";title.textContent=label;$("assetList").append(title);
 for(const item of HOLIDAY_2026.filter(a=>a.kind===kind)){
  const b=document.createElement("button");b.type="button";b.className="asset";b.dataset.asset=item.id;b.setAttribute("aria-pressed","false");
  const n=document.createElement("i");n.textContent=String(HOLIDAY_2026.indexOf(item)+1).padStart(2,"0");
  const s=document.createElement("strong");s.textContent=item.name;b.append(n,s);b.onclick=()=>select(item.id);$("assetList").append(b);
 }
}
const direction={front:()=>asset?.kind==="car"?Math.PI/2:0,threeQuarter:()=>asset?.kind==="car"?.98:.75,rear:()=>asset?.kind==="car"?-Math.PI/2:Math.PI,side:()=>asset?.kind==="car"?0:Math.PI/2,top:()=>.75};
for(const [id,angle] of Object.entries(direction))$(id).onclick=()=>{az=angle();elev=id==="top"?1.45:asset?.kind==="dress"?.12:.28;draw()};
$("reset").onclick=resetView;$("zoomIn").onclick=()=>{zoom=Math.min(3,zoom*1.2);draw()};$("zoomOut").onclick=()=>{zoom=Math.max(.5,zoom/1.2);draw()};
$("pixelScale").onchange=()=>{pixel=Number($("pixelScale").value);draw()};
for(const b of document.querySelectorAll("[data-light]"))b.onclick=()=>setLight(b.dataset.light);
function animate(now){if(!spinning){frame=0;return}az+=(now-last)*.00045;last=now;draw();frame=requestAnimationFrame(animate)}
$("spin").onclick=()=>{spinning=!spinning;$("spin").setAttribute("aria-pressed",String(spinning));if(spinning){last=performance.now();frame=requestAnimationFrame(animate)}else cancelAnimationFrame(frame)};
let pointer=null;
canvas.onpointerdown=e=>{if(pointer)return;canvas.setPointerCapture(e.pointerId);pointer={id:e.pointerId,x:e.clientX,y:e.clientY}};
canvas.onpointermove=e=>{if(!pointer||e.pointerId!==pointer.id)return;az-=(e.clientX-pointer.x)*.012;elev=THREE.MathUtils.clamp(elev+(e.clientY-pointer.y)*.007,-.1,1.5);pointer.x=e.clientX;pointer.y=e.clientY;draw()};
const end=e=>{if(pointer?.id===e.pointerId)pointer=null};canvas.onpointerup=end;canvas.onpointercancel=end;canvas.onlostpointercapture=end;
canvas.addEventListener("wheel",e=>{e.preventDefault();zoom=THREE.MathUtils.clamp(zoom*Math.exp(-e.deltaY*.001),.5,3);draw()},{passive:false});
const resize=new ResizeObserver(draw);resize.observe($("viewportWrap"));
window.addEventListener("pagehide",event=>{if(event.persisted)return;resize.disconnect();cancelAnimationFrame(frame);release(model);ground.geometry.dispose();ground.material.dispose();sun.shadow.dispose();renderer.dispose()});
window.addEventListener("hashchange",()=>{const id=location.hash.slice(1);if(holiday2026Asset(id)&&id!==asset?.id)select(id)});
setLight("day");select(holiday2026Asset(location.hash.slice(1))?.id??HOLIDAY_2026[0].id);
