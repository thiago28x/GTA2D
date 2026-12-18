import {
  getNpc, namedNpcs, npcCardSummary, npcDialogueLine, npcSpawnPosition,
} from "./npc-registry.js";
import {
  TALK_RANGE, applyTalk, defaultNpcState, heartsFor, stageFor,
} from "./npc-relationship.js";
import { encodeMessage, S2C } from "./protocol.js";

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
    };
    if (this.store?.getNpcStates) {
      try {
        for (const state of await this.store.getNpcStates(player.id)) {
          if (getNpc(state.npcId)) player.npcs.states.set(state.npcId, state);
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
    contacts.sort((a, b) =>
      Number(b.met) - Number(a.met)
      || b.affection - a.affection
      || a.tier - b.tier
      || a.name.localeCompare(b.name));
    return { ready: player.npcs.ready, contacts };
  }

  publish(player, extra = {}) {
    if (!player.npcs.detached) {
      player.sendFn(encodeMessage({ type: S2C.NPC_STATE, ...this.view(player), ...extra }));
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

  async detach(player) {
    if (player.npcs) player.npcs.detached = true;
  }
}
