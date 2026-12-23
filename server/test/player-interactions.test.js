import { describe, expect, test } from "bun:test";
import { createStore } from "../db/store.js";
import { GameRoom } from "../world/room.js";
import { decodeMessage } from "../../shared/protocol.js";

async function setup() {
  const store = createStore();
  await store.init();
  const room = new GameRoom({ maxPlayers: 4, store, trafficCount: 0 });
  const events = { p1: [], p2: [] };
  for (const [id, name] of [["p1", "Alice"], ["p2", "Bob"]]) {
    await room.addPlayer({
      id, username: name,
      sendFn: (raw) => { try { events[id].push(decodeMessage(raw)); } catch {} },
    });
    await store.applyEconomyTx({
      playerId: id, idempotencyKey: `seed:${id}`, deltaMoney: 500, reason: "test_seed",
    });
    const player = room.players.get(id);
    player.money = 1000;
    player.level = 3;
    player.x = id === "p1" ? 0 : 3;
    player.z = 0;
  }
  return { store, room, events };
}

const playerEvents = (events, id, event) =>
  events[id].filter((m) => m.type === "player_event" && m.event === event);

describe("player interactions", () => {
  // Give cash disabled (Thiago, 2026-12-20).
//   test("give money transfers cash with proximity + funds checks", async () => {
//     const { room, events } = await setup();
//     const ok = await room.interactions.handleAction("p1", { action: "give", targetId: "p2", amount: 250 });
//     expect(ok.ok).toBe(true);
//     expect(room.players.get("p1").money).toBe(750);
//     expect(room.players.get("p2").money).toBe(1250);
//     expect(playerEvents(events, "p2", "money_received")[0].amount).toBe(250);

//     // Too far / too much / broke all rejected without moving money.
//     room.players.get("p2").x = 500;
//     expect((await room.interactions.handleAction("p1", { action: "give", targetId: "p2", amount: 10 })).ok).toBe(false);
//     room.players.get("p2").x = 3;
//     expect((await room.interactions.handleAction("p1", { action: "give", targetId: "p2", amount: 99999 })).ok).toBe(false);
//     expect((await room.interactions.handleAction("p1", { action: "give", targetId: "p2", amount: 800 })).ok).toBe(false);
//     expect(room.players.get("p1").money).toBe(750);
//   });

  test("race challenge escrows stakes and pays the pot to the finisher", async () => {
    const { room, events } = await setup();
    const created = await room.interactions.handleAction("p1",
      { action: "challenge", kind: "race", targetId: "p2", stake: 100 });
    expect(created.ok).toBe(true);
    expect(room.players.get("p1").money).toBe(900);
    const invite = playerEvents(events, "p2", "challenge_invite")[0];
    expect(invite.kind).toBe("race");
    expect(invite.finish).toBeTruthy();

    const accepted = await room.interactions.handleAction("p2",
      { action: "respond", challengeId: invite.challengeId, accept: true });
    expect(accepted.ok).toBe(true);
    expect(room.players.get("p2").money).toBe(900);
    expect(playerEvents(events, "p1", "challenge_started").length).toBe(1);

    // Bob reaches the finish ring first.
    const bob = room.players.get("p2");
    bob.x = invite.finish.x;
    bob.z = invite.finish.z;
    room.interactions.step();
    await new Promise((r) => setTimeout(r, 50));
    expect(room.players.get("p2").money).toBe(1100);
    expect(room.players.get("p1").money).toBe(900);
    expect(playerEvents(events, "p2", "challenge_ended")[0].won).toBe(true);
  });

  test("declined challenge refunds the challenger", async () => {
    const { room, events } = await setup();
    await room.interactions.handleAction("p1",
      { action: "challenge", kind: "duel", targetId: "p2", stake: 200 });
    expect(room.players.get("p1").money).toBe(800);
    const invite = playerEvents(events, "p2", "challenge_invite")[0];
    await room.interactions.handleAction("p2",
      { action: "respond", challengeId: invite.challengeId, accept: false });
    expect(room.players.get("p1").money).toBe(1000);
    expect(playerEvents(events, "p1", "challenge_ended")[0].reason).toBe("declined");
  });

  test("duel makes opponents combat targets; knockout pays pot and respawns loser", async () => {
    const { room, events } = await setup();
    await room.interactions.handleAction("p1",
      { action: "challenge", kind: "duel", targetId: "p2", stake: 50 });
    const invite = playerEvents(events, "p2", "challenge_invite")[0];
    await room.interactions.handleAction("p2",
      { action: "respond", challengeId: invite.challengeId, accept: true });

    const alice = room.players.get("p1");
    const bob = room.players.get("p2");
    // Only the duel opponent is a player target.
    expect(room.combat.targets(alice).some((t) => t.type === "player" && t.ref === bob)).toBe(true);
    expect(room.interactions.duelOpponent(alice)).toBe(bob);

    // Lethal duel hit through combat apply.
    bob.law.hp = 10;
    room.combat.apply(alice, [{ targetType: "player", ref: bob, damage: 50 }]);
    await new Promise((r) => setTimeout(r, 50));
    expect(room.players.get("p1").money).toBe(1050);
    expect(room.players.get("p2").money).toBe(950);
    expect(bob.pendingRespawn).toBeTruthy();
    expect(bob.law.hp).toBe(100);
    expect(playerEvents(events, "p1", "challenge_ended")[0].reason).toBe("knockout");
    // Duel over: no longer a target.
    expect(room.combat.targets(alice).some((t) => t.type === "player")).toBe(false);
  });
});

