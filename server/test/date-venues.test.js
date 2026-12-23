import {expect,test} from "bun:test";
import {readFileSync} from "node:fs";
import {buildIslandStaticLayout} from "../../shared/island-layout.js";
import {deriveDoors,INTERIOR_TYPES} from "../../shared/interiors.js";
import {createVisit} from "../../shared/interior-service.js";
import {chooseDatePair,chooseDateDancePair,COMPANION_VENUES,dateRoute,dateService,insideWalkable,makeDateWalk,sampleDateWalk} from "../../shared/date-venues.js";
import {DATE_PERSONALITIES,DATE_SOCIAL_ACTIONS,personalityId,socialChoices,socialOutcome} from "../../shared/date-social.js";
import {NPC_EMOTE_BY_ID,NPC_EMOTES} from "../../shared/npc-emote-catalog.js";
import {COMPANION_LINES,pickCompanionLine} from "../../shared/companion-copy.js";
import {partyInteractionTree} from "../../game3d/interaction-tree.js";
import {BAR_COUNTER_SURFACE_Y,BAR_LAYOUTS} from "../../shared/bar-layouts.js";
import {SHOP_COUNTER} from "../../shared/interiors.js";

test("Vice Key date pairs use real doors and never share with ambient residents",()=>{
  const map=JSON.parse(readFileSync(new URL("../../data/island-maps/vice-key-1.json",import.meta.url),"utf8"));
  const {buildingAnchors}=buildIslandStaticLayout({map});
  const doors=new Map(deriveDoors(buildingAnchors).map(d=>[d.doorId,d]));
  for(const venue of Object.values(COMPANION_VENUES)){
    expect(doors.get(venue.doorId)?.type).toBe(venue.type);
    const visit=createVisit(venue.type,venue.doorId);
    const pair=chooseDatePair(visit,venue);
    expect(pair).toBeTruthy();
    expect(pair.player.x===pair.partner.x && pair.player.z===pair.partner.z).toBe(false);
    expect(insideWalkable(visit,pair.player.approach,.42)).toBe(true);
    const route=dateRoute(visit,visit.position,pair.partner.approach);
    expect(route).toBeTruthy();
    const walk=makeDateWalk(visit.position,route);
    for(let t=20;t<walk.ms;t+=45) {
      expect(insideWalkable(visit,sampleDateWalk(walk,t),.24)).toBe(true);
    }
    if(BAR_LAYOUTS[venue.type] && pair.props){
      expect(pair.surface.y).toBeCloseTo(BAR_COUNTER_SURFACE_Y,2);
      for(const p of pair.props)expect(BAR_LAYOUTS[venue.type].fixtures.some(([kind,x,z,w,h,angle=0])=>{
        if(kind!=="counter")return false;
        const dx=p.x-x,dz=p.z-z,c=Math.cos(angle),s=Math.sin(angle);
        return Math.abs(dx*c-dz*s)<w/2+.04 && Math.abs(dx*s+dz*c)<h/2+.065;
      })).toBe(true);
    }else if(venue.type==="bar")expect(pair.surface.y).toBeCloseTo(SHOP_COUNTER.height,2);
    if(venue.mode==="browse")expect(pair.partner.seat).toBe(0);
    else {
      expect(venue.items.every(id=>INTERIOR_TYPES[venue.type].transactions[id].price>0)).toBe(true);
      const service=dateService(visit,venue,pair);
      expect(service.duration).toBeGreaterThan(service.placeAt);
      for(const track of [service.outward,service.returning]) {
        expect(track).toBeTruthy();
        for(let t=0;t<track.ms;t+=70)
          expect(insideWalkable(visit,sampleDateWalk(track,t),.23)).toBe(true);
      }
    }
    if(venue.dance){
      const dance=chooseDateDancePair(visit,venue,pair);
      expect(dance).toBeTruthy();
      expect(Math.hypot(dance.player.x-dance.partner.x,dance.player.z-dance.partner.z)).toBeGreaterThan(.95);
      expect(insideWalkable(visit,dance.player,.42)).toBe(true);
      expect(insideWalkable(visit,dance.partner,.39)).toBe(true);
      visit.cast.push({id:"floor-is-busy",...dance.partner});
      expect(chooseDateDancePair(visit,venue,pair)).toBe(null);
    }
    visit.cast.push(...venue.pairs.map(p=>({id:"occupied-"+p.id,...p.partner})));
    expect(chooseDatePair(visit,venue)).toBe(null);
  }
});

