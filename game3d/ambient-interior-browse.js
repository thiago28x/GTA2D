import * as THREE from "three";

const smooth=(x,a,b)=>{
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return t*t*(3-2*t);
};
const window=(x,a,b,c,d)=>smooth(x,a,b)*(1-smooth(x,c,d));

/** Existing shop residents browse the fixture they already face. A sample
 * is pure hand scenery, not a shelf inventory, item, or shop transaction. */
export function createBrowseSample(built,type,index){
  if(type!=="grocery"&&type!=="surf")return null;
  const group=new THREE.Group();
  group.name="Non-interactive shopper sample";
  const colors=type==="surf"?["#e9bb5e","#406a62"]:index%2?["#f39a45","#ffe3a6"]:["#a6c179","#f4e9bd"];
  function face(size,color,x,y,z){
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(...size),new THREE.MeshLambertMaterial({color}));
    mesh.position.set(x,y,z);group.add(mesh);
  }
  const tall=type==="grocery"?1:.57;
  face([.145,.23*tall,.09],colors[0],0,.079,.047);
  face([.123,.075*tall,.007],colors[1],0,.101,.096);
  face([.134,.016,.091],colors[1],0,.195*tall,.048);
  group.visible=false;
  built.parts.rightHandMount.add(group);
  return group;
}

export function applyInteriorBrowse(parts,sample,time,index,interrupted){
  if(interrupted){if(sample)sample.visible=false;return;}
  const period=11+index*.78;
  const phase=(Math.max(0,time)+index*4.37)%period;
  const scan=window(phase,0,.64,2.36,3.38);
  const reach=window(phase,2.5,3.25,3.64,4.3);
  const read=window(phase,3.58,4.32,6.20,7.03);
  const replace=window(phase,6.3,7.01,7.55,8.24);
  const consider=window(phase,7.7,8.3,9.16,10.20);
  const {headPivot:head,bodyPivot:body,rightArmPivot:right,leftArmPivot:left,rightElbow:elbow,
    rightHandMount:hand,leftElbow,hipY}=parts;
  // Read, extend toward the shelf, turn the box to see the label and put
  // it back. A surf board or firearm rack itself is never removed.
  body.rotation.x=.11*scan+.13*(reach+replace)-.055*read;
  body.rotation.y=.08*Math.sin(phase*2.3)*scan-.12*read;
  body.position.y=hipY-.03*(reach+replace);
  head.rotation.x=.28*scan-.16*(reach+replace)+.30*read-.12*consider;
  head.rotation.y=.36*Math.sin(phase*1.54)*scan+.12*read-.22*consider;
  head.rotation.z=.15*read-.10*consider;
  right.rotation.set(-.15-1.18*(reach+replace)-.48*read,.16+.31*read,-.14);
  elbow.rotation.x=-.24-.26*(reach+replace)-1.50*read;
  hand.rotation.set(-right.rotation.x-elbow.rotation.x-.08,.45*read*Math.sin(phase*2.02),.13*read);
  left.rotation.set(-.11-.35*read-.22*consider,-.24*read,.12+.12*consider);
  leftElbow.rotation.x=-.19-.62*read;
  if(sample)sample.visible=phase>=3.6&&phase<7.54;
}
