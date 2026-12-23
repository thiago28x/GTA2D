import {expect,test} from "bun:test";
import {locateCompanion} from "../../shared/companion-locator.js";
import {companionForSpot,companionForCivilian} from "../../shared/companions.js";
import {COMPANION_LOCATE_COPY} from "../../game3d/npc-ui-copy.js";
import {gameText} from "../../game3d/game-ui-locale.js";

test("contact sightings never return an unknown, stale, elsewhere, or privately claimed position",()=>{
  const contactId="companion:kandy";
  const player={npcs:{ready:true,states:new Map([[contactId,{flags:{companionRide:true}}]])}};
  const kandy={companionId:contactId,x:12,z:8};
  const room={regionId:"vice-key-1",getWorldTime:()=>.92,
    npcs:{stateFor:(p,id)=>p.npcs.states.get(id)},police:{people:{npcs:[kandy]}}};
  const find=(id=contactId,own=null)=>locateCompanion(room,player,id,own);
  expect(find()).toEqual({reason:"sighting",point:{x:12,z:8}});
  expect(find(contactId,contactId)).toEqual({reason:"with_you"});
  expect(find("companion:peaches")).toEqual({reason:"unavailable"});
  expect(find("x".repeat(400))).toEqual({reason:"unavailable"});
  room.regionId="mangrove-bay";
  expect(find()).toEqual({reason:"other_island"});
  room.regionId="vice-key-1";
  room.getWorldTime=()=>.5;
  expect(find()).toEqual({reason:"after_dark"});

  room.getWorldTime=()=>.92;
  for(const prop of ["companionClaim","companionHidden","dead","leavingForDawn","_dayPresetId","inVehicle","reaction","ejection"]){
    kandy[prop]=true;
    expect(find()).toEqual({reason:"unavailable"});
    delete kandy[prop];
  }
  kandy.x=Infinity;
  expect(find()).toEqual({reason:"unavailable"});
  kandy.x=12;
  room.police.people.npcs.push({...kandy,x:532,z:-42,companionClaim:"someone-elses-private-party"});
  expect(find()).toEqual({reason:"unavailable"});
  room.police.people.npcs=[];
  expect(find()).toEqual({reason:"unavailable"});

  const another=companionForSpot({regionId:"mangrove-bay"},"pier-1");
  player.npcs.states.set(another.id,{flags:{companionRide:true}});
  expect(find(another.id)).toEqual({reason:"other_island"});
  const civilian=companionForCivilian({regionId:"vice-key-1"},"beach slot 1","bikini_coral");
  const lookalike=companionForCivilian({regionId:"vice-key-1"},"beach slot 2","bikini_coral");
  player.npcs.states.set(civilian.id,{flags:{companionRide:true}});
  room.getWorldTime=()=>.5;
  room.police.people.npcs=[{companionId:lookalike.id,x:31,z:-55},{companionId:civilian.id,x:22,z:-64}];
  expect(find(civilian.id)).toEqual({reason:"sighting",point:{x:22,z:-64}});
  expect(find(lookalike.id)).toEqual({reason:"unavailable"});
});

test("map locator labels and all result states have unambiguous translations",()=>{
  for(const source of ["Find on map",...Object.values(COMPANION_LOCATE_COPY)]){
    expect(new Set(["en","pt","es","it"].map(lang=>gameText(source,lang))).size).toBe(4);
  }
});