test("date track sampling reuses an optional buffer without changing pose or boundaries",()=>{
  const track=makeDateWalk({x:0,z:0},[{x:1,z:0},{x:1,z:2}],2);
  const scratch={x:NaN,z:NaN,heading:NaN,moving:null};
  expect(sampleDateWalk(null,0,scratch)).toBeNull();
  expect(sampleDateWalk({track:[]},0,scratch)).toBeNull();
  const start=sampleDateWalk(track,-25);
  expect(start).toMatchObject({x:0,z:0,moving:true});
  const edge=sampleDateWalk(track,track.track[1].at,scratch);
  expect(edge).toBe(scratch);
  expect(edge).toMatchObject({x:1,z:0,heading:track.track[1].heading,moving:true});
  for(const elapsed of [0,1,200,499,500,501,900,1499,1500,1550]){
    expect(sampleDateWalk(track,elapsed,scratch)).toEqual(sampleDateWalk(track,elapsed));
  }
  expect(scratch).toMatchObject({x:1,z:2,moving:false});
  expect(start).toMatchObject({x:0,z:0,moving:true});
});

test("social tree uses real clips and applies seating, room, and affinity guards",()=>{
  const p={personality:"daydreamer"};
  const ids=socialChoices({seated:false,closeQuarters:false,affection:40,profile:p});
  expect(NPC_EMOTES.slice(0,10).every(c=>ids.includes(c.id))).toBe(true);
  const seated=socialChoices({seated:true,closeQuarters:true,affection:0,profile:p});
  expect(seated.includes("victory")).toBe(false);
  expect(seated.includes("kiss")).toBe(false);
  expect(seated.includes("joke")).toBe(true);
  const known=new Set(Array.from({length:180},(_,i)=>personalityId(i)));
  expect(known.size).toBe(Object.keys(DATE_PERSONALITIES).length);
  for(const id of ids) {
    const action=DATE_SOCIAL_ACTIONS[id],result=socialOutcome(id,p,40);
    expect(action.copy).toHaveLength(4);
    if(result.pair)expect(result).toMatchObject({pair:"high_five",cue:"party_high_five",player:null,reaction:null});
    else expect(NPC_EMOTE_BY_ID[result.reaction]).toBeTruthy();
    if(result.player)expect(NPC_EMOTE_BY_ID[result.player]).toBeTruthy();
  }
  for(const personality of known){
    const line=pickCompanionLine("companion:street:vice-key-1:example","party_chat",new Map(),()=>.1,personality);
    expect(line.startsWith("style:"+personality+"/")).toBe(true);
    expect(COMPANION_LINES[line]).toHaveLength(4);
    for(const topic of ["food","pastime","spot"]){
      const clue=pickCompanionLine("companion:street:vice-key-1:example","discover_"+topic,new Map(),()=>.1,personality);
      expect(COMPANION_LINES[clue].every(s=>typeof s==="string" && s.length>10)).toBe(true);
    }
  }
  const tree=partyInteractionTree([{id:"party_social",choices:seated}],x=>x,x=>x);
  expect(tree.find(b=>b.id==="party_funny").children.some(n=>n.value==="joke")).toBe(true);
  expect(tree.some(b=>b.id==="party_perform")).toBe(false);
  expect(tree.find(b=>b.id==="party_romantic").children.map(n=>n.value)).toEqual(["compliment"]);
});
