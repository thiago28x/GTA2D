import * as THREE from "three";
import { createLeafyTree } from "./game3d/foliage.js";
import { createPalmMesh } from "./game3d/palm-foliage-presets.js";
import { buildNpc } from "./npcs3d/builders.js";
import { buildWeaponMesh } from "./game3d/weapon-models.js";

const $ = id => document.getElementById(id);
const scene = new THREE.Scene();
scene.background = new THREE.Color("#a7d9e4");
const renderer = new THREE.WebGLRenderer({ antialias:false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
$("viewport").append(renderer.domElement);
const camera = new THREE.OrthographicCamera(-5,5,4,-4,.1,45);
camera.position.set(7,6.2,-9);
camera.lookAt(0,2,0);
scene.add(new THREE.HemisphereLight(0xffffe8,0x59795d,2.15));
const sun = new THREE.DirectionalLight(0xffebcb,2.1);
sun.position.set(-4,9,-5);
sun.castShadow = true;
sun.shadow.mapSize.set(1024,1024);
Object.assign(sun.shadow.camera,{left:-7,right:7,top:7,bottom:-7});
sun.shadow.bias=-.0005;
scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(25,25), new THREE.MeshLambertMaterial({color:0x83b875}));
ground.rotation.x = -Math.PI/2; ground.receiveShadow=true; scene.add(ground);
const patch = new THREE.Mesh(new THREE.CircleGeometry(1.35,16),new THREE.MeshLambertMaterial({color:0xbca674}));
patch.rotation.x=-Math.PI/2; patch.position.y=.006; patch.receiveShadow=true; scene.add(patch);
const npc = buildNpc({body:"regular",topStyle:"tshirt",topColor:"#2eb8a6",bottomStyle:"shorts",bottomColor:"#3f618c"}, {articulated:true});
npc.group.position.set(0,0,-.9); scene.add(npc.group);
const bat = buildWeaponMesh("bat");
npc.parts.rightHandMount.add(bat.group);
let tool="unarmed", tree, crown=[], fruits=[], particles=[], hits=0, dropped=0, swing=-10, struck=false, shake=-10;
const shape = new THREE.DodecahedronGeometry(.15,0);
const leafShape = new THREE.BoxGeometry(.12,.025,.075);
const leafMat = new THREE.MeshLambertMaterial({color:0x86bd42});
const stemGeo = new THREE.CylinderGeometry(.025,.019,.11,5);
const stemMat = new THREE.MeshLambertMaterial({color:0x76513a});
const fruitColors = {mango:0xf6a52a,lime:0x9be34b,coconut:0x9c703d};
const srand = () => Math.random();

function reset() {
  if(tree) scene.remove(tree);
  for(const fruit of fruits){fruit.mesh.removeFromParent();fruit.mat.dispose();}
  for(const leaf of particles) leaf.mesh.removeFromParent();
  fruits=[]; particles=[]; hits=0; dropped=0; swing=-10; shake=-10; struck=false;
  const kind=$("tree").value;
  tree=new THREE.Group();
  const model=kind==="coconut"?createPalmMesh(THREE,"retro-sunset"):createLeafyTree(kind==="lime"?"lime":"green");
  tree.add(model); scene.add(tree);
  crown=kind==="coconut"?[]:model.children.slice(1);
  for(let i=0;i<6;i++){
    const a=i*Math.PI/3+.15, mesh=new THREE.Group();
    const mat=new THREE.MeshLambertMaterial({color:fruitColors[kind]});
    const body=new THREE.Mesh(shape,mat);
    body.scale.set(kind==="mango"?.9:1,kind==="mango"?1.4:1,kind==="coconut"?1.12:1);
    body.castShadow=true; mesh.add(body);
    const stem=new THREE.Mesh(stemGeo,stemMat);stem.position.y=.18;mesh.add(stem);
    const x=kind==="coconut"?.48+Math.cos(a)*.32:Math.cos(a)*1.04;
    const z=kind==="coconut"?Math.sin(a)*.32:Math.sin(a)*1.04;
    mesh.position.set(x,kind==="coconut"?3.94+(i%2)*.17:1.76+(i%3)*.24,z);
    tree.add(mesh);
    fruits.push({mesh,mat,body,base:body.scale.clone(),state:"attached",v:new THREE.Vector3(),angle:a,bounces:0,impact:0});
  }
  $("status").textContent="Ready — 6 fruit on the tree. Hit it!";
}
const swingDuration = () => tool === "bat" ? .34 : .27;
function equip(next) {
  if(performance.now()/1000-swing<swingDuration())return;
  tool=next;
  bat.group.visible=tool==="bat";
  $("bat").setAttribute("aria-pressed",String(tool==="bat"));
  $("fists").setAttribute("aria-pressed",String(tool==="unarmed"));
}
function hit(){
  const now=performance.now()/1000;
  if(now-swing<swingDuration())return;
  swing=now; struck=false;
}
function strike(now){
  shake=now; hits++;
  // A fist knocks loose two; a heavier hit drops three. Never respawn until reset.
  const n=tool==="bat"?3:2;
  scene.updateMatrixWorld(true);
  for(const f of fruits.filter(f=>f.state==="attached").slice(0,n)){
    scene.attach(f.mesh);
    f.state="falling"; f.v.set(Math.cos(f.angle)*(1+srand()),.7+srand()*.8,Math.sin(f.angle)*(1+srand()));
    dropped++;
  }
  for(let i=0;i<10;i++){
    const mesh=new THREE.Mesh(leafShape,leafMat);
    mesh.position.set((srand()-.5)*1.7,$("tree").value==="coconut"?4.1:2.65,(srand()-.5)*1.6);
    scene.add(mesh);particles.push({mesh,v:new THREE.Vector3((srand()-.5)*2,.2+srand(),(srand()-.5)*2),age:0});
  }
  $("status").textContent=dropped===6?"All 6 fruit down! Press R to refill.":dropped+" / 6 fruit dropped · "+hits+" hits";
}
function resize(){
  const w=$("viewport").clientWidth,h=$("viewport").clientHeight;
  renderer.setSize(w,h,false);
  const span=3.45,aspect=w/Math.max(h,1);
  Object.assign(camera,{left:-span*aspect,right:span*aspect,top:span,bottom:-span});
  camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe($("viewport"));
$("tree").addEventListener("change",reset);
$("fists").onclick=()=>equip("unarmed");
$("bat").onclick=()=>equip("bat");
$("hit").onclick=hit;
$("reset").onclick=reset;
$("viewport").addEventListener("click",hit);
document.addEventListener("keydown",e=>{
  if(e.repeat||["SELECT","INPUT"].includes(e.target.tagName)||(e.code==="Space"&&e.target.tagName==="BUTTON"))return;
  if(e.code==="Space"||e.code==="KeyE"){e.preventDefault();hit();}
  if(e.code==="Digit1")equip("unarmed");
  if(e.code==="Digit2")equip("bat");
  if(e.code==="KeyR")reset();
});
let last=performance.now()/1000;
function frame(ms){
  const now=ms/1000,dt=Math.min(.035,Math.max(0,now-last));last=now;
  const phase=Math.min(1,Math.max(0,(now-swing)/swingDuration()));
  npc.setPose("idle",now,{weapon:{holdStyle:tool,aimActive:true,swingPhase:phase<1?phase:0,swingAlt:1}});
  if(swing>=0&&phase>=.39&&!struck){struck=true;strike(now);}
  const t=now-shake, w=t>=0&&t<1.4?Math.sin(t*28)*Math.exp(-t*4.6):0;
  tree.rotation.z=w*.045;tree.rotation.x=w*.025;
  for(const [i,c] of crown.entries()){c.rotation.z=w*(i%2?-.12:.12);c.scale.setScalar(1+w*.07);}
  for(const f of fruits){
    if(f.state==="attached"){
      f.mesh.rotation.z=w*.32; f.mesh.rotation.x=w*.18;continue;
    }
    if(f.state==="falling"){
      f.v.y-=8.6*dt; f.mesh.position.addScaledVector(f.v,dt);
      f.mesh.rotation.x+=dt*3.7;f.mesh.rotation.z+=dt*2.9;
      if(f.mesh.position.y<=.15){
        f.mesh.position.y=.15;f.impact=.18;f.bounces++;
        f.v.y=Math.abs(f.v.y)*.38; f.v.x*=.62; f.v.z*=.62;
        if(f.bounces>=4||f.v.y<.28){f.state="landed"; f.mesh.rotation.set(0,f.angle,Math.PI*.5);}
      }
    }
    f.impact=Math.max(0,f.impact-dt);
    const squish=Math.sin(f.impact/.18*Math.PI)*.28;
    f.body.scale.set(f.base.x*(1+squish*.55),f.base.y*(1-squish),f.base.z*(1+squish*.55));
  }
  particles=particles.filter(p=>{
    p.age+=dt;p.v.y-=3*dt;p.mesh.position.addScaledVector(p.v,dt);
    p.mesh.rotation.x+=dt*7;p.mesh.rotation.z+=dt*5;
    if(p.age>1.6||p.mesh.position.y<.05){p.mesh.removeFromParent();return false;}
    return true;
  });
  renderer.render(scene,camera);
  requestAnimationFrame(frame);
}
reset();equip("unarmed");resize();requestAnimationFrame(frame);
