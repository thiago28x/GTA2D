// Per-player relationship persistence. Full snapshots, not delta replays:
// a failed write or ambiguous commit can safely retry the newest state.
const retryDelay=failures=>Math.min(8000,1000 * 2 ** Math.min(3,failures-1));

export function npcPersistenceState() {
  return {
    states: new Map(), ready: false, detached: false,
    loadPending: null, loadRetryAt: 0, loadFailures: 0,
    dirty: new Map(), writeRetryAt: new Map(), writeFailures: new Map(),
    // Kept as the existing service/test compatibility handle; includes named
    // NPC writes as well as companion writes.
    companionWrites: new Map(),
    durableContacts: new Set(),
  };
}

export function loadNpcPersistence(player, store, normalize, onReady, now=Date.now()) {
  const session=player.npcs;
  if (!session || session.detached || session.ready) return;
  if (session.loadPending) return session.loadPending;
  if (now < session.loadRetryAt) return;
  const operation=(async()=>{
    try {
      const rows=store?.getNpcStates ? await store.getNpcStates(player.id) : [];
      if (player.npcs!==session || session.detached) return;
      // Populate only after a successful complete read; never treat an
      // unavailable database as a new player's empty relationship history.
      const states=new Map();
      for (const raw of rows) {
        const state=normalize(raw);
        if (state) states.set(state.npcId,state);
      }
      session.states=states;
      session.durableContacts=new Set([...states.values()].filter(s=>s.flags?.companionRide===true).map(s=>s.npcId));
      session.ready=true;
      session.loadFailures=0;
      onReady?.();
    } catch(error) {
      session.loadRetryAt=Date.now()+retryDelay(++session.loadFailures);
      if(session.loadFailures===1)console.warn("[npcs] Relationship load unavailable; retrying:",error?.code??"storage error");
    }
  })();
  session.loadPending=operation;
  void operation.then(()=>{if(session.loadPending===operation)session.loadPending=null;});
  return operation;
}

function flushOne(player,store,id,onSaved,now,force=false) {
  const session=player.npcs;
  if (session.companionWrites.has(id)) return session.companionWrites.get(id);
  if (!session.dirty.has(id) || (!force && now < (session.writeRetryAt.get(id)??0))) return;
  const operation=(async()=>{
    // Drain the newest dirty snapshot after each successful write. Intermediate
    // snapshots can be superseded; all their effects already exist in the latest.
    while (session.dirty.has(id)) {
      const snapshot=session.dirty.get(id);
      try { await store.saveNpcState(player.id,snapshot); }
      catch(error) {
        const failures=(session.writeFailures.get(id)??0)+1;
        session.writeFailures.set(id,failures);
        session.writeRetryAt.set(id,Date.now()+retryDelay(failures));
        if(failures===1)console.warn("[npcs] Relationship save unavailable; retrying:",error?.code??"storage error");
        return false;
      }
      if (session.dirty.get(id)===snapshot) session.dirty.delete(id);
      session.writeRetryAt.delete(id);
      session.writeFailures.delete(id);
      if (snapshot.flags?.companionRide===true && !session.durableContacts.has(id)) {
        session.durableContacts.add(id);
        if (!session.detached && player.npcs===session) onSaved?.(id);
      }
    }
    return true;
  })();
  session.companionWrites.set(id,operation);
  void operation.then(()=>{
    if(session.companionWrites.get(id)===operation)session.companionWrites.delete(id);
  });
  return operation;
}

export function queueNpcPersistence(player,store,state,onSaved) {
  const session=player.npcs;
  if (!session?.ready || session.detached) return;
  session.states.set(state.npcId,state);
  if (!store?.saveNpcState) {
    if (state.flags?.companionRide===true) session.durableContacts.add(state.npcId);
    return;
  }
  // Store a private snapshot so a later dialog or journal cannot mutate a
  // payload awaiting storage. No partial deltas are re-applied on retry.
  session.dirty.set(state.npcId,structuredClone(state));
  return flushOne(player,store,state.npcId,onSaved,Date.now());
}

export function retryNpcPersistence(player,store,normalize,onReady,onSaved,now=Date.now()) {
  const session=player.npcs;
  if (!session || session.detached) return;
  if (!session.ready) return loadNpcPersistence(player,store,normalize,onReady,now);
  if (!session.dirty.size) return;
  const work=[];
  for (const id of session.dirty.keys()) {
    if (session.companionWrites.has(id)) continue;
    const pending=flushOne(player,store,id,onSaved,now);
    if (pending) work.push(pending);
  }
  if (work.length) return Promise.all(work);
}

export async function detachNpcPersistence(player,store) {
  const session=player.npcs;
  if (!session) return;
  session.detached=true;
  await Promise.all(session.companionWrites.values());
  // Bounded final retries cover a transient error without clearing the dirty
  // snapshots or sending misleading success notifications to a closed socket.
  for (let attempt=0;attempt<3 && session.dirty.size;attempt++) {
    await Promise.all([...session.dirty.keys()].map(id=>flushOne(player,store,id,null,Date.now(),true)));
    if (session.dirty.size && attempt<2) await new Promise(resolve=>setTimeout(resolve,50*(attempt+1)));
  }
  if (session.dirty.size) throw new Error("NPC relationship persistence failed after disconnect retries");
}
