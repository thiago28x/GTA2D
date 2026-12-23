import { describe, expect,test } from "bun:test";
import {
 createWaifuAccountScope,createWaifuStatusReads,WaifuHistoryReads,mergeWaifuHistory,
 waifuHistoryScroll,waifuPendingText,waifuMessageBaseline,waifuSendAttempt,retainWaifuAttempt,
} from "./waifu-app-state.js";
const message=(id,text=String(id),kind="player")=>({id:String(id),text,kind});
const page=(ids,more=true)=>({messages:ids.map(id=>message(id)),more});
const ids=history=>history.messages.map(msg=>msg.id);

describe("waifu phone read and retry ownership",()=>{
 test("latest page preserves loaded older prefix and removes overlap, but disjoint delete/replacement clears history",()=>{
  let history=mergeWaifuHistory(null,page([31,32,33]));
  history=mergeWaifuHistory(history,page([28,29,30],false),"31");
  expect(ids(history)).toEqual(["28","29","30","31","32","33"]);
  expect(history.more).toBe(false);
  history=mergeWaifuHistory(history,page([32,33,34]));
  expect(ids(history)).toEqual(["28","29","30","31","32","33","34"]);
  expect(history.more).toBe(false);
  history=mergeWaifuHistory(history,page([90,91],false));
  expect(ids(history)).toEqual(["90","91"]);
  expect(mergeWaifuHistory(history,page([88,89],false),"28")).toBeNull();
  expect(mergeWaifuHistory(history,page([],false))).toEqual({messages:[],more:false});
 });
 test("independent history lanes allow one older and newer read; force latest supersedes stale cursor",()=>{
  const reads=new WaifuHistoryReads(),scope={};
  const latest=reads.begin(scope,"A",null).request;
  const older=reads.begin(scope,"A","21").request;
  expect(reads.begin(scope,"A","21").reused).toBe(true);
  expect(reads.begin(scope,"A","21").request).toBe(older);
  const current=reads.begin(scope,"A",null,true).request;
  expect(reads.isCurrent(latest)).toBe(false);
  expect(reads.isCurrent(older)).toBe(true);
  expect(reads.finish(latest)).toBe(false);
  expect(reads.isCurrent(current)).toBe(true);
  reads.invalidate("A");
  expect(reads.finish(older)).toBe(false);
  expect(reads.finish(current)).toBe(false);
 });
 test("billing refresh waits for and cannot become ordinary polling result",async()=>{
  let token="account-A";
  const account=createWaifuAccountScope(()=>token),scope=account.sync().scope;
  const queue=createWaifuStatusReads(s=>account.isCurrent(s));
  const calls=[],resolvers=[];
  const work=(_scope,billing)=>new Promise(resolve=>{calls.push(billing);resolvers.push(resolve)});
  const normal=queue.run(scope,false,work);
  expect(queue.run(scope,false,work)).toBe(normal);
  const billingA=queue.run(scope,true,work),billingB=queue.run(scope,true,work);
  await Promise.resolve();
  expect(calls).toEqual([false]);
  resolvers[0]("ordinary");expect(await normal).toBe("ordinary");
  await Promise.resolve();await Promise.resolve();
  expect(calls).toEqual([false,true]);
  resolvers[1]("billing");expect(await billingA).toBe("billing");expect(await billingB).toBe("billing");
 });
 test("token replacement makes queued billing/read callbacks stale; old completion cannot clear new account",async()=>{
  let token="old";
  const account=createWaifuAccountScope(()=>token),old=account.sync().scope;
  const queue=createWaifuStatusReads(s=>account.isCurrent(s)),reads=new WaifuHistoryReads();
  let resolveOld,resolveNew;const work=()=>new Promise(resolve=>{resolveOld=resolve});
  const oldRead=queue.run(old,false,work),queuedBilling=queue.run(old,true,work);
  const oldHistory=reads.begin(old,"npc",null).request;
  await Promise.resolve();
  token="new";
  expect(account.isCurrent(old)).toBe(false);
  const next=account.sync();
  expect(next.changed).toBe(true);queue.clear();reads.clear();
  const newRead=queue.run(next.scope,false,()=>new Promise(resolve=>{resolveNew=resolve}));
  const newHistory=reads.begin(next.scope,"npc",null).request;
  await Promise.resolve();
  resolveOld("old result");await oldRead;expect(await queuedBilling).toBeNull();
  expect(queue.pending).toBe(newRead);
  expect(reads.finish(oldHistory)).toBe(false);
  expect(reads.isCurrent(newHistory)).toBe(true);
  resolveNew("new result");expect(await newRead).toBe("new result");
 });
 test("history prepend preserves visible anchor, latest follows only when already near bottom",()=>{
  const metrics={top:90,height:1000,viewport:300,nextHeight:1350,sameThread:true};
  expect(waifuHistoryScroll({...metrics,mode:"prepend"})).toBe(440);
  expect(waifuHistoryScroll({...metrics,mode:"latest"})).toBe(90);
  expect(waifuHistoryScroll({...metrics,top:680,mode:"latest"})).toBe(1350);
  expect(waifuHistoryScroll({...metrics,mode:true})).toBe(1350);
  expect(waifuHistoryScroll({...metrics,sameThread:false})).toBe(1350);
 });
 test("acknowledged or newly visible message never doubles the optimistic bubble; old duplicate doesn't hide it",()=>{
  const pending={text:"hello",afterId:"999",accepted:false};
  expect(waifuPendingText(pending,[message("999","hello")])).toBe("hello");
  expect(waifuPendingText(pending,[message("1000","hello","reply")])).toBe("hello");
  expect(waifuPendingText(pending,[message("1000","hello")])).toBeNull();
  expect(waifuPendingText({...pending,accepted:true},[])).toBeNull();
  expect(waifuMessageBaseline("1000","999")).toBe("1000");
  expect(waifuMessageBaseline("999","1000")).toBe("1000");
 });
 test("retry retains same id only for same draft after transport ambiguity/pending",()=>{
  let id=0;const makeId=()=>String(++id);
  const prior=waifuSendAttempt(null,"hello",makeId);
  expect(waifuSendAttempt(prior,"hello",makeId)).toBe(prior);
  expect(waifuSendAttempt(prior,"new text",makeId)).toEqual({id:"2",text:"new text"});
  expect(retainWaifuAttempt(new TypeError("lost network"))).toBe(true);
  expect(retainWaifuAttempt({name:"TimeoutError"})).toBe(true);
  expect(retainWaifuAttempt({ambiguous:true})).toBe(true);
  expect(retainWaifuAttempt(new Error("WAIFU_PENDING"))).toBe(true);
  expect(retainWaifuAttempt(new Error("WAIFU_RETRY"))).toBe(false);
 });
});
