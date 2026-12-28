import { describe,expect,test } from "bun:test";
import {visibleMissionInteraction,missionTargetInRange,missionHandoffPhase,missionRoomCast} from "./mission-interaction.js";
import {missionVehicleRequirement} from "./mission-ui.js";
import {visibleMissionChoice} from "./mission-choice-ui.js";

import { interiorCast } from "../shared/interior-life.js";
import { interiorRoom } from "../shared/interiors.js";
import { resolveMissionNpc } from "../shared/npc-registry.js";

const visit={type:"redbanHangar",doorId:"door-1",visitId:"visit-1"};
const position={x:2,z:-4,elevY:2.745};
const interaction={kind:"interaction",stepId:"package",mode:"foot",x:100,z:130,radius:2,
  venue:{type:visit.type,doorId:visit.doorId,x:2,z:-4,elevY:2.745,radius:1.2},
  interaction:{action:"receive",npcId:"redban"}};
const run={missionId:"pay_redban",status:"active",stepIndex:0,objective:interaction};
describe("venue interaction presentation",()=>{
  test("only correct active visit/elevation/range offers action, not outdoor coords",()=>{
    expect(visibleMissionInteraction(run,position,visit)).toBe(interaction);
    expect(visibleMissionInteraction(run,{...position,elevY:0},visit)).toBeNull();
    expect(visibleMissionInteraction(run,{...position,x:4},visit)).toBeNull();
    expect(visibleMissionInteraction(run,position,{...visit,doorId:"wrong"})).toBeNull();
    expect(visibleMissionInteraction(run,position,{...visit,visitId:null})).toBeNull();
    expect(visibleMissionInteraction(run,{x:100,z:130})).toBeNull();
    expect(visibleMissionInteraction(run,{...position,isInVehicle:true},visit)).toBeNull();
    expect(visibleMissionInteraction({...run,status:"succeeded"},position,visit)).toBeNull();
    expect(missionTargetInRange({...interaction,venue:undefined},{x:100,z:130},visit)).toBe(false);
  });
  test("indoor choice uses same exact room-local target and not outside",()=>{
    const choice={...interaction,kind:"choice",label:"Which buyer?",options:[{id:"clean",label:"Bait shop"},{id:"skim",label:"Hotel"}]};
    const choiceRun={...run,objective:choice};
    expect(visibleMissionChoice(choiceRun,position,visit)).toBe(choice);
    expect(visibleMissionChoice(choiceRun,position,{...visit,type:"diner"})).toBeNull();
    expect(visibleMissionChoice(choiceRun,{...position,elevY:0},visit)).toBeNull();
    expect(visibleMissionChoice(choiceRun,{x:100,z:130})).toBeNull();
  });
  test("requirements explain missing/wrong vehicle and vanish when satisfied",()=>{
    const generic={...run,objective:{mode:"vehicle",vehicleKind:"roadCar"}};
    const taxi={...run,objective:{mode:"vehicle",vehicleModel:"yellowTaxiCab"}};
    const good={isInVehicle:true,vehicle:{carId:"yellowTaxiCab"}};
    expect(missionVehicleRequirement(generic,{})).toBe("Car required");
    expect(missionVehicleRequirement(taxi,{})).toMatch(/required$/);
    expect(missionVehicleRequirement(taxi,{isInVehicle:true,vehicle:{carId:"corsaWind"}})).toMatch(/required$/);
    expect(missionVehicleRequirement(taxi,good)).toBe("");
    expect(missionVehicleRequirement(generic,good)).toBe("");
    expect(missionVehicleRequirement(run,{})).toBe("");
  });
  test("handoff camera locks only active authored handover phases and respects bound",()=>{
    const phase={phase:"walking",phaseStartedAt:1000,durationMs:2300};
    const curb={...run,objective:{...interaction,curbside:phase}};
    expect(missionHandoffPhase(curb)).toMatchObject({startedAt:1000,durationMs:2300});
    expect(missionHandoffPhase({...curb,status:"failed"})).toBeNull();
    expect(missionHandoffPhase({...run,objective:{...interaction,curbside:{...phase,phase:"waiting"}}})).toBeNull();
    expect(missionHandoffPhase({...run,objective:{...interaction,dockside:{phase:"loading",phaseStartedAt:1000}}}).durationMs).toBeGreaterThan(1000);
    expect(missionHandoffPhase(run)).toBeNull();
  });
});

describe("mission room cast",()=>{
  test("Bob meets and inspects from the workbench without making a parts-counter clone",()=>{
    const cast=interiorCast("bobGarage").map(actor=>({actor}));
    const bob=resolveMissionNpc({npcId:"bob-mechanic"});
    const recipients=cast.filter(e=>e.actor.collectionSink && e.actor.sinkId==="mechanic");
    expect(recipients).toHaveLength(1);
    expect(recipients[0].actor).toMatchObject({npcId:bob.npcId,presetId:bob.presetId});
    const bench=interiorRoom("bobGarage").regions.find(r=>r.label==="Workbench");
    expect(missionRoomCast(cast,bob,{...bench,radius:1.2}).resident).toBe(recipients[0]);
    expect(missionRoomCast(cast,bob,{...recipients[0].actor,radius:1.2}).atTarget).toBe(true);
    expect(missionRoomCast(cast,bob,{...bench,elevY:3,radius:1.2}).atTarget).toBe(false);
  });
  test("only a designated counter covers a named shift, without reassigning other residents",()=>{
    for(const [type,npcId] of [["diner","rosa-waitress"],["surf","ray-lifeguard"]]){
      const cast=interiorCast(type).map(actor=>({actor}));
      const vendor=cast.find(e=>e.actor.vendor);
      const speaker=resolveMissionNpc({npcId});
      const target={x:vendor.actor.x,z:vendor.actor.z+1,radius:1.2};
      expect(missionRoomCast(cast,speaker,target).counter).toBe(vendor);
      expect(missionRoomCast(cast,speaker,{...target,elevY:3}).counter).toBeUndefined();
      expect(missionRoomCast(cast,resolveMissionNpc({npcId:"stephanie"}),target)).toEqual({counter:undefined});
    }
  });
  test("names and shared crew presets do not imply shared identity",()=>{
    const bob=resolveMissionNpc({npcId:"bob-mechanic"});
    const impersonator={actor:{name:bob.name,presetId:bob.presetId,npcId:"archetype-mechanic_bob",x:0,z:0}};
    const target={x:0,z:0,radius:1};
    expect(missionRoomCast([impersonator],bob,target).resident).toBeUndefined();
    expect(missionRoomCast([impersonator],resolveMissionNpc({npcId:impersonator.actor.npcId}),target)).toEqual({});
  });
});
