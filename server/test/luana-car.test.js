import { followInside } from "../../shared/interior-follower.js";
import { expect, test } from "bun:test";
import { createLuanaCompanion } from "../../game3d/luana-companion.js";
import { createLuanaCarBanter } from "../../game3d/luana-car-banter.js";
import { TRAVIS_CAR_MISSION, WAKE_CAR_ID } from "../../shared/wake-up-broke.js";

test("Luana follows, rides, speaks overhead, reboards and resumes her patrol", () => {
  const body = { id: "actor", npcId: "luana-caminos", x: 4, z: 0, heading: 0, animPhase: 0, pose: "idle" };
  const entries = new Map([[body.id, { built: { group: { position: body } } }]]);
  const actor = createLuanaCompanion([body], entries, null, []);
  const player = { x: 0, z: 0, heading: 0, isInVehicle: false };
  const run = { missionId: TRAVIS_CAR_MISSION, status: "active", stepIndex: 0, objective: { x: 100, z: 0 } };
  const lines = [];
  const banter = createLuanaCarBanter({ companion: line => lines.push(line) });
  actor.update(run, player, .1);
  expect(body.x).toBeLessThan(4);
  banter.update(0, run, player, actor, "en");
  banter.update(100, run, player, actor, "en");
  expect(lines).toHaveLength(1);
  const car = { ...player, carId: WAKE_CAR_ID, netId: 12, speed: 0, group: {} };
  run.stepIndex = 1;
  for (let ride = 0; ride < 2; ride++) {
    Object.assign(player, { isInVehicle: true, vehicle: car });
    for (let i = 0; i < 100; i++) actor.update(run, player, .05);
    expect(actor.boarded).toBe(true);
    expect(actor.speaker.root).toBe(car.group);
    banter.update(5000 + ride * 5000, run, player, actor, "en");
    player.isInVehicle = false;
    actor.update(run, player, .05);
    expect(actor.boarded).toBe(false);
  }
  expect(lines.length).toBeGreaterThan(1);
  actor.update(null, player, .05);
  expect(actor.speaker).toBeNull();
  expect(body).toMatchObject({ x: 4, z: 0, pose: "idle", inVehicle: false });
});

test("Luana follows indoors, leaves once and resumes outdoor movement",()=>{
  const body={id:"guest",npcId:"luana-caminos",x:4,z:0,heading:0,animPhase:0};
  const guest=createLuanaCompanion([body],new Map(),null,[]);
  const run={missionId:TRAVIS_CAR_MISSION,status:"active"};
  const visit={type:"diner",cast:[],obstacles:[]};
  const player={x:0,z:0,heading:0,speed:5,animState:"run",interiorMode:true};
  let actor,pose,added=0,removed=0;
  const people={
    syncCompanion(a){actor=a;added++;},
    moveCompanion(p){pose=p;},
    removeCompanion(id){expect(id).toBe(body.id);removed++;},
  };
  const tick=()=>guest.update(run,player,.05,false,visit,people);
  tick();
  const start=actor.x;
  player.x=-2;
  tick();
  expect(actor.x).toBeLessThan(start);
  expect(pose.running).toBe(true);
  expect(added).toBe(1);
  expect(visit.cast).toHaveLength(0);
  expect(body.x).toBe(4);
  guest.leaveRoom();
  player.interiorMode=false;
  guest.update(run,player,.05);
  expect(removed).toBe(1);
  expect(body.x).toBeLessThan(4);
  tick();
  guest.update(null,player,.05,false,visit,people);
  expect(removed).toBe(2);
  expect(body.storyPassenger).toBeUndefined();
});

test("indoor followers route around a blocked aisle without crossing furniture",()=>{
  const visit={type:"diner",cast:[],obstacles:[{x:0,z:0,halfW:.45,halfD:1}]};
  const actor={x:-2,z:0},leader={x:2,z:0,speed:3,heading:0};
  for(let i=0;i<80;i++){
    const {x,z}=actor;
    followInside(visit,actor,leader,.05);
    expect(Math.hypot(actor.x-x,actor.z-z)).toBeLessThan(.151);
    expect(Math.abs(actor.x)<.7 && Math.abs(actor.z)<1.25).toBe(false);
  }
  expect(Math.hypot(actor.x-leader.x,actor.z-leader.z)).toBeLessThan(1.7);
});
