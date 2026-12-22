import { gameText as t, GAME_LANGUAGE } from "./game-ui-locale.js";
import { gamePage } from "./mobile-orientation.js";
/**
 * Friends panel: list with live presence, requests, add by username,
 * and Join (ticket into the friend's room, spawning next to them).
 * Server: server/http/friend-routes.js
 */

export function createFriendsPanel({ apiUrl, getToken }) {
  const panel = document.getElementById("friendsPanel");
  if (!panel) return { refresh() {}, addFriend: async () => false, knownIds: () => new Set() };

  const form = document.getElementById("friendAddForm");
  const input = document.getElementById("friendAddInput");
  const statusEl = document.getElementById("friendsStatus");
  const incomingWrap = document.getElementById("friendIncomingWrap");
  const incomingList = document.getElementById("friendIncomingList");
  const friendsList = document.getElementById("friendsList");
  const outgoingWrap = document.getElementById("friendOutgoingWrap");
  const outgoingList = document.getElementById("friendOutgoingList");

  let known = new Set(); // userIds with any relationship (for People buttons)
  let refreshing = false;

  async function api(path, options = {}) {
    const res = await fetch(`${apiUrl}${path}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${getToken()}`,
        ...(options.body ? { "Content-Type": "application/json" } : {}),
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || "Something went wrong.");
    return data;
  }

  function setStatus(text, isError = false) {
    statusEl.textContent = t(text) || "";
    statusEl.classList.toggle("is-error", isError);
  }

  function button(label, className, onClick) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = className;
    btn.textContent = t(label);
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      try { await onClick(); } catch (e) { setStatus(e.message, true); btn.disabled = false; }
    });
    return btn;
  }

  function card(person, statusText, actions) {
    const el = document.createElement("div");
    el.className = "person-card friend-card";
    const identity = document.createElement("div");
    identity.className = "friend-identity";
    const name = document.createElement("strong");
    name.textContent = person.username;
    const sub = document.createElement("span");
    sub.textContent = `${t(`Level ${person.level}`)} · ${t(statusText)}`;
    identity.append(name, sub);
    const row = document.createElement("div");
    row.className = "friend-actions";
    row.append(...actions);
    el.append(identity, row);
    return el;
  }

  function empty(text) {
    const el = document.createElement("div");
    el.className = "people-empty";
    el.textContent = t(text);
    return el;
  }

  async function joinFriend(person) {
    setStatus(`Joining ${person.username}…`);
    const res = await api("/friends/join", {
      method: "POST",
      body: JSON.stringify({ userId: person.userId }),
    });
    if (res.status === "admitted" && res.ticket) {
      gamePage().location.href =
        `game.html?ticket=${encodeURIComponent(res.ticket)}` +
        `&roomId=${encodeURIComponent(res.roomId)}` +
        `&regionId=${encodeURIComponent(res.regionId)}&lang=${GAME_LANGUAGE}`;
      return;
    }
    setStatus(res.reason || "That island is full right now — you're in the queue.", true);
  }

  function render(data) {
    known = new Set([...data.friends, ...data.incoming, ...data.outgoing].map((p) => p.userId));

    incomingWrap.hidden = !data.incoming.length;
    incomingList.replaceChildren(...data.incoming.map((person) =>
      card(person, "wants to be friends", [
        button("Accept", "friend-btn is-primary", async () => {
          await api("/friends/respond", { method: "POST", body: JSON.stringify({ userId: person.userId, accept: true }) });
          setStatus(`${person.username} is now your friend.`);
          await refresh();
        }),
        button("Decline", "friend-btn", async () => {
          await api("/friends/respond", { method: "POST", body: JSON.stringify({ userId: person.userId, accept: false }) });
          await refresh();
        }),
      ])
    ));

    friendsList.replaceChildren(...(data.friends.length
      ? data.friends.map((person) => {
          const status = person.joinable
            ? `In game · ${person.regionName || "online"}`
            : person.online ? "Online · in lobby" : "Offline";
          const actions = [];
          if (person.joinable) {
            actions.push(button("Join", "friend-btn is-primary", () => joinFriend(person)));
          }
          actions.push(button("Remove", "friend-btn is-quiet", async () => {
            await api("/friends/remove", { method: "POST", body: JSON.stringify({ userId: person.userId }) });
            await refresh();
          }));
          const el = card(person, status, actions);
          el.classList.toggle("is-online", person.online);
          return el;
        })
      : [empty("No friends yet. Add someone by username, or tap + Friend in People.")]));

    outgoingWrap.hidden = !data.outgoing.length;
    outgoingList.replaceChildren(...data.outgoing.map((person) =>
      card(person, "request sent", [
        button("Cancel", "friend-btn is-quiet", async () => {
          await api("/friends/remove", { method: "POST", body: JSON.stringify({ userId: person.userId }) });
          await refresh();
        }),
      ])
    ));
  }

  async function refresh() {
    if (refreshing) return;
    refreshing = true;
    try {
      render(await api("/friends"));
    } catch (e) {
      setStatus(e.message, true);
    } finally {
      refreshing = false;
    }
  }

  form?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const username = input.value.trim();
    if (!username) return;
    try {
      const res = await api("/friends/request", {
        method: "POST",
        body: JSON.stringify({ username }),
      });
      input.value = "";
      setStatus(res.status === "accepted"
        ? `${res.username} is now your friend.`
        : `Request sent to ${res.username}.`);
      await refresh();
    } catch (e) {
      setStatus(e.message, true);
    }
  });

  return {
    refresh,
    knownIds: () => known,
    async addFriend(userId) {
      const res = await api("/friends/request", {
        method: "POST",
        body: JSON.stringify({ userId }),
      });
      known.add(userId);
      refresh();
      return res;
    },
  };
}
