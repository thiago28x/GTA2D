// Independent preparation tasks may overlap, but admission must never finish
// or fail early while another branch still owns database or session work.
export async function joinTasks(operations) {
  const results=await Promise.allSettled(operations.map(operation=>Promise.resolve().then(operation)));
  const errors=results.filter(result=>result.status==="rejected").map(result=>result.reason);
  if (errors.length) throw new AggregateError(errors,"Player preparation failed");
  return results.map(result=>result.value);
}

export const cancelledJoin=()=>({ok:false,cancelled:true,code:"SERVER_BUSY",message:"Could not load player. Try again."});
export const invalidFriendJoin=()=>({ok:false,code:"INVALID_TICKET",message:"Target room is no longer active."});

// A rejected preparation was never an admitted actor: do not invoke normal
// departure routines (which checkpoint poses/active missions). Mark it stale
// and only drain work that actually started during attachment.
export async function discardPreparedPlayer(room,player) {
  const mission=player.missions;
  if(mission)mission.detached=true;
  const results=await Promise.allSettled([
    Promise.resolve().then(()=>room.npcs?.detach?.(player)),
    mission?.inFlight,mission?.checkpoint,mission?.wake?.saving,
    player.levelUpPending,player.analyticsPending,player.crimeSavePending,player.statsSavePending,
  ]);
  if(results.some(result=>result.status==="rejected"))
    console.warn("[join] Discarded player preparation could not fully settle");
}
