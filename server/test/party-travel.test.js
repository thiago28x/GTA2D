import {expect,test} from "bun:test";
import {createRoomCompanions} from "../../shared/room-companions.js";
import {getIslandBoundsZ} from "../../shared/island-math.js";
import {VEHICLE_STATE} from "../../shared/protocol.js";
import {getVehicleSpec} from "../../shared/vehicle-catalog.js";
import {canCarryPartyMember,companionBoardingPoint,vehicleLocalPoint} from "../../shared/companions.js";
import {beginPartyBoarding,advancePartyBoarding} from "../../shared/party-follower.js";
import {getSeatedVehicleConfig,openPassengerSeat} from "../../shared/rider-config.js";
import {createLuanaCompanion} from "../../game3d/luana-companion.js";
import {TRAVIS_CAR_MISSION} from "../../shared/wake-up-broke.js";

const shore=getIslandBoundsZ(0).southZ;
const vehicle=(id,z=0)=>({modelId:id,carId:id,spec:getVehicleSpec(id),netId:4,
  x:0,z,heading:0,speed:0,state:VEHICLE_STATE.DRIVEN,driverId:"driver"});

test("dating session survives swimming, jet ski, water exit and return to land",()=>{
  const car=vehicle("redWedgeSuper");
  const actor={id:"date",companionId:"companion:kandy",x:1,z:0,heading:0,animPhase:0};
  const driver={id:"driver",x:0,z:0,heading:0,mode:"vehicle",vehicleId:4,npcs:{ready:true},sendFn(){}};
  const room={map:null,players:new Map([[driver.id,driver]]),doorsById:new Map(),getWorldTime:()=>.92,
    vehicles:{get:id=>id===4?car:null,grid:{queryRadius:()=>[]}},colliderGrid:{query:()=>[]},
    police:{people:{npcById:new Map([[actor.id,actor]]),npcs:[actor]}}};
  const party=createRoomCompanions(room);
  party.handle(driver,{sub:"ride",npcId:actor.id});
  const now=Date.now()+5000;
  party.step(.05,now);
  expect(actor.inVehicle).toBe(true);
  const claim=actor.companionClaim;
  Object.assign(driver,{mode:"foot",vehicleId:null});
  party.driverExit(driver,car);
  Object.assign(driver,{mode:"swim",z:shore+6});
  Object.assign(actor,{x:0,z:shore-2});
  for(let i=0;i<25;i++)party.step(.05,now+50*i);
  expect(actor.pose).toBe("swim");
  Object.assign(car,vehicle("jetSki",driver.z));
  Object.assign(driver,{mode:"vehicle",vehicleId:4});
  party.step(.05,now+2000);
  party.step(.05,now+2700);
  expect(actor.companionVehicleId).toBe(4);
  Object.assign(driver,{x:1.65,mode:"swim",vehicleId:null});
  party.driverExit(driver,car);
  expect(actor.pose).toBe("swim_idle");
  expect(actor.x).not.toBe(driver.x);
  expect(car.companionSeat).toBeNull();
  Object.assign(driver,{mode:"foot",z:shore-4});
  for(let i=0;i<90;i++)party.step(.05,now+3000+50*i);
  expect(actor.mode).toBe("foot");
  expect(actor.companionClaim).toBe(claim);
  Object.assign(car,vehicle("skyhawk",driver.z));
  Object.assign(driver,{mode:"vehicle",vehicleId:4});
  party.step(.05,now+8000);
  party.step(.05,now+9000);
  expect(actor.inVehicle).toBe(true);
  Object.assign(driver,{mode:"foot",vehicleId:null,animState:"falling",elevY:30});
  party.driverExit(driver,car);
  party.step(.05,now+9100);
  expect(actor.inVehicle).toBe(false);
  expect(actor.elevY).toBe(0);
  expect(car.companionSeat).toBeNull();
  expect(actor.companionClaim).toBe(claim);
});

test("Luana transfers, exits mid-boarding and waits for a single-seat vehicle",()=>{
  const actor={id:"guest",npcId:"luana-caminos",x:0,z:shore+4,animPhase:0};
  const guest=createLuanaCompanion([actor],new Map(),null,[]);
  const run={missionId:TRAVIS_CAR_MISSION,status:"active"};
  const player={x:0,z:shore+5,mode:"swim",isSwimming:true};
  const tick=()=>guest.update(run,player,.05);
  tick();
  expect(actor.pose).toMatch(/^swim/);
  for(const id of ["jetSki","speedboat","seaplane","helicopter","sportBike","offroadJeep","redHatchback"]){
    Object.assign(player,{isSwimming:false,mode:"vehicle",isInVehicle:true,vehicle:vehicle(id,player.z)});
    for(let i=0;i<90;i++)tick();
    expect(guest.boarded).toBe(true);
  }
  player.vehicle=vehicle("bicycle",player.z);
  tick();
  expect(guest.boarded).toBe(false);
  player.vehicle=vehicle("jetSki",player.z);
  tick();
  Object.assign(player,{isInVehicle:false,mode:"swim",isSwimming:true,vehicle:null});
  tick();
  expect(actor.companionBoarding).toBeNull();
  expect(actor.pose).toMatch(/^swim/);
});

test("visible driver and passenger seats are distinct and car entry uses the passenger door",()=>{
  for(const id of ["jetSki","wakeComplaint","speedboat","sailboat","airboat","pierPressure",
    "dirtBike","sportBike","harleyCruiser","scooter","quadBike","redConvertible","offroadJeep","sandBuggy","beachBuggy"]){
    const v=vehicle(id);
    expect(canCarryPartyMember(v)).toBe(true);
    const a=getSeatedVehicleConfig(v).seatLocal,b=openPassengerSeat(v);
    expect(Math.hypot(a.x-b.x,a.z-b.z)).toBeGreaterThan(.4);
    expect(canCarryPartyMember({...v,sinking:true})).toBe(false);
    expect(canCarryPartyMember({...v,damage:{exploded:true}})).toBe(false);
  }
  const enclosed=vehicle("speedboat");
  enclosed.spec={...enclosed.spec,enclosedCabin:true};
  expect(getSeatedVehicleConfig(enclosed)).toBeNull();
  expect(canCarryPartyMember(enclosed)).toBe(true);
  for(const id of ["redHatchback","seaplane","helicopter","skyhawk"]){
    expect(getSeatedVehicleConfig(vehicle(id))).toBeNull();
  }
  for(const heading of [0,1.5,3,-1]){
    const v={...vehicle("redHatchback"),heading};
    const n=companionBoardingPoint(v,{side:-1.5,along:0});
    const board=beginPartyBoarding(n,v,0);
    advancePartyBoarding(n,v,board,board.walkMs/2,.05);
    expect(n.pose).toBe("run");
    expect(board.length/(board.walkMs/1000)).toBeGreaterThan(8);
    advancePartyBoarding(n,v,board,board.walkMs,.05);
    expect(vehicleLocalPoint(n,v).side).toBeGreaterThan(0);
    expect(advancePartyBoarding(n,v,board,board.walkMs+300,.05)).toBe(true);
  }
});