test("pending stake cancellation and expiration refund only the real depositor", async()=>{
  const {room,store}=await setup();
  for(const mode of ["cancel","expire","disconnect"]){
    const created=await room.interactions.handleAction("p1",{action:"challenge",kind:"duel",targetId:"p2",stake:200});
    expect(created.ok).toBe(true);
    expect(room.players.get("p1").money).toBe(800);
    if(mode==="cancel")await room.interactions.handleAction("p1",{action:"cancel"});
    else if(mode==="expire"){
      room.interactions.challenges.get(created.challengeId).expiresAt=Date.now()-1000;
      room.interactions.step();await Bun.sleep(10);
    }else{
      room.interactions.onPlayerLeave("p2");await Bun.sleep(10);
    }
    expect(room.players.get("p1").money).toBe(1000);
    expect(room.players.get("p2").money).toBe(1000);
    expect(store.players.get("p1").money+store.players.get("p2").money).toBe(2000);
  }
});

test("concurrent invitations and accepts fund at most one challenge",async()=>{
 const {room,store}=await setup();
 const action={action:"challenge",kind:"duel",targetId:"p2",stake:200};
 const invites=await Promise.all([room.interactions.handleAction("p1",action),room.interactions.handleAction("p1",action)]);
 expect(invites.filter(x=>x.ok)).toHaveLength(1);
 const challengeId=invites.find(x=>x.ok).challengeId;
 const response={action:"respond",challengeId,accept:true};
 const accepts=await Promise.all([room.interactions.handleAction("p2",response),room.interactions.handleAction("p2",response)]);
 expect(accepts.filter(x=>x.ok)).toHaveLength(1);
 expect(store.players.get("p1").money+store.players.get("p2").money).toBe(1600);
 room.interactions.challenges.get(challengeId).endsAt=Date.now()-1;
 room.interactions.step();await Bun.sleep(10);
 expect(store.players.get("p1").money+store.players.get("p2").money).toBe(2000);
});

test("new accounts may challenge for free but cannot launder starter cash through paid challenges",async()=>{
 const {room}=await setup();
 room.players.get("p2").level=1;
 const action={action:"challenge",kind:"duel",targetId:"p2"};
 expect((await room.interactions.handleAction("p1",{...action,stake:100})).ok).toBe(false);
 expect(room.players.get("p1").money).toBe(1000);
 expect(room.players.get("p2").money).toBe(1000);
 expect((await room.interactions.handleAction("p1",{...action,stake:0})).ok).toBe(true);
});

