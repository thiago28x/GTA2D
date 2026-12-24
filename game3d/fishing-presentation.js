import * as THREE from "three";
import { reachNpcHand } from "../npcs3d/arm-reach.js";
import { OCEAN_SURFACE_Y } from "../shared/island-math.js";

const clamp=THREE.MathUtils.clamp, smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t);};
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);
const up=V(0,1,0);
export const FISH_LAND_MS=670, FISH_TROPHY_MS=2850;

// One fish model at a time; silhouette and markings distinguish actual species.
export function buildCatchFish(id,def){
  const group=new THREE.Group();group.name=`Caught ${def.name}`;
  const elongated=/mackerel|tarpon|bonefish|snook|ladyfish|kingfish|whiting/.test(id);
  const deep=/pompano|sheepshead|grouper|snapper|mojarra/.test(id);
  const flat=id==="flounder", depth=flat?.10:elongated?.17:deep?.28:.20;
  const width=flat?.15:deep?.105:.08;
  const bodyColor=new THREE.Color(def.color), back=bodyColor.clone().multiplyScalar(.67), belly=new THREE.Color("#f4e6cf");
  const mat=new THREE.MeshLambertMaterial({vertexColors:true,flatShading:true,side:THREE.DoubleSide});
  const solid=new THREE.MeshLambertMaterial({color:back,flatShading:true,side:THREE.DoubleSide});
  const eyeWhite=new THREE.MeshLambertMaterial({color:"#fff3cb"}),eyeBlack=new THREE.MeshLambertMaterial({color:"#241d2b"});
  const xyz=[],colors=[],tri=(a,b,c,col)=>{for(const v of [a,b,c]){xyz.push(...v);colors.push(col.r,col.g,col.b);}};
  const sections=[[-.47,.03,.045],[-.36,.52,.66],[-.12,1,1],[.09,.95,.95],[.28,.62,.68],[.40,.24,.29]];
  const ring=(r,i)=>[r[0],depth*r[1]*.5*Math.cos(i*Math.PI/3),width*r[2]*Math.sin(i*Math.PI/3)];
  for(let n=0;n<sections.length-1;n++) for(let i=0;i<6;i++){
    const j=(i+1)%6,a=ring(sections[n],i),b=ring(sections[n+1],i),c=ring(sections[n+1],j),d=ring(sections[n],j);
    const col=(i===0||i===5?back:i===2||i===3?belly:bodyColor).clone();
    if(id==="sheepshead"&&(n===1||n===3))col.multiplyScalar(.52);
    tri(a,b,c,col);tri(a,c,d,col);
  }
  for(let i=0;i<6;i++){tri([-.49,0,0],ring(sections[0],(i+1)%6),ring(sections[0],i),bodyColor);tri([.42,0,0],ring(sections.at(-1),i),ring(sections.at(-1),(i+1)%6),back);}
  const bodyGeo=new THREE.BufferGeometry();bodyGeo.setAttribute("position",new THREE.Float32BufferAttribute(xyz,3));bodyGeo.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));bodyGeo.computeVertexNormals();group.add(new THREE.Mesh(bodyGeo,mat));
  const finGeo=new THREE.BufferGeometry(),fork=new THREE.BufferGeometry();
  finGeo.setAttribute("position",new THREE.Float32BufferAttribute([-.21,depth*.42,0,-.03,depth*.97,0,.16,depth*.36,0, -.06,-depth*.38,0,.12,-depth*.71,0,.29,-depth*.20,0],3));finGeo.computeVertexNormals();group.add(new THREE.Mesh(finGeo,solid));
  fork.setAttribute("position",new THREE.Float32BufferAttribute([0,0,0,.33,depth*.72,0,.21,0,0,0,0,0,.21,0,0,.33,-depth*.72,0],3));fork.computeVertexNormals();const tail=new THREE.Mesh(fork,solid);tail.position.x=.36;group.add(tail);
  const eyeGeo=new THREE.SphereGeometry(1,6,4);
  for(const side of [-1,1]){
    const eye=new THREE.Mesh(eyeGeo,eyeWhite);eye.position.set(-.34,depth*.19,side*width*.61);eye.scale.set(.044,.044,.017);group.add(eye);
    const pupil=new THREE.Mesh(eyeGeo,eyeBlack);pupil.position.copy(eye.position);pupil.position.z+=side*.016;pupil.scale.set(.019,.021,.009);group.add(pupil);
    if(/trout|red-drum|mackerel|grouper/.test(id))for(let i=0;i<4;i++){
      const dot=new THREE.Mesh(eyeGeo,solid);dot.position.set(-.12+i*.115,depth*(.13+(i%2)*.09),side*width*(i>2?.78:.99));dot.scale.set(.027,.023,.008);group.add(dot);
    }
  }
  const scale=def.rarity==="rare"?1.05:deep?.91:.86;group.scale.setScalar(scale);
  return {group,tail,dispose(){for(const g of [bodyGeo,finGeo,fork,eyeGeo])g.dispose();for(const m of [mat,solid,eyeWhite,eyeBlack])m.dispose();}};
}

