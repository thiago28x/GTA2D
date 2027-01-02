import { isHolidayCar } from "./holiday-car-models.js";
import { atFoam, foamLocations, FOAM_PRICE, WASH_SECONDS } from "./sudden-foam.js";
import { repairVehicle } from "./vehicle-damage.js";
import { PLAYER_MODE, VEHICLE_STATE } from "./protocol.js";
import { isRoadMissionCar } from "./missions.js";
import { resprayGarage } from "./pay-n-spray-location.js";
import { TRAVIS_CAR_MISSION } from "./wake-up-broke.js";
import { canBuyResprayPaint, getResprayPaintById, installedPaintFinish, resprayMenuPrices, withResprayFinish } from "./respray-paints.js";

export const RESPRAY_PRICE = 100;
export const RESPRAY_RADIUS = 4.2;
const QUOTE_MS = 120_000;
const QUOTE_ID = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const CSS_COLOR = /^#[0-9a-f]{6}$/i;
export const TRAVIS_SMS = "this guy owes me a favor, paint job is already paid";

function paintOverride(car) {
  if (typeof car.colorHex === "string" && CSS_COLOR.test(car.colorHex)) return car.colorHex.toLowerCase();
  if (Number.isInteger(car.colorHex) && car.colorHex >= 0 && car.colorHex <= 0xffffff)
    return "#" + car.colorHex.toString(16).padStart(6, "0");
  // No override: the client uses the displayed model’s factory shade.
  return null;
}

