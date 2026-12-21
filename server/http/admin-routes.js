import { validUsername } from "../auth/auth-service.js";
import { totalXpForLevel } from "../../shared/crime-levels.js";
import { isValidMesh } from "../../data/player-meshes.js";
import { isReservedUsername } from "../../shared/reserved-usernames.js";
import { err, json, readJson, bearer } from "./util.js";

function validatePatch(b) {
  const out = {};
  if (b.username !== undefined) {
    if (!validUsername(b.username)) return { error: "Invalid username." };
    if (isReservedUsername(b.username)) return { error: "Username is reserved for a story character." };
    out.username = b.username;
  }
  if (b.level !== undefined) {
    if (!Number.isInteger(b.level) || b.level < 1 || b.level > 999) return { error: "Level must be 1-999." };
    out.level = b.level;
    // Level derives from banked crime points, so an admin grant must set
    // the points too — otherwise the next join overwrites level from points.
    out.crimePoints = totalXpForLevel(b.level);
  }
  if (b.money !== undefined) {
    if (!Number.isInteger(b.money) || b.money < 0 || b.money > 1_000_000_000) return { error: "Invalid money." };
    out.money = b.money;
  }
  if (b.avatar !== undefined) {
    if (typeof b.avatar !== "string" || b.avatar.length > 300 || !/^(\/|https?:\/\/)/.test(b.avatar)) {
      return { error: "Avatar must be a path or http(s) URL." };
    }
    out.avatar = b.avatar;
  }
  if (b.playerMesh !== undefined) {
    if (!isValidMesh(b.playerMesh)) return { error: "Unknown playerMesh." };
    out.playerMesh = b.playerMesh;
  }
  if (b.role !== undefined) {
    if (b.role !== "player" && b.role !== "admin") return { error: "Invalid role." };
    out.role = b.role;
  }
  return { value: out };
}

const REMOTE_READS = new Set(["/admin/users", "/admin/analytics", "/admin/regions", "/admin/settings"]);
const REMOTE_ISLAND_TOGGLE = /^\/admin\/regions\/[a-z0-9-]+$/;
const REMOTE_MODERATION = /^\/admin\/users\/[^/]+\/(ban|unban|kick|logout)$/;

