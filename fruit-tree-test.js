import * as THREE from "three";
import { createLeafyTree } from "./game3d/foliage.js";
import { createPalmMesh } from "./game3d/palm-foliage-presets.js";
import { buildNpc } from "./npcs3d/builders.js";
import { buildWeaponMesh } from "./game3d/weapon-models.js";
import { createFruitTreeEffects } from "./game3d/fruit-tree-effects.js";
import { createFruitTreeCrop } from "./shared/fruit-trees.js";
import { TREE_CROP_SIZE } from "./shared/fruit-tree-config.js";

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
let tool = "fists";
let tree, crop, effects;
let hits = 0, swing = -10, struck = false;
const previewTreeId = "preview-tree";

function reset() {
  effects?.dispose();
  tree?.removeFromParent();
  hits = 0;
  swing = -10;
  struck = false;
  const fruit = $("tree").value;
  tree = fruit === "freshCoconut"
    ? createPalmMesh(THREE, "retro-sunset")
    : createLeafyTree(fruit === "keyLime" ? "lime" : "green");
  scene.add(tree);
  crop = createFruitTreeCrop({ refillMs: null, hitIntervalMs: 0 });
  effects = createFruitTreeEffects(scene, [{ id: previewTreeId, fruit, root: tree }], { dropLifetime: Infinity });
  $("status").textContent = "Ready - " + TREE_CROP_SIZE + " fruit on the tree. Hit it!";
}

const swingDuration = () => tool === "bat" ? .34 : .27;
function equip(next) {
  if(performance.now()/1000-swing<swingDuration())return;
  tool=next;
  bat.group.visible=tool==="bat";
  $("bat").setAttribute("aria-pressed",String(tool==="bat"));
  $("fists").setAttribute("aria-pressed",String(tool==="fists"));
}
function hit(){
  const now=performance.now()/1000;
  if(now-swing<swingDuration())return;
  swing=now; struck=false;
}
function strike(now) {
  const harvest = crop.hit(tool, now * 1_000);
  if (!harvest) return;
  hits++;
  effects.trigger({ treeId: previewTreeId, fruit: $("tree").value, ...harvest });
  const dropped = TREE_CROP_SIZE - harvest.remaining;
  $("status").textContent = harvest.remaining === 0
    ? "All " + TREE_CROP_SIZE + " fruit down! Press R to refill."
    : dropped + " / " + TREE_CROP_SIZE + " fruit dropped · " + hits + " hits";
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
$("fists").onclick=()=>equip("fists");
$("bat").onclick=()=>equip("bat");
$("hit").onclick=hit;
$("reset").onclick=reset;
$("viewport").addEventListener("click",hit);
document.addEventListener("keydown",e=>{
  if(e.repeat||["SELECT","INPUT"].includes(e.target.tagName)||(e.code==="Space"&&e.target.tagName==="BUTTON"))return;
  if(e.code==="Space"||e.code==="KeyE"){e.preventDefault();hit();}
  if(e.code==="Digit1")equip("fists");
  if(e.code==="Digit2")equip("bat");
  if(e.code==="KeyR")reset();
});
let last=performance.now()/1000;
function frame(ms){
  const now=ms/1000,dt=Math.min(.035,Math.max(0,now-last));last=now;
  const phase=Math.min(1,Math.max(0,(now-swing)/swingDuration()));
  npc.setPose("idle",now,{weapon:{holdStyle:tool==="fists"?"unarmed":tool,aimActive:true,swingPhase:phase<1?phase:0,swingAlt:1}});
  if(swing>=0&&phase>=.39&&!struck){struck=true;strike(now);}
  effects.update(dt, true, camera.position, camera);
  renderer.render(scene,camera);
  requestAnimationFrame(frame);
}
reset();equip("fists");resize();requestAnimationFrame(frame);