export function createResprayCheckout(room) {
  // Quoting never reserves funds. A room retains one live quote per account,
  // while successful receipts use the existing durable wallet ledger.
  const active = new Map();
  const garage = resprayGarage(room.map);
  const failure = error => ({ ok: false, error });
  const key = (player, quoteId) => `respray:${player.id}:${quoteId}`;

  const washes = foamLocations(room.map);
  const repairing = new Set();
  const washing = new Set();

  function step(dt) {
    for (const car of washing) {
      car.washLeft -= dt;
      if (car.washLeft <= 1e-6 || room.vehicles.get(car.netId) !== car || car.damage?.exploded) {
        delete car.washLeft;
        washing.delete(car);
      }
      car.dirtyTick = room.tickCount;
    }
  }

  function restore(player, car, spray) {
    repairVehicle(car);
    car.repairVersion = (car.repairVersion ?? 0) + 1;
    car.dirtyTick = room.tickCount;
    if (spray && player.law?.stars > 0 && player.law.stars < 4) room.police.clear(player, "ESCAPED");
  }

  async function repair(player, message) {
    const car = room.vehicles.get(player.vehicleId);
    if (!car || car.netId !== message.vehicleId || player.mode !== PLAYER_MODE.IN_VEHICLE ||
        car.driverId !== player.id || car.state !== VEHICLE_STATE.DRIVEN || car.damage?.exploded ||
        player.storyFreeze || player.interior || car.engineLocked || !isRoadMissionCar(car.modelId) ||
        !atFoam(car, washes)) return failure("DRIVER_REQUIRED");
    if (Math.abs(car.speed) > 2.5) return failure("STOP_VEHICLE");
    if (repairing.has(car) || washing.has(car)) return failure("CHECKOUT_PENDING");
    // Hood and door damage can be client-only, even at full server HP.
    if (!message.damaged && car.damage?.hp >= car.damage?.maxHp) return failure("INTACT");
    repairing.add(car);
    try {
      const tx = await room.store.applyEconomyTx({
        playerId: player.id, idempotencyKey: "foam:" + crypto.randomUUID(),
        deltaMoney: -FOAM_PRICE, reason: "sudden_foam", meta: { vehicleId: car.netId },
      });
      if (!tx.ok) return failure(tx.error ?? "PAYMENT_FAILED");
      player.money = tx.money;
      if (room.players.get(player.id)===player && !player.departing && room.vehicles.get(car.netId)===car &&
          (car.driverId==null || car.driverId===player.id) && !car.damage?.exploded) {
        restore(player, car, false);
        car.washLeft = WASH_SECONDS;
        car.speed = 0;
        washing.add(car);
      }
      return { ok: true, money: tx.money, vehicleId: car.netId };
    } finally {
      repairing.delete(car);
    }
  }

  function eligibility(player) {
    if (!garage) return failure("GARAGE_UNAVAILABLE");
    const car = room.vehicles.get(player.vehicleId);
    if (!car || player.mode !== PLAYER_MODE.IN_VEHICLE || car.driverId !== player.id ||
        car.state !== VEHICLE_STATE.DRIVEN || car.damage?.exploded || player.storyFreeze ||
        player.interior || !isRoadMissionCar(car.modelId)) return failure("DRIVER_REQUIRED");
    // The collector paint is part of the edition; repair remains available at Sudden Foam.
    if (isHolidayCar(car.modelId)) return failure("EDITION_PAINT_LOCKED");
    const run = player.missions?.runner.run;
    const story = Boolean(run?.status === "active" && run.mission.id === TRAVIS_CAR_MISSION &&
      run.mission.steps[run.stepIndex]?.modifiers?.travisStage === "spray" &&
      run.travis?.vehicleId === car.netId && car.travisOpeningCar && car.travisOpeningOwner === player.id &&
      !run.travis.scene && !run.travis.selectedPaint);
    if (car.travisOpeningCar && !story) return failure("STORY_VEHICLE_UNAVAILABLE");
    if (!story && car.ownedVehicleId && car.ownerId !== player.id) return failure("OWNER_REQUIRED");
    const storyAnchor = story ? player.missions.runner.anchors.PAY_N_SPRAY : null;
    const points = story ? [storyAnchor] : [garage.apron, garage.approach];
    if (!points.some(p => p && Math.hypot(car.x - p.x, car.z - p.z) <= RESPRAY_RADIUS))
      return failure("DRIVE_TO_APPROACH");
    if (Math.abs(car.speed) > 2.5) return failure("STOP_VEHICLE");
    return { ok: true, car, run: story ? run : null, story };
  }

  function quote(player) {
    const check = eligibility(player);
    if (!check.ok) return check;
    const timestamp = Date.now();
    for (const [id, val] of active) if (val.expires < timestamp && !val.pending) active.delete(id);
    let q = active.get(player.id);
    if (q?.pending) return failure("CHECKOUT_PENDING");
    if (!q || q.car !== check.car || q.run !== check.run || q.receipt) {
      q = { id: crypto.randomUUID(), car: check.car, run: check.run, expires: timestamp + QUOTE_MS };
      active.set(player.id, q);
    }
    return { ok: true, quoteId: q.id, vehicleId: q.car.netId, color: paintOverride(q.car),
      finish: installedPaintFinish(q.car.upgrades), price: check.story ? 0 : RESPRAY_PRICE,
      prices: resprayMenuPrices(check.story, q.car.modelId), story: check.story };
  }

  async function confirm(player, message) {
    const quoteId = message?.quoteId;
    if (typeof quoteId !== "string" || !QUOTE_ID.test(quoteId)) return failure("INVALID_SELECTION");
    const q = active.get(player.id);
    if (!q || q.id !== quoteId) {
      if (Date.now() - (player.resprayReplayAt ?? 0) < 450) return failure("QUOTE_EXPIRED");
      player.resprayReplayAt = Date.now();
      const meta = await room.store.getResprayReceipt?.(player.id, key(player, quoteId));
      // A durable replay only reports the old sale. It must never repaint
      // another vehicle, even if a later room happens to reuse a network ID.
      return meta ? { ok: true, price: RESPRAY_PRICE, finish: "stock", ...meta, story: false, quoteId, money: player.money, replay: true }
        : failure("QUOTE_EXPIRED");
    }
    if (q.receipt) return { ...q.receipt, money: player.money, replay: true };
    if (q.pending) return { ...(await q.pending), replay: true };
    if (Date.now() > q.expires) return failure("QUOTE_EXPIRED");
    const check = eligibility(player);
    if (!check.ok) return check;
    if (check.car !== q.car || check.run !== q.run) return failure("VEHICLE_CHANGED");

    const paint = getResprayPaintById(message?.paintId);
    if (!canBuyResprayPaint(paint, check.story, q.car.modelId)) return failure("INVALID_SELECTION");
    const vehicleId = q.car.netId;
    const price = check.story ? 0 : paint.price;
    const { color, finish } = paint;
    const receipt = { ok: true, quoteId, paintId: paint.id, color, finish, vehicleId, price, story: check.story };
    if (check.story) {
      const sms = { id: "travis-respray:" + quoteId, npcId: "travis-philips", sender: "Travis", text: TRAVIS_SMS };
      restore(player, q.car, true);
      check.run.travis.selectedPaint = color;
      check.run.travis.respraySms = sms;
      q.receipt = { ...receipt, sms, money: player.money };
      room.missions?.publish(player);
      return q.receipt;
    }
    const car = q.car;
    q.pending = (async () => {
      const tx = car.ownedVehicleId && room.store.applyOwnedResprayTx
        ? await room.store.applyOwnedResprayTx({
            playerId: player.id,
            vehicleId: car.ownedVehicleId,
            price,
            color, finish, paintId: paint.id,
            idempotencyKey: key(player, quoteId),
            netId: vehicleId,
          })
        : await room.store.applyEconomyTx({
            playerId: player.id, idempotencyKey: key(player, quoteId), deltaMoney: -price,
            reason: "pay_n_spray", meta: { color, finish, price, paintId: paint.id, vehicleId },
          });
      if (!tx.ok) return failure(tx.error ?? "PAYMENT_FAILED");
      player.money = tx.money;
      if (!tx.idempotentReplay && !tx.statsCommitted) room.bumpStat?.(player, "resprays");
      if (!tx.idempotentReplay && room.players.get(player.id)===player && !player.departing &&
          room.vehicles.get(vehicleId)===car && (car.driverId==null || car.driverId===player.id)) {
        car.colorHex = color;
        car.upgrades = withResprayFinish(car.upgrades, finish);
        if (!car.damage?.exploded) restore(player, car, true);
        for (const p of room.players.values()) {
          p.knownVehicleNetIds.delete(vehicleId);
          p.parkedTicks.delete(vehicleId);
        }
      }
      q.receipt = { ...receipt, money: tx.money };
      return q.receipt;
    })().finally(() => { q.pending = null; });
    return q.pending;
  }

  async function handle(playerId, phase, message) {
    const player = room.players.get(playerId);
    if (!player) return;
    let result;
    try { result = phase === "repair" ? await repair(player, message) : phase === "quote" ? quote(player) : await confirm(player, message); }
    catch (error) { console.warn("[respray] checkout failed:", error.message); result = failure("PAYMENT_FAILED"); }
    const confirmedQuote = phase === "confirm" && typeof message?.quoteId === "string" && QUOTE_ID.test(message.quoteId)
      ? { quoteId: message.quoteId } : {};
    return { phase, ...confirmedQuote, ...result };
  }
  // The captured pending transaction may finish and keep its durable receipt;
  // the disconnected actor must no longer retain a live quote in this room.
  return { handle, step, onPlayerLeave:id=>active.delete(id) };
}
