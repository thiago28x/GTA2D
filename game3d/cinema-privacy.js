import * as THREE from "three";
import {Batch} from "./home-interior.js";

const wallSkin="#754250",acoustic="#44333e",rib="#945e65",brass="#bc9067";
const named=(name,root)=>{
  const g=new THREE.Group();g.name=name;root.add(g);return g;
};

// The same collision walls stay in serviceRoom on both sides of a cutaway.
// In the renderer only their upper halves and attached trim lift out.
function surface(b,low,l,h,face){
  const base=.27,wall=face?wallSkin:acoustic;
  low.box(l+.007,base,.167,0,base*.5,0,face?"#533845":"#3e303a");
  for(const s of [-1,1])low.box(l,.041,.022,0,base-.034,s*.092,face?brass:"#775862");
  b.box(l+.007,h-base,.16,0,(h+base)/2,0,wall,{sampleVertices:true});
  if(face){
    b.box(l,.087,.204,0,h-.089,0,"#b18a6f");
    for(const s of [-1,1]){
      b.box(l,.57,.049,0,.66,s*.108,s>0?"#533748":"#45343f");
      b.box(l,.044,.044,0,.985,s*.117,brass);
      b.box(l,.06,.025,0,h-.31,s*.107,"#a66c60");
      const n=Math.max(1,Math.round(l/1.38));
      for(let i=0;i<n;i++){
        const x=(i+.5)*l/n-l/2;
        b.box(.31,h-2.08,.038,x,(h+1.83)/2-.08,s*.096,s>0?rib:"#58414d");
        for(const dx of [-.086,0,.086])b.box(.023,h-2.18,.034,x+dx,(h+1.89)/2-.08,s*.126,s>0?"#bd846d":"#755261");
      }
    }
  }else{
    const n=Math.max(5,Math.round(l/.17));
    for(const s of [-1,1]){
      for(let i=0;i<n;i++){
        const x=(i+.5)*l/n-l/2;
        b.box(l/n*.84,h-.66,.062,x,(h+.38)/2,s*.106,
          ["#5a3d50","#4b3546","#573b4c"][i%3],{sampleVertices:true});
      }
      b.box(l,.045,.046,0,.41,s*.132,"#8c675b");
      b.box(l,.062,.049,0,h-.18,s*.118,"#71505a");
    }
  }
}

export function cinemaRoomLayer(cfg,p){
  if(!cfg)return null;
  if(Math.abs(p.z-cfg.divider)<.53&&
     (p.type==="cinemaPortal"||p.type==="cinemaPosterCase"||p.type==="cinemaScallopSconce"||p.text))
    return "divider";
  return p.z<cfg.divider-.63?"house":null;
}

