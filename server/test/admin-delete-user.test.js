import { expect, test } from "bun:test";
import { createGameServer } from "../index.js";

test("admin deletion is limited to direct local development and revokes the account", async () => {
  const local = await createGameServer({ host: "127.0.0.1", port: 0, databaseUrl: "", devMode: true, trustProxy: false,
    localDev: { checkout: { root: process.cwd(), branch: "test" } }, trafficCount: 0 });
  const nonDev = await createGameServer({ host: "127.0.0.1", port: 0, databaseUrl: "", devMode: false, trafficCount: 0 });
  try {
    for (const [game, enabled] of [[local, true], [nonDev, false]]) {
      const signup = await fetch(game.url + "/auth/signup", { method: "POST", body: JSON.stringify({ email: "delete@example.test", password: "password123", username: "DeleteTest" }) });
      const { user, token } = await signup.json();
      const path = game.url + "/admin/users/" + user.id;
      expect((await fetch(path, { method: "DELETE", headers: { "X-Forwarded-For": "203.0.113.5" } })).status).toBe(403);
      expect((await fetch(path, { method: "DELETE", headers: { Origin: "https://attacker.example" } })).status).toBe(403);
      expect((await fetch(path, { method: "DELETE" })).status).toBe(enabled ? 200 : 403);
      expect((await fetch(game.url + "/me", { headers: { Authorization: "Bearer " + token } })).status).toBe(enabled ? 401 : 200);
      if (enabled) expect((await fetch(path, { method: "DELETE" })).status).toBe(404);
    }
  } finally {
    local.stop();
    nonDev.stop();
  }
});
