import * as THREE from "three";

// Shared primitive/material pools are owned by the world-find view. Each
// species supplies a tiny rig and animation callback, not a separate system.
export function makeFrog({part,shell,box,dark,palette},id) {
  const mesh = new THREE.Group(), core = new THREE.Group(), legs = [];
  mesh.add(core);
  const {main,legs:shade,accent,belly}=palette(id);
  part(core,shell,main,[0,.14,-.04],[.20,.13,.22]).castShadow=true;
  part(core,shell,belly,[0,.082,.05],[.16,.068,.19]);
  part(core,shell,main,[0,.18,.11],[.21,.10,.13]);
  for(const side of [-1,1]){
    part(core,shell,accent,[side*.135,.255,.105],[.082,.078,.078]);
    part(core,shell,dark,[side*.143,.268,.155],[.035,.042,.032]);
    const hind=new THREE.Group();
    hind.position.set(side*.13,.10,-.11);core.add(hind);
    part(hind,shell,shade,[side*.08,.045,-.02],[.13,.08,.095]);
    part(hind,box,main,[side*.14,-.038,.015],[.13,.045,.13]);
    part(hind,box,shade,[side*.15,-.062,.075],[.13,.026,.08]);
    const front=new THREE.Group();
    front.position.set(side*.11,.09,.12);core.add(front);
    part(front,box,main,[side*.025,-.035,.04],[.065,.09,.12]);
    part(front,box,shade,[side*.035,-.071,.10],[.09,.026,.08]);
    legs.push({side,hind,front});
  }
  return {
    mesh,
    animate(pose,time,ground){
      const leap=pose.hop??0, crouch=pose.crouch??0;
      mesh.position.set(pose.x,ground(pose.x,pose.z)+.37*leap,pose.z);
      mesh.rotation.y=pose.heading;
      core.scale.set(1+.10*crouch,1-.23*crouch+.08*leap,1+.12*leap);
      core.rotation.x=.15*leap*Math.sin(pose.phase*.5);
      // Compress on the ground; stretch the big back legs on takeoff.
      for(const {side,hind,front} of legs){
        hind.rotation.x=-1.15*leap+.20*crouch;
        hind.rotation.y=side*(.18+.36*leap);
        front.rotation.x=.66*leap-.22*crouch;
      }
      if(leap===0)core.position.y=.004*Math.sin(time*.008);
      else core.position.y=0;
    }
  };
}

export function makeLizard({part,shell,box,dark,palette},id) {
  const mesh=new THREE.Group(), core=new THREE.Group(), legs=[], tails=[];
  mesh.add(core);
  const {main,legs:shade,accent,belly}=palette(id);
  part(core,shell,main,[0,.095,0],[.11,.07,.25]).castShadow=true;
  part(core,shell,belly,[0,.067,.015],[.095,.04,.22]);
  part(core,shell,main,[0,.115,.23],[.105,.064,.135]);
  part(core,box,main,[0,.095,.32],[.115,.065,.12]);
  for(const side of [-1,1]){
    part(core,shell,dark,[side*.086,.145,.26],[.024,.027,.023]);
    for(let n=0;n<2;n++){
      const joint=new THREE.Group();joint.position.set(side*.075,.075,n===0?.14:-.15);
      core.add(joint);
      const upper=part(joint,box,shade,[side*.063,-.023,n===0?.025:-.025],[.15,.036,.042]);
      upper.rotation.y=side*(n===0?-.4:.4);
      part(joint,box,shade,[side*.13,-.046,.037],[.075,.025,.064]);
      legs.push({joint,side,n});
    }
  }
  let parent=core;
  for(let i=0;i<4;i++){
    const joint=new THREE.Group();joint.position.set(0,i===0?.075:0,i===0?-.21:-.135);
    parent.add(joint);
    const width=.061*(1-i*.21);
    part(joint,shell,accent,[0,0,-.066],[width,.032*(1-i*.19),.093]);
    tails.push(joint);parent=joint;
  }
  return {
    mesh,
    animate(pose,time,ground){
      mesh.position.set(pose.x,ground(pose.x,pose.z),pose.z);
      mesh.rotation.y=pose.heading;
      const gait=pose.gait??0;
      core.rotation.z=Math.sin(pose.phase)*.06*gait;
      for(const {joint,side,n} of legs){
        const s=Math.sin(pose.phase+n*Math.PI+(side===1?0:Math.PI));
        joint.rotation.y=side*.43*s*gait;
        joint.rotation.z=side*.25*Math.max(0,s)*gait;
      }
      for(const [i,tail] of tails.entries()){
        const wave=gait?pose.phase*.65:time*.003;
        tail.rotation.y=Math.sin(wave-i*.8)*(.16+.17*gait);
      }
    }
  };
}