import * as THREE from "three";
import {reachNpcHand} from "../npcs3d/arm-reach.js";
import {dateMouthTarget} from "./date-grips.js";

const {smoothstep,lerp}=THREE.MathUtils,TAU=Math.PI*2;
const Z=new THREE.Vector3(0,0,1),Y=new THREE.Vector3(0,1,0);
const palmL=new THREE.Vector3(.100,-.325,.162),palmR=new THREE.Vector3(-.096,-.505,.125);
const mouth=new THREE.Vector3(),target=new THREE.Vector3(),strapEnd=new THREE.Vector3(),delta=new THREE.Vector3();
const vector=(x,y,z)=>new THREE.Vector3(x,y,z);

function joinedTube(knots,radii,segments=44,sides=9){
  const curve=new THREE.CatmullRomCurve3(knots),frame=curve.computeFrenetFrames(segments,false);
  const vertices=[],indices=[];
  for(let i=0;i<=segments;i++){
    const t=i/segments,pos=curve.getPointAt(t),n=frame.normals[i],b=frame.binormals[i];
    const scaled=curve.getUtoTmapping(t)*(radii.length-1),k=Math.min(radii.length-2,Math.floor(scaled));
    const r=lerp(radii[k],radii[k+1],scaled-k);
    for(let j=0;j<sides;j++){
      const a=TAU*j/sides,dx=Math.cos(a)*r,dz=Math.sin(a)*r;
      vertices.push(pos.x+n.x*dx+b.x*dz,pos.y+n.y*dx+b.y*dz,pos.z+n.z*dx+b.z*dz);
      if(i===0)continue;
      const a1=(i-1)*sides+j,b1=(i-1)*sides+(j+1)%sides,c1=i*sides+j,d1=i*sides+(j+1)%sides;
      indices.push(a1,b1,c1,b1,d1,c1);
    }
  }
  const g=new THREE.BufferGeometry().setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
  g.setIndex(indices);g.computeVertexNormals();return g;
}
function rod(mesh,a,b){
  delta.subVectors(b,a);
  mesh.position.copy(a).addScaledVector(delta,.5);
  mesh.scale.y=delta.length();
  mesh.quaternion.setFromUnitVectors(Y,delta.normalize());
}

// The mouthpiece is the instrument's origin. The brass curves down
// through both key stacks, around the bow, and up into a real open bell.
export function buildMareaSaxophone(skin="#976044"){
  const group=new THREE.Group(),horn=new THREE.Group();
  group.name="Rafa's alto saxophone";group.add(horn);
  const material=(color,em=0,double=false)=>new THREE.MeshLambertMaterial({
    color,emissive:color,emissiveIntensity:em,side:double?THREE.DoubleSide:THREE.FrontSide,
  });
  const gold=material("#e9ae49",.12,true),bright=material("#ffe29a",.23),plate=material("#e7c173",.12);
  const pearl=material("#f1dfaf",.14),inner=material("#8b572b",.04,true),dark=material("#382938",.065,true);
  const reed=material("#b59160",.12),fingerTint=material(skin,.04),leather=material("#332b31",.065);
  const put=(geo,mat,x=0,y=0,z=0,parent=horn)=>{
    const mesh=new THREE.Mesh(geo,mat);mesh.position.set(x,y,z);parent.add(mesh);return mesh;
  };
  const stem=(r,mat,a,b,parent=horn)=>{
    const mesh=put(new THREE.CylinderGeometry(r,r,1,6),mat,0,0,0,parent);rod(mesh,a,b);return mesh;
  };
  const chords=[
    vector(0,-.014,.046),vector(.011,-.042,.126),vector(.017,-.115,.160),vector(.014,-.217,.151),
    vector(.007,-.425,.127),vector(.003,-.619,.108),vector(.042,-.709,.111),vector(.126,-.744,.126),
    vector(.205,-.696,.148),vector(.242,-.590,.174),vector(.254,-.513,.223),vector(.262,-.446,.290),
  ];
  put(joinedTube(chords,[.016,.020,.022,.024,.028,.032,.041,.044,.046,.053,.071,.117]),gold);
  const lip=chords.at(-1),axis=lip.clone().sub(chords.at(-2)).normalize();
  const inside=lip.clone().addScaledVector(axis,-.147);
  put(joinedTube([lip.clone(),lip.clone().addScaledVector(axis,-.044),inside.clone()],[.109,.075,.042],17),inner);
  put(new THREE.CircleGeometry(.047,10),dark,...inside.toArray()).quaternion.setFromUnitVectors(Z,axis);
  put(new THREE.TorusGeometry(.112,.008,6,16),bright,...lip.toArray()).quaternion.setFromUnitVectors(Z,axis);
  put(new THREE.TorusGeometry(.076,.004,5,12),plate,.255,-.496,.240).quaternion.setFromUnitVectors(Z,axis);
  const mouthpiece=put(new THREE.CylinderGeometry(.013,.022,.093,8),dark,0,-.010,.039);
  mouthpiece.rotation.x=-Math.PI/2+.17;
  put(new THREE.BoxGeometry(.025,.010,.058),reed,0,-.025,.028).rotation.x=.14;
  put(new THREE.TorusGeometry(.022,.006,5,10),bright,0,-.016,.071).rotation.x=-.12;
  for(const [x,y,z,r] of [[.014,-.182,.155,.030],[.002,-.597,.114,.037],[.124,-.744,.126,.047]])
    put(new THREE.TorusGeometry(r,.004,5,11),plate,x,y,z).rotation.x=1.52;
  stem(.010,plate,vector(.057,-.227,.138),vector(.051,-.583,.105));
  stem(.009,plate,vector(-.048,-.281,.115),vector(-.047,-.630,.101));
  stem(.008,bright,vector(.081,-.357,.121),vector(.208,-.553,.175));
  stem(.006,bright,vector(.025,-.128,.170),vector(.041,-.055,.113));
  const keys=[];
  for(let i=0;i<8;i++){
    const side=i<4?1:-1,j=i%4,y=-.236-i*.048+(j%2)*.005,z=.145-i*.005,x=side*(.027+(j%2)*.009);
    const dial=new THREE.Group();dial.position.set(x,y,z+.024);horn.add(dial);
    put(new THREE.CylinderGeometry(.021,.020,.009,8),plate,0,0,0,dial).rotation.x=Math.PI/2;
    put(new THREE.CylinderGeometry(.012,.012,.005,7),pearl,0,0,.008,dial).rotation.x=Math.PI/2;
    stem(.006,bright,vector(x,y,z+.012),vector(side*.052,y-.019,z-.012));
    const finger=put(new THREE.BoxGeometry(.045,.016,.020),fingerTint,side*.062,y,z+.065);
    finger.rotation.z=-side*.12;
    keys.push({dial,finger,y,z});
  }
  for(const [x,y,z] of [[-.066,-.618,.123],[-.057,-.645,.134],[.056,-.202,.159],[.080,-.234,.156]])
    put(new THREE.CylinderGeometry(.018,.017,.009,7),plate,x,y,z).rotation.x=Math.PI/2;
  const strap=[-1,1].map(()=>put(new THREE.CylinderGeometry(.012,.012,1,5),leather,0,0,0,group));
  return {group,horn,keys,strap,lookBlend:0,lastAge:null};
}

