export const PIRATE_CRAFT=Object.freeze({
  runner:{speed:14.1, hp:116, width:1.7,length:5.6, crewZ:-.17},
  rib:{speed:12.4,hp:134,width:2.2,length:5.3, crewZ:-.4},
  skiff:{speed:10.7,hp:103,width:1.72,length:4.5, crewZ:-.52},
});
const linear=(p,h,length)=>({x:p.x+Math.sin(h)*length,z:p.z+Math.cos(h)*length});
export function pirateCombatTargets(boats, x, z, range=75) {
  const rows=[];
  for (const b of boats) {
    if (b.down || Math.abs(b.x-x)>range+4 || Math.abs(b.z-z)>range+4) continue;
    const cfg=PIRATE_CRAFT[b.hull];
    if(!cfg)continue;
    const c=linear(b,b.heading,cfg.crewZ);
    rows.push({id:b.id+":crew",type:"pirateCrew",x:c.x,z:c.z,radius:.64,priority:true,ref:b});
    rows.push({id:b.id,type:"pirateHull",x:b.x,z:b.z,heading:b.heading,
      halfW:cfg.width/2,halfD:cfg.length/2,ref:b});
  }
  return rows;
}
