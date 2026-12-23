import { gameText as t, GAME_LANGUAGE } from "./game-ui-locale.js";
import { gamePage } from "./mobile-orientation.js";
import { createAccountRequestScope, createLatestAccountRead, AccountActionLocks, friendJoinDestination } from "./account-request-state.js";

/** Friends list, pending requests and friend-room entry, backed by the
 * authoritative friend/lobby APIs. No navigation on an unverified response. */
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
  const sessions=createAccountRequestScope(getToken),reads=createLatestAccountRead(),actions=new AccountActionLocks();
  let known=new Set(),signature="",navigating=false;

  function setStatus(text, isError = false) {
    statusEl.textContent = t(text) || "";
    statusEl.classList.toggle("is-error", isError);
  }
  function syncAccount() {
    const {scope,changed}=sessions.sync();
    if (changed) {
      reads.clear();actions.clear();known=new Set();signature="";navigating=false;
      incomingWrap.hidden=outgoingWrap.hidden=true;
      incomingList.replaceChildren();friendsList.replaceChildren();outgoingList.replaceChildren();
      if (input) input.value="";
      setStatus("");updateActionStates();
    }
    return scope;
  }
  function isCurrent(scope){return syncAccount()===scope;}
  async function api(path, options = {}, scope=syncAccount()) {
    if (!isCurrent(scope)||!scope.token) throw Error("Not logged in.");
    const res = await fetch(`${apiUrl}${path}`, {
      ...options, cache:"no-store",
      signal:options.signal?AbortSignal.any([options.signal,AbortSignal.timeout(15000)]):AbortSignal.timeout(15000),
      headers: {
        Authorization: `Bearer ${scope.token}`,
        ...(options.body ? { "Content-Type": "application/json" } : {}),
      },
    });
    const data = await res.json().catch(() => null);
    if (!isCurrent(scope)) throw Error("Not logged in.");
    if (!res.ok || !data || typeof data!=="object") throw Error(data?.message || "Something went wrong.");
    return data;
  }

  function updateActionStates() {
    const joining=navigating||actions.hasKind("join");
    for (const b of panel.querySelectorAll("[data-friend-action]")) {
      b.disabled=actions.has(b.dataset.friendTarget)||(b.dataset.friendKind==="join"&&joining);
    }
    const submit=form?.querySelector('button[type="submit"]');
    if(submit)submit.disabled=actions.has("form");
  }

  function action(scope,key,kind,work) {
    if(!isCurrent(scope)||!scope.token)return Promise.reject(Error("Not logged in."));
    if(kind==="join"&&(navigating||actions.hasKind("join"))&&!actions.has(key))return Promise.reject(Error("Try again"));
    const result=actions.begin(scope,key,kind),entry=result.action;
    if(result.blocked)return result.reused?entry.promise:Promise.reject(Error("Try again"));
    entry.promise=Promise.resolve().then(()=>work(scope)).finally(()=>{
      if(isCurrent(scope)&&actions.finish(entry))updateActionStates();
    });
    updateActionStates();
    return entry.promise;
  }

  function button(label, className, person, kind, onClick) {
    const btn = document.createElement("button"), owner=sessions.current;
    btn.type = "button";
    btn.className = className;
    btn.textContent = t(label);
    btn.dataset.friendTarget=person.userId;
    btn.dataset.friendKind=kind;
    btn.dataset.friendAction=kind+":"+person.userId;
    btn.addEventListener("click", async () => {
      if(!isCurrent(owner))return;
      try { await action(owner,person.userId,kind,onClick); }
      catch(e) { if(isCurrent(owner))setStatus(e.message,true); }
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

  async function joinFriend(person,scope) {
    setStatus(`Joining ${person.username}…`);
    const res = await api("/friends/join", {
      method: "POST",
      body: JSON.stringify({ userId: person.userId }),
    },scope);
    if (!isCurrent(scope)) return;
    const url=friendJoinDestination(res,GAME_LANGUAGE);
    if(!url)throw Error(res.reason||"Something went wrong.");
    // Queued admission is recovered by the existing authenticated lobby
    // status/socket replay. Do not leave an invisible queue in gameplay.
    navigating=true;updateActionStates();
    try { gamePage().location.href=url; }
    catch(error){navigating=false;updateActionStates();throw error;}
  }

  async function mutate(scope,path,payload) {
    const result=await api(path,{method:"POST",body:JSON.stringify(payload)},scope);
    if(result.ok!==true)throw Error(result.message||"Something went wrong.");
    return result;
  }

  function render(data) {
    if (![data.friends,data.incoming,data.outgoing].every(Array.isArray)) throw Error("Something went wrong.");
    known = new Set([...data.friends, ...data.incoming, ...data.outgoing].map((p) => p.userId));
    const nextSignature=JSON.stringify([GAME_LANGUAGE,data]);
    if(signature===nextSignature){updateActionStates();return;}
    signature=nextSignature;
    const focused=document.activeElement?.dataset.friendAction;
    incomingWrap.hidden = !data.incoming.length;
    incomingList.replaceChildren(...data.incoming.map((person) =>
      card(person, "wants to be friends", [
        button("Accept", "friend-btn is-primary",person,"accept",async scope => {
          await mutate(scope,"/friends/respond",{userId:person.userId,accept:true});
          if(isCurrent(scope)) {setStatus(`${person.username} is now your friend.`);await refresh(true);}
        }),
        button("Decline", "friend-btn",person,"decline",async scope => {
          await mutate(scope,"/friends/respond",{userId:person.userId,accept:false});
          if(isCurrent(scope))await refresh(true);
        }),
      ])
    ));

    friendsList.replaceChildren(...(data.friends.length
      ? data.friends.map((person) => {
          const status = person.joinable
            ? `In game · ${person.regionName || "online"}`
            : person.online ? "Online · in lobby" : "Offline";
          const buttons = [];
          if(person.joinable)buttons.push(button("Join","friend-btn is-primary",person,"join",scope=>joinFriend(person,scope)));
          buttons.push(button("Remove","friend-btn is-quiet",person,"remove",async scope=>{
            await mutate(scope,"/friends/remove",{userId:person.userId});
            if(isCurrent(scope))await refresh(true);
          }));
          const el = card(person, status, buttons);
          el.classList.toggle("is-online", person.online);
          return el;
        })
      : [empty("No friends yet. Add someone by username, or tap + Friend in People.")]));

    outgoingWrap.hidden = !data.outgoing.length;
    outgoingList.replaceChildren(...data.outgoing.map((person) =>
      card(person,"request sent",[
        button("Cancel","friend-btn is-quiet",person,"cancel",async scope=>{
          await mutate(scope,"/friends/remove",{userId:person.userId});
          await refresh(true);
        }),
      ])
    ));
    updateActionStates();
    if(focused)[...panel.querySelectorAll("[data-friend-action]")].find(b=>b.dataset.friendAction===focused&&!b.disabled)?.focus({preventScroll:true});
  }

  function refresh(force=false) {
    const scope=syncAccount();
    if(!scope.token){setStatus("Not logged in.",true);return Promise.resolve(null);}
    const {read,reused}=reads.begin(scope,force);
    if(reused)return read.promise;
    read.promise=(async()=>{
      try {
        const data=await api("/friends",{signal:read.controller.signal},scope);
        if(isCurrent(scope)&&reads.current(read))render(data);
      } catch(e) {
        if(isCurrent(scope)&&reads.current(read))setStatus(e.message,true);
      } finally { reads.finish(read); }
    })();
    return read.promise;
  }

  form?.addEventListener("submit", async event => {
    event.preventDefault();
    const scope=syncAccount(),username=input.value.trim();
    if(!username)return;
    try {
      await action(scope,"form","request",async owner=>{
        const res=await mutate(owner,"/friends/request",{username});
        if(!isCurrent(owner))return;
        if(input.value.trim()===username)input.value="";
        setStatus(res.status==="accepted"?`${res.username} is now your friend.`:`Request sent to ${res.username}.`);
        await refresh(true);
      });
    } catch(e) { if(isCurrent(scope))setStatus(e.message,true); }
  });

  window.addEventListener("storage",()=>syncAccount());
  return {
    refresh,
    knownIds: () => {syncAccount();return known;},
    async addFriend(userId) {
      const scope=syncAccount();
      return action(scope,userId,"request",async owner=>{
        const res=await mutate(owner,"/friends/request",{userId});
        if(!isCurrent(owner))throw Error("Not logged in.");
        known.add(userId);
        void refresh(true);
        return res;
      });
    },
  };
}