export function createFishingPresentation(root){
  const geos=[],mats=[];
  const mat=(color,other={})=>{const m=new THREE.MeshLambertMaterial({color,...other});mats.push(m);return m;};
  const wood=mat("#815b42"),gripMat=mat("#d4b278"),steel=mat("#8caab2"),red=new THREE.MeshBasicMaterial({color:"#ff6394"}),ivory=new THREE.MeshBasicMaterial({color:"#fff6e5"});mats.push(red,ivory);
  const rod=new THREE.Group();rod.name="Fishing rod held in right hand";root.add(rod);
  const segment=(a,b,r1,r2,material)=>{const dir=b.clone().sub(a),g=new THREE.CylinderGeometry(r1,r2,dir.length(),6);geos.push(g);const m=new THREE.Mesh(g,material);m.position.copy(a).addScaledVector(dir,.5);m.quaternion.setFromUnitVectors(up,dir.normalize());rod.add(m);return m;};
  const rodEnd=V(0,0,1.65);
  segment(V(0,0,-.14),V(),.038,.044,gripMat);segment(V(),V(0,0,.77),.018,.026,wood);segment(V(0,0,.77),rodEnd,.009,.018,wood);
  const reelGeo=new THREE.CylinderGeometry(.066,.066,.047,8);geos.push(reelGeo);let reel=new THREE.Mesh(reelGeo,steel);reel.position.set(.016,-.065,.09);reel.rotation.z=Math.PI/2;rod.add(reel);
  const lineGeo=new THREE.BufferGeometry(),points=new Float32Array(12);lineGeo.setAttribute("position",new THREE.BufferAttribute(points,3));geos.push(lineGeo);
  const lineMat=new THREE.LineBasicMaterial({color:0xece2c9,transparent:true,opacity:.94});mats.push(lineMat);
  const line=new THREE.Line(lineGeo,lineMat);line.frustumCulled=false;root.add(line);
  const float=new THREE.Group();root.add(float);
  const sphere=new THREE.SphereGeometry(1,8,5);geos.push(sphere);
  for(const [y,m] of [[.025,red],[-.019,ivory]]){const mesh=new THREE.Mesh(sphere,m);mesh.position.y=y;mesh.scale.set(.12,.065,.12);float.add(mesh);}
  const ringGeo=new THREE.RingGeometry(.85,1,18);geos.push(ringGeo);
  const ripples=Array.from({length:3},()=>{const m=new THREE.MeshBasicMaterial({color:0xfff6db,transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide});mats.push(m);const mesh=new THREE.Mesh(ringGeo,m);mesh.rotation.x=-Math.PI/2;root.add(mesh);return mesh;});
  let fish=null,activePlayer=null;
  const rHand=V(),lHand=V(),tip=V(),target=V(),center=V();
  function hideRod(){rod.visible=line.visible=float.visible=false;for(const r of ripples)r.visible=false;}
  function hideFish(){if(fish){fish.group.removeFromParent();fish.dispose();fish=null;}}
  function stop(){hideRod();hideFish();if(activePlayer){activePlayer.setActivityWeaponHidden?.(false);activePlayer.syncTransform?.();activePlayer=null;}}
  function prepare(p,heading){if(activePlayer!==p){if(activePlayer)stop();activePlayer=p;}p.setActivityWeaponHidden?.(true);p.group.rotation.y=heading;return p.npc?.parts;}
  function hand(part,side,x,y,z){const arm=side<0?part.rightArmPivot:part.leftArmPivot,elbow=side<0?part.rightElbow:part.leftElbow,mount=side<0?part.rightHandMount:part.leftHandMount;reachNpcHand(arm,elbow,mount,x,y,z,side,-.62,.35);}
  function casting(p,session,now,reeling){
    const spot=session.spot,parts=prepare(p,spot.heading);if(!parts)return;
    const age=(now-session.started)/1000,ready=now>=session.ready;
    const cast=age<.72?smooth(age/.72):1,wind=Math.sin(Math.min(1,age/.42)*Math.PI)*Math.max(0,1-age/.72);
    const tug=ready?Math.sin(now*.017)*.12:Math.sin(now*.003)*.018;
    p.npc.setPose("fish",now*.003);
    const ry=parts.rightArmPivot.position.y,ly=parts.leftArmPivot.position.y;
    hand(parts,-1,parts.rightArmPivot.position.x*.94,ry-.20+wind*.32+(reeling?.20:tug),.29-wind*.25);
    hand(parts,1,parts.leftArmPivot.position.x*.44,ly-.22+(reeling?Math.sin(now*.025)*.05:0),.27);
    p.group.updateMatrixWorld(true);parts.rightHandMount.getWorldPosition(rHand);
    rod.position.copy(rHand);rod.rotation.set(-.34-wind*1.48-(reeling?.64:0)-tug,spot.heading-.36,0,"YXZ");rod.updateMatrixWorld(true);rod.localToWorld(tip.copy(rodEnd));
    const bob=OCEAN_SURFACE_Y+.105+Math.sin(now*.007)*.025+(ready?Math.sin(now*.024)*.085:0);
    // Small lateral sweep keeps the float/line readable even looking down the rod.
    const waterX=spot.waterX-Math.cos(spot.heading)*.56,waterZ=spot.waterZ+Math.sin(spot.heading)*.56;
    target.set(waterX,bob,waterZ);
    float.position.copy(tip).lerp(target,cast);float.position.y+=Math.sin(cast*Math.PI)*.82;
    if(reeling){float.position.lerp(tip,.20+.08*Math.sin(now*.017));float.position.y+=.16;}
    points.set([tip.x,tip.y,tip.z,THREE.MathUtils.lerp(tip.x,float.position.x,.33),THREE.MathUtils.lerp(tip.y,float.position.y,.33)-.14,THREE.MathUtils.lerp(tip.z,float.position.z,.33),THREE.MathUtils.lerp(tip.x,float.position.x,.66),THREE.MathUtils.lerp(tip.y,float.position.y,.66)-.17,THREE.MathUtils.lerp(tip.z,float.position.z,.66),float.position.x,float.position.y,float.position.z]);lineGeo.attributes.position.needsUpdate=true;
    rod.visible=line.visible=float.visible=true;
    ripples.forEach((ring,i)=>{const t=((now*.001*(ready?2.1:.62)+i/3)%1);ring.position.set(waterX,OCEAN_SURFACE_Y+.065,waterZ);ring.scale.setScalar(.14+t*(ready?.76:.34));ring.material.opacity=(1-t)*(ready?.92:.39);ring.visible=cast>.98&&!reeling;});
  }
  function celebrate(p,caught,now,camera){
    hideRod();const elapsed=now-caught.start,land=smooth(elapsed/FISH_LAND_MS),look=camera?.position?Math.atan2(camera.position.x-p.x,camera.position.z-p.z):p.heading;
    const base=caught.spot?.heading??p.heading,turn=Math.atan2(Math.sin(look-base),Math.cos(look-base));
    const heading=base+turn*smooth((elapsed-260)/650),parts=prepare(p,heading);if(!parts)return;
    if(!fish){fish=buildCatchFish(caught.id,caught.def);root.add(fish.group);}
    const hold=smooth(elapsed/FISH_LAND_MS),fall=smooth((elapsed-(FISH_TROPHY_MS-340))/340),raise=hold*(1-fall*.65);
    p.npc.setPose("idle",now*.002);parts.bodyPivot.position.y+=Math.sin(Math.PI*hold)*.045;
    const sway=Math.sin(now*.005)*.022;
    for(const [side,arm] of [[-1,parts.rightArmPivot],[1,parts.leftArmPivot]]){
      const y=arm.position.y,armLength=-(side<0?parts.rightElbow:parts.leftElbow).position.y-(side<0?parts.rightHandMount:parts.leftHandMount).position.y;
      hand(parts,side,arm.position.x*(.72+.46*raise),y-.20+raise*(armLength*.97+.20)+sway,.36-.16*raise);
    }
    parts.headPivot.rotation.x=-.10-.11*raise;
    p.group.updateMatrixWorld(true);parts.rightHandMount.getWorldPosition(rHand);parts.leftHandMount.getWorldPosition(lHand);
    center.copy(rHand).add(lHand).multiplyScalar(.5);center.y+=.14;center.x+=Math.sin(heading)*.07;center.z+=Math.cos(heading)*.07;
    fish.group.position.copy(center);
    if(caught.spot&&land<1){target.set(caught.spot.waterX,OCEAN_SURFACE_Y+.10,caught.spot.waterZ);fish.group.position.lerpVectors(target,center,land);fish.group.position.y+=Math.sin(Math.PI*land)*.75;}
    fish.group.rotation.set(0,heading,Math.sin(elapsed*.014)*.18*(1-land)+sway,"YXZ");fish.tail.rotation.y=Math.sin(elapsed*.034)*(.34-.26*land);
    fish.group.visible=true;
  }
  hideRod();
  return {casting,celebrate,stop,dispose(){stop();for(const g of geos)g.dispose();for(const m of mats)m.dispose();for(const o of [rod,line,float,...ripples])o.removeFromParent();}};
}
