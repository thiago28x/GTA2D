import { createVehicleOwnershipService } from "../shared/vehicle-ownership-service.js";
import { DEALERSHIP_CATALOG, AFTERHOURS_LIVE_UPGRADES } from "../shared/vehicle-ownership.js";
import { RESPRAY_PRICE } from "../shared/respray-checkout.js";
import { CARS } from "../auto-shop/catalog.js";
import { listProperties } from "../shared/property-catalog.js";
import { normalizePlayerMesh } from "../data/player-meshes.js";
import { WARDROBE_DEFAULT_LOOK } from "../shared/home-wardrobe.js";
import { soloEconomy } from "./solo-economy.js";
import { GameRoom } from "../shared/room.js";
import { checkpointPose } from "../shared/room-persistence.js";
import { buildIslandStaticLayout } from "../shared/island-layout.js";
import { C2S, S2C, decodeMessage } from "../shared/protocol.js";
import { NpcService } from "../shared/npc-service.js";
import { NET_STATE } from "./net.js";
import { DOCKSIDE_REGION } from "../shared/dockside-playtest.js";

// Loop back the same input stream and snapshots without a socket or account.
export async function connectSolo(net, map, regionId, staticLayout = null, { ephemeral = false } = {}) {
  const { colliders, buildingAnchors, initialParkedVehicles } = staticLayout || buildIslandStaticLayout({ map });
  const storageKey = "turboVice.soloCompanions.v1";
  // The offline appearance is local to this browser; never modify the account
  // used by the signed-in game. Keep it across solo reloads.
  const lookKey = "turboVice.soloLook.v1";
  let look = WARDROBE_DEFAULT_LOOK;
  if (!ephemeral) try {look = normalizePlayerMesh(localStorage.getItem(lookKey)) || look;} catch {}
  const onPlayerMesh = value => {if (ephemeral) return; try {localStorage.setItem(lookKey,value);} catch {}};

  let contacts = {};
  if (!ephemeral) try { contacts = JSON.parse(localStorage.getItem(storageKey) || "{}") || {}; } catch {}
  const companionStore = {
    async getNpcStates() { return Object.values(contacts); },
    async saveNpcState(_id, state) {
      if (!state.npcId?.startsWith("companion:")) return;
      contacts[state.npcId] = state;
      if (!ephemeral) try { localStorage.setItem(storageKey,JSON.stringify(contacts)); } catch {}
    },
  };
  const positionKey = "turboVice.soloInterior.v1:" + regionId;
  const economy = soloEconomy(500,{playerMesh:look,onPlayerMesh});
  const story = !ephemeral && regionId === DOCKSIDE_REGION
    ? (await import("./solo-dockside.js")).soloDockside(map, colliders, economy) : null;
  const savePosition = (_id, state) => {
    if (ephemeral) return;
    try {
      if (state.interior) localStorage.setItem(positionKey,JSON.stringify({
        x:state.x,z:state.z,heading:state.heading,interior:state.interior,
      }));
      else localStorage.removeItem(positionKey);
    } catch {}
  };
  const room = new GameRoom({
    ...story,
    map,
    regionId,
    colliders,
    buildingAnchors,
    parkedVehicles: initialParkedVehicles,
    maxPlayers: 1,
    npcs: new NpcService(companionStore, regionId, map),
    store: {
      ...economy,
      async loadOrCreatePlayer(args) {
        const player = await economy.loadOrCreatePlayer(args);
        if (!ephemeral) try {
          const saved = JSON.parse(localStorage.getItem(positionKey) || "null");
          if(saved?.interior && [saved.x,saved.z,saved.heading].every(Number.isFinite)) return {...player,...saved};
        } catch {}
        return player;
      },
      savePlayerCheckpoint: async (id,state) => savePosition(id,state),
      savePlayerCheckpointsBatch: async entries => { for(const entry of entries)savePosition(entry.playerId,entry); },
    },
  });
  const id = "solo";
  const properties=listProperties(map,regionId);
  room.configurePropertyVisit=(player,door,visit)=>{
    const p=properties.find(d=>d.doorId===door.doorId);
    if(p) {
      visit.propertyAccess=room.store.sessionHousing.owns(player.id,p.id)?"owner":"tour";
      visit.property={id:p.id,name:p.name,access:visit.propertyAccess};
    }
  };
  const sessionId="solo-session", serverId="solo-server";
  const garageService=createVehicleOwnershipService({store:room.store,loadRegionMap:()=>map,serverInstanceId:serverId,
    getLiveSession:()=>({room,roomId:room.roomId,connectionId:sessionId}),getRooms:()=>[room]});
  room.store.touchServerInstance(serverId);
  room.localGarageApi=async(path,options={})=>{
    await room.store.touchServerInstance(serverId);
    const url=new URL(path,"http://solo.invalid"),body=options.body?JSON.parse(options.body):{};
    if(url.pathname==="/api/vehicles")return {...await garageService.getPlayerGarageState(id,regionId),
      catalog:DEALERSHIP_CATALOG.map(item=>({...item,customizable:CARS.some(c=>c.id===item.modelId)})),
      upgrades:AFTERHOURS_LIVE_UPGRADES,resprayPrice:RESPRAY_PRICE};
    let result;
    const upgrade=/^\/api\/vehicles\/([^/]+)\/upgrade$/.exec(url.pathname);
    const match=/^\/api\/garages\/([^/]+)\/(buy|retrieve|store)$/.exec(url.pathname);
    if(url.pathname==="/api/dealership/buy")result=await garageService.buyFromDealership({...body,playerId:id,clientKey:body.idempotencyKey});
    else if(upgrade)result=await garageService.installUpgrade({...body,playerId:id,vehicleId:decodeURIComponent(upgrade[1]),clientKey:body.idempotencyKey});
    else if(match){
      const garageId=decodeURIComponent(match[1]);
      const methods={buy:"buyGarage",retrieve:"retrieveVehicle",store:"storeVehicle"};
      result=await garageService[methods[match[2]]]({...body,playerId:id,garageId,clientKey:body.idempotencyKey});
    }else throw Object.assign(Error("UNAVAILABLE"),{code:"UNAVAILABLE"});
    if(!result.ok)throw Object.assign(Error(result.error),{code:result.error});
    return result;
  };
  const { welcomePayload } = await room.addPlayer({
    id,
    username: "Driver",
    sendFn(raw) {
      const msg = decodeMessage(raw);
      if (msg.type === S2C.VEHICLE_META) net.onVehicleMeta(msg);
      if (msg.type === S2C.NPC_STATE) net.onNpcState(msg);
      if (msg.type === S2C.MISSION_STATE) net.onMissionState(msg);
      if (msg.type === S2C.PLAYER_EVENT) net.onPlayerEvent(msg);
      if (msg.type === S2C.INTERIOR_STATE) net.onInteriorState(msg);
      if (msg.type === S2C.INTERIOR_RESULT) net.onInteriorResult(msg);
      if (msg.type === S2C.RESPRAY_RESULT) net.onResprayResult(msg);
      if (msg.type === S2C.PICKUP_RESULT) net.onPickupResult(msg);
      if (msg.type === S2C.PICKUP_TAKEN) net.onPickupTaken(msg);
      if (msg.type === S2C.WORLD_CLOCK) net.onWorldClock(msg);
      if (msg.type === S2C.SNAPSHOT) {
        net.acknowledge(msg.self.lastSeq);
        net.onSnapshot(msg, net.predictedInputs());
      }
    },
  });
  const actor = room.players.get(id);
  if (actor?.missions?.runner.run?.status === "active") room.spawnStoryLoaner(actor, actor.docksideCarPose);
  net.playerId = id;
  net.netId = welcomePayload.netId;
  net.ws = {
    readyState: 1,
    close: () => room.stop(),
    send(raw) {
      const msg = decodeMessage(raw);
      switch (msg.type) {
        case C2S.INPUT:
          return room.enqueueInput(id, msg);
        case C2S.ATTACK:
          return room.handleAttack(id, msg);
        case C2S.VEHICLE_ENTER:
          return room.handleVehicleEnter(id, msg.vehicleId, msg.actionId);
        case C2S.VEHICLE_EXIT:
          return room.handleVehicleExit(id, msg.actionId);
        case C2S.DEV_SPAWN_CAR:
          return room.handleDevSpawnCar(id);
        case C2S.DEV_WORLD_TIME:
          return room.handleDevWorldTime(id, msg.worldTime);
        case C2S.NPC_ACTION:
          return room.handleNpcAction(id, msg);
        case C2S.MISSION_ACTION:
          // Match socket ordering: let the phone register its request before replying.
          return queueMicrotask(() => room.handleMissionAction(id, msg));
        case C2S.INTERIOR_ENTER:
          return room.handleInteriorEnter(id, msg.doorId, { viaGarage: Boolean(msg.viaGarage), bayIndex: msg.bayIndex ?? null });
        case C2S.INTERIOR_MOVE:
          return room.handleInteriorMove(id, msg);
        case C2S.INTERIOR_EXIT:
          return room.handleInteriorExit(id, msg.visitId, { vehicleId: msg.vehicleId ?? null });
        case C2S.INTERIOR_TRANSACT:
          return room.handleInteriorTransact(id, msg);
        case C2S.FOAM_REPAIR:
          return room.handleRespray(id, "repair", msg);
        case C2S.RESPRAY_QUOTE:
        case C2S.RESPRAY_CONFIRM:
          return room.handleRespray(id, msg.type === C2S.RESPRAY_QUOTE ? "quote" : "confirm", msg);
        case C2S.COLLECTION_ACTION:
          return room.handleCollectionAction(id, msg);
        case C2S.PICKUP_CLAIM:
          return room.handlePickupClaim(id, msg.pickupId);
      }
    },
  };
  net.soloRoom = room;
  globalThis.window?.addEventListener("pagehide", () => {
    net.flushInteriorInput();
    const actor = room.players.get(id);
    if(actor) savePosition(id,checkpointPose(actor));
  });
  net.state = NET_STATE.ONLINE;
  net.onWelcome(welcomePayload);
  net.onStatusChange({ status: "offline" });
  room.start();
  return room;
}
