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
  const drop = drops.reserve(id, player, room.combat.time);
  if (!drop) return reply({ ok: false, code: "UNAVAILABLE" });
  let granted = false;
  try {
    // The same unique ID is used by every contender. A lost DB response cannot
    // create a second grant: another player's replay is rejected by the ledger.
    const flamingo=drop.itemId==="goldenFlamingo";
    const tx=flamingo?await room.store.claimYardFlamingo(player.id,id,drop.rewardFlag):
      await room.store.applyEconomyTx({ playerId: player.id, idempotencyKey: id,
        itemId: drop.itemId, deltaQty: 1, reason: worldFind ? "pickup_collecting" : "pickup_fruit" });
    if (!tx.ok) return reply({ ok: false, code: tx.error || "TX_FAILED" });
    granted = true;
    drops.finish(drop, true);
    for (const other of room.players.values()) {
      try { other.sendFn(encodeMessage({ type: S2C.PICKUP_TAKEN, pickupType, pickupId: id })); } catch {}
    }
    if(flamingo){
      if(tx.rewardFlag)player.collected.add(tx.rewardFlag);
      player.money=tx.money;
    }
    // Existing receipt is durable even if a progress read fails. A future
    // inventory/ledger sync recovers the permanent discovery.
    let collection;try{await room.store.recordCollectionDiscovery?.(player.id,drop.itemId);collection=await room.store.getCollectionProgress?.(player.id);}catch{}
    return reply({ok:true,itemId:drop.itemId,quantity:tx.itemQuantity,collection,
      ...(flamingo?{money:tx.money,amount:tx.amount,rewardFlag:tx.rewardFlag}: {})});
  } catch (error) {
    console.warn("[collecting] Grant failed", error?.message);
    return reply({ ok: false, code: "TX_FAILED" });
  } finally {
    if (!granted) drops.finish(drop, false);
  }
}