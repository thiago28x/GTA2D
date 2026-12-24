import {expect,test} from "bun:test";
import {COLLECTION_VENUES} from "../../shared/collection-venues.js";
import {SERVICE_INTERIORS} from "../../shared/service-interiors.js";
import {HOME_PROP_CATALOG,homePropSpec} from "../../shared/home-prop-catalog.js";
import {INTERIOR_TYPES,interiorRoom,interiorColliders,canLinkInteriorType} from "../../shared/interiors.js";
import {createVisit} from "../../shared/interior-service.js";
import {canPlayerMoveTo,stepPlayerOnFoot} from "../../shared/player-physics.js";

for(const [type,plan] of Object.entries(SERVICE_INTERIORS)){
  test(type+" uses catalog props and connected, solid room geometry",()=>{
    expect(interiorRoom(type)).toBe(plan);
    expect(interiorColliders(type)).toBe(plan.colliders);
    expect(INTERIOR_TYPES[type].previewOnly).not.toBe(true);
    expect(canLinkInteriorType({presetKey:plan.exterior.presetKey},type)).toBe(true);
    expect(canLinkInteriorType({presetKey:"trailer_double_wide"},type)).toBe(false);
    const visit=createVisit(type,"preview");
    const recipients=(COLLECTION_VENUES[type]??[]).filter(v=>!v.existingActor&&!v.machine);
    expect(visit.cast.map(a=>a.sinkId)).toEqual(recipients.map(v=>v.id));
    expect(INTERIOR_TYPES[type].transactions).toEqual({});
    const walk=(x,z)=>canPlayerMoveTo(x,z,visit.obstacles,[],undefined,undefined,{interior:true});
    expect(walk(plan.spawn.x,plan.spawn.z)).toBe(true);
    expect(walk(plan.exit.x,plan.exit.z)).toBe(true);
    for(const prop of plan.props){
      expect(Object.hasOwn(HOME_PROP_CATALOG,prop.type)).toBe(true);
      const p=homePropSpec(prop);
      if(p.solid&&p.level!=="mezzanine"){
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
  const industrial=Object.values(SERVICE_INTERIORS).filter(plan=>plan.style!=="gallery"&&plan.style!=="retail");
  const users=type=>industrial.filter(plan=>plan.props.some(p=>p.type===type)).length;
  expect(users("steelShelf")).toBe(industrial.length);
  expect(users("serviceStrip")).toBe(industrial.length);
  expect(users("officeDesk")).toBeGreaterThanOrEqual(3);
  expect(users("plasticTotes")).toBe(industrial.length);
  expect(users("palletStack")).toBeGreaterThanOrEqual(2);
  expect(users("fishCrates")).toBeGreaterThanOrEqual(2);
});


test("Redban enlarged hangar has a separate elevated mezzanine and continuous stair geometry",()=>{
  const room=SERVICE_INTERIORS.redbanHangar,m=room.mezzanine;
  // Maintain usable headroom on both levels without freezing art dimensions.
  expect(m.y-homePropSpec(room.props.find(p=>p.type==="mezzanineDeck")).h).toBeGreaterThan(2);
  expect(room.wallHeight-m.y).toBeGreaterThan(2);
  const deck=room.props.find(p=>p.type==="mezzanineDeck"),stair=room.props.find(p=>p.type==="steelStair");
  expect(deck.y).toBe(m.y);
  expect(stair.h).toBe(m.y);
  expect(stair.z-stair.d/2).toBeCloseTo(m.z+m.d/2,2);
  expect(room.props.some(p=>p.type==="officeDesk"&&p.level==="mezzanine"&&p.y===m.y)).toBe(true);
  expect(room.props.some(p=>p.type==="officeDesk"&&p.level!=="mezzanine")).toBe(false);
  // Ascend and descend using the same on-foot physics as client and server,
  // rather than directly setting an upstairs coordinate.
  const s=m.stairs,player={x:s.x,z:s.z+s.d/2+.61,heading:Math.PI,elevY:0,vx:0,vz:0,speed:0,animPhase:0};
  const opts={interior:true,colliders:room.colliders,azimuth:0};
  const step=(input,n)=>{for(let i=0;i<n;i++)stepPlayerOnFoot(player,input,.05,opts);};
  step({up:true},27);step({},10);
  expect(player.elevY).toBeCloseTo(m.y);
  expect(player.z).toBeLessThan(m.z+m.d/2);
  for(const region of m.upperRegions)
    expect(canPlayerMoveTo(region.x,region.z,room.colliders,[],undefined,undefined,{interior:true,elevY:m.y})).toBe(true);
  // Under the deck is still ordinary ground; the high portion of stairs
  // cannot be entered from ground by snapping to its height.
  expect(canPlayerMoveTo(3.35,-5.05,room.colliders,[],undefined,undefined,{interior:true})).toBe(true);
  expect(canPlayerMoveTo(s.x,s.z,room.colliders,[],undefined,undefined,{interior:true})).toBe(false);
  // Private movement does not synchronize jump-height over the wire, so
  // even a client jump cannot leave the upper floor through a solid rail.
  expect(canPlayerMoveTo(m.x,m.z+m.d/2+.4,room.colliders,[],undefined,undefined,{interior:true,elevY:m.y,jumpY:.6})).toBe(false);
  step({down:true},30);step({},10);
  expect(player.elevY).toBe(0);
  expect(player.z).toBeGreaterThan(s.z+s.d/2-.1);
  for(const p of room.props.filter(p=>p.level==="mezzanine"&&homePropSpec(p).solid)){
    const spec=homePropSpec(p),c=Math.abs(Math.cos(p.heading??0)),s=Math.abs(Math.sin(p.heading??0));
    expect(Math.abs(p.x-m.x)+(spec.w*c+spec.d*s)/2).toBeLessThanOrEqual(m.w/2+.04);
    expect(Math.abs(p.z-m.z)+(spec.w*s+spec.d*c)/2).toBeLessThanOrEqual(m.d/2+.04);
    // The upper prop must not project a phantom obstacle onto the floor.
    expect(room.colliders.some(o=>Math.abs(o.x-p.x)<1e-6&&Math.abs(o.z-p.z)<1e-6)).toBe(false);
  }
});
