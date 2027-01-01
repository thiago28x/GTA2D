import { PLAYER_MODE, S2C, encodeMessage } from "./protocol.js";

export async function handleCollectingClaim(room, player, id) {
  const worldFind = id.startsWith("beach:") || id.startsWith("wildfind:");
  const pickupType = worldFind ? "collecting" : "fruit";
  const send = data => { try { player?.sendFn(encodeMessage(data)); } catch {} };
  const reply = result => {
    send({ type: S2C.PICKUP_RESULT, pickupType, pickupId: id, ...result });
    return result;
  };
  if (!player || player.pickupPending || player.departing) return reply({ ok: false, code: "UNAVAILABLE" });
  if (player.interior || player.pendingRespawn || player.storyFreeze ||
      player.mode !== PLAYER_MODE.ON_FOOT || player.vehicleId != null) {
    return reply({ ok: false, code: "UNAVAILABLE" });
  }
  const drops = worldFind ? room.beachFinds : room.combat.fruitTrees.drops;
  const group = worldFind ? [drops.reserve(id, player, room.combat.time)]
    : drops.reserveGroup(id, player, room.combat.time);
  const [drop] = group;
  if (!drop) return reply({ ok: false, code: "UNAVAILABLE" });
  const flamingo = drop.itemId === "goldenFlamingo";
  let granted = 0, tx, failure;
  try {
    // Reserve before awaiting. Each ID retains its own exclusive ledger
    // receipt, including when only part of a group fits in the bag.
    for (const item of group) {
      const result = flamingo ? await room.store.claimYardFlamingo(player.id,id,drop.rewardFlag)
        : await room.store.applyEconomyTx({ playerId: player.id, idempotencyKey: item.id,
          itemId: item.itemId, deltaQty: 1, reason: worldFind ? "pickup_collecting" : "pickup_fruit" });
      if (!result.ok) {
        failure = result.error;
        break;
      }
      tx = result;
      drops.finish(item, true);
      granted++;
      const taken = encodeMessage({ type: S2C.PICKUP_TAKEN, pickupType, pickupId: item.id });
      for (const other of room.players.values()) {
        try { other.sendFn(taken); } catch {}
      }
    }
  } catch (error) {
    console.warn("[collecting] Grant failed", error?.message);
  } finally {
    for (let i=granted; i<group.length; i++) drops.finish(group[i], false);
  }
  if (!granted) return reply({ ok:false, code:failure || "TX_FAILED" });
  if(flamingo){
    if(tx.rewardFlag)player.collected.add(tx.rewardFlag);
    player.money=tx.money;
  }
  // Existing receipt is durable even if a progress read fails. A future
  // inventory/ledger sync recovers the permanent discovery.
  let collection;try{await room.store.recordCollectionDiscovery?.(player.id,drop.itemId);collection=await room.store.getCollectionProgress?.(player.id);}catch{}
  return reply({ok:true,itemId:drop.itemId,quantity:tx.itemQuantity,collection,
    ...(!worldFind ? {count:granted} : {}),
    ...(flamingo?{money:tx.money,amount:tx.amount,rewardFlag:tx.rewardFlag}: {})});
}
