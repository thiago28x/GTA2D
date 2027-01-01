import {
  getNpc, namedNpcs, npcCardSummary, npcDialogueLine, npcSpawnPosition,
} from "./npc-registry.js";
import {
  TALK_RANGE, addMemory, applyTalk, companionRelationshipStatus, defaultNpcState, heartsFor, stageFor,
} from "./npc-relationship.js";
import { encodeMessage, S2C } from "./protocol.js";
import { companionProfile } from "./companions.js";
import { NPC_JOB_BY_ID } from "./npc-jobs.js";
import { npcPersistenceState,loadNpcPersistence,queueNpcPersistence,retryNpcPersistence,detachNpcPersistence } from "./npc-persistence.js";
import {addCompanionMemory,companionHistory,companionNotes,discoverCompanionNote} from "./companion-journal.js";

function normalizeStoredState(raw) {
  if (!raw || typeof raw.npcId!=="string" || (!getNpc(raw.npcId) && !companionProfile(raw.npcId))) return null;
  const base=defaultNpcState(raw.npcId),state={...base,...raw};
  // Preserve all valid persisted fields, including newer companion journal
  // flags; fill only missing/malformed core values from older partial saves.
  for (const key of ["affection","trust","respect","storyStep","talkCount","lastTalkedAt"])
    if (!Number.isFinite(state[key])) state[key]=base[key];
  if (!state.flags || typeof state.flags!=="object" || Array.isArray(state.flags)) state.flags=base.flags;
  if (!Array.isArray(state.memories)) state.memories=base.memories;
  return state;
}

/**
 * Authoritative NPC relationships. The client only *requests* a talk; the
 * server validates the NPC exists, is named (tier >= 1), and the player is
 * actually standing next to its spawn anchor, then applies the stage rules
 * (shared/npc-relationship.js) and persists per account + npc.
 *
 * Works with stores that lack NPC persistence (solo loopback stub): state
 * then lives in memory for the session.
 */
export class NpcService {
  // positions, when given, is the mission-placed cast for this room: only
  // those NPCs have a world body, a contact entry and a talk target. No
  // fallback to registry spawn anchors, that piled every named NPC onto
  // shared street anchors. Rooms without placed positions keep the anchor
  // positions for contacts/talk only, no bodies are rendered from them.
  constructor(store, regionId = "vice-key-1", map = null, positions = null) {
    this.store = store;
    this.regionId = regionId;
    this.map = map;
    this.positions = positions;
  }

  position(card) {
    if (this.positions) return this.positions[card.id] ?? null;
    return npcSpawnPosition(card, this.regionId, this.map);
  }

  async attach(player) {
    player.npcs=npcPersistenceState();
    await loadNpcPersistence(player,this.store,normalizeStoredState);
  }

  maintain(player,now=Date.now()) {
    return retryNpcPersistence(player,this.store,normalizeStoredState,
      ()=>this.publish(player),id=>this.publish(player,{companionSaved:id}),now);
  }

  queueRelationship(player,state) {
    return queueNpcPersistence(player,this.store,state,id=>this.publish(player,{companionSaved:id}));
  }

  stateFor(player, npcId) {
    return player.npcs.states.get(npcId) ?? defaultNpcState(npcId);
  }

