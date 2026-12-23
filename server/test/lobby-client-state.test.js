import {test,expect} from "bun:test";
import {createLobbyDispatch,isLobbyAdmission,regionUnlocked,islandCardKey,friendCardKey} from "../../shared/lobby-client-state.js";
const ticket={ticket:"ticket-1",roomId:"vice-key-1",regionId:"vice-key-1",expiresInMs:10000};
const queued={regionId:"vice-key-1",position:2,queueLength:3,estimatedWaitSec:24};

test("direct and friend dispatches share exactly one unresolved join",()=>{
  const dispatch=createLobbyDispatch();
  expect(dispatch.canJoin).toBe(true);
  expect(dispatch.beginJoin()).toBe(true);
  expect(dispatch.beginJoin()).toBe(false);
  expect(dispatch.busy).toBe(true);
  expect(dispatch.admit(ticket)).toBe(true);
  expect(dispatch.admit(ticket)).toBe(false);
  expect(dispatch.beginJoin()).toBe(false);
  expect(dispatch.queueUpdate(queued)).toBe(false);
});
test("queue cancel waits for acknowledgment, blocks stale admission and can retry",()=>{
  const dispatch=createLobbyDispatch();
  dispatch.beginJoin();dispatch.queueUpdate(queued);
  expect(dispatch.phase).toBe("queued");
  expect(dispatch.beginJoin()).toBe(false);
  expect(dispatch.beginCancel()).toBe(true);
  expect(dispatch.queue).toEqual(queued);
  expect(dispatch.admit(ticket)).toBe(false);
  dispatch.queueUpdate({...queued,position:1});
  expect(dispatch.phase).toBe("cancelling");
  dispatch.cancelFailed();expect(dispatch.canCancel).toBe(true);
  expect(dispatch.admit(ticket)).toBe(false);
  dispatch.beginCancel();dispatch.queueLeft();
  expect(dispatch.queue).toBeNull();expect(dispatch.canJoin).toBe(true);
  expect(dispatch.admit(ticket)).toBe(false);expect(dispatch.queueUpdate(queued)).toBe(false);
  dispatch.beginJoin();expect(dispatch.admit(ticket)).toBe(true);
});
test("reconnect restores the queue or a valid unconsumed ticket, legacy status cannot clear queue",()=>{
  const dispatch=createLobbyDispatch();
  expect(dispatch.reconcile({queue:queued})).toBe("queue");
  expect(dispatch.queue).toEqual(queued);
  expect(dispatch.reconcile({activeTicket:null})).toBe("idle");
  expect(dispatch.queue).toEqual(queued);
  expect(dispatch.reconcile({queue:null,activeTicket:ticket})).toBe("admission");
  expect(dispatch.admit(ticket)).toBe(true);
  expect(dispatch.reconcile({queue:null})).toBe("ignored");
  expect(isLobbyAdmission({...ticket,expiresInMs:0})).toBe(false);
  expect(isLobbyAdmission({...ticket,roomId:""})).toBe(false);
});
test("cancellation status and taken-over tab never auto-admit",()=>{
  const dispatch=createLobbyDispatch();
  dispatch.queueUpdate(queued);dispatch.beginCancel();
  expect(dispatch.reconcile({queue:null,activeTicket:ticket})).toBe("cancellation-pending");
  expect(dispatch.reconcile({queue:null,activeTicket:null})).toBe("left");
  expect(dispatch.phase).toBe("idle");
  dispatch.supersede();expect(dispatch.beginJoin()).toBe(false);expect(dispatch.admit(ticket)).toBe(false);
  expect(dispatch.reconcile({queue:queued})).toBe("ignored");
});
test("island UI uses server unlock and deduplicates nonvisual status fields",()=>{
  const region={id:"vice-key-1",index:1,name:"Vice Key",minLevel:1,unlocked:true,playerCount:2};
  const state={language:"en",regions:[region],selectedRegionId:region.id,lastPlayedRegionId:region.id,phase:"idle",playerLevel:10};
  expect(regionUnlocked({...region,unlocked:false},10)).toBe(false);
  expect(regionUnlocked({...region,unlocked:undefined,minLevel:2},1)).toBe(false);
  const key=islandCardKey(state);
  expect(islandCardKey({...state,regions:[{...region,worldTime:100,tickP95Ms:7}]})).toBe(key);
  expect(islandCardKey({...state,regions:[{...region,playerCount:3}]})).not.toBe(key);
  expect(islandCardKey({...state,phase:"joining"})).not.toBe(key);
  expect(islandCardKey({...state,language:"pt"})).not.toBe(key);
});
test("unchanged friend presence and irrelevant payload fields don't regenerate controls",()=>{
  const person={userId:"p1",username:"Player",level:5,online:true,joinable:true,regionName:"Vice Key"};
  const state={language:"en",phase:"idle",busyIds:[],data:{friends:[person],incoming:[]}};
  const key=friendCardKey(state);
  expect(friendCardKey({...state,data:{...state.data,friends:[{...person,createdAt:"2026-01-01"}]}})).toBe(key);
  expect(friendCardKey({...state,busyIds:["p1"]})).not.toBe(key);
  expect(friendCardKey({...state,phase:"cancelling"})).not.toBe(key);
  expect(friendCardKey({...state,data:{...state.data,friends:[{...person,online:false,joinable:false}]}})).not.toBe(key);
});
test("a late queue-left acknowledgement cannot clear a fresh join intent",()=>{
  const dispatch=createLobbyDispatch();
  dispatch.beginJoin();const first=dispatch.intent;
  dispatch.queueUpdate(queued);expect(dispatch.intent).toBe(first);
  dispatch.beginCancel();const cancel=dispatch.intent;expect(cancel).not.toBe(first);
  dispatch.queueLeft();dispatch.beginJoin();expect(dispatch.intent).not.toBe(cancel);
  expect(dispatch.queueLeft()).toBe(false);expect(dispatch.phase).toBe("joining");
});