/** Remote operations require a verified, independent Google admin session. */
export function createAdminRoutes({
  auth,
  store,
  online,
  kickPlayer,
  getSettings,
  updateSettings,
  getRegions,
  setRegionEnabled,
  missionPlaytest,
}) {
  return async function handle(req, url, cors, isLocalRequest = false, remoteAdmin = null) {
    if (!url.pathname.startsWith("/admin/")) return null;
    cors = { ...cors, "Cache-Control": "private, no-store" };
    if (!isLocalRequest) {
      if (!remoteAdmin) return err(403, "google_admin_session_required", "Verify your Google admin session.", cors);
      const read = req.method === "GET" && REMOTE_READS.has(url.pathname);
      const moderate = req.method === "POST" && REMOTE_MODERATION.test(url.pathname);
      const toggleIsland = req.method === "PATCH" && REMOTE_ISLAND_TOGGLE.test(url.pathname);
      if (!read && !moderate && !toggleIsland) {
        return err(403, "forbidden", "This action is only available locally.", cors);
      }
    }
    const user = isLocalRequest ? await auth.authenticate(bearer(req)) : null;
    const admin = remoteAdmin && !isLocalRequest ? remoteAdmin : user
      ? { ...user, role: "admin" }
      : { id: "localhost", username: "localhost", role: "admin" };

    const parts = url.pathname.split("/").filter(Boolean); // admin, users/settings, :id, action?
    if (parts[1] === "analytics") {
      if (req.method !== "GET") return err(405, "method_not_allowed", "Method not allowed.", cors);
      const days = [7, 30, 90].includes(Number(url.searchParams.get("days")))
        ? Number(url.searchParams.get("days")) : 30;
      return json(await store.getAnalyticsSummary({ days }), 200, cors);
    }
    if (parts[1] === "settings") {
      if (req.method === "GET") {
        const { http, ws, ...status } = getSettings();
        return json(isLocalRequest ? { ...status, http, ws } : status, 200, cors);
      }
      if (req.method !== "PATCH") return err(405, "method_not_allowed", "Method not allowed.", cors);
      const body = await readJson(req);
      if (body.bad) return err(400, "bad_request", "Invalid JSON body.", cors);
      const values = body.value || {};
      if (!Number.isInteger(values.maxPlayers) || values.maxPlayers < 1 || values.maxPlayers > 10000) {
        return err(400, "invalid_field", "Cap must be an integer from 1 to 10000.", cors);
      }
      if (!Number.isInteger(values.maxRooms) || values.maxRooms < 1 || values.maxRooms > 1000) {
        return err(400, "invalid_field", "MaxRooms must be an integer from 1 to 1000.", cors);
      }
      updateSettings({ maxPlayers: values.maxPlayers, maxRooms: values.maxRooms });
      return json(getSettings(), 200, cors);
    }
    if (parts[1] === "regions") {
      if (parts.length === 2 && req.method === "GET") {
        return json({ regions: getRegions ? getRegions() : [] }, 200, cors);
      }
      if (parts.length === 3 && req.method === "PATCH") {
        const regionId = parts[2];
        const body = await readJson(req);
        if (body.bad) return err(400, "bad_request", "Invalid JSON body.", cors);
        if (typeof body.value?.enabled !== "boolean") {
          return err(400, "invalid_field", "Field 'enabled' must be a boolean.", cors);
        }
        const updated = setRegionEnabled ? setRegionEnabled(regionId, body.value.enabled) : null;
        if (!updated) return err(404, "not_found", "Region not found.", cors);
        return json({ region: updated, regions: getRegions ? getRegions() : [] }, 200, cors);
      }
      return err(405, "method_not_allowed", "Method not allowed.", cors);
    }
    if (parts[1] !== "users") return err(404, "not_found", "Not found.", cors);

    if (parts.length === 2 && req.method === "GET") {
      const limit = Math.max(1, Math.min(200, Number(url.searchParams.get("limit")) || 50));
      const offset = Math.max(0, Number(url.searchParams.get("offset")) || 0);
      const q = String(url.searchParams.get("q") || "").slice(0, 60);
      const { users, total } = await store.listUsers({ q, limit, offset });
      return json({ users: users.map((u) => ({ ...u, online: online.has(u.id) })), total,
        ...(isLocalRequest && missionPlaytest ? { missionPlaytest: true } : {}),
      }, 200, cors);
    }

    if (parts.length === 3 && parts[2] === "test-user" && req.method === "POST") {
      const res = await auth.createTestUser(admin);
      if (!res.ok) return err(res.status, res.error, res.message, cors);
      return json({ user: { ...res.user, online: false } }, 200, cors);
    }

    const id = parts[2];
    if (!id) return err(404, "not_found", "Not found.", cors);
    const target = await store.getUserById(id);
    if (!target) return err(404, "not_found", "User not found.", cors);
    if (!isLocalRequest && target.role !== "player") {
      return err(403, "forbidden", "Remote moderation only applies to player accounts.", cors);
    }
    const action = parts[3];

    if (!action && req.method === "GET") {
      return json({ user: { ...target, online: online.has(id) } }, 200, cors);
    }

    if (!action && req.method === "PATCH") {
      const body = await readJson(req);
      if (body.bad) return err(400, "bad_request", "Invalid JSON body.", cors);
      const v = validatePatch(body.value);
      if (v.error) return err(400, "invalid_field", v.error, cors);
      if (id === admin.id && v.value.role && v.value.role !== "admin") {
        return err(400, "invalid_field", "You can't demote yourself.", cors);
      }
      const res = await store.updateUser(id, v.value);
      if (!res.ok) {
        return res.error === "USERNAME_TAKEN"
          ? err(409, "username_taken", "Username already taken.", cors)
          : err(404, "not_found", "User not found.", cors);
      }
      return json({ user: { ...res.user, online: online.has(id) } }, 200, cors);
    }

    if (action === "playtest-mission" && parts.length === 4) {
      if (!missionPlaytest) return err(404, "not_found", "Not found.", cors);
      if (req.method === "GET") return json(missionPlaytest.choices(id), 200, cors);
      if (req.method !== "POST") return err(405, "method_not_allowed", "Method not allowed.", cors);
      const body = await readJson(req);
      if (body.bad || typeof body.value?.missionId !== "string" || typeof body.value?.regionId !== "string") {
        return err(400, "invalid_field", "Select a valid mission.", cors);
      }
      const result = missionPlaytest.jump(id, body.value.regionId, body.value.missionId);
      if (!result.ok) return err(409, "mission_not_available", result.message, cors);
      return json(result, 200, cors);
    }

    if (req.method !== "POST") return err(405, "method_not_allowed", "Method not allowed.", cors);

    if (action === "login-as") {
      const res = await auth.loginAs(admin, target);
      if (!res.ok) {
        const out = { error: res.error, message: res.message };
        if (res.reason) out.reason = res.reason;
        return json(out, res.status, cors);
      }
      // Like a fresh login: the account's live connection is taken over.
      if (id !== admin.id) kickPlayer(id, 4002, "taken_over");
      return json({ token: res.token, user: res.user }, 200, cors);
    }
    if (action === "ban") {
      if (id === admin.id) return err(400, "invalid", "You can't ban yourself.", cors);
      const body = await readJson(req);
      const reason = String(body.value?.reason || "").slice(0, 200) || "No reason given";
      await store.setBan(id, true, reason);
      kickPlayer(id, 4001, "banned");
      return json({ ok: true }, 200, cors);
    }
    if (action === "unban") {
      await store.setBan(id, false);
      return json({ ok: true }, 200, cors);
    }
    if (action === "kick") {
      return json({ ok: true, kicked: kickPlayer(id, 4002, "kicked") }, 200, cors);
    }
    if (action === "logout") {
      await store.revokeSessions(id);
      kickPlayer(id, 4001, "session_revoked");
      return json({ ok: true }, 200, cors);
    }
    return err(404, "not_found", "Not found.", cors);
  };
}
