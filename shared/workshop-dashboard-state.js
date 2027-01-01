// Pure authoring dashboard summaries: no renderer, server, or game runtime
// imports. The API supplies the actual runtime contract and map pin set.
export const TRAVIS_CAR_PHASES=Object.freeze([
  {id:"take",anchor:"JAKE_BLUE_STILT",action:"Steal Jake’s yellow Chevre El Caminbro"},
  {id:"spray",anchor:"PAY_N_SPRAY",action:"Garage closes; choose the new Caminbro paint"},
  {id:"return",anchor:"TRAVIS_TRAILER",action:"Bring the repainted Caminbro back to Travis"},
  {id:"handoff",anchor:"TRAVIS_HANDOFF",action:"Get out; Travis takes the Caminbro and drives off"},
]);
export const DOCKSIDE_PHASES=Object.freeze([
  {id:"meet",anchor:"REDBAN_MEET",action:"Talk to Redban at the marina"},
  {id:"van",anchor:"MARINA_VAN",action:"Take Redban’s cargo van"},
  {id:"load",anchor:"MARINA_LOAD",action:"Wait for Travis to load the crate and board"},
  {id:"delivery",anchor:"BAIT_SHOP",action:"Survive the bike chase with Travis and park at Sundial before the ice melts"},
]);
export const travisSceneMission=mission=>mission?.id==="get_travis_a_car"&&mission.version>=2;
export function revisedOpeningLoaded(meta){
  return meta?.wake?.id==="wake_up_broke"&&meta.wake.version>=3&&
    !meta.wake.steps.some(({id})=>["take","redban","bob"].includes(id));
}
export function hasTravisCarPhases(mission,meta){
  const model=meta?.travisCar?.modelId??"elCamino",paint=meta?.travisCar?.initialPaint??"#ffc52e";
  if(!travisSceneMission(mission)||mission.steps?.length!==TRAVIS_CAR_PHASES.length)return false;
  const [take,spray,back,handoff]=mission.steps;
  return TRAVIS_CAR_PHASES.every(({id,anchor},i)=>{
    const step=mission.steps[i];
    return step?.id===id&&step.anchor===anchor&&step.modifiers?.travisStage===id&&step.type==="reach_zone";
  })&&[take,spray].every(step=>step.mode==="vehicle"&&step.vehicleModel===model&&step.vehiclePaint===paint)
    &&back.mode==="vehicle"&&back.vehicleModel===model&&!back.vehiclePaint&&handoff.mode==="foot";
}
export function routeOnly(mission,meta){
  const steps=mission.steps??[];
  const any=key=>steps.some(step=>step.modifiers?.[key]);
  const choice=steps.some(step=>step.type==="choice");
  const role=value=>steps.some(step=>step.role===value);
  switch(mission.id){
    case "get_travis_a_car":return !hasTravisCarPhases(mission,meta);
    case "dockside_drop":return steps.length!==DOCKSIDE_PHASES.length||!DOCKSIDE_PHASES.every(({id,anchor},i)=>steps[i]?.id===id&&steps[i]?.anchor===anchor&&steps[i]?.modifiers?.docksideStage===id)
      ||steps[0]?.mode!=="foot"||!steps.slice(1).every(s=>s.mode==="vehicle"&&s.vehicleModel==="cargoVan");
    case "martas_check_in":return !steps[0]?.modifiers?.depotCab||!role("pickup")||!role("dropoff");
    case "rays_beach_rescue":return !role("pickup")||!role("dropoff");
    case "bob_fixes_it":return !any("escort")||!any("repairedEscortCar");
    case "jakes_boat_run":return !any("startWantedStars")||!any("requireWantedClear");
    case "luanas_getaway_test":return !role("ride")||!any("requireWantedClear");
    case "parole_check":return !choice||!any("failIfWanted");
    case "pay_redban":return !mission.reward?.debtCash||!choice;
    case "leave_vice_key":return !role("pickup")||!role("dropoff")||!any("requireWantedClear");
    default:return false;
  }
}
export function missionUsedAnchors(mission){
  const used=new Set(mission.reward?.debtCash?["OWNED_TRAILER"]:[]);
  for(const step of mission.steps??[]){
    if(step.anchor)used.add(step.anchor);
    for(const option of step.options??[])if(option.route?.anchor)used.add(option.route.anchor);
  }
  return used;
}
export function workshopMissingPins(catalog,meta){
  const unplaced=new Set(meta?.unplacedAnchors??[]),missing=new Set();
  for(const mission of catalog?.missions??[]){
    for(const anchor of missionUsedAnchors(mission))if(unplaced.has(anchor)||!Object.hasOwn(meta?.anchors??{},anchor))missing.add(anchor);
  }
  return [...missing];
}
export function workshopReadiness(catalog,meta){
  const status=new Map(),unplaced=new Set(meta?.unplacedAnchors??[]);
  for(const mission of catalog?.missions??[]){
    const missing=[...missionUsedAnchors(mission)].some(id=>unplaced.has(id)||!Object.hasOwn(meta?.anchors??{},id));
    const requires=mission.requires??[];
    const unknown=requires.some(id=>id!==meta?.wake?.id&&!status.has(id));
    const blocked=requires.some(id=>status.has(id)&&status.get(id)!=="Playable");
    status.set(mission.id,missing?"Needs map pins":unknown?"Invalid prerequisite":routeOnly(mission,meta)?"Route only":blocked?"Earlier mission blocked":"Playable");
  }
  return status;
}
export function workshopErrorTarget(message,catalog,meta){
  if(typeof message!=="string")return null;
  if(message.startsWith("wake."))return {missionId:meta?.wake?.id??"wake_up_broke"};
  if(message.startsWith("Leave Vice Key"))return {missionId:"leave_vice_key"};
  if(message.startsWith("Keep Dockside Drop"))return {missionId:"dockside_drop"};
  const missions=catalog?.missions??[];
  for(const mission of missions){
    const id=mission.id;
    if(message.startsWith(id+":")||message.startsWith("Invalid mission or parameter: "+id)||
      message.startsWith("Mission "+id+" ")||message.startsWith("Invalid step "+id+"/")){
      const stepId=message.startsWith("Invalid step "+id+"/")?message.slice(("Invalid step "+id+"/").length).split(/[.\s]/)[0]:null;
      return {missionId:id,...(stepId?{stepId}:{})};
    }
  }
  const choice=/^Choice ([a-z][a-z0-9_]{0,47})(?:[:\s])/.exec(message);
  if(choice){
    const match=missions.filter(m=>m.steps?.some(step=>step.id===choice[1]));
    if(match.length===1)return {missionId:match[0].id,stepId:choice[1]};
  }
  return null;
}
