import { garageMessage } from "../../shared/garage-messages.js";
import { CARS } from "../../auto-shop/catalog.js";
import {
  AFTERHOURS_LIVE_UPGRADES,
  DEALERSHIP_CATALOG,
} from "../../shared/vehicle-ownership.js";
import { RESPRAY_PRICE } from "../../shared/respray-checkout.js";
import { bearer, err, json, readJson, privateHeaders } from "./util.js";

function decodePathSegment(value) {
  try { return decodeURIComponent(value); }
  catch { return null; } // malformed URI input is a missing ID, not a 500
}

function errorStatus(code) {
  switch (code) {
    case "INSUFFICIENT_FUNDS":
      return 402;
    case "PROPERTY_DEED_REQUIRED":
    case "GARAGE_NOT_OWNED":
      return 403;
    case "VEHICLE_NOT_FOUND":
    case "GARAGE_NOT_FOUND":
    case "DEALERSHIP_NOT_FOUND":
      return 404;
    case "VEHICLE_SYNCING":
    case "VEHICLE_ALREADY_SPAWNED":
    case "PRICE_CHANGED":
    case "IDEMPOTENCY_CONFLICT":
    case "SPAWN_BLOCKED":
    case "NO_ACTIVE_ROOM":
    case "VEHICLE_IN_USE":
    case "GARAGE_CLAIM_REQUIRED":
    case "GARAGE_FULL":
    case "GARAGE_ALREADY_OWNED":
    case "UPGRADE_ALREADY_INSTALLED":
    case "SESSION_CLOSED":
      return 409;
    default:
      return 400;
  }
}

export function createGarageRoutes({ auth, vehicleService, store }) {
  async function requireAuth(req, cors) {
    const token = bearer(req);
    if (!token) return { res: err(401, "UNAUTHORIZED", "Missing bearer token", cors) };
    const user = await auth.authenticate(token);
    if (!user) return { res: err(401, "UNAUTHORIZED", "Invalid or expired session", cors) };
    return { user };
  }

  return async function handleGarageRoutes(req, url, cors) {
    const path = url.pathname;
    const method = req.method;
    cors=privateHeaders(cors);

    // Presence only: joining the world should not reconcile cars or load the full shop catalog.
    if (method === "GET" && path === "/api/garages/home-access") {
      const a = await requireAuth(req, cors);
      if (a.res) return a.res;
      const deeds = await store.listGaragePropertyDeeds(a.user.id);
      return json({ propertyIds: deeds.map(d => d.id) }, 200, { ...cors, "Cache-Control": "private, no-store" });
    }

    // GET /api/vehicles — list owned vehicles, authored garages/dealerships, and catalogs
    if (method === "GET" && path === "/api/vehicles") {
      const a = await requireAuth(req, cors);
      if (a.res) return a.res;
      const regionId = url.searchParams.get("regionId") || "vice-key-1";
      const state = await vehicleService.getPlayerGarageState(a.user.id, regionId);
      return json({
        ...state,
        catalog: DEALERSHIP_CATALOG.map(item => ({
          ...item, customizable: CARS.some(car => car.id === item.modelId),
        })),
        upgrades: AFTERHOURS_LIVE_UPGRADES,
        resprayPrice: RESPRAY_PRICE,
      }, 200, cors);
    }

    // POST /api/dealership/buy
    if (method === "POST" && path === "/api/dealership/buy") {
      const a = await requireAuth(req, cors);
      if (a.res) return a.res;
      const body = await readJson(req);
      if (body.bad) return err(400, "BAD_REQUEST", "Invalid JSON body", cors);
      const { dealershipId, modelId, garageId, idempotencyKey } = body.value;
      const result = await vehicleService.buyFromDealership({
        playerId: a.user.id,
        dealershipId,
        paint: body.value.paint,
        expectedCash:body.value.expectedCash,
        driveAway: body.value.driveAway === true || undefined,
        modelId,
        garageId,
        clientKey: idempotencyKey,
      });
      if (!result.ok) return err(errorStatus(result.error), result.error, garageMessage(result.error), cors);
      if (!result.idempotentReplay) void store.bumpStats?.(a.user.id, { carsBought: 1 });
      return json(result, 200, cors);
    }

    // POST /api/vehicles/:id/upgrade
    const upgradeMatch = /^\/api\/vehicles\/([^/]+)\/upgrade$/.exec(path);
    if (method === "POST" && upgradeMatch) {
      const a = await requireAuth(req, cors);
      if (a.res) return a.res;
      const body = await readJson(req);
      if (body.bad) return err(400, "BAD_REQUEST", "Invalid JSON body", cors);
      const result = await vehicleService.installUpgrade({
        playerId: a.user.id,
        vehicleId: decodePathSegment(upgradeMatch[1]),
        garageId: body.value.garageId,
        upgradeId: body.value.upgradeId,
        build: body.value.build, expectedCash: body.value.expectedCash,
        clientKey: body.value.idempotencyKey,
      });
      if (!result.ok) return err(errorStatus(result.error), result.error, garageMessage(result.error), cors);
      return json(result, 200, cors);
    }

    // POST /api/garages/:id/buy
    const buyGarageMatch = /^\/api\/garages\/([^/]+)\/buy$/.exec(path);
    if (method === "POST" && buyGarageMatch) {
      const a = await requireAuth(req, cors);
      if (a.res) return a.res;
      const body = await readJson(req);
      if (body.bad) return err(400, "BAD_REQUEST", "Invalid JSON body", cors);
      const result = await vehicleService.buyGarage({
        playerId: a.user.id,
        garageId: decodePathSegment(buyGarageMatch[1]),
        clientKey: body.value.idempotencyKey,
      });
      if (!result.ok) return err(errorStatus(result.error), result.error, garageMessage(result.error), cors);
      return json(result, 200, cors);
    }

    // POST /api/garages/:id/store
    const storeMatch = /^\/api\/garages\/([^/]+)\/store$/.exec(path);
    if (method === "POST" && storeMatch) {
      const a = await requireAuth(req, cors);
      if (a.res) return a.res;
      const body = await readJson(req);
      if (body.bad) return err(400, "BAD_REQUEST", "Invalid JSON body", cors);
      const result = await vehicleService.storeVehicle({
        playerId: a.user.id,
        vehicleId: body.value.vehicleId,
        garageId: decodePathSegment(storeMatch[1]),
      });
      if (!result.ok) return err(errorStatus(result.error), result.error, garageMessage(result.error), cors);
      return json(result, 200, cors);
    }

    // POST /api/garages/:id/retrieve
    const retrieveMatch = /^\/api\/garages\/([^/]+)\/retrieve$/.exec(path);
    if (method === "POST" && retrieveMatch) {
      const a = await requireAuth(req, cors);
      if (a.res) return a.res;
      const body = await readJson(req);
      if (body.bad) return err(400, "BAD_REQUEST", "Invalid JSON body", cors);
      const result = await vehicleService.retrieveVehicle({
        playerId: a.user.id,
        vehicleId: body.value.vehicleId,
        garageId: decodePathSegment(retrieveMatch[1]),
        recall: body.value.recall === true,
      });
      if (!result.ok) return err(errorStatus(result.error), result.error, garageMessage(result.error), cors);
      return json(result, 200, cors);
    }

    return null;
  };
}
