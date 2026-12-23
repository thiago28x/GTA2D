import { describe,expect,test } from "bun:test";
import { createAccountRequestScope,createLatestAccountRead,AccountActionLocks,friendJoinDestination } from "./account-request-state.js";

describe("account-owned interactive panel reads and actions",()=>{
 test("force after mutation aborts old list; later stale completion cannot clear current read",()=>{
  const reads=createLatestAccountRead(),owner={};
  const old=reads.begin(owner).read;
  expect(reads.begin(owner).read).toBe(old);
  const current=reads.begin(owner,true).read;
  expect(old.controller.signal.aborted).toBe(true);
  expect(reads.current(old)).toBe(false);
  expect(reads.finish(old)).toBe(false);
  expect(reads.current(current)).toBe(true);
  expect(reads.finish(current)).toBe(true);
 });
 test("account token changed even before sync invalidates old scope, including returning to same token",()=>{
  let token="A";
  const account=createAccountRequestScope(()=>token),old=account.current;
  expect(account.isCurrent(old)).toBe(true);
  token="B";expect(account.isCurrent(old)).toBe(false);
  expect(account.sync().changed).toBe(true);
  token="A";expect(account.sync().changed).toBe(true);
  expect(account.isCurrent(old)).toBe(false);
 });
 test("same target and action deduplicates; incompatible target action blocks; exact owner completion",()=>{
  const locks=new AccountActionLocks(),owner={};
  const first=locks.begin(owner,"friend","accept").action;
  expect(locks.begin(owner,"friend","accept").reused).toBe(true);
  expect(locks.begin(owner,"friend","decline")).toMatchObject({blocked:true,reused:false});
  const join=locks.begin(owner,"another","join").action;
  expect(locks.hasKind("join")).toBe(true);
  locks.clear();
  const replacement=locks.begin({},"friend","accept").action;
  expect(locks.finish(first)).toBe(false);
  expect(locks.finish(join)).toBe(false);
  expect(locks.has("friend")).toBe(true);
  expect(locks.finish(replacement)).toBe(true);
 });
 test("only confirmed admission or queue gets a navigation target; ticket and language encoded",()=>{
  expect(friendJoinDestination({ok:true,status:"queued",regionId:"vice-key-1",position:2},"pt")).toBe("lobby.html?lang=pt");
  const url=new URL(friendJoinDestination({ok:true,status:"admitted",ticket:"fake+/ticket",roomId:"room#1",regionId:"vice-key-1"},"es"),"https://game.test/");
  expect(url.pathname).toBe("/game.html");
  expect(url.searchParams.get("ticket")).toBe("fake+/ticket");
  expect(url.searchParams.get("roomId")).toBe("room#1");
  expect(url.searchParams.get("lang")).toBe("es");
  expect(friendJoinDestination({ok:true,status:"queued"},"en")).toBeNull();
  expect(friendJoinDestination({ok:true,status:"admitted",ticket:"ticket"},"en")).toBeNull();
  expect(friendJoinDestination({ok:false,status:"queued",regionId:"vice-key-1",position:1},"en")).toBeNull();
 });
});
