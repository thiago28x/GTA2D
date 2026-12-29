import {Batch} from "./home-interior.js";

export function roomPerimeterSections(w,config){
  const rooms=config?.rooms.filter(r=>r.perimeter===w.side)??[];
  if(!rooms.length||w.x1!==w.x2)return [w];
  const min=Math.min(w.z1,w.z2),max=Math.max(w.z1,w.z2);
  const zs=[...new Set([min,max,...rooms.flatMap(r=>[r.minZ,r.maxZ]).filter(z=>z>min&&z<max)])].sort((a,b)=>a-b);
  return zs.slice(1).map((z2,i)=>{
    const z1=zs[i],mid=(z1+z2)/2,room=rooms.find(r=>mid>r.minZ&&mid<r.maxZ);
    return {...w,z1,z2,focusRoom:room,renderHeight:room?.ceiling};
  });
}

export function roomFocusCeilings(config,root){
  return (config?.rooms??[]).map(room=>{
    const {minX,maxX,minZ,maxZ,ceiling,surface}=room,w=maxX-minX,d=maxZ-minZ;
    if(!Number.isFinite(ceiling))return null;
    const batch=new Batch([],[],.80),b=batch.api({x:(minX+maxX)*.5,z:(minZ+maxZ)*.5});
    b.box(w-.04,.123,d-.04,0,ceiling,0,surface);
    b.box(w-.19,.035,d-.19,0,ceiling-.067,0,surface);
    const n=Math.max(2,Math.ceil(d/1.2));
    for(let i=1;i<n;i++)b.box(w-.20,.029,.024,0,ceiling-.093,(i/n-.5)*d,"#776379");
    for(const x of [-w*.5+.09,w*.5-.09])b.box(.065,.052,d-.08,x,ceiling-.081,0,"#706473");
    return {room,mesh:batch.addTo(root,"Local ceiling - "+room.id)};
  }).filter(Boolean);
}

export function closestFocusWall(p,parts){
  if((p.y??0)<.80)return null;
  let best=null,distance=.28;
  for(const q of parts){
    const w=q.wall,dx=w.x2-w.x1,dz=w.z2-w.z1;
    if((p.level??"ground")!==(w.level??"ground"))continue;
    const t=Math.max(0,Math.min(1,((p.x-w.x1)*dx+(p.z-w.z1)*dz)/(dx*dx+dz*dz)));
    const d=Math.hypot(p.x-w.x1-t*dx,p.z-w.z1-t*dz);
    if(d<distance){distance=d;best=q.mesh;}
  }
  return best;
}

