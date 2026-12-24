import {test,expect} from "bun:test";
import seed from "../../data/missions/story-workshop.json" with {type:"json"};
import {workshopMeta} from "../../shared/story-workshop.js";
import {APPROVED_STORY_ROUTE} from "../../shared/workshop-approved-plan.js";
import {hasTravisCarPhases,revisedOpeningLoaded,missionUsedAnchors,workshopMissingPins,workshopReadiness,workshopErrorTarget} from "../../shared/workshop-dashboard-state.js";
const copy=()=>structuredClone(seed);
const meta=()=>({...workshopMeta(),unplacedAnchors:[]});
test("actual authored first mission accepts selectable paint, not obsolete fixed blue",()=>{
  const data=copy(),info=meta(),first=data.missions[0];
  expect(first.steps[2].vehiclePaint).toBeUndefined();
  expect(hasTravisCarPhases(first,info)).toBe(true);
  expect(revisedOpeningLoaded(info)).toBe(true);
  const statuses=workshopReadiness(data,info);
  expect(statuses.size).toBe(11);
  expect([...statuses.values()].every(s=>s==="Playable")).toBe(true);
  first.steps[2].vehiclePaint="#2f78d2";
  expect(hasTravisCarPhases(first,info)).toBe(false);
  const old=workshopReadiness(data,info);
  expect(old.get("get_travis_a_car")).toBe("Route only");
  expect(old.get("dockside_drop")).toBe("Earlier mission blocked");
  expect(APPROVED_STORY_ROUTE[0].missions[1].beat.toLowerCase()).toContain("choose");
});
test("unavailable unused pins do not clutter warnings; new draft choices do",()=>{
  const data=copy(),info=meta(),used=new Set(data.missions.flatMap(m=>[...missionUsedAnchors(m)]));
  // Current authored story uses every registered anchor, so model a future
  // catalog location that has not yet been added to any authored mission.
  const unused="FUTURE_PIN";info.anchors={...info.anchors,[unused]:"Future location"};
  expect(used.has(unused)).toBe(false);
  info.unplacedAnchors=[unused];
  expect(workshopMissingPins(data,info)).toEqual([]);
  const pay=data.missions.find(m=>m.id==="pay_redban"),choice=pay.steps.find(s=>s.type==="choice");
  choice.options[0].route={...(choice.options[0].route??{}),anchor:unused};
  expect(workshopMissingPins(data,info)).toEqual([unused]);
  expect(workshopReadiness(data,info).get(pay.id)).toBe("Needs map pins");
  expect(workshopReadiness(data,info).get("leave_vice_key")).toBe("Earlier mission blocked");
});
test("readiness reports unknown or blocked prerequisites and validation navigates to the right mission",()=>{
  const data=copy(),info=meta();
  data.missions[1].requires=["missing_mission"];
  expect(workshopReadiness(data,info).get(data.missions[1].id)).toBe("Invalid prerequisite");
  expect(workshopErrorTarget("Invalid step martas_check_in/pickup. Late pay needs a timed final step.",data,info)).toEqual({missionId:"martas_check_in",stepId:"pickup"});
  expect(workshopErrorTarget("pay_redban: unknown choice label placeholder.",data,info)).toEqual({missionId:"pay_redban"});
  expect(workshopErrorTarget("wake.title: enter text and keep its original placeholders.",data,info)).toEqual({missionId:"wake_up_broke"});
  expect(workshopErrorTarget("network unavailable",data,info)).toBeNull();
});

test("Dockside and Marta readiness follow current scripted van/loading and reserved cab beats",()=>{
  const data=copy(),info=meta(),dockside=data.missions.find(m=>m.id==="dockside_drop");
  expect(APPROVED_STORY_ROUTE[0].missions[2].stops).toContain("Citrus Fish Packing");
  expect(workshopReadiness(data,info).get(dockside.id)).toBe("Playable");
  delete dockside.steps[2].modifiers.docksideStage;
  expect(workshopReadiness(data,info).get(dockside.id)).toBe("Route only");
  const next=copy(),marta=next.missions.find(m=>m.id==="martas_check_in");
  delete marta.steps[0].modifiers.depotCab;
  expect(workshopReadiness(next,info).get(marta.id)).toBe("Route only");
});
