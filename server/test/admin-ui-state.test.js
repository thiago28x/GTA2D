import {test,expect} from "bun:test";
import {createAdminReadScope,changedUserPatch,updateAdminDraft,reconcileAdminDraft,changedSettingsPatch,userPage,adminInteger,compareUsers,normalizeUserSort,DEFAULT_USER_SORT} from "../../shared/admin-ui-state.js";

const user={username:"PlayerOne",level:5,role:"player",money:8972,avatar:"",playerMesh:"body"};

test("admin patches only edited fields, preserving earned XP and fresh cash",()=>{
  expect(changedUserPatch(user,{...user,username:"NewName"})).toEqual({username:"NewName"});
  expect(changedUserPatch(user,{level:"05",money:"08972"})).toEqual({});
  expect(changedUserPatch(user,{level:"6"})).toEqual({level:6});
  expect(changedUserPatch(user,{money:"0"})).toEqual({money:0});
  expect(changedUserPatch(user,{})).toEqual({});
  expect(()=>changedUserPatch(user,{money:""})).toThrow();
  expect(()=>changedUserPatch(user,{level:"3.5"})).toThrow();
  expect(()=>changedUserPatch(user,{role:"owner"})).toThrow();
  expect(()=>changedUserPatch(user,{avatar:"javascript:alert(1)"})).toThrow();
  expect(()=>adminInteger("1e3","HEAT",1,100000)).toThrow();
});
test("drafts survive latest records and flag only conflicting edits",()=>{
  let draft=updateAdminDraft(user,null,"username","Another");
  draft=updateAdminDraft(user,draft,"money","42");
  const latest={...user,money:9999,level:6};
  const result=reconcileAdminDraft(latest,draft);
  expect(result.values.level).toBe("6");
  expect(result.values.money).toBe("42");
  expect(result.conflict).toEqual(["money"]);
  expect(changedUserPatch(latest,result.values)).toEqual({username:"Another",money:42});
  expect(reconcileAdminDraft({...latest,username:"Another",money:42},draft).draft).toBeNull();
  expect(updateAdminDraft(user,draft,"money",8972)).toEqual({username:{base:"PlayerOne",value:"Another"}});
});
test("settings draft fills the untouched cap from a fresh read",()=>{
  const caps={maxPlayers:40,maxRooms:12};
  const draft=updateAdminDraft(caps,null,"maxPlayers","48");
  expect(changedSettingsPatch({maxPlayers:40,maxRooms:14},draft)).toEqual({patch:{maxPlayers:48,maxRooms:14},conflict:[]});
  expect(changedSettingsPatch({maxPlayers:50,maxRooms:14},draft)).toEqual({patch:{maxPlayers:48,maxRooms:14},conflict:["maxPlayers"]});
  expect(changedSettingsPatch({maxPlayers:48,maxRooms:14},draft)).toEqual({patch:null,conflict:[]});
});
test("user sorting defaults to most recent online and sinks never-online last",()=>{
  const users=[
    {id:"b",createdAt:"2026-02-01T00:00:00Z",lastLoginAt:null},
    {id:"a",createdAt:"2026-01-01T00:00:00Z",lastLoginAt:"2026-03-01T00:00:00Z"},
    {id:"c",createdAt:"2026-03-01T00:00:00Z",lastLoginAt:"2026-02-01T00:00:00Z"},
  ];
  const order=sort=>[...users].sort((x,y)=>compareUsers(x,y,sort)).map(u=>u.id);
  expect(DEFAULT_USER_SORT).toBe("online-desc");
  expect(normalizeUserSort(undefined)).toBe("online-desc");
  expect(normalizeUserSort("bogus")).toBe("online-desc");
  expect(normalizeUserSort("signup-asc")).toBe("signup-asc");
  expect(order("online-desc")).toEqual(["a","c","b"]);
  expect(order(undefined)).toEqual(["a","c","b"]);
  expect(order("online-asc")).toEqual(["c","a","b"]);
  expect(order("signup-desc")).toEqual(["c","b","a"]);
  expect(order("signup-asc")).toEqual(["a","b","c"]);
  const tied=[{id:"z",lastLoginAt:"2026-01-01T00:00:00Z"},{id:"y",lastLoginAt:"2026-01-01T00:00:00Z"}];
  expect([...tied].sort((x,y)=>compareUsers(x,y,"online-desc")).map(u=>u.id)).toEqual(["y","z"]);
});
test("users are accessible beyond the original 200-user limit",()=>{
  expect(userPage(253,200,50)).toEqual({offset:200,total:253,page:5,pages:6,first:201,last:250,previous:true,next:true});
  expect(userPage(253,250,3)).toEqual({offset:250,total:253,page:6,pages:6,first:251,last:253,previous:true,next:false});
  expect(userPage(39,250,0).offset).toBe(0);
  expect(userPage(0,50,0)).toEqual({offset:0,total:0,page:1,pages:1,first:0,last:0,previous:false,next:false});
});
test("admin request lanes abort stale reads and invalidate an ended session",()=>{
  const reads=createAdminReadScope();
  const users=reads.begin("users"),regions=reads.begin("regions");
  const next=reads.begin("users");
  expect(users.signal.aborted).toBe(true);
  expect(reads.current(users)).toBe(false);
  expect(reads.current(next)).toBe(true);
  expect(reads.current(regions)).toBe(true);
  expect(reads.begin("users",{singleFlight:true})).toBeNull();
  reads.end(users);expect(reads.current(next)).toBe(true);
  reads.reset();expect(next.signal.aborted).toBe(true);expect(regions.signal.aborted).toBe(true);
  expect(reads.current(next)).toBe(false);
  const latest=reads.begin("users");expect(latest.epoch).toBe(1);
  reads.end(latest);expect(reads.current(latest)).toBe(false);
});

