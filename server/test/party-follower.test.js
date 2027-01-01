import { expect, test } from "bun:test";
import { PRESETS } from "../../buildings3d/recipes.js";
import { getApproxBuildingSize } from "../../shared/island-layout.js";
import { createPartyFollower } from "../../shared/party-follower.js";
import { stepPlayerOnFoot } from "../../shared/player-physics.js";
import { packPedestrian, unpackPedestrian } from "../../shared/police-wire.js";

test("party follower walks up and down stilt stairs and replicates height without teleporting", () => {
  const size = getApproxBuildingSize(PRESETS.ref3,1);
  const colliders = [{x:0,z:0,rotY:0,body:size.body,platform:size.platform,
    halfW:size.radiusX,halfD:size.radiusZ}];
  const stair = size.platform.stairs[0];
  const leader = {x:stair.rampEnd+.4,z:(stair.minZ+stair.maxZ)/2,mode:"foot",
    elevY:0,vx:0,vz:0,heading:0,speed:0,animPhase:0};
  const npc = {...leader,x:leader.x+1.7,companionId:"guest",companionClaim:"party"};
  const follower = createPartyFollower(npc,null,()=>colliders,()=>{throw Error("unexpected regroup")});
  const walk = (input,ticks) => {
    for (let i=0;i<ticks;i++) {
      stepPlayerOnFoot(leader,input,.05,{azimuth:0,colliders});
      const x=npc.x,z=npc.z;
      follower.follow(leader,.05);
      expect(Math.hypot(npc.x-x,npc.z-z)).toBeLessThanOrEqual(.256);
    }
  };
  walk({left:true},32);
  walk({},55);
  expect(npc.elevY).toBeCloseTo(size.platform.floorY,2);
  expect(unpackPedestrian(JSON.parse(JSON.stringify(packPedestrian(npc)))).elevY).toBeCloseTo(npc.elevY,2);
  walk({right:true},48);
  walk({},55);
  expect(npc.elevY).toBe(0);
});