const plays=[[.48,6.9],[7.87,14.95],[15.96,22.24],[23.40,30.90],[31.82,38.24],[41.55,46.1]];
const envelope=(t,a,b)=>smoothstep(t,a-.48,a+.21)*(1-smoothstep(t,b-.12,b+.44));
export function applyMareaSaxPose(built,sax,age,speaking=false,look=0){
  const p=built.parts;
  if(sax.group.parent!==p.bodyPivot)p.bodyPivot.add(sax.group);
  sax.group.visible=true;
  const {horn,keys,strap}=sax;
  const t=((age%48)+48)%48;
  let phrase=0;
  for(const [a,b] of plays)phrase=Math.max(phrase,envelope(t,a,b));
  const dt=sax.lastAge==null?.034:Math.max(0,Math.min(.10,age-sax.lastAge));
  sax.lastAge=age;
  sax.lookBlend+=(Number(speaking)-sax.lookBlend)*(1-Math.exp(-7*dt));
  const play=phrase*(1-sax.lookBlend),swing=Math.sin(age*1.86),count=Math.sin(age*3.36+.2);
  p.bodyPivot.rotation.x=.037+play*.044+.024*Math.cos(age*1.76);
  p.bodyPivot.rotation.y=(.085*swing+.031*Math.sin(age*.66))*play+.14*look*sax.lookBlend;
  p.bodyPivot.rotation.z=(.042*count+.036*swing)*play;
  p.headPivot.rotation.set(lerp(-.053+.045*swing,.080+.034*count,play),.12*swing*(1-play)+look*sax.lookBlend,0);

  dateMouthTarget(built,mouth);
  const rest=.142*(1-play),inhale=.028*Math.sin(age*3.2)*(1-phrase);
  horn.position.set(mouth.x-.032*(1-play),mouth.y-rest+inhale,mouth.z+.018*(1-play));
  horn.rotation.set(.065+.11*(1-play),.07+.051*swing,-.095-.174*(1-play)+.043*count*play);
  const contact=(hand,side,grip)=>{
    target.copy(grip).applyQuaternion(horn.quaternion).add(horn.position);
    const arm=side>0?p.leftArmPivot:p.rightArmPivot,elbow=side>0?p.leftElbow:p.rightElbow;
    reachNpcHand(arm,elbow,hand,target.x,target.y,target.z,side*.82,-.72,.13);
  };
  contact(p.leftHandMount,1,palmL);
  contact(p.rightHandMount,-1,palmR);
  for(const [i,key] of keys.entries()){
    const raw=Math.sin(age*(5.3+(i%3)*.61)+i*1.83)+.44*Math.sin(age*3.71+i);
    const press=smoothstep(raw,-.32,.67)*play;
    key.dial.position.z=key.z+.024-.006*press;
    key.finger.position.z=key.z+.063-.020*press;
    key.finger.position.y=key.y+.005+.010*(1-press);
  }
  strapEnd.set(-.023,-.394,.087).applyQuaternion(horn.quaternion).add(horn.position);
  for(const [i,mesh] of strap.entries())rod(mesh,vector(i?-.112:.112,p.headPivot.position.y-.173,.126),strapEnd);
}