export function makeCinemaPrivacy(plan,root,lights,walls,ambient){
  const cfg=plan.cinemaPrivacy;
  if(!cfg)return null;
  const house=named("Matinee auditorium",root);
  const divider=named("Matinee lobby divider and attached signage",root);
  const cap=named("Matinee acoustic ceiling",root);
  const facade=new Batch(lights,walls,ambient),houseFurn=new Batch(lights,walls,ambient);
  const baffles=[];
  const facadeWalls=[];
  let revealed=false,faceCut=false;

  function addWall(w,low){
    if(w.finish!=="cinemaLobby"&&w.finish!=="cinemaAcoustic")return false;
    const face=w.finish==="cinemaLobby";
    const batch=face?facade:new Batch(lights,walls,ambient);
    const {x1,x2,z1,z2,height}=w,origin={x:(x1+x2)*.5,z:(z1+z2)*.5};
    surface(batch.api(origin),low.api(origin),x2-x1,height,face);
    if(face)facadeWalls.push({x1,x2,z:z1,top:height,bottom:.27});
    else{
      const mesh=batch.addTo(root,"Matinee acoustic sound-lock baffle");
      if(mesh)baffles.push({mesh,x1,x2,z:z1,top:height,bottom:.27,cut:false});
    }
    return true;
  }

  function decorate(){
    // Span the free doorways above head height without adding invisible
    // collision to their open floor. This crown joins the auditorium lid.
    for(const [x1,x2] of cfg.doors){
      const l=x2-x1,h=plan.wallHeight,y=2.65,space=h-y;
      const b=facade.api({x:(x1+x2)*.5,z:cfg.divider});
      b.box(l+.018,space,.163,0,y+space/2,0,wallSkin);
      for(const s of [-1,1]){
        b.box(l+.024,.071,.19,0,y+.04,s*.058,brass);
        b.box(l+.024,.060,.033,0,h-.31,s*.113,"#a66c60");
        b.box(l+.024,.087,.044,0,h-.089,s*.113,"#b18a6f");
      }
      facadeWalls.push({x1,x2,z:cfg.divider,top:h,bottom:y});
    }
    const roof=new Batch([],[],.95),back=-plan.depth*.5;
    const z=(back+cfg.divider)*.5,d=cfg.divider-back,top=plan.wallHeight;
    const b=roof.api({x:0,z});
    b.box(plan.width,.18,d,0,top-.016,0,"#513d54");
    b.box(plan.width-.48,.062,d-.46,0,top+.077,0,"#624960");
    for(const x of [-plan.width/2+.27,plan.width/2-.27])
      b.box(.119,.052,d-.44,x,top+.104,0,"#a67b64");
    for(const zz of [-d/2+.26,d/2-.26])
      b.box(plan.width-.5,.064,.127,0,top+.103,zz,"#a67b64");
    const n=Math.ceil(d/2.15);
    for(let i=1;i<n;i++){
      const at=(i/n-.5)*d;
      b.box(plan.width-.77,.017,.067,0,top+.117,at,i%4===0?"#8d6572":"#775469");
    }
    roof.addTo(cap,"Cinema acoustic lid and brass cornice");
  }

  const layer=p=>cinemaRoomLayer(cfg,p);
  function intersects(w,p,eye,wasCut=false){
    const dz=eye.z-p.z;
    if(Math.abs(dz)<.22)return false;
    const t=(w.z-p.z)/dz;
    if(t<=0||t>1)return false;
    const x=p.x+(eye.x-p.x)*t;
    const y=(p.elevY??0)+.81+((eye.y??3)-(p.elevY??0)-.81)*t;
    // The avatar and their near look-ahead occupy more than a single ray.
    // A header grazing the ray can otherwise fill the center of the view.
    // Hold a slightly wider margin for already cut-away pieces.
    const edge=wasCut?.25:.09, vertical=wasCut?.38:.23;
    return x>=w.x1-edge&&x<=w.x2+edge&&y>=w.bottom-vertical&&y<=w.top+vertical;
  }
  function capBlocks(p,eye){
    const feet=p.elevY??0,head=feet+.88,h=plan.wallHeight;
    if(eye.y<=h||head>=h)return false;
    const t=(h-head)/(eye.y-head),z=p.z+(eye.z-p.z)*t,x=p.x+(eye.x-p.x)*t;
    return z<cfg.divider+.14&&z>-plan.depth/2-.14&&Math.abs(x)<plan.width/2+.16;
  }
  function update(viewX,viewZ,player,camera){
    if(!player){
      // Models Studio opens as an inspectable cutaway, not a sealed box.
      house.visible=true;cap.visible=false;divider.visible=viewZ<-.26;
      for(const b of baffles)b.mesh.visible=viewZ<-.26;
      return;
    }
    // The long threshold acts as a sound lock and a hysteresis band:
    // no visibility flicker from turning around on the doorway seam.
    if(player.z<cfg.revealAt)revealed=true;
    else if(player.z>cfg.returnAt)revealed=false;
    house.visible=revealed;
    // A door transition can still hold the previous outdoor camera for a
    // frame; only use it once it is in this room’s coordinate neighborhood.
    const usable=camera&&Math.hypot(camera.x-player.x,camera.z-player.z)<35&&Number.isFinite(camera.y);
    const eye=usable?camera:{x:player.x+viewX*7,z:player.z+viewZ*7,y:(player.elevY??0)+5.1};
    cap.visible=!revealed&&!capBlocks(player,eye);
    faceCut=facadeWalls.some(w=>intersects(w,player,eye,faceCut));
    divider.visible=!faceCut;
    for(const b of baffles){b.cut=intersects(b,player,eye,b.cut);b.mesh.visible=!b.cut;}
  }
  decorate();
  return {house,divider,facade,houseFurn,layer,addWall,update,
    finish(){facade.addTo(divider,"Lobby walls, jambs and Art Deco trim");houseFurn.addTo(house,"Auditorium seating and screen");},
    actorVisibility(entries,player){
      if(!player)return;
      for(const {actor,built} of entries??[])
        built.group.visible=revealed||actor.z>=cfg.divider-.60;
    },
    allowsHalo(role){return role==="house"?house.visible:role==="divider"?divider.visible:true;},
  };
}

