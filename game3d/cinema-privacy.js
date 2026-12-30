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
  if(!cfg||p.sideWing)return null;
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
  const baffles=[],wingWalls=[],wingCaps=[];
  const facadeWalls=[];
  let revealed=false,faceCut=false,inWing=false;

  function wingWall(w,low){
    const tall=w.finish==="cinemaWingTall",stall=w.finish==="cinemaWingStall",room=w.room;
    const dx=w.x2-w.x1,dz=w.z2-w.z1,l=Math.hypot(dx,dz),h=w.height;
    const origin={x:(w.x1+w.x2)/2,z:(w.z1+w.z2)/2,heading:Math.atan2(-dz,dx)};
    const own=new Batch(lights,walls,ambient),b=own.api(origin),shoe=low.api(origin);
    if(tall)surface(b,shoe,l,h,true);
    else{
      const tile=room==="restrooms"||stall,wall=tile?"#8c9b86":room==="utility"?"#7d7a76":"#846979";
      const base=tile?"#56827a":"#593d50";
      shoe.box(l,.24,.168,0,.12,0,base);
      b.box(l,h-.24,.16,0,(h+.24)*.5,0,wall,{sampleVertices:true});
      for(const s of [-1,1]){
        b.box(l,.48,.034,0,.54,s*.103,base,{sampleVertices:true});
        b.box(l,.037,.042,0,.80,s*.112,tile?"#c9bd9c":"#ba936b");
        b.box(l,.073,.047,0,h-.104,s*.111,tile?"#637f74":"#594254");
        if(tile)for(let i=1;i<Math.ceil(l/.46);i++)
          b.box(.010,.43,.017,-l*.5+i*l/Math.ceil(l/.46),.54,s*.126,"#72978b");
      }
    }
    const mesh=own.addTo(root,tall?"Grand room west facade":"Low west-wing room wall");
    if(mesh)wingWalls.push({...w,mesh,bottom:tall?.27:.24,top:h,cut:false});
    return true;
  }

  function wingHeader(x,z1,z2,y,top){
    const h=top-y,l=z2-z1;
    const batch=new Batch(lights,walls,ambient),b=batch.api({x,z:(z1+z2)*.5,heading:Math.PI*.5});
    b.box(l+.010,h,.177,0,y+h*.5,0,top>3?"#754855":"#705767");
    for(const side of [-1,1])
      b.box(l+.026,.052,.031,0,y+.035,side*.109,"#bc9067");
    const mesh=batch.addTo(root,"West-wing doorway transom");
    if(mesh)wingWalls.push({x1:x,x2:x,z1,z2,mesh,bottom:y,top,cut:false});
  }

  function wingCeilings(){
    const w=cfg.wing;
    if(!w)return;
    for(const door of [w.houseDoor,w.lobbyDoor])wingHeader(w.x2,...door,2.71,plan.wallHeight);
    for(const r of w.rooms)wingHeader(w.spine,...r.door,2.56,w.height);
    const areas=[{x1:w.spine,x2:w.x2,z1:w.z1,z2:w.z2,id:"corridor"},
      ...w.rooms.map(r=>({...r,x1:w.x1,x2:w.spine}))];
    for(const r of areas){
      const {x1,x2,z1,z2}=r,dx=x2-x1,dz=z2-z1,h=w.height;
      const batch=new Batch([],[],.96),b=batch.api({x:(x1+x2)/2,z:(z1+z2)/2});
      b.box(dx,.155,dz,0,h,0,r.id==="corridor"?"#6c5366":"#5d4a59");
      b.box(dx-.11,.031,dz-.11,0,h-.084,0,r.id==="restrooms"?"#aeb09c":"#b5a08e");
      for(let j=1,n=Math.ceil(dz/1.82);j<n;j++)
        b.box(dx-.12,.031,.038,0,h-.108,(j/n-.5)*dz,"#986e62");
      for(const x of [-dx*.5+.09,dx*.5-.09])
        b.box(.052,.036,dz-.052,x,h+.079,0,"#9d7869");
      const n=Math.ceil(dz/1.07);
      for(let i=1;i<n;i++)
        b.box(dx-.18,.019,.032,0,h+.081,(i/n-.50)*dz,"#826775");
      const mesh=batch.addTo(root,"Low ceiling - "+r.id);
      if(mesh)wingCaps.push({...r,mesh,h});
    }
  }

  function addWall(w,low){
    if(w.finish?.startsWith("cinemaWing"))return wingWall(w,low);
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
    // The projectionist works in the west booth. Its remote projector
    // head sits high above the audience instead of blocking an aisle.
    const optics=facade.api({x:0,z:cfg.divider-.117});
    optics.box(.58,.30,.32,0,4.345,-.079,"#3c323b");
    optics.box(.49,.033,.32,0,4.517,-.083,"#bc9067");
    optics.cyl(.072,.072,.050,0,4.365,-.264,"#b7c9c6",{rotX:Math.PI*.5,glow:.43});
    const roof=new Batch([],[],.95),back=cfg.screenWall??-plan.depth*.5;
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
    const rx=eye.x-p.x,rz=eye.z-p.z,z1=w.z1??w.z,z2=w.z2??w.z;
    const wx=w.x2-w.x1,wz=z2-z1;
    const det=rx*wz-rz*wx;
    if(Math.abs(det)<.0003)return false;
    const dx=w.x1-p.x,dz=z1-p.z;
    const t=(dx*wz-dz*wx)/det,u=(dx*rz-dz*rx)/det;
    if(t<=0||t>1)return false;
    const y=(p.elevY??0)+.81+((eye.y??3)-(p.elevY??0)-.81)*t;
    // The avatar and their near look-ahead occupy more than a single ray.
    // A header grazing the ray can otherwise fill the center of the view.
    // Hold a slightly wider margin for already cut-away pieces.
    const edge=wasCut?.25:.09, vertical=wasCut?.38:.23;
    const margin=edge/Math.hypot(wx,wz);
    return u>=-margin&&u<=1+margin&&y>=w.bottom-vertical&&y<=w.top+vertical;
  }
  function capBlocks(p,eye){
    const feet=p.elevY??0,head=feet+.88,h=plan.wallHeight;
    if(eye.y<=h||head>=h)return false;
    const t=(h-head)/(eye.y-head),z=p.z+(eye.z-p.z)*t,x=p.x+(eye.x-p.x)*t;
    return z<cfg.divider+.14&&z>(cfg.screenWall??-plan.depth/2)-.14&&Math.abs(x)<plan.width/2+.16;
  }
  function update(viewX,viewZ,player,camera){
    if(!player){
      // Models Studio opens as an inspectable cutaway, not a sealed box.
      house.visible=true;cap.visible=false;divider.visible=viewZ<-.26;
      for(const b of baffles)b.mesh.visible=viewZ<-.26;
      for(const r of wingCaps)r.mesh.visible=false;
      for(const wall of wingWalls)wall.mesh.visible=Math.abs(wall.x2-wall.x1)>.1?viewZ<-.28:viewX>.4;
      return;
    }
    // The long threshold acts as a sound lock and a hysteresis band:
    // no visibility flicker from turning around on the doorway seam.
    const wing=cfg.wing;
    if(wing){
      if(player.x<wing.x2-.14&&player.z>=wing.z1&&player.z<=wing.z2)inWing=true;
      else if(player.x>wing.x2+.14||player.z<wing.z1-.15||player.z>wing.z2+.15)inWing=false;
    }
    if(inWing)revealed=false;
    else if(player.z<cfg.revealAt)revealed=true;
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
    for(const w of wingWalls){
      w.cut=intersects(w,player,eye,w.cut);
      w.mesh.visible=!w.cut;
    }
    const head=(player.elevY??0)+.85;
    for(const r of wingCaps){
      const inside=(x,z,pad)=>x>r.x1-pad&&x<r.x2+pad&&z>r.z1-pad&&z<r.z2+pad;
      const occupied=inside(player.x,player.z,.13);
      const t=eye.y>r.h&&head<r.h?(r.h-head)/(eye.y-head):-1;
      const crosses=t>0&&inside(player.x+(eye.x-player.x)*t,player.z+(eye.z-player.z)*t,.13);
      r.mesh.visible=!crosses&&!(occupied&&eye.y>r.h+.12);
    }
  }
  decorate();wingCeilings();
  return {house,divider,facade,houseFurn,layer,addWall,update,
    finish(){facade.addTo(divider,"Lobby walls, jambs and Art Deco trim");houseFurn.addTo(house,"Auditorium seating and screen");},
    actorVisibility(entries,player){
      if(!player)return;
      for(const {actor,built} of entries??[])
        built.group.visible=revealed||actor.z>=cfg.divider-.60||(cfg.wing&&actor.x<cfg.wing.x2-.06);
    },
    allowsHalo(role){return role==="house"?house.visible:role==="divider"?divider.visible:true;},
  };
}

