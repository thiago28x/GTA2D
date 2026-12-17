import { describe, expect, test } from "bun:test";
import { createGameServer } from "../index.js";

const ADMIN = "features-boss@test.dev";
const req = (srv, method, path, { body, token } = {}) =>
  fetch(`${srv.url}${path}`, {
    method,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const signup = async (srv, email, username) =>
  (await req(srv, "POST", "/auth/signup", { body: { email, password: "password123", username } })).json();

describe("feature requests (Waifu Dungeon-style)", () => {
  test("create, list/filter/sort, upvote toggle, comments, admin status + delete", async () => {
    const srv = await createGameServer({ port: 0, adminEmails: [ADMIN] });
    try {
      const admin = await signup(srv, ADMIN, "Boss");
      const player = await signup(srv, "driver@test.dev", "Driver");
      const other = await signup(srv, "other@test.dev", "Other");

      // Public list starts empty; creating needs login + valid fields.
      expect(await (await req(srv, "GET", "/features")).json()).toEqual([]);
      expect((await req(srv, "POST", "/features", {
        body: { title: "Boats", textContent: "More boats", category: "feature" },
      })).status).toBe(401);
      expect((await req(srv, "POST", "/features", {
        token: player.token, body: { title: "Boats", textContent: "More boats", category: "nope" },
      })).status).toBe(400);

      const created = await req(srv, "POST", "/features", {
        token: player.token,
        body: { title: "Drive boats", textContent: "Let us steal boats at the marina.", category: "feature" },
      });
      expect(created.status).toBe(201);
      const feature = await created.json();
      expect(feature).toMatchObject({
        category: "feature", status: "Request", title: "Drive boats",
        amountOfUpvotes: 0, upvotedByMe: false, comments: [],
      });
      expect(feature.createdBy.username).toBe("Driver");

      const bug = await (await req(srv, "POST", "/features", {
        token: other.token,
        body: { title: "Car flips", textContent: "Car flips on the bridge.", category: "bug" },
      })).json();

      // Filters + newest sort (bug was created last).
      const all = await (await req(srv, "GET", "/features")).json();
      expect(all.map((f) => f.id)).toEqual([bug.id, feature.id]);
      const bugsOnly = await (await req(srv, "GET", "/features?category=bug")).json();
      expect(bugsOnly.map((f) => f.id)).toEqual([bug.id]);
      expect(await (await req(srv, "GET", "/features?status=Finished")).json()).toEqual([]);

      // Upvote toggles, and upvotedByMe is per-viewer.
      let res = await (await req(srv, "POST", `/features/${feature.id}/upvote`, { token: other.token })).json();
      expect(res).toMatchObject({ amountOfUpvotes: 1, upvotedByMe: true });
      const asPlayer = await (await req(srv, "GET", "/features?sort=popular", { token: player.token })).json();
      expect(asPlayer[0].id).toBe(feature.id);
      expect(asPlayer[0].upvotedByMe).toBe(false);
      res = await (await req(srv, "POST", `/features/${feature.id}/upvote`, { token: other.token })).json();
      expect(res).toMatchObject({ amountOfUpvotes: 0, upvotedByMe: false });
      expect((await req(srv, "POST", "/features/not-a-uuid/upvote", { token: other.token })).status).toBe(404);

      // Comments + comment upvote toggle.
      res = await (await req(srv, "POST", `/features/${feature.id}/comments`, {
        token: other.token, body: { text: "Yes please, marina heists!" },
      })).json();
      expect(res.comments).toHaveLength(1);
      expect(res.comments[0]).toMatchObject({ text: "Yes please, marina heists!", upvotes: 0 });
      expect(res.comments[0].createdBy.username).toBe("Other");
      const commentId = res.comments[0].id;
      res = await (await req(srv, "POST", `/features/${feature.id}/comments/${commentId}/upvote`,
        { token: player.token })).json();
      expect(res.comments[0]).toMatchObject({ upvotes: 1, upvotedByMe: true });

      // Status + delete are admin-only.
      expect((await req(srv, "PATCH", `/features/${feature.id}/status`, {
        token: player.token, body: { status: "Finished" },
      })).status).toBe(403);
      expect((await req(srv, "DELETE", `/features/${bug.id}`, { token: player.token })).status).toBe(403);
      res = await (await req(srv, "PATCH", `/features/${feature.id}/status`, {
        token: admin.token, body: { status: "Working on it" },
      })).json();
      expect(res.status).toBe("Working on it");
      expect((await req(srv, "PATCH", `/features/${feature.id}/status`, {
        token: admin.token, body: { status: "Maybe" },
      })).status).toBe(400);

      expect((await req(srv, "DELETE", `/features/${bug.id}`, { token: admin.token })).status).toBe(200);
      const left = await (await req(srv, "GET", "/features")).json();
      expect(left.map((f) => f.id)).toEqual([feature.id]);
    } finally {
      await srv.stop();
    }
  });
});
