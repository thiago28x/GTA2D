import {
  getNpc, namedNpcs, npcCardSummary, npcDialogueLine, npcSpawnPosition,
} from "./npc-registry.js";
import {
  TALK_RANGE, applyTalk, defaultNpcState, heartsFor, stageFor,
} from "./npc-relationship.js";
import { encodeMessage, S2C } from "./protocol.js";
import { companionProfile } from "./companions.js";
import {addCompanionMemory,companionHistory,companionNotes,discoverCompanionNote} from "./companion-journal.js";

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
    player.npcs = {
      states: new Map(), // npcId -> relationship state
      ready: false,
      detached: false,
      companionWrites: new Map(),
    };
    if (this.store?.getNpcStates) {
      try {
        for (const state of await this.store.getNpcStates(player.id)) {
          if (getNpc(state.npcId) || companionProfile(state.npcId)) player.npcs.states.set(state.npcId, state);
        }
      } catch (error) {
        console.warn("[npcs] Could not load NPC state:", error.message);
      }
    }
    player.npcs.ready = true;
  }

  stateFor(player, npcId) {
    return player.npcs.states.get(npcId) ?? defaultNpcState(npcId);
  }

  /** Contacts view: met NPCs first (by affection), then unmet locals/cast. */
  view(player) {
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
      if (!state.flags?.companionRide) continue;
      const card = companionProfile(state.npcId);
      if (!card) continue;
      contacts.push({id:card.id,name:card.name,bodyPreset:card.presetId,role:"Companion",tier:1,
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
    const prev = this.stateFor(player, npcId);
    const { state, counted, stageBefore, stageAfter } = applyTalk(prev);
    // Line is chosen by the stage you were at when you walked up, so the
    // first conversation sounds like a first conversation.
    const line = story?.line ?? npcDialogueLine(card, stageBefore, prev.talkCount);
    state.lastLine = line;
    player.npcs.states.set(npcId, state);
    if (counted && this.store?.saveNpcState) {
      Promise.resolve(this.store.saveNpcState(player.id, state)).catch((error) =>
        console.warn("[npcs] Could not save NPC state:", error.message));
    }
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

  queueCompanionState(player,profile,state,{earned=false}={}) {
    player.npcs.states.set(profile.id,state);
    const writes=player.npcs.companionWrites;
    const write=(writes.get(profile.id) ?? Promise.resolve())
      .then(async()=>{
        if(this.store?.saveNpcState){
          // Writes for one player/contact are serialized; replaying this
          // exact upsert can never overwrite a later note or award points twice.
          for(let attempt=0;;attempt++){
            try{await this.store.saveNpcState(player.id,state);break;}
            catch(error){
              if(attempt>=2)throw error;
              await new Promise(resolve=>setTimeout(resolve,60*(attempt+1)));
            }
          }
        }
        // The phone may open on the first, optimistic Contacts update.
        // Let it retry authorized history once the earned contact is durable.
        if(earned && this.store?.saveNpcState)this.publish(player,{companionSaved:profile.id});
      })
      .catch(error=>console.warn("[companions] Could not save outing:",error.message));
    writes.set(profile.id,write);
    write.finally(()=>{ if(writes.get(profile.id)===write) writes.delete(profile.id); });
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
    const state={...before,affection:Math.min(100,before.affection+affection),
      trust:Math.min(100,before.trust+trust),talkCount:before.talkCount+1,
      flags:{...flags,companionRide:true,companionMemory:memory,
        ...(venue ? {companionLastVenue:venue} : {}),
        companionLastOuting:outingId,companionLastAt:at}};
    state.stage=stageFor(state);
    this.queueCompanionState(player,profile,state,{earned:!before.flags?.companionRide});
    return {affection:state.affection-before.affection,trust:state.trust-before.trust};
  }

  async detach(player) {
    if (player.npcs) {
      player.npcs.detached = true;
      await Promise.all(player.npcs.companionWrites?.values() ?? []);
    }
  }
}