import {dailyFunnelSeries,sampleServerRates,shouldPollAdminHealth} from "../../shared/admin-ui-state.js";

test("funnel calendar ends today in Brazil, includes partial first day and quiet trailing dates",()=>{
  const now=Date.parse("2026-12-23T01:00:00Z"); // Dec 22 in São Paulo
  const rows=[{date:"2026-12-15",signups:3,played:2},{date:"2026-12-15",signups:1,played:1},{date:"2026-12-18",signups:2},{date:"2026-12-23",signups:99}];
  const days=dailyFunnelSeries(rows,7,"America/Sao_Paulo",now);
  expect(days.length).toBe(8);expect(days[0].date).toBe("2026-12-15");
  expect(days[0].signups).toBe(4);expect(days[0].played).toBe(3);
  expect(days.at(-1)).toEqual({date:"2026-12-22"});
  expect(days.reduce((sum,d)=>sum+(d.signups||0),0)).toBe(6);
  expect(dailyFunnelSeries([],7,"America/Sao_Paulo",now)).toHaveLength(7);
});
test("health counters only compare the same room generations and bounded sample windows",()=>{
  const room=(roomId,instanceNum,snapshotBytes,snapshotsSent)=>({roomId,instanceNum,snapshotBytes,snapshotsSent});
  const health=(uptimeSec,rooms,bytes=100,messages=20)=>({uptimeSec,rooms,wsInbound:{bytes,messages}});
  const first=sampleServerRates(health(20,[room("a",1,1000,20)]),0);
  expect(first.outBps).toBeNull();expect(first.inBps).toBeNull();
  const second=sampleServerRates(health(22,[room("a",1,1600,40)],300,30),2000,first.baseline);
  expect(second.outBps).toBe(300);expect(second.snapsPerSec).toBe(10);
  expect(second.inBps).toBe(100);expect(second.roomOut.get("a")).toBe(300);
  const created=sampleServerRates(health(24,[room("a",1,2000,60),room("b",1,500,10)],500,40),4000,second.baseline);
  expect(created.outBps).toBeNull();expect(created.roomOut.get("a")).toBe(200);expect(created.roomOut.get("b")).toBeNull();
  const rebuilt=sampleServerRates(health(26,[room("a",2,4000,70),room("b",1,700,20)],700,50),6000,created.baseline);
  expect(rebuilt.outBps).toBeNull();expect(rebuilt.roomOut.get("a")).toBeNull();expect(rebuilt.roomOut.get("b")).toBe(100);
  const dropped=sampleServerRates(health(28,[room("a",2,5000,90)],900,60),8000,rebuilt.baseline);
  expect(dropped.outBps).toBeNull();
  const reset=sampleServerRates(health(1,[room("a",1,0,0)],0,0),10000,dropped.baseline);
  expect(reset.outBps).toBeNull();expect(reset.inBps).toBeNull();
  const delayed=sampleServerRates(health(40,[room("a",1,5000,10)],40,10),50000,reset.baseline);
  expect(delayed.outBps).toBeNull();
});
test("poll cadence is 80% lower outside server panel and zero hidden or signed out",()=>{
  function count(detailed,hidden,ready){
    let last=0,n=0;
    for(let now=2000;now<=60000;now+=2000)if(shouldPollAdminHealth({now,last,detailed,hidden,ready})){last=now;n++;}
    return n;
  }
  expect(count(true,false,true)).toBe(30);
  expect(count(false,false,true)).toBe(6);
  expect(count(true,true,true)).toBe(0);
  expect(count(true,false,false)).toBe(0);
  expect(shouldPollAdminHealth({now:1,last:0,detailed:true,ready:true,force:true})).toBe(true);
});