test("ambiguous committed stake retries the same receipt before publishing invite",async()=>{
 const {room,store,events}=await setup();
 const original=store.applyEconomyTx.bind(store);
 let ambiguous=true;
 store.applyEconomyTx=async tx=>{
   const result=await original(tx);
   if(ambiguous&&tx.reason==="challenge_stake"){ambiguous=false;throw Error("response lost");}
   return result;
 };
 const create=await room.interactions.handleAction("p1",{action:"challenge",kind:"race",targetId:"p2",stake:100});
 expect(create.pending).toBe(true);
 expect(store.players.get("p1").money).toBe(900);
 expect(playerEvents(events,"p2","challenge_invite")).toHaveLength(0);
 const [c]=room.interactions.challenges.values();
 c.funding.retryAt=0;
 room.interactions.step();await Bun.sleep(10);
 expect(playerEvents(events,"p2","challenge_invite")).toHaveLength(1);
 expect(store.players.get("p1").money).toBe(900);
 expect(room.players.get("p1").money).toBe(900);
 await room.interactions.handleAction("p2",{action:"respond",challengeId:c.id,accept:false});
 expect(store.players.get("p1").money).toBe(1000);
 expect(store.players.get("p2").money).toBe(1000);
});

test("ambiguous settlement retry preserves funded pot and emits a single ending event",async()=>{
 const {room,store,events}=await setup();
 const create=await room.interactions.handleAction("p1",{action:"challenge",kind:"duel",targetId:"p2",stake:100});
 await room.interactions.handleAction("p2",{action:"respond",challengeId:create.challengeId,accept:true});
 const original=store.applyEconomyTx.bind(store);
 let ambiguous=true;
 store.applyEconomyTx=async tx=>{
   const result=await original(tx);
   if(ambiguous&&tx.reason==="challenge_refund"&&tx.playerId==="p2"){ambiguous=false;throw Error("response lost");}
   return result;
 };
 const c=room.interactions.challenges.get(create.challengeId);
 c.endsAt=Date.now()-1;
 room.interactions.step();await Bun.sleep(10);
 expect(c.state).toBe("settling");
 expect(room.interactions.hasPendingWork()).toBe(true);
 expect(playerEvents(events,"p1","challenge_ended")).toHaveLength(0);
 expect(store.players.get("p1").money+store.players.get("p2").money).toBe(2000);
 c.settlement.retryAt=0;
 room.interactions.step();await Bun.sleep(10);
 expect(room.interactions.hasPendingWork()).toBe(false);
 expect(playerEvents(events,"p1","challenge_ended")).toHaveLength(1);
 expect(playerEvents(events,"p2","challenge_ended")).toHaveLength(1);
 expect(room.players.get("p1").money).toBe(1000);
 expect(room.players.get("p2").money).toBe(1000);
});

test("replacement actor does not receive invitation funded for an old connection",async()=>{
 const {room,store,events}=await setup();
 const original=store.applyEconomyTx.bind(store);
 let release,started;
 const gate=new Promise(r=>release=r),enter=new Promise(r=>started=r);
 store.applyEconomyTx=async tx=>{
   if(tx.reason==="challenge_stake"){started();await gate;}
   return original(tx);
 };
 const create=room.interactions.handleAction("p1",{action:"challenge",kind:"race",targetId:"p2",stake:100});
 await enter;
 const old=room.players.get("p2");
 room.players.set("p2",{...old}); // same account, different actor
 release();
 expect((await create).ok).toBe(false);
 expect(playerEvents(events,"p2","challenge_invite")).toHaveLength(0);
 expect(store.players.get("p1").money).toBe(1000);
 expect(room.interactions.hasPendingWork()).toBe(false);
});

test("normal shutdown refunds both unresolved stakes instead of treating disconnect as a win",async()=>{
 const {room,store,events}=await setup();
 const create=await room.interactions.handleAction("p1",{action:"challenge",kind:"duel",targetId:"p2",stake:100});
 await room.interactions.handleAction("p2",{action:"respond",challengeId:create.challengeId,accept:true});
 await room.interactions.stop();
 await room.interactions.onPlayerLeave("p1");
 expect(store.players.get("p1").money).toBe(1000);
 expect(store.players.get("p2").money).toBe(1000);
 expect(playerEvents(events,"p2","challenge_ended").at(-1).draw).toBe(true);
 expect(room.interactions.hasPendingWork()).toBe(false);
});
