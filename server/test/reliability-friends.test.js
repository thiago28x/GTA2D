import { test, expect } from "bun:test";
import { createStore } from "../db/store.js";
import { startDisposablePostgres } from "./helpers/disposable-postgres.js";

for (const postgres of [false,true]) test("simultaneous reverse friend invites accept once and enforce both caps "+(postgres?"Postgres":"Memory"),async()=>{
  const pg=postgres?await startDisposablePostgres():null;
  const store=createStore({databaseUrl:pg?.databaseUrl ?? ""});
  try{
    await store.init();
    expect(store.mode).toBe(postgres?"postgres":"memory");
    for(const id of ["alice","betty","carol"]) await store.loadOrCreatePlayer({id,username:id,spawn:{x:0,z:0,heading:0},vehicleModel:"redHatchback"});
    const results=await Promise.all([store.sendFriendRequest("alice","betty"),store.sendFriendRequest("betty","alice")]);
    expect(results.map(r=>r.status).sort()).toEqual(["accepted","pending"]);
    expect(await store.areFriends("alice","betty")).toBe(true);
    expect(await store.listFriendships("alice")).toEqual([{otherId:"betty",status:"accepted",direction:"accepted"}]);
    expect(await store.listFriendships("betty")).toHaveLength(1);
    // A previous release could already have left a reverse pending row.
    if(postgres) await store.sql`INSERT INTO friendships(requester_id,addressee_id,status) VALUES('alice','betty','pending'),('betty','alice','pending') ON CONFLICT DO NOTHING`;
    else {
      const key=store.friendships.has("alice|betty")?"betty|alice":"alice|betty";
      const [requesterId,addresseeId]=key.split("|");
      store.friendships.set(key,{requesterId,addresseeId,status:"pending"});
    }
    expect(await store.areFriends("alice","betty")).toBe(true);
    expect(await store.listFriendships("alice")).toHaveLength(1);
    expect(await store.listFriendProfiles("alice")).toEqual([{
      otherId:"betty",status:"accepted",direction:"accepted",username:"betty",level:1,
    }]);

    await store.sendFriendRequest("alice","carol");
    expect((await store.listFriendProfiles("alice")).find(f=>f.otherId==="carol")).toEqual({
      otherId:"carol",status:"pending",direction:"outgoing",username:"carol",level:1,
    });
    // Alice reaches her cap after making the request; Carol's acceptance
    // must not put the sender over 100 even if Carol is below her own cap.
    if(postgres) await store.sql`INSERT INTO friendships(requester_id,addressee_id,status)
      SELECT 'alice','seed-'||n,'accepted' FROM generate_series(1,99) n`;
    else for(let n=1;n<=99;n++)store.friendships.set("alice|seed-"+n,{requesterId:"alice",addresseeId:"seed-"+n,status:"accepted"});
    expect((await store.respondFriendRequest("carol","alice",true)).code).toBe("FRIENDS_FULL");
    expect((await store.sendFriendRequest("carol","alice")).code).toBe("FRIENDS_FULL");
    expect(await store.areFriends("alice","carol")).toBe(false);
    expect((await store.listFriendships("alice")).filter(f=>f.status==="accepted")).toHaveLength(100);
  } finally { await store.close(); await pg?.stop(); }
},15000);
