import * as THREE from "three";

const smooth=(x,a,b)=>{
  const t=Math.max(0,Math.min(1,(x-a)/(b-a)));
  return t*t*(3-2*t);
};
const window=(x,a,b,c,d)=>smooth(x,a,b)*(1-smooth(x,c,d));

const BROWSE_PROFILES=Object.freeze({
  bakery:Object.freeze({id:"bakery",period:13.6,pause:.9}),
  label:Object.freeze({id:"label",period:11.3,pause:0}),
  surf:Object.freeze({id:"surf",period:14.1,pause:1.16}),
  scan:Object.freeze({id:"scan",period:15.7,pause:1.8}),
});

export function interiorBrowseProfile(type,actor){
  if(type==="grocery")return actor?.id==="grocery/0"?BROWSE_PROFILES.bakery:BROWSE_PROFILES.label;
  return type==="surf"?BROWSE_PROFILES.surf:BROWSE_PROFILES.scan;
}

/** The authored character faces a known fixture. These are hand props,
 * not removable shelves, inventory or a shop transaction. */
export function createBrowseSample(built,profile){
  const style=profile?.id;
  if(!style||style==="scan")return null;
  const group=new THREE.Group();
  group.name="Non-interactive shopper sample: "+style;
  function face(size,color,x,y,z,angle=0){
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(...size),new THREE.MeshLambertMaterial({color}));
    mesh.position.set(x,y,z);mesh.rotation.z=angle;group.add(mesh);
  }
  if(style==="bakery"){
    face([.191,.104,.122],"#b26e3f",0,.067,.057);
    face([.172,.033,.105],"#dc9b56",0,.128,.057);
    face([.084,.112,.128],"#ebe2bf",-.02,.066,.059,.14);
    for(const x of [-.066,.070])face([.030,.014,.096],"#eac786",x,.147,.057,.68);
  }else if(style==="surf"){
    face([.172,.101,.066],"#eccb70",0,.052,.044);
    face([.146,.071,.007],"#45767a",0,.051,.079);
    face([.064,.023,.005],"#e9e5a7",.024,.054,.084);
  }else{
    face([.145,.23,.09],"#a6c179",0,.079,.047);
    face([.123,.075,.007],"#f5edd0",0,.101,.096);
    face([.134,.016,.091],"#f5edd0",0,.195,.048);
  }
  group.visible=false;
  built.parts.rightHandMount.add(group);
  return group;
}

export function applyInteriorBrowse(parts,sample,time,index,interrupted,profile=BROWSE_PROFILES.label){
  if(interrupted){if(sample)sample.visible=false;return;}
  const phase=Math.max(0,(Math.max(0,time)+index*4.37)%profile.period-profile.pause);
  const scan=window(phase,0,.64,2.36,3.38);
  const reach=window(phase,2.5,3.25,3.64,4.3);
  const read=window(phase,3.58,4.32,6.20,7.03);
  const replace=window(phase,6.3,7.01,7.55,8.24);
  const consider=window(phase,7.7,8.3,9.16,10.20);
  const {headPivot:head,bodyPivot:body,rightArmPivot:right,leftArmPivot:left,rightElbow:elbow,
    rightHandMount:hand,leftElbow,hipY}=parts;
  // All shifts stay inside the articulated body rig. Keep the resident's
  // authoritative position and collision/talk point, including while using E.
  body.rotation.x=.11*scan+.13*(reach+replace)-.055*read;
  body.rotation.y=.08*Math.sin(phase*2.3)*scan-.12*read;
  body.position.y=hipY-.03*(reach+replace);
  head.rotation.x=.28*scan-.16*(reach+replace)+.30*read-.12*consider;
  head.rotation.y=.36*Math.sin(phase*1.54)*scan+.12*read-.22*consider;
  head.rotation.z=.15*read-.10*consider;
  right.rotation.set(-.15-1.18*(reach+replace)-.48*read,.16+.31*read,-.14);
  elbow.rotation.x=-.24-.26*(reach+replace)-1.5*read;
  hand.rotation.set(-right.rotation.x-elbow.rotation.x-.08,.45*read*Math.sin(phase*2.02),.13*read);
  left.rotation.set(-.11-.35*read-.22*consider,-.24*read,.12+.12*consider);
  leftElbow.rotation.x=-.19-.62*read;

  if(profile.id==="bakery"){
    // Catch the smell, bring the wrapped loaf up a bit, pause and nod.
    const smell=window(phase,4.08,4.66,5.70,6.5), nod=window(phase,7.55,8.48,9.45,10.58);
    head.rotation.x-=.42*smell-.18*Math.sin(phase*5.1)*nod;
    body.rotation.x+=.075*smell;
    elbow.rotation.x-=.23*smell;
    hand.rotation.y=.14*smell;
  }else if(profile.id==="surf"){
    // Compare the two existing boards while turning a little box of wax.
    const first=window(phase,.58,1.32,2.08,3.15), second=window(phase,7.80,8.55,10.24,11.3);
    head.rotation.y+=.65*(first-second);body.rotation.y+=.26*(first-second);
    left.rotation.x-=.72*second;left.rotation.z+=.24*second;
    hand.rotation.y=.52*read;
  }else if(profile.id==="scan"){
    // No gun prop or pickup; just glance and point at the rack.
    right.rotation.x=-.22-.63*consider;
    elbow.rotation.x=-.32-.36*consider;
    head.rotation.y+=.29*Math.sin(phase*.91);
  }
  if(sample)sample.visible=phase>=3.6&&phase<7.54;
}