  /** Contacts view: met NPCs first (by affection), then unmet locals/cast. */
  view(player) {
    if (!player.npcs?.ready) return {ready:false,contacts:[]};
    const contacts = namedNpcs().filter((card) => !this.positions || this.positions[card.id]).map((card) => {
      const state = this.stateFor(player, card.id);
      const pos = this.position(card);
      return {
        ...npcCardSummary(card),
        stage: stageFor(state),
        affection: state.affection,
        trust: state.trust,
        hearts: heartsFor(state),
        talkCount: state.talkCount,
        lastLine: state.lastLine,
        lastMemory: state.memories?.at(-1) ?? null,
        met: state.talkCount > 0,
        x: pos?.x ?? null,
        z: pos?.z ?? null,
      };
    });
    for (const state of player.npcs.states.values()) {
      if ((state.flags?.companionRide!==true && state.flags?.gotNumber!==true) || !player.npcs.durableContacts.has(state.npcId)) continue;
      const card = companionProfile(state.npcId);
      if (!card) continue;
      contacts.push({id:card.id,name:card.name,bodyPreset:card.presetId,role:"Companion",tier:1,
        jobId:card.jobId??null,job:NPC_JOB_BY_ID[card.jobId]?.label??null,
        relationshipStatus:companionRelationshipStatus(state),
        stage:stageFor(state),affection:state.affection,trust:state.trust,
        hearts:state.affection > 0 ? Math.max(1,heartsFor(state)) : 0,
        talkCount:state.talkCount,met:true,
        companion:{ favorite:card.favorite, preferred:card.preferred, personality:card.personality,
          lastOuting:state.flags.companionMemory,lastVenue:state.flags.companionLastVenue,
          notes:companionNotes(card,state.flags),
          journal:companionHistory(state.flags).map(({venue,activity,at,warm})=>({venue,activity,at,warm})) }});
    }
    contacts.sort((a, b) =>
      Number(b.met) - Number(a.met)
      || b.affection - a.affection
      || a.tier - b.tier
      || a.name.localeCompare(b.name));
    return { ready: player.npcs.ready, contacts };
  }

  publish(player, extra = {}) {
    if (!player.npcs?.detached) {
      // A socket may close between a durable write and this private update.
      // It must not abort the room tick or prevent reload from showing the save.
      try {player.sendFn(encodeMessage({type:S2C.NPC_STATE,...this.view(player),...extra}));} catch {}
    }
  }

  action(player, message) {
    if (message.action === "talk" && typeof message.npcId === "string") {
      this.talk(player, message.npcId);
    } else if (message.action === "contacts") {
      this.publish(player);
    }
  }

  talk(player, npcId, story = null) {
    const card = getNpc(npcId);
    if (!card || card.tier < 1) return;
    const pos = this.position(card);
    if (!pos) return;
    // Server-authoritative proximity: no talking across the island.
    if (Math.hypot(player.x - pos.x, player.z - pos.z) > TALK_RANGE) {
      this.publish(player, { talk: { npcId, ok: false, reason: "too_far" } });
      return;
    }
    if (!player.npcs?.ready) {
      // Keep story/ordinary speech usable during a storage hiccup, but never
      // mutate relationship state before the prior state has been read.
      this.maintain(player);
      this.publish(player,{talk:{npcId,ok:true,counted:false,relationshipPending:true,
        line:story?.line??npcDialogueLine(card,"stranger",0),...(story?{story:true}:{}),
        stageBefore:"stranger",stage:"stranger",card:npcCardSummary(card)}});
      return;
    }
    const prev = this.stateFor(player, npcId);
    const { state, counted, stageBefore, stageAfter } = applyTalk(prev);
    // Line is chosen by the stage you were at when you walked up, so the
    // first conversation sounds like a first conversation.
    const line = story?.line ?? npcDialogueLine(card, stageBefore, prev.talkCount);
    state.lastLine = line;
    player.npcs.states.set(npcId, state);
    if (counted) this.queueRelationship(player,state);
    this.publish(player, {
      talk: {
        npcId,
        ok: true,
        counted,
        line,
        ...(story ? { story: true } : {}),
        stageBefore,
        stage: stageAfter,
        affection: state.affection,
        trust: state.trust,
        hearts: heartsFor(state),
        card: npcCardSummary(card),
      },
    });
  }

  queueCompanionState(player, profile, state) {
    this.queueRelationship(player, state);
    this.publish(player);
  }

  discoverCompanion(player,profile,topic) {
    if(!player.npcs?.ready || player.npcs.detached)return null;
    const before=this.stateFor(player,profile.id);
    if(before.flags?.companionRide!==true)return null;
    const flags=discoverCompanionNote(before.flags,topic);
    if(flags)this.queueCompanionState(player,profile,{...before,flags});
    return Boolean(flags);
  }

