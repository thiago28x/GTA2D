import {test,expect} from "bun:test";
import {createAdminReadScope,changedUserPatch,updateAdminDraft,reconcileAdminDraft,changedSettingsPatch,userPage,adminInteger} from "../../shared/admin-ui-state.js";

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
