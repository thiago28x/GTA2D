const cap=(x,a,b)=>Math.min(b,Math.max(a,x));
const mix=(a,b,t)=>a+(b-a)*t;

// Root XZ stays on the gameplay mount. Fit only the visible articulated rig:
// preserve the cushion contact, put the backs of the calves past the lip,
// and target the floor or the fitting's actual footrest. Short stylized legs
// can hang on tall seats instead of stretching or sinking into the furniture.
export function applyFurnitureSeat(p,contact,weight=1,groundOffset=null,restArms=true){
  if(!p?.leftKnee||!p.rightKnee||!contact||!Number.isFinite(contact.height))return false;
  const {bodyPivot:body,leftLegPivot:left,rightLegPivot:right,hipY}=p;
  const scale=body.parent?.scale.y??1;
  if(!(scale>0))return false;
  const thigh=-p.leftKnee.position.y,shin=hipY-thigh-left.position.y-.02;
  if(!(thigh>0&&shin>0))return false;
  const depth=p.seatRig?.depth??.22;
  const boot=p.seatRig?.heelDepth??depth*.48;
  const pad=depth*.31;
  const hip=pad+(groundOffset==null?0:(contact.height-groundOffset)/scale);
  const floor=(contact.foot??0);
  const lean=contact.foot>0?.17:-.085;
  const hipOverFoot=(contact.height-floor)/scale+pad+left.position.y;
  const drop=cap(hipOverFoot-shin*Math.cos(lean),-thigh*.28,thigh*.67);
  const pitch=-Math.acos(drop/thigh);
  const reach=-Math.sin(pitch)*thigh;
  const edge=Math.max(0,contact.edge??.16);
  const calfSetback=Math.max(0,Math.sin(lean)*shin);
  const needs=(edge+.012)/scale+boot+calfSetback-reach;
  const slide=Math.min(Math.max(0,needs),
    Math.max(0,contact.slide??edge-.040)/scale);
  body.position.y=mix(body.position.y,hip,weight);
  body.position.z=mix(body.position.z,slide,weight);
  for(const [leg,knee] of [[left,p.leftKnee],[right,p.rightKnee]]){
    leg.rotation.x=mix(leg.rotation.x,pitch,weight);
    leg.rotation.y*=1-weight;
    leg.rotation.z*=1-weight;
    knee.rotation.x=mix(knee.rotation.x,lean-pitch,weight);
  }
  if(restArms){
    p.leftArmPivot.rotation.x=mix(p.leftArmPivot.rotation.x,-.22,weight);
    p.rightArmPivot.rotation.x=mix(p.rightArmPivot.rotation.x,-.22,weight);
    p.leftElbow.rotation.x=mix(p.leftElbow.rotation.x,-.88,weight);
    p.rightElbow.rotation.x=mix(p.rightElbow.rotation.x,-.88,weight);
  }
  if(p.seatSkirt)p.seatSkirt.rotation.x=(pitch*.81)*weight;
  if(p.seatDrape)p.seatDrape(pitch,lean,weight);
  if(p.seatFrame)Object.assign(p.seatFrame,{contact,weight,groundOffset,active:true,legX:left.rotation.x,pitch});
  return true;
}

// An upper-body gesture can lean into the table without pulling the seated
// legs backwards through the fixture. Keep the solved thigh angle in place.
export function retainFurnitureFeet(p){
  const pose=p?.seatFrame;
  if(!pose?.active)return;
  const r=p.bodyPivot.rotation;
  const x=pose.legX-r.x*pose.weight;
  p.leftLegPivot.rotation.set(x,-r.y*pose.weight,-r.z*pose.weight);
  p.rightLegPivot.rotation.set(x,-r.y*pose.weight,-r.z*pose.weight);
  if(p.seatSkirt)p.seatSkirt.rotation.x=(pose.pitch*.81-r.x)*pose.weight;
}