  recordCompanion(player,profile,outingId,memory,affection,trust,{venue,activity,warm,discovered}={}) {
    if(!player.npcs?.ready || player.npcs.detached) return null;
    const before=this.stateFor(player,profile.id);
    if(before.flags?.companionLastOuting===outingId ||
      (venue && companionHistory(before.flags).some(entry=>entry.id===outingId)))return null;
    const at=Date.now();
    const flags=addCompanionMemory(before.flags,{id:outingId,venue,activity,at,warm,discovered});
    const isDate=["diner_date","bar_date","shop_date"].includes(memory);
    const datesCompleted=(Number(before.flags?.datesCompleted)||0)+(isDate?1:0);
    const state={...before,affection:Math.min(100,before.affection+affection),
      trust:Math.min(100,before.trust+trust),talkCount:before.talkCount+1,
      flags:{...flags,companionRide:true,companionMemory:memory,datesCompleted,
        ...(venue ? {companionLastVenue:venue} : {}),
        companionLastOuting:outingId,companionLastAt:at}};
    state.flags.relationshipStatus=companionRelationshipStatus(state);
    state.stage=stageFor(state);
    this.queueCompanionState(player,profile,state,{earned:!before.flags?.companionRide});
    return {affection:state.affection-before.affection,trust:state.trust-before.trust};
  }

  recordHomeVisit(player,profile) {
    if(!player.npcs?.ready || player.npcs.detached || !profile?.id) return null;
    const before=this.stateFor(player,profile.id);
    if(before.flags?.homeVisit===true) return before;
    let state={...before,flags:{...before.flags,homeVisit:true}};
    state.flags.relationshipStatus=companionRelationshipStatus(state);
    state=addMemory(state,"Visited your home.");
    this.queueCompanionState(player,profile,state);
    return state;
  }

  recordWorldSocial(player,profile,outcome) {
    if(!player.npcs?.ready || player.npcs.detached || !profile?.id || !outcome) return null;
    const before=this.stateFor(player,profile.id);
    const wasContact=before.flags?.companionRide===true || before.flags?.gotNumber===true;
    const deltaAff=Number(outcome.affectionDelta)||0;
    const deltaWarmth=Number(outcome.warmthDelta)||0;
    const nextWarmth=Math.max(0,Math.min(6,(Number(before.flags?.socialWarmth)||0)+deltaWarmth));
    const nextPositives=(Number(before.flags?.socialPositives)||0)+(outcome.sentiment==="positive"?1:0);
    const gotNumber=Boolean(outcome.gotNumber) || before.flags?.gotNumber===true;
    let state={
      ...before,
      affection:Math.max(0,Math.min(100,before.affection+deltaAff)),
      trust:Math.max(0,Math.min(100,before.trust+(gotNumber && !wasContact ? 8 : (deltaAff>0 ? 1 : 0)))),
      talkCount:before.talkCount+1,
      lastTalkedAt:Date.now(),
      lastLine:outcome.line ?? before.lastLine,
      flags:{
        ...before.flags,
        socialWarmth:nextWarmth,
        socialPositives:nextPositives,
        ...(gotNumber ? { gotNumber:true, companionRide:true } : {}),
      },
    };
    state.flags.relationshipStatus=companionRelationshipStatus(state);
    state.stage=stageFor(state);
    const newContact=Boolean(outcome.gotNumber && !wasContact);
    if(newContact) state=addMemory(state,"Gave you her number.");
    player.npcs.states.set(profile.id, state);
    if(gotNumber || wasContact || state.affection > 0) {
      if(gotNumber) player.npcs.durableContacts.add(profile.id);
      this.queueRelationship(player, state);
    }
    return { state, newContact, relationshipStatus: state.flags.relationshipStatus };
  }

  async detach(player) {
    await detachNpcPersistence(player,this.store);
  }
}
