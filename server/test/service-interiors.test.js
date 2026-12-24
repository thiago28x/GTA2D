import {expect,test} from "bun:test";
import {SERVICE_INTERIORS} from "../../shared/service-interiors.js";
import {HOME_PROP_CATALOG,homePropSpec} from "../../shared/home-prop-catalog.js";
import {INTERIOR_TYPES,interiorRoom,interiorColliders,canLinkInteriorType} from "../../shared/interiors.js";
import {createVisit} from "../../shared/interior-service.js";
import {canPlayerMoveTo} from "../../shared/player-physics.js";

for(const [type,plan] of Object.entries(SERVICE_INTERIORS)){
  test(type+" uses catalog props and connected, solid room geometry",()=>{
    expect(interiorRoom(type)).toBe(plan);
    expect(interiorColliders(type)).toBe(plan.colliders);
    expect(INTERIOR_TYPES[type].previewOnly).toBe(true);
    expect(canLinkInteriorType({presetKey:plan.exterior?.presetKey??plan.exterior?.preset},type)).toBe(false);
    const visit=createVisit(type,"preview");
    expect(visit.cast).toEqual([]);
    expect(INTERIOR_TYPES[type].transactions).toEqual({});
    const walk=(x,z)=>canPlayerMoveTo(x,z,visit.obstacles,[],undefined,undefined,{interior:true});
    expect(walk(plan.spawn.x,plan.spawn.z)).toBe(true);
    expect(walk(plan.exit.x,plan.exit.z)).toBe(true);
    for(const prop of plan.props){
      expect(Object.hasOwn(HOME_PROP_CATALOG,prop.type)).toBe(true);
      const p=homePropSpec(prop);
      if(p.solid){
        const c=Math.abs(Math.cos(p.heading??0)),s=Math.abs(Math.sin(p.heading??0));
        expect(Math.abs(p.x)+(p.w*c+p.d*s)/2).toBeLessThanOrEqual(plan.width/2+.03);
        expect(Math.abs(p.z)+(p.w*s+p.d*c)/2).toBeLessThanOrEqual(plan.depth/2+.03);
        expect(walk(p.x,p.z)).toBe(false);
      }
    }
    // Discover the actual free floor; don't assume exact paths or freeze art.
    const step=.10,queue=[[0,0]],seen=new Set(),reached=new Set();
    for(let i=0;i<queue.length;i++){
      const [u,v]=queue[i],key=u+","+v;
      if(seen.has(key))continue;seen.add(key);
      const x=plan.spawn.x+u*step,z=plan.spawn.z+v*step;
      if(Math.abs(x)>plan.width/2+.4||Math.abs(z)>plan.depth/2+.4||!walk(x,z))continue;
      expect(Math.abs(x)).toBeLessThan(plan.width/2+.05);
      expect(Math.abs(z)).toBeLessThan(plan.depth/2+.05);
      for(const r of plan.regions)if(Math.hypot(r.x-x,r.z-z)<.17)reached.add(r.label);
      for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]])queue.push([u+dx,v+dz]);
    }
    for(const r of plan.regions){
      expect(walk(r.x,r.z)).toBe(true);
      expect(reached.has(r.label)).toBe(true);
    }
  });
}

test("industrial pieces are reused between distinct interior plans",()=>{
  const users=type=>Object.values(SERVICE_INTERIORS).filter(plan=>plan.props.some(p=>p.type===type)).length;
  expect(users("steelShelf")).toBe(Object.keys(SERVICE_INTERIORS).length);
  expect(users("serviceStrip")).toBe(Object.keys(SERVICE_INTERIORS).length);
  expect(users("officeDesk")).toBeGreaterThanOrEqual(3);
  expect(users("plasticTotes")).toBe(Object.keys(SERVICE_INTERIORS).length);
  expect(users("palletStack")).toBeGreaterThanOrEqual(2);
  expect(users("fishCrates")).toBeGreaterThanOrEqual(2);
});
