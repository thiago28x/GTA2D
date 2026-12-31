import { USER_PAGE_SIZE, DEFAULT_USER_SORT, USER_EDIT_FIELDS, SETTINGS_EDIT_FIELDS, createAdminReadScope, reconcileAdminDraft, updateAdminDraft, changedUserPatch, changedSettingsPatch, adminInteger, userPage, dailyFunnelSeries, sampleServerRates, shouldPollAdminHealth } from "./shared/admin-ui-state.js";
import { CHANGELOG } from "./shared/changelog.js";

(function () {
  var config = window.__GAME_CONFIG__ || {};
  var localAccess = config.localAdmin === true;
  var API = localAccess ? (config.apiUrl || location.origin) : location.origin;
  var storageReadable = true;
  function gameToken() { try { return localStorage.getItem("vk_token"); } catch { storageReadable = false; return null; } }
  gameToken();
  const reads = createAdminReadScope();
  const userDrafts = new Map(), grantIntents = new Map(), userActions = new Map();
  let userOffset = 0, userPageState = userPage(0,0,0);
  const usersPrev = document.getElementById("users-prev"), usersNext = document.getElementById("users-next"), usersPage = document.getElementById("users-page");
  var rowsEl = document.getElementById("rows"), islandRowsEl = document.getElementById("island-rows");
  var qEl = document.getElementById("q");
  var userSortEl = document.getElementById("user-sort");
  var settingsFields = {
    roomId: document.getElementById("setting-room"), maxPlayers: document.getElementById("setting-cap"),
    maxRooms: document.getElementById("setting-max-rooms"), db: document.getElementById("setting-db"),
    vehicles: document.getElementById("setting-vehicles"), colliders: document.getElementById("setting-colliders"),
    http: document.getElementById("setting-http"), ws: document.getElementById("setting-ws")
  };


  const versionEl=document.getElementById("server-version");
  let lastVersionKey=null,versionPending=false,runningRelease=null;
  function renderChangelog(){
    const list=document.getElementById("changelog-list");
    if(!list)return;
    list.replaceChildren(...CHANGELOG.map(entry=>{
      const article=document.createElement("article");
      article.className="changelog-entry"+(entry.version===runningRelease?" current":"");
      const head=document.createElement("div");head.className="changelog-head";
      const version=document.createElement("span");version.className="changelog-version";version.textContent=entry.version;
      const date=document.createElement("span");date.className="changelog-date";date.textContent=entry.date;
      head.append(version,date);
      if(entry.version===runningRelease){
        const badge=document.createElement("span");badge.className="badge badge-ok";badge.textContent="current";
        head.append(badge);
      }
      const description=document.createElement("p");description.textContent=entry.description;
      article.append(head,description);
      return article;
    }));
  }
  renderChangelog();
  async function refreshVersion(){
    if(!versionEl||document.hidden||versionPending)return;
    versionPending=true;
    try{
      const response=await fetch(API+"/version",{cache:"no-store",signal:AbortSignal.timeout(5000)});
      if(!response.ok)throw new Error("Version unavailable");
      const info=await response.json();
      if(!/^[a-f0-9]{40}$/.test(info.commit||""))throw new Error("Commit unknown");
      const key=info.commit+"|"+(info.startedAt||"");
      const changed=lastVersionKey!==null&&key!==lastVersionKey;
      if(changed){resetLoadMetrics();if(window.__adminOk)say("The server restarted or updated. Refresh this page when your edits are saved.");}
      lastVersionKey=key;
      const prefix=/^v[1-9][0-9]*$/.test(info.release||"")?info.release:"unversioned";
      if(runningRelease!==prefix){runningRelease=prefix;renderChangelog();}
      versionEl.textContent="Server "+prefix+" / "+info.commit.slice(0,7);
      versionEl.title="Running commit: "+info.commit+(typeof info.startedAt==="string"?" | Started: "+info.startedAt:"");
      versionEl.dataset.known="true";
    }catch{
      versionEl.textContent="Server version unavailable";versionEl.title="Could not verify the running server version.";versionEl.dataset.known="false";
    }finally{versionPending=false;}
  }
  var gate = document.getElementById("remote-admin");
  var gateStatus = document.getElementById("remote-admin-status");
  var googleButton = document.getElementById("remote-admin-google");
  var remoteLogout = document.getElementById("remote-admin-logout");
  var localAdmin = document.getElementById("local-admin");
  var onlineBadge = document.getElementById("online");
  var adminLinks = document.getElementById("admin-links");
  var editorLink = document.getElementById("map-editor-link");
  if (!localAccess || config.localDev !== true) {
    editorLink.removeAttribute("href");
    editorLink.setAttribute("aria-disabled", "true");
    editorLink.textContent = "Map editor (local editor only)";
  }
  let settingsRecord=null,settingsDraft=null,settingsSaving=false,settingsQueued=false,settingsSaveTimer=null;
  const settingsStatus=document.getElementById("settings-edit-status");
  function renderSettingsDraft(){
    const state=settingsRecord?reconcileAdminDraft(settingsRecord,settingsDraft,SETTINGS_EDIT_FIELDS):null;
    settingsDraft=state?.draft??null;
    for(const key of SETTINGS_EDIT_FIELDS){settingsFields[key].disabled=!settingsRecord;if(state)settingsFields[key].value=state.values[key];}
    settingsStatus.textContent=state?.draft?(state.conflict.length?"Unsaved settings · server changed: "+state.conflict.join(", "):"Unsaved settings"):"";
  }
  for(const key of SETTINGS_EDIT_FIELDS){
    settingsFields[key].disabled=true;
    settingsFields[key].addEventListener("input",()=>{
      if(!settingsRecord)return;
      settingsDraft=updateAdminDraft(settingsRecord,settingsDraft,key,settingsFields[key].value);
      const conflict=reconcileAdminDraft(settingsRecord,settingsDraft,SETTINGS_EDIT_FIELDS).conflict;
      settingsStatus.textContent=settingsDraft?(conflict.length?"Unsaved settings · server changed: "+conflict.join(", "):"Unsaved settings"):"";
    });
    settingsFields[key].addEventListener("change",()=>{
      clearTimeout(settingsSaveTimer);
      settingsSaveTimer=setTimeout(saveSettings,250);
    });
  }
  function applySettings(values) {
    const http=new URL(API),ws=new URL("/ws",http);
    ws.protocol=http.protocol==="https:"?"wss:":"ws:";
    settingsRecord=values;
    Object.keys(settingsFields).forEach(k=>{
      if(SETTINGS_EDIT_FIELDS.includes(k))return;
      const fallback=k==="http"?http.origin:k==="ws"?ws.href:"";
      settingsFields[k].value=values[k]==null?fallback:values[k];
    });
    renderSettingsDraft();
  }
  var gsi, openingGate = false;
  async function session(method, path, body) {
    return fetch(API + "/admin/session" + (path || ""), {
      method: method, cache: "no-store", credentials: "same-origin", signal:AbortSignal.timeout(15000),
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
  }
  function loadGoogle() {
    if (window.google?.accounts?.id) return Promise.resolve();
    if (gsi) return gsi;
    gsi = new Promise(function (resolve, reject) {
      var script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      const fail=()=>{clearTimeout(timeout);gsi=null;script.remove();reject(new Error("Could not load Google sign-in."));};
      const timeout=setTimeout(fail,15000);
      script.onload=()=>{clearTimeout(timeout);resolve();};
      script.onerror=fail;
      document.head.appendChild(script);
    });
    return gsi;
  }
  async function showRemoteGate(message) {
    if (localAccess || openingGate) return;
    openingGate = true;
    window.__adminOk = false;
    reads.reset();
    userDrafts.clear(); userActions.clear();
    const uncertainGrant = grantIntents.size > 0;
    grantIntents.clear();
    userOffset = 0; userPageState = userPage(0,0,0);
    gate.hidden = false;
    localAdmin.hidden = true;
    adminLinks.hidden = true;
    remoteLogout.hidden = true;
    onlineBadge.hidden = true;
    clearDashboardData();
    googleButton.replaceChildren();
    gateStatus.textContent = (message || "Sign in with an approved Google account.") +
      (uncertainGrant ? " A HEAT grant was not confirmed; check its outcome before granting again." : "");
    try {
      if (!config.googleClientId) throw new Error("Google admin sign-in is not configured.");
      var challenge = await session("POST", "/challenge");
      if (!challenge.ok) throw new Error("Could not start Google sign-in. Reload and try again.");
      var body = await challenge.json();
      await loadGoogle();
      window.google.accounts.id.initialize({
        client_id: config.googleClientId, nonce: body.nonce,
        callback: async function (answer) {
          try {
            gateStatus.textContent = "Verifying your Google admin account.";
            var verified = await session("POST", "/google", { credential: answer.credential });
            if (!verified.ok) throw new Error("This Google account could not be verified for admin access.");
            startDashboard();
          } catch (error) { showRemoteGate(error.message); }
        },
      });
      window.google.accounts.id.renderButton(googleButton, { theme: "outline", size: "large", text: "signin_with" });
    } catch (error) {
      gateStatus.textContent = error.message;
    } finally { openingGate = false; }
  }
  function startDashboard() {
    reads.reset();
    window.__adminOk = true;
    gate.hidden = true;
    localAdmin.hidden = false;
    remoteLogout.hidden = false;
    remoteLogout.disabled = localAccess;
    if (localAccess) remoteLogout.title = "Direct local admin does not use a sign-in session.";
    onlineBadge.hidden = false;
    adminLinks.hidden = false;
    load();
    activatePanel(document.querySelector('[role="tab"][aria-selected="true"]'));
    pollLoad(true);
  }
  if (!localAccess) {
    // The first visit and occasional checks while open roll the secure cookie
    // forward; a failed network request never signs the browser out by itself.
    let sessionPending=false;
    async function refreshAdminSession() {
      if(!window.__adminOk||document.hidden||sessionPending)return;
      const epoch=reads.epoch;sessionPending=true;
      try{
        const response=await session("GET","");
        if(epoch===reads.epoch&&response.status===401)showRemoteGate("Your admin session expired. Sign in again.");
      }catch{}finally{sessionPending=false;}
    }
    setInterval(refreshAdminSession, 4 * 60 * 60 * 1000);
    document.addEventListener("visibilitychange", refreshAdminSession);
    remoteLogout.onclick = async function () {
      if(remoteLogout.disabled)return;
      remoteLogout.disabled=true;
      try {
        var response = await session("DELETE", "");
        if (!response.ok) throw new Error("Could not sign out. Please try again.");
        showRemoteGate("Signed out of admin.");
      } catch (error) { say(error.message); }
      finally{if(window.__adminOk)remoteLogout.disabled=false;}
    };
  }

  function say(t, ok) {
    if (!t) return;
    const host = document.getElementById("toasts");
    if (!host) return;
    const toast = el("div", { className: "toast" + (ok ? "" : " error"), textContent: t, role: ok ? "status" : "alert" });
    toast.onclick = () => toast.remove();
    host.appendChild(toast);
    while (host.children.length > 4) host.firstElementChild.remove();
    setTimeout(() => { toast.classList.add("out"); setTimeout(() => toast.remove(), 200); }, ok ? 4000 : 6500);
  }
  function staleAdminRequest() { return new DOMException("Admin request no longer current.", "AbortError"); }
  async function api(method, path, body, options = {}) {
    const epoch = reads.epoch;
    if (!window.__adminOk) throw staleAdminRequest();
    const headers = {};
    const token = localAccess ? gameToken() : null;
    if (token) headers.Authorization = "Bearer " + token;
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const timeout = AbortSignal.timeout(method === "GET" ? 15000 : 30000);
    const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
    const r = await fetch(API + path, { method, cache:"no-store", credentials:"same-origin", headers, signal,
      body:body !== undefined ? JSON.stringify(body) : undefined });
    let b;
    try{b=await r.json();}
    catch(error){if(r.ok)throw error;b={};}
    if(r.ok&&(!b||typeof b!=="object"||Array.isArray(b)))throw new Error("Invalid server response.");
    b=b??{};
    if (epoch !== reads.epoch) throw staleAdminRequest();
    if (!localAccess && (b.error === "google_admin_session_required" || (r.status === 401 && path.startsWith("/api/shop/")))) {
      showRemoteGate("Your admin session expired. Sign in again.");
      throw staleAdminRequest();
    }
    if (!r.ok && !(options.allowUnavailableHealth && r.status === 503 && b.ok === false)) {
      const e = new Error(localAccess && path.startsWith("/api/shop/") && [401,403].includes(r.status)
        ? "This HEAT operation requires a signed-in admin game account."
        : b.message || b.error || ("HTTP " + r.status));
      e.status = r.status; e.code = b.error;
      throw e;
    }
    return b;
  }
  async function readLane(lane, path, apply, options = {}) {
    if(!window.__adminOk)return;
    const request = reads.begin(lane, options);
    if (!request) return;
    try {
      const data = await api("GET", path, undefined, {signal:request.signal, allowUnavailableHealth:options.allowUnavailableHealth});
      if (reads.current(request)) return await apply(data,request);
    } catch (error) {
      if (reads.current(request) && error.name !== "AbortError") throw error;
    } finally { reads.end(request); }
  }
  function el(tag, props, kids) {
    var e = document.createElement(tag);
    Object.keys(props || {}).forEach(function (k) { e[k] = props[k]; });
    (kids || []).forEach(function (c) { e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }
  function field(val, cls) {
    var empty = val == null || val === "";
    return el("input", { value: empty ? "" : val, placeholder: empty ? "Not set" : "", className: cls || "" });
  }
  function disableGroup(group) {
    for(const button of group.root.querySelectorAll("button")) {
      if(!group.disabled.has(button)) group.disabled.set(button,button.disabled);
      button.disabled=true;
    }
  }
  function lockButtons(group, button) {
    if (group?.busy || button?.disabled) return null;
    if (!group) { if(button)button.disabled=true; return ()=>{if(button)button.disabled=false;}; }
    group.busy=true;group.disabled=new Map();userActions.set(group.id,group);disableGroup(group);
    return ()=>{
      group.busy=false;
      for(const [button,disabled] of group.disabled)button.disabled=disabled;
      group.disabled.clear();
      if(userActions.get(group.id)===group)userActions.delete(group.id);
    };
  }
  function act(label, fn, cls, { group=null, refresh=loadUsers } = {}) {
    const button = el("button", { type:"button", textContent:label, className:cls||"", onclick:async function () {
      const release = lockButtons(group,button); if(!release)return;
      const epoch = reads.epoch;
      say("");
      try { const result = await fn(button); if(result!==false && epoch===reads.epoch && refresh) await refresh(); }
      catch(e) { if(e.name!=="AbortError" && epoch===reads.epoch)say(e.message); }
      finally { release(); }
    } });
    return button;
  }

  async function grantUserHeat(u,button,amountInput) {
    let intent = grantIntents.get(u.id);
    if (!intent) {
      const amount=adminInteger(amountInput?.value,"HEAT",1,100000);
      intent={amount,key:crypto.randomUUID()}; grantIntents.set(u.id,intent);
    }
    try {
      const result=await api("POST","/api/shop/grant",{playerId:u.id,amount:intent.amount,idempotencyKey:intent.key});
      if(!Number.isFinite(Number(result.balance))||result.balance==null)throw new Error("Grant response did not include a balance.");
      grantIntents.delete(u.id); button.textContent="Grant Heat";
      if(amountInput){amountInput.disabled=false;if(amountInput.value.trim()===String(intent.amount))amountInput.value="";}
      say("Granted " + intent.amount + " HEAT to " + u.username + ". Balance: " + result.balance, true);
      return true;
    } catch (error) {
      if (error.status && error.status<500) { grantIntents.delete(u.id); button.textContent="Grant Heat"; if(amountInput)amountInput.disabled=false; }
      else if (error.name!=="AbortError") {
        button.textContent="Retry HEAT grant";
        if(amountInput){amountInput.value=String(intent.amount);amountInput.disabled=true;}
        throw new Error("Grant outcome unconfirmed. Retry this same grant, not a new grant. " + error.message);
      }
      throw error;
    }
  }

  function missionPicker(u, available) {
    var details = el("details", {}, [el("summary", { textContent: "Jump to mission" })]);
    var select = el("select", { ariaLabel: "Mission for " + u.username, disabled: true });
    var status = el("small", { textContent: "" });
    var path = "/admin/users/" + encodeURIComponent(u.id) + "/playtest-mission", choices, request = 0;
    var button = el("button", { type: "button", textContent: "Start fresh", disabled: true });
    details.append(select, button, status);
    if (!available) {
      details.firstElementChild.textContent = "Jump to mission (local playtest only)";
      status.textContent = "Start the local mission test server to use this tool. It does not change live story progress.";
      return details;
    }
    details.ontoggle = function () {
      const id = ++request;
      if (!details.open) return;
      select.disabled = button.disabled = true;
      status.textContent = "Loading...";
      api("GET", path).then(function (data) {
        if (id!==request || !details.isConnected || !details.open) return;
        choices = data;
        select.replaceChildren(el("option", { value: "", textContent: "Select a mission" }));
        data.missions.forEach(function (m) {
          select.appendChild(el("option", { value: m.id, textContent: m.title }));
        });
        status.textContent = data.missions.length ? data.regionName : "No playable missions here.";
        select.disabled = !data.missions.length;
      }).catch(function (e) { if(id===request && e.name!=="AbortError")status.textContent = e.message; });
    };
    select.onchange = function () {
      var mission = choices?.missions.find(function (m) { return m.id === select.value; });
      button.disabled = !mission;
      status.textContent = mission && mission.vehicleModel ? "A matching vehicle is still required." : choices?.regionName || "";
    };
    button.onclick = function () {
      var missionId = select.value;
      var mission = choices?.missions.find(function (m) { return m.id === missionId; });
      if (!mission) return;
      select.disabled = button.disabled = true;
      api("POST", path, { missionId: missionId, regionId: choices.regionId }).then(function (b) {
        say(b.queued ? mission.title + " will start when " + u.username + " joins " + choices.regionName + "."
          : "Started " + mission.title + " for " + u.username + ".", true);
      }).catch(function (e) { if(e.name!=="AbortError"&&window.__adminOk)say(e.message); }).finally(function () { select.disabled = button.disabled = false; });
    };
    return details;
  }

  function renderRow(u, canJumpMissions) {
    const path = "/admin/users/" + encodeURIComponent(u.id);
    const draftState = reconcileAdminDraft(u,userDrafts.get(u.id));
    if(draftState.draft) userDrafts.set(u.id,draftState.draft); else userDrafts.delete(u.id);
    const fields={username:field(draftState.values.username,"name"),level:field(draftState.values.level,"num"), avatar:field(draftState.values.avatar,"mono"),
      playerMesh:field(draftState.values.playerMesh,"mono"), money:field(draftState.values.money,"num"),
      role:el("select",{},[el("option",{value:"player",textContent:"player"}),el("option",{value:"admin",textContent:"admin"})])};
    fields.role.value=draftState.values.role;
    fields.level.inputMode=fields.money.inputMode="numeric";
    var tr = el("tr", {className:u.banned?"banned":""});
    function td(n) { var c=el("td");c.appendChild(typeof n==="string"?document.createTextNode(n):n);tr.appendChild(c);return c; }
    td(String(u.id).slice(0,8)).className="id";
    const nameTd=td(fields.username);
    if(u.online)nameTd.appendChild(el("span",{className:"on",textContent:" ●"}));
    const draftNote=el("small",{className:"user-edit-state"}); nameTd.appendChild(draftNote);
    td(u.email||"").className="email";
    td(fields.level);td(fields.role);td(fields.money);td(fields.avatar);td(fields.playerMesh);
    const statusTd=td(el("span",{className:"badge "+(u.banned?"badge-banned":"badge-ok"),textContent:u.banned?"Banned":"Active"}));
    if(u.banned&&u.banReason)statusTd.appendChild(el("span",{className:"ban-reason",textContent:u.banReason}));
    td(u.lastLoginAt?new Date(u.lastLoginAt).toLocaleString():"-");
    const actions=el("td",{className:"actions"});
    const group=userActions.get(u.id)||{id:u.id,root:actions,busy:false};
    group.root=actions;
    const updateNote=()=>{
      const pending=reconcileAdminDraft(u,userDrafts.get(u.id));
      tr.classList.toggle("dirty-user",!!pending.draft);
      draftNote.textContent=pending.draft?(pending.conflict.length?"Unsaved edits · server changed: "+pending.conflict.join(", "):"Unsaved edits"):"";
    };
    for(const key of USER_EDIT_FIELDS){
      const field=fields[key];field.setAttribute("aria-label",key+" for "+u.username);
      field.addEventListener(key==="role"?"change":"input",()=>{
        const draft=updateAdminDraft(u,userDrafts.get(u.id),key,field.value);
        if(draft)userDrafts.set(u.id,draft);else userDrafts.delete(u.id);updateNote();
      });
    }
    updateNote();
    const loginAs=act("Login as...",async()=>{
      if(!storageReadable){say("Browser storage is unavailable; login-as requires it.");return false;}
      const b=await api("POST",path+"/login-as");
      if(typeof b.token!=="string"||!b.token)throw new Error("Login-as response did not contain a session.");
      try{localStorage.setItem("vk_token",b.token);}catch{throw new Error("The login-as session was issued, but browser storage could not save it. Enable storage before retrying.");}
      location.href=b.user&&!b.user.onboarded?"setup.html":"lobby.html";
      return true;
    },"btn-primary",{group,refresh:null});
    if(!localAccess&&u.role!=="player"){
      loginAs.disabled=true;loginAs.title="The live console can only log in as ordinary player accounts.";loginAs.textContent="Login as... (players only)";
    }
    actions.appendChild(loginAs);
    let saveQueued=false,saveTimer=null;
    async function saveRow(){
      if(group.busy){saveQueued=true;return;}
      const release=lockButtons(group,null); if(!release)return;
      const epoch=reads.epoch;
      try{
        const values=Object.fromEntries(USER_EDIT_FIELDS.map(key=>[key,fields[key].value]));
        const edits=changedUserPatch(u,values);
        let result=false;
        if(Object.keys(edits).length){
          const latest=(await api("GET",path)).user;
          if(!latest||latest.id!==u.id)throw new Error("User changed or disappeared; refresh and retry.");
          const edited=Object.fromEntries(Object.keys(edits).map(key=>[key,values[key]]));
          const patch=changedUserPatch(latest,edited);
          if(!Object.keys(patch).length){say("Changes already present on the server.",true);result=true;}
          else{
            await api("PATCH",path,patch);
            // Only discard fields submitted by this save. Any typing during its
            // response remains a visible draft and will be reconciled on refresh.
            const remaining={...userDrafts.get(u.id)};
            for(const key of Object.keys(patch)) if(remaining[key]?.value===String(values[key]).trim())delete remaining[key];
            if(Object.keys(remaining).length)userDrafts.set(u.id,remaining);else userDrafts.delete(u.id);
            say("Saved "+u.username+".",true);
            result=true;
          }
        }
        if(result!==false&&epoch===reads.epoch)await loadUsers();
      }catch(e){if(e.name!=="AbortError"&&epoch===reads.epoch)say(e.message);}
      finally{release();if(saveQueued){saveQueued=false;saveRow();}}
    }
    function scheduleSave(){clearTimeout(saveTimer);saveTimer=setTimeout(saveRow,250);}
    for(const key of USER_EDIT_FIELDS)fields[key].addEventListener("change",scheduleSave);
    const heatAmount=el("input",{type:"number",inputMode:"numeric",min:"1",max:"100000",step:"1",placeholder:"HEAT amount",className:"heat-amount",ariaLabel:"HEAT amount to grant "+u.username,disabled:grantIntents.has(u.id)});
    const grantButton=act(grantIntents.has(u.id)?"Retry HEAT grant":"Grant Heat",button=>grantUserHeat(u,button,heatAmount),"",{group,refresh:null});
    heatAmount.addEventListener("keydown",e=>{if(e.key==="Enter")grantButton.click();});
    actions.append(heatAmount,grantButton);
    if(u.banned)actions.appendChild(act("Unban",()=>api("POST",path+"/unban").then(()=>say("Unbanned "+u.username+".",true)),"btn-good",{group}));
    else {
      const banReason=el("input",{type:"text",maxLength:"200",placeholder:"Ban reason (optional)",className:"ban-reason-field",ariaLabel:"Ban reason for "+u.username});
      const banButton=act("Ban",()=>api("POST",path+"/ban",{reason:banReason.value}).then(()=>say("Banned "+u.username+".",true)),"btn-danger",{group});
      banReason.addEventListener("keydown",e=>{if(e.key==="Enter")banButton.click();});
      actions.append(banReason,banButton);
    }
    actions.appendChild(act("Kick",()=>api("POST",path+"/kick").then(()=>say("Kicked "+u.username+".",true)),"",{group}));
    actions.appendChild(act("Logout",()=>api("POST",path+"/logout").then(()=>say("Ended login sessions for "+u.username+".",true)),"",{group}));
    if(localAccess && config.localUserDeletion === true) actions.appendChild(act("Delete user",()=>api("DELETE",path).then(()=>{userDrafts.delete(u.id);say("Deleted "+u.username+".",true);}),"btn-danger",{group}));
    actions.appendChild(missionPicker(u,canJumpMissions));if(group.busy)disableGroup(group);tr.appendChild(actions);return tr;
  }

  function renderIslandRow(r) {
    var tr = el("tr");
    function td(n) { var c = el("td"); c.appendChild(typeof n === "string" ? document.createTextNode(n) : n); tr.appendChild(c); return c; }
    td("#" + r.index);
    td(r.name);
    td(r.id);
    td("Lv " + r.minLevel + "+");
    td(String(r.mapScale) + "x");
    td(String(r.activeRooms || 0));
    td(String(r.playerCount || 0));
    td(el("span", { className: "badge " + (r.enabled ? "badge-ok" : "badge-off"), textContent: r.enabled ? "Enabled" : "Disabled" }));
    var actions = el("td");
    actions.appendChild(act(r.enabled ? "Disable" : "Enable", function () {
      return api("PATCH", "/admin/regions/" + encodeURIComponent(r.id), { enabled: !r.enabled }).then(function () {
        say((r.enabled ? "Disabled " : "Enabled ") + r.name + ".", true);
      });
    }, r.enabled ? "btn-danger" : "btn-good", {refresh:loadRegions}));
    tr.appendChild(actions);
    return tr;
  }

  function pct(num, den) {
    return den ? Math.round((num / den) * 100) + "%" : "-";
  }
  function funnelLine(r, label) {
    return label + ": " + r.signups + " signups, setup " + pct(r.setupDone, r.signups)
      + ", played " + pct(r.played, r.signups)
      + ", activated " + pct(r.activated, r.signups)
      + ", D1 " + pct(r.d1, r.d1Eligible)
      + ", D7 " + pct(r.d7, r.d7Eligible)
      + ", avg session " + r.avgSessionMinutes + " min";
  }

  // Waifu-Dungeon-style daily chart over the funnel rows: aggregate the
  // per-campaign rows by signup day, fill empty days, smooth lines + dots.
  var FUNNEL_SERIES = [
    { key: "signups", label: "Signups", color: "#ff7ab8", fill: true },
    { key: "played", label: "Played", color: "#22d3ee" },
    { key: "activated", label: "Activated", color: "#34d399" },
    { key: "d1", label: "D1", color: "#fbbf24" },
    { key: "d7", label: "D7", color: "#a78bfa" },
  ];
  var funnelChart = { days: [], hidden: {}, hover: -1 };
  let funnelData=null;
  function renderFunnelChart(rows, rangeDays, timezone) {
    var canvas = document.getElementById("funnel-chart");
    var legend = document.getElementById("funnel-legend");
    if (!canvas || !legend) return;
    const days=dailyFunnelSeries(rows,rangeDays,timezone);
    funnelChart.hover=-1;document.getElementById("funnel-tooltip").hidden=true;
    funnelChart.days = days;
    legend.textContent = "";
    FUNNEL_SERIES.forEach(function (s) {
      var total = days.reduce(function (a, d) { return a + (d[s.key] || 0); }, 0);
      var btn = el("button", { type: "button" });
      btn.setAttribute("aria-pressed", funnelChart.hidden[s.key] ? "false" : "true");
      var dot = el("span", { className: "dot" });
      dot.style.background = s.color;
      btn.appendChild(dot);
      btn.appendChild(document.createTextNode(s.label + " " + total));
      btn.addEventListener("click", function () {
        funnelChart.hidden[s.key] = !funnelChart.hidden[s.key];
        renderFunnelChart(rows, rangeDays, timezone);
      });
      legend.appendChild(btn);
    });
    drawFunnelChart();
  }
  function drawFunnelChart() {
    var canvas = document.getElementById("funnel-chart");
    if (!canvas || !funnelChart.days.length || document.getElementById("funnel-panel").hidden) return;
    var days = funnelChart.days;
    var dpr = window.devicePixelRatio || 1;
    var W = canvas.clientWidth || 900, H = 320;
    canvas.width = W * dpr; canvas.height = H * dpr;
    canvas.style.height = H + "px";
    var ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    var padL = 38, padR = 14, padT = 14, padB = 42;
    var plotW = W - padL - padR, plotH = H - padT - padB;
    var visible = FUNNEL_SERIES.filter(function (s) { return !funnelChart.hidden[s.key]; });
    var max = 5;
    visible.forEach(function (s) {
      days.forEach(function (d) { max = Math.max(max, d[s.key] || 0); });
    });
    max = Math.ceil(max * 1.15 / 5) * 5;
    var X = function (i) { return padL + (days.length < 2 ? plotW / 2 : (i / (days.length - 1)) * plotW); };
    var Y = function (v) { return padT + plotH - (v / max) * plotH; };
    ctx.font = "11px ui-monospace, Consolas, monospace";
    for (var g = 0; g <= 5; g++) {
      var v = (max / 5) * g, y = Y(v);
      ctx.strokeStyle = "rgba(152,162,189,.14)";
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
      ctx.fillStyle = "#98a2bd"; ctx.textAlign = "right";
      ctx.fillText(String(Math.round(v)), padL - 7, y + 4);
    }
    var labelEvery = Math.max(1, Math.ceil(days.length / 14));
    ctx.textAlign = "center";
    days.forEach(function (d, i) {
      if (i % labelEvery && i !== days.length - 1) return;
      ctx.save();
      ctx.translate(X(i), H - padB + 10);
      ctx.rotate(-0.6);
      ctx.fillStyle = "#98a2bd";
      ctx.fillText(d.date.slice(5), 0, 0);
      ctx.restore();
    });
    visible.forEach(function (s) {
      var pts = days.map(function (d, i) { return [X(i), Y(d[s.key] || 0)]; });
      var path = function () {
        ctx.beginPath();
        pts.forEach(function (p, i) {
          if (!i) { ctx.moveTo(p[0], p[1]); return; }
          var prev = pts[i - 1], next = pts[i + 1] || p, before = pts[i - 2] || prev;
          ctx.bezierCurveTo(
            prev[0] + (p[0] - before[0]) / 6, prev[1] + (p[1] - before[1]) / 6,
            p[0] - (next[0] - prev[0]) / 6, p[1] - (next[1] - prev[1]) / 6,
            p[0], p[1]);
        });
      };
      if (s.fill) {
        path();
        ctx.lineTo(pts[pts.length - 1][0], Y(0));
        ctx.lineTo(pts[0][0], Y(0));
        ctx.closePath();
        ctx.fillStyle = s.color + "33";
        ctx.fill();
      }
      path();
      ctx.strokeStyle = s.color; ctx.lineWidth = 2.2; ctx.stroke();
      pts.forEach(function (p, i) {
        ctx.beginPath();
        ctx.arc(p[0], p[1], funnelChart.hover === i ? 4.5 : 3, 0, Math.PI * 2);
        ctx.fillStyle = "#151926"; ctx.fill();
        ctx.strokeStyle = s.color; ctx.lineWidth = 2; ctx.stroke();
      });
    });
    if (funnelChart.hover >= 0) {
      ctx.strokeStyle = "rgba(232,235,245,.35)"; ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(X(funnelChart.hover), padT);
      ctx.lineTo(X(funnelChart.hover), padT + plotH);
      ctx.stroke();
    }
    funnelChart.geom = { padL: padL, plotW: plotW };
  }
  (function wireFunnelChartHover() {
    var canvas = document.getElementById("funnel-chart");
    var tip = document.getElementById("funnel-tooltip");
    if (!canvas || !tip) return;
    canvas.addEventListener("mousemove", function (e) {
      var days = funnelChart.days, geom = funnelChart.geom;
      if (!days.length || !geom) return;
      var rect = canvas.getBoundingClientRect();
      var x = e.clientX - rect.left;
      var i = Math.round(((x - geom.padL) / geom.plotW) * (days.length - 1));
      i = Math.max(0, Math.min(days.length - 1, i));
      if(funnelChart.hover!==i){funnelChart.hover=i;drawFunnelChart();}
      var d = days[i];
      tip.textContent = d.date + "\n" + FUNNEL_SERIES
        .filter(function (s) { return !funnelChart.hidden[s.key]; })
        .map(function (s) { return s.label + ": " + (d[s.key] || 0); }).join("\n");
      tip.hidden = false;
      tip.style.left = Math.min(x + 14, rect.width - 130) + "px";
      tip.style.top = "18px";
    });
    canvas.addEventListener("mouseleave", function () {
      funnelChart.hover = -1; tip.hidden = true; drawFunnelChart();
    });
    window.addEventListener("resize", drawFunnelChart);
  })();
  function loadDevices() {
    const daysEl=document.getElementById("funnel-days");
    return readLane("devices","/admin/devices?days="+encodeURIComponent(daysEl.value),b=>{
      var summary=document.getElementById("devices-summary");
      var rowsEl=document.getElementById("devices-rows");
      if(!summary||!rowsEl)return;
      var t=b.tiers||{}, total=Math.max(1,b.players||0);
      var pctOf=function(n){return Math.round((n/total)*100)+"%";};
      summary.textContent=(b.players||0)+" players · "+(b.devices||0)+" devices ("+b.days+"d) · "
        +"potato "+(t.potato||0)+" ("+pctOf(t.potato||0)+") · mid "+(t.mid||0)+" ("+pctOf(t.mid||0)
        +") · flagship "+(t.flagship||0)+" ("+pctOf(t.flagship||0)+") · unknown "+(t.unknown||0);
      rowsEl.textContent="";
      (b.topModels||[]).forEach(function(m){
        var tr=el("tr");
        [m.label,String(m.players),String(m.devices),m.avgFps==null?"-":String(m.avgFps)].forEach(function(v){
          var c=el("td");c.appendChild(document.createTextNode(v));tr.appendChild(c);
        });
        rowsEl.appendChild(tr);
      });
      if(!(b.topModels||[]).length){
        var tr=el("tr");
        tr.appendChild(el("td",{colSpan:4,textContent:"No device reports yet — they arrive after ~30s of play per session."}));
        rowsEl.appendChild(tr);
      }
    });
  }
  function loadClientErrors() {
    return readLane("clientErrors","/admin/client-errors?limit=50",b=>{
      var summary=document.getElementById("client-errors-summary");
      var rowsEl=document.getElementById("client-errors-rows");
      if(!summary||!rowsEl)return;
      var p=b.byPlatform||{};
      summary.textContent=(b.total||0)+" total since boot · android "+(p.android||0)+" · ios "+(p.ios||0)+" · web "+(p.web||0);
      rowsEl.textContent="";
      (b.errors||[]).forEach(function(e){
        var tr=el("tr");
        var timeText=e.at?e.at.replace("T"," ").slice(5,19):"";
        var plat=[e.id,e.platform,e.appVersion].filter(Boolean).join(" · ");
        var who=e.username||e.playerId||"anon";
        var msg=(e.kind?("["+e.kind+"] "):"")+(e.message||"");
        [timeText,plat,e.stage||e.page||"-",who,msg].forEach(function(v,idx){
          var c=el("td");
          if(idx===4&&e.stack)c.title=e.stack;
          c.appendChild(document.createTextNode(v));
          tr.appendChild(c);
        });
        rowsEl.appendChild(tr);
      });
      if(!(b.errors||[]).length){
        var tr=el("tr");
        tr.appendChild(el("td",{colSpan:5,textContent:"No client errors reported since server start."}));
        rowsEl.appendChild(tr);
      }
    });
  }
  function loadAnalytics() {
    const daysEl=document.getElementById("funnel-days");
    return readLane("funnel","/admin/analytics?days="+encodeURIComponent(daysEl.value),b=>{
      funnelData=b;
      if (b.recent) {
        var setStat = function (id, v) {
          var n = document.getElementById(id);
          if (n) n.textContent = "+" + Number(v || 0).toLocaleString();
        };
        setStat("stat-signups-1h", b.recent.signups1h);
        setStat("stat-signups-24h", b.recent.signups24h);
        setStat("stat-signups-7d", b.recent.signups7d);
        setStat("stat-activated-24h", b.recent.activated24h);
        var statsEl2 = document.getElementById("user-stats");
        if (statsEl2) statsEl2.hidden = false;
      }
      if(!document.getElementById("funnel-panel").hidden)renderFunnelData();
    }).then(()=>Promise.all([loadDevices(),loadClientErrors()]));
  }
  function renderFunnelData(){
    const b=funnelData;
    if(!b)return;
    const rowsEl2=document.getElementById("funnel-rows");
    document.getElementById("funnel-totals").textContent=funnelLine(b.totals,"Total ("+b.days+"d)");
    renderFunnelChart(b.rows||[],Number(b.days)||30,b.timezone);
      rowsEl2.textContent = "";
      (b.rows || []).forEach(function (r) {
        var tr = el("tr");
        function td(n) { var c = el("td"); c.appendChild(document.createTextNode(n)); tr.appendChild(c); return c; }
        td(r.date);
        td(r.utmSource || "(direct)");
        td(r.utmCampaign || "-");
        td(r.utmContent || "-");
        td(String(r.signups));
        td(pct(r.setupDone, r.signups));
        td(pct(r.played, r.signups));
        td(pct(r.activated, r.signups));
        td(pct(r.d1, r.d1Eligible));
        td(pct(r.d7, r.d7Eligible));
        td(r.avgSessionMinutes + " min");
        rowsEl2.appendChild(tr);
      });
      if (!(b.rows || []).length) {
        var tr = el("tr");
        var c = el("td", { colSpan: 11, textContent: "No signups in this range yet." });
        tr.appendChild(c);
        rowsEl2.appendChild(tr);
      }
  }
  const reports = document.getElementById("chat-reports");
  async function loadReports() {
    try {
      await readLane("chat-reports", "/admin/chat-reports", data => {
        reports.replaceChildren();
        if (!data.reports.length) reports.textContent = "No pending reports.";
        for (const report of data.reports) {
          const row = document.createElement("p");
          row.textContent = new Date(Number(report.time)).toLocaleString() +
            " | " + report.count + " reported | " + report.username + " (" + report.fromId + ") " + report.text + " ";
          for (const remove of [true, false]) {
            const action = document.createElement("button");
            action.textContent = remove ? "Remove message" : "Dismiss report";
            action.onclick = async () => {
              if (remove && !confirm("Remove this message from chat and history?")) return;
              action.disabled = true;
              try {
                await api("POST", "/admin/chat-reports", { id: report.id, remove });
                await loadReports();
              } catch (error) { say(error.message); action.disabled = false; }
            };
            row.append(action);
          }
          reports.append(row);
        }
      });
    } catch (error) { say(error.message); }
  }
  document.getElementById("chat-review").ontoggle = e => { if (e.target.open) loadReports(); };
  document.getElementById("refresh-reports").onclick = loadReports;

  async function loadUsers() {
    const query=qEl.value.trim(), offset=userOffset, sort=userSortEl?.value||DEFAULT_USER_SORT;
    const total=document.getElementById("total");
    usersPrev.disabled=usersNext.disabled=true;
    total.textContent="Loading users…";
    try {
      await readLane("users","/admin/users?"+new URLSearchParams({limit:USER_PAGE_SIZE,offset,q:query,sort}),b=>{
        if(qEl.value.trim()!==query||(userSortEl?.value||DEFAULT_USER_SORT)!==sort)return;
        if(!Array.isArray(b.users))throw new Error("Unexpected user list response.");
        const page=userPage(b.total??b.users.length,offset,b.users.length);
        if(page.offset!==offset){userOffset=page.offset;return loadUsers();}
        userPageState=page;
        rowsEl.replaceChildren(...b.users.map(u=>renderRow(u,b.missionPlaytest===true)));
        total.textContent=page.total?`${page.first}–${page.last} of ${page.total.toLocaleString()}${query?" matching":" users"}`:"No matching users.";
        usersPage.textContent=`Page ${page.page} / ${page.pages}`;
        usersPrev.disabled=!page.previous;usersNext.disabled=!page.next;
        // Search totals are not the global account count.
        if(!query){document.getElementById("user-stats").hidden=false;document.getElementById("stat-total-users").textContent=page.total.toLocaleString();}
      });
    }catch(error){total.textContent="User list unavailable. Use Refresh to retry.";say(error.message);}
  }
  function loadRegions() {
    return readLane("regions","/admin/regions",b=>{
      islandRowsEl.replaceChildren(...(b.regions||[]).map(renderIslandRow));
    }).catch(error=>say(error.message));
  }
  function loadSettings() {
    if(settingsSaving)return Promise.resolve();
    return readLane("settings","/admin/settings",settings=>{
      applySettings(settings);
    }).catch(error=>say(error.message));
  }
  function load() {
    // Only the initial users page and count/funnel summary are
    // needed for the header. Other admin sections load when opened.
    return Promise.all([loadUsers(),loadAnalytics().catch(error=>say(error.message))]);
  }

  const payment = id => document.getElementById("payment-" + id);
  const usd = n => n == null ? "Unknown" : (Number(n)/100).toLocaleString("en-US", {style:"currency", currency:"USD"});
  let reportPage = 0;
  async function loadPayments(page = 0) {
    if(!window.__adminOk)return;
    clearTimeout(searchTimer);
    const query = new URLSearchParams({page, q:payment("search").value.trim()});
    for (const key of ["view","days","mode"]) query.set(key,payment(key).value);
    const orders = query.get("view") === "orders";
    payment("summary").textContent = "Loading payments…";
    payment("rows").replaceChildren();
    payment("header").replaceChildren();
    payment("prev").disabled = payment("next").disabled = true;
    payment("page").textContent = "";
    try {
      await readLane("payments","/api/shop/report?"+query,({rows,totals,more})=>{
      reportPage = page;
      payment("summary").textContent = [
        totals.buyers+(totals.buyers===1?" buyer":" buyers"), totals.purchases+(totals.purchases===1?" payment":" payments"), "Gross "+usd(totals.gross),
        "Reversed "+usd(totals.net == null ? null : totals.gross-totals.net), "Net "+usd(totals.net)
      ].join("  ·  ");
      const columns = [orders ? "Order ID" : "Rank", "Player", "Purchases", "Heat bought", "Gross", "Net spend", orders ? "Paid" : "Last paid"];
      if (orders) columns.push("Reversal");
      payment("header").append(el("tr", {}, columns.map(textContent => el("th",{textContent}))));
      rows.forEach((row,i) => {
        const values = [orders ? row.receipt : page*25+i+1, row.username, row.purchases, row.heat,
          usd(row.gross), usd(row.net), new Date(row.latest).toLocaleString()];
        if (orders) values.push(row.reversal || (row.net == null ? "Unknown" : "—"));
        payment("rows").append(el("tr", {}, values.map(textContent => el("td",{textContent}))));
      });
      payment("page").textContent = rows.length ? "Page "+(page+1) : "No confirmed payments in this selection.";
      payment("prev").disabled=page===0;
      payment("next").disabled=!more;
      });
    }catch{
      if(window.__adminOk)payment("summary").textContent="Payments unavailable. Verify your admin session and the database connection.";
    }
  }
  for (const key of ["view","days","mode"]) payment(key).onchange = () => loadPayments();
  let searchTimer;
  payment("search").oninput = () => {
    clearTimeout(searchTimer);reads.invalidate("payments");
    payment("summary").textContent="Loading payments…";payment("rows").replaceChildren();payment("header").replaceChildren();
    payment("prev").disabled=payment("next").disabled=true;payment("page").textContent="";
    searchTimer=setTimeout(()=>{if(window.__adminOk)loadPayments();},300);
  };
  payment("prev").onclick = () => loadPayments(reportPage-1);
  payment("next").onclick = () => loadPayments(reportPage+1);
  payment("refresh").onclick = () => loadPayments(reportPage);


  let resetEconomyPanel=()=>{}, openEconomyPanel=()=>{};
  // Read-only price book and aggregate cash flow. Admin auth/expiry is handled by the same API helper as all other tabs.
  {
    const control = id => document.getElementById("economy-" + id);
    const fmt = n => n.toLocaleString("en-US", { maximumFractionDigits: 2 });
    const fmtUSD = cents => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" }) + " USD";
    const size = 25;
    let data, page = 0, pending = false, searchIndex=new Map();
    function filterOptions(id, values) {
      const select = control(id), old = select.value;
      while (select.options.length > 1) select.remove(1);
      [...new Set(values)].sort().forEach(v => select.add(new Option(v, v)));
      if (values.includes(old)) select.value = old;
    }
    function renderPriceBook() {
      if (!data) return;
      const query = control("q").value.trim().toLowerCase(), group = control("group").value,
        state = control("state").value, unit = control("currency").value, sort = control("sort").value;
      const rows = data.rows.filter(r => (!group || r.group === group) && (!state || r.state === state)
        && (!unit || Number.isFinite(r[unit])) && (!query || (searchIndex.get(r)||"").includes(query)));
      if (sort === "name") rows.sort((a,b) => a.name.localeCompare(b.name));
      else if (sort) rows.sort((a,b) => (b[sort] ?? -1) - (a[sort] ?? -1));
      const pages = Math.max(1, Math.ceil(rows.length/size));
      page = Math.max(0, Math.min(page, pages-1));
      const addCell = (tr, primary, secondary, cls) => {
        const td = el("td",{className:cls||""},[primary]);
        if (secondary) td.appendChild(el("small",{},[secondary]));
        tr.appendChild(td);
      };
      const body=control("rows"); body.replaceChildren();
      for (const r of rows.slice(page*size,(page+1)*size)) {
        const tr=el("tr"), amount=[], effort=[];
        if (r.cash != null) { amount.push("$"+fmt(r.cash)); if(data.fareCash>0) effort.push(fmt(r.cash/data.fareCash)+" fares"); }
        if (r.heat != null) { amount.push(fmt(r.heat)+" HEAT"); if(data.dailyHeat>0) effort.push(fmt(Math.ceil(r.heat/data.dailyHeat))+" login days"); }
        if (r.usdCents != null) amount.push(fmtUSD(r.usdCents));
        addCell(tr,r.name,r.group+" · "+r.id);
        addCell(tr,amount.join(" + ") || "—",r.flow,"eco-value");
        addCell(tr,effort.join(" + ") || "—");
        addCell(tr,r.state);
        addCell(tr,r.note,r.source,"eco-context");
        body.appendChild(tr);
      }
      control("status").textContent=rows.length ? fmt(rows.length)+" of "+fmt(data.rows.length)+" entries" : "No matching entries. Change the filters or search.";
      control("page").textContent="Page "+(page+1)+" / "+pages;
      control("prev").disabled=page===0; control("next").disabled=page>=pages-1;
    }
    function renderCarSales() {
      const container=control("car-sales"), summary=control("car-sales-summary");
      container.replaceChildren();
      const groups=[["HEAT · showroom cars","Permanent",data.showroomSales],["HEAT · seasonal cars","Christmas 2026",data.seasonalSales]];
      const durable=Boolean(data.flow), all=[];
      for(const [group,edition,sales] of groups) {
        const totals=new Map((Array.isArray(sales)?sales:[]).map(r=>[r.id,r]));
        for(const offer of data.rows.filter(r=>r.group===group)) {
          const row=totals.get(offer.id)??{sold:0,heatSpent:0,pending:0,testSold:0};
          all.push({...row,offer,edition});
        }
      }
      if(!all.length){summary.textContent="No car offers configured.";return}
      const table=el("table");
      table.setAttribute("aria-label","Permanent and limited-edition HEAT car sales");
      table.appendChild(el("thead",{},[el("tr",{},["Vehicle","Edition","Price","Sold (non-test)","HEAT spent","Awaiting garage","Test copies"].map(text=>el("th",{},[text])))]));
      table.appendChild(el("tbody",{},all.map(({offer,edition,sold,heatSpent,pending,testSold})=>el("tr",{},[
        offer.name,edition,fmt(offer.heat)+" HEAT",
        durable?fmt(sold):"—",durable?fmt(heatSpent):"—",durable?fmt(pending):"—",durable?fmt(testSold):"—"
      ].map(text=>el("td",{},[text]))))));
      container.appendChild(table);
      summary.textContent=durable
        ? fmt(all.reduce((n,r)=>n+r.sold,0))+" non-test copies sold · "+fmt(all.reduce((n,r)=>n+r.heatSpent,0))+" HEAT spent · "+fmt(all.reduce((n,r)=>n+r.pending,0))+" awaiting garage. HEAT spend includes earned HEAT, not USD revenue."
        : "Prices shown; no durable sales ledger available.";
    }
    async function refreshEconomy() {
      if(pending||!window.__adminOk)return;
      const epoch=reads.epoch;
      pending=true;control("refresh").disabled=true;
      control("status").textContent="Loading current price book…";
      try {
        const result=await api("GET","/admin/economy");
        if(!Array.isArray(result.rows)||!Array.isArray(result.findings))throw new Error("Unexpected price book response.");
        if(epoch!==reads.epoch)return;
        data=result;
        searchIndex=new Map(data.rows.map(r=>[r,[r.id,r.group,r.name,r.note,r.source,r.state,r.flow].join(" ").toLowerCase()]));
        control("basis").textContent="1 fare = $"+fmt(data.fareCash)+" game cash for "+data.fareName+". 1 login day = "+fmt(data.dailyHeat)+" HEAT. Fares are gross equivalents, not hours or sessions. USD is never converted to game cash.";
        const flow=control("flow"), detail=control("flow-details");flow.replaceChildren();detail.replaceChildren();
        if(!data.flow) flow.textContent="No durable ledger available.";
        else {
          const f=data.flow, cash=n=>"$"+fmt(n);
          for(const [title,value] of [["Cash generated",cash(f.created)],["Cash removed",cash(f.spent)],["Net gameplay cash",cash(f.gameplayNet)],["Cash held by accounts",cash(f.totalCash)]])
            flow.appendChild(el("article",{className:"eco-flow-card"},[el("strong",{},[title]),el("p",{},[value])]));
          detail.appendChild(el("p",{},["Ledger-active accounts: "+fmt(f.activePlayers)+" · New accounts: "+fmt(f.newPlayers)+" · Transfer net: "+cash(f.transferNet)+" · Other ledger net: "+cash(f.otherNet)+". Initial signup balances are not ledger income."]));
          detail.appendChild(el("p",{},[(f.sinkCoverage==null?"":("Cash sink coverage: "+fmt(100*f.sinkCoverage)+"% · "))+(f.netPerActive==null?"":("Net per ledger-active account: "+cash(f.netPerActive)+" · "))+f.balanceSignal]));
          if (f.rows.length) {
            const table=el("table",{"aria-label":"Aggregate cash flow by reason"});
            table.appendChild(el("thead",{},[el("tr",{},["Reason","Kind","Credit","Debit","Net","Entries"].map(x=>el("th",{},[x])))]));
            const tbody=el("tbody",{},f.rows.map(r=>el("tr",{},[r.reason,r.category,cash(r.incoming),cash(r.outgoing),cash(r.net),fmt(r.count)].map(x=>el("td",{},[x])))));
            table.appendChild(tbody);detail.appendChild(el("div",{className:"table-wrap"},[table]));
          }
        }
        renderCarSales();
        const findings=control("findings"); findings.replaceChildren();
        for(const f of data.findings)findings.appendChild(el("article",{},[el("h3",{},[f.title]),el("p",{},[f.text])]));
        filterOptions("group",data.rows.map(r=>r.group)); filterOptions("state",data.rows.map(r=>r.state));
        renderPriceBook();
      } catch(error) {
        if(epoch===reads.epoch&&error.name!=="AbortError"){
          control("status").textContent=(data?"Showing previous results. ":"")+"Could not load price book: "+error.message+" Use Refresh to retry.";
          if(!data)control("basis").textContent="Comparison basis unavailable.";
        }
      } finally {if(epoch===reads.epoch){pending=false;control("refresh").disabled=false;}}
    }
    control("q").addEventListener("input",()=>{page=0;renderPriceBook()});
    for(const key of ["group","state","currency","sort"])control(key).onchange=()=>{page=0;renderPriceBook()};
    control("prev").onclick=()=>{page--;renderPriceBook()}; control("next").onclick=()=>{page++;renderPriceBook()};
    control("refresh").onclick=refreshEconomy;
    openEconomyPanel=()=>{if(!data)refreshEconomy();};
    resetEconomyPanel=()=>{
      data=null;page=0;pending=false;searchIndex.clear();
      for(const id of ["basis","flow","flow-details","car-sales-summary","car-sales","findings","status","rows","page"])control(id).replaceChildren();
      control("q").value="";filterOptions("group",[]);filterOptions("state",[]);
      control("prev").disabled=control("next").disabled=true;control("refresh").disabled=false;
    };
  }

  function activatePanel(tab){
    if(!tab||!window.__adminOk)return;
    switch(tab.id){
      case "payments-tab":loadPayments();break;
      case "economy-tab":openEconomyPanel();break;
      case "funnel-tab":if(funnelData)renderFunnelData();else loadAnalytics().catch(error=>say(error.message));break;
      case "islands-tab":loadRegions();break;
      case "server-tab":loadPrev=null;loadSettings();pollLoad(true);break;
    }
  }
  document.querySelectorAll('[role="tab"]').forEach(tab=>{
    tab.addEventListener("click",()=>{
      if(tab.getAttribute("aria-selected")==="true")return;
      document.querySelectorAll('[role="tab"]').forEach(t=>t.setAttribute("aria-selected",String(t===tab)));
      document.querySelectorAll('[role="tabpanel"]').forEach(panel=>{panel.hidden=panel.id!==tab.getAttribute("aria-controls");});
      activatePanel(tab);
    });
  });
  async function saveSettings(){
    if(settingsSaving){settingsQueued=true;return;}
    if(!settingsDraft)return;
    const epoch=reads.epoch,sent={...settingsDraft};
    settingsSaving=true;reads.invalidate("settings");renderSettingsDraft();
    try{
      // Both server caps are required by the PATCH contract, so obtain the
      // untouched counterpart immediately before sending the explicit edit.
      const latest=await api("GET","/admin/settings");
      const {patch}=changedSettingsPatch(latest,sent);
      applySettings(latest);
      if(!patch){applySettings(latest);return;}
      const result=await api("PATCH","/admin/settings",patch);
      const remaining={...settingsDraft};
      for(const key of SETTINGS_EDIT_FIELDS)if(remaining[key]?.value===sent[key]?.value)delete remaining[key];
      settingsDraft=Object.keys(remaining).length?remaining:null;
      applySettings(result);say("Server settings saved.",true);
    }catch(error){if(epoch===reads.epoch&&error.name!=="AbortError")say(error.message);}
    finally{
      if(epoch===reads.epoch){settingsSaving=false;renderSettingsDraft();}
      if(settingsQueued){settingsQueued=false;if(epoch===reads.epoch)saveSettings();}
    }
  }

  /* ---------- server load dashboard ---------- */
  var loadCardsEl = document.getElementById("load-cards");
  var loadRoomRowsEl = document.getElementById("load-room-rows");
  var loadHistory = {}, loadPeaks = {}, loadPrev = null, loadLastUptime = null;
  let lastHealthPoll=-Infinity;
  function fmt(n, digits) { return n == null || !isFinite(n) ? "-" : Number(n).toFixed(digits == null ? 0 : digits); }
  function fmtRate(bytesPerSec) {
    if (bytesPerSec == null || !isFinite(bytesPerSec)) return "-";
    if (bytesPerSec >= 1048576) return fmt(bytesPerSec / 1048576, 2) + " MB/s";
    return fmt(bytesPerSec / 1024, bytesPerSec >= 10240 ? 0 : 1) + " KB/s";
  }
  function fmtUptime(sec) {
    if (sec == null) return "-";
    var d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60);
    return (d ? d + "d " : "") + h + "h " + m + "m";
  }
  function makeCard(key, label, sparkCap) {
    var card = el("div", { className: "load-card" });
    var value = el("div", { className: "value", textContent: "-" });
    var barFill = el("i");
    var bar = el("div", { className: "load-bar" }, [barFill]);
    var sub = el("div", { className: "sub" });
    var peak = el("div", { className: "peak" });
    var line = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 100 28");
    svg.setAttribute("preserveAspectRatio", "none");
    svg.appendChild(line);
    card.append(el("div", { className: "label", textContent: label }), value, bar, sub, svg, peak);
    loadCardsEl.appendChild(card);
    loadHistory[key] = [];
    return { key: key, card: card, value: value, barFill: barFill, sub: sub, peak: peak, line: line, sparkCap: sparkCap };
  }
  var cards = {
    players: makeCard("players", "Players online"),
    gameCpu: makeCard("gameCpu", "Game CPU (1 core = 100%)", 100),
    tick: makeCard("tick", "Tick p95 (worst room)"),
    lag: makeCard("lag", "Event-loop lag"),
    rss: makeCard("rss", "Game memory (RSS)"),
    out: makeCard("out", "Bandwidth out (snapshots)"),
    inbound: makeCard("inbound", "Bandwidth in (inputs)"),
    rooms: makeCard("rooms", "Rooms"),
    disk: makeCard("disk", "Disk / uptime", 100)
  };
  function setCard(c, valueHtml, barPct, state, sub, sample, peakText) {
    // Existing values use a single small suffix; keep them text-only even
    // if a future metric comes from a nonnumeric server field.
    const match=/^(.*)<small>(.*)<\/small>$/.exec(valueHtml);
    c.value.replaceChildren(document.createTextNode(match?match[1]:valueHtml));
    if(match)c.value.appendChild(el("small",{textContent:match[2]}));
    c.barFill.style.width = Math.max(0, Math.min(100, barPct || 0)) + "%";
    c.barFill.className = state || "";
    c.card.className = "load-card" + (state ? " " + state : "");
    c.sub.textContent = sub || "";
    if (sample != null && isFinite(sample)) {
      var hist = loadHistory[c.key];
      hist.push(sample);
      if (hist.length > 150) hist.shift();
      if (loadPeaks[c.key] == null || sample > loadPeaks[c.key]) loadPeaks[c.key] = sample;
      var max = c.sparkCap || Math.max.apply(null, hist.concat([1])) * 1.15;
      c.line.setAttribute("points", hist.map(function (v, i) {
        var x = hist.length > 1 ? (i / (hist.length - 1)) * 100 : 0;
        var y = 27 - Math.max(0, Math.min(1, v / max)) * 25;
        return x.toFixed(1) + "," + y.toFixed(1);
      }).join(" "));
    }
    c.peak.textContent = typeof peakText === "function" ? peakText(loadPeaks[c.key]) : (peakText || "");
  }
  function stateFor(value, warnAt, badAt) {
    if (value >= badAt) return "bad";
    if (value >= warnAt) return "warn";
    return "";
  }
  function renderLoad(h) {
    var statusEl = document.getElementById("load-status");
    var admissionEl = document.getElementById("load-admission");
    document.getElementById("online").textContent = "Online: " + (h.totalPlayers != null ? h.totalPlayers : h.players);
    if (!h.vps) {
      statusEl.className = "badge badge-elevated";
      statusEl.textContent = "players only";
      admissionEl.textContent = "Detailed load metrics need an admin login.";
      return;
    }
    var v = h.vps, rooms = h.rooms || [];
    if (loadLastUptime != null && h.uptimeSec < loadLastUptime)resetLoadMetrics();
    loadLastUptime = h.uptimeSec;
    statusEl.className="badge badge-"+(h.mapAvailable===false?"off":v.status||"off");
    statusEl.textContent=h.mapAvailable===false?"map unavailable":v.status||"?";
    admissionEl.textContent = "";
    var admit = v.canAdmitPlayer || {}, spin = v.canSpinRoom || {};
    var admitSpan = el("span", {
      className: admit.ok&&h.mapAvailable!==false?"":"bad",
      textContent:h.mapAvailable===false?"NOT admitting: authored map unavailable":admit.ok?"admitting players":"NOT admitting: "+(admit.reason||"")
    });
    var spinSpan = el("span", {
      className: spin.ok ? "" : "bad",
      textContent: spin.ok ? "can spin rooms" : "no new rooms: " + (spin.reason || "")
    });
    admissionEl.append(admitSpan, document.createTextNode(" · "), spinSpan);
    document.getElementById("load-updated").textContent =
      "updated " + new Date().toLocaleTimeString() + " · uptime " + fmtUptime(h.uptimeSec) + " · DB " + (h.dbMode || "-");

    const sample=sampleServerRates(h,performance.now(),loadPrev);
    loadPrev=sample.baseline;
    const {outBps,snapsPerSec,inBps,inMsgsPerSec,roomOut}=sample;
    var vehicles={total:0,traffic:0,driven:0},worst=null;
    for(const r of rooms){
      if(r.vehicles){vehicles.total+=r.vehicles.total||0;vehicles.traffic+=r.vehicles.traffic||0;vehicles.driven+=r.vehicles.driven||0;}
      if(!worst||(r.tickP95Ms||0)>(worst.tickP95Ms||0))worst=r;
    }
    var totalPlayers = h.totalPlayers != null ? h.totalPlayers : 0;
    var capPerRoom = rooms.length ? Math.max.apply(null, rooms.map(function (r) { return r.maxPlayers || 0; })) : 0;
    var capacity = capPerRoom * (v.maxRoomsHard || rooms.length || 0);
    var conn = h.connections || {};
    cards.players.sparkCap = capacity || null;
    cards.rooms.sparkCap = v.maxRoomsHard || null;
    cards.rss.sparkCap = v.memoryHardCapMb || null;
    setCard(cards.players,
      fmt(totalPlayers) + (capacity ? " <small>/ " + capacity + " cap</small>" : ""),
      capacity ? (totalPlayers / capacity) * 100 : 0,
      (h.queueLength > 0) ? "warn" : stateFor(capacity ? totalPlayers / capacity : 0, 0.8, 0.95),
      "queue " + (h.queueLength || 0) + " · lobby " + (conn.lobby || 0) + " · joining " + (conn.pendingJoins || 0),
      totalPlayers, function (p) { return "peak " + fmt(p); });

    var gameCpu = v.processCpuPct || 0;
    setCard(cards.gameCpu,
      fmt(gameCpu, 1) + "<small>%</small>", gameCpu, stateFor(gameCpu, 70, 90),
      "whole box " + fmt(v.cpuPct, 1) + "% of " + (v.cores || "?") + " cores · load " +
        (v.loadAvg ? v.loadAvg.map(function (n) { return fmt(n, 2); }).join(" / ") : "-"),
      gameCpu, function (p) { return "peak " + fmt(p, 1) + "%"; });

    var tickBudget = worst && worst.tickRate ? 1000 / worst.tickRate : 50;
    var tickP95 = worst ? (worst.tickP95Ms || 0) : 0;
    cards.tick.sparkCap = tickBudget;
    setCard(cards.tick,
      fmt(tickP95, 1) + "<small> ms / " + fmt(tickBudget) + " ms</small>",
      (tickP95 / tickBudget) * 100,
      stateFor(tickP95, v.tickSoftMs || 35, v.tickHardMs || 45),
      worst ? worst.roomId + " avg " + fmt(worst.tickAvgMs, 1) + " · max " + fmt(worst.tickMaxMs, 1) +
        " · snapshot build " + fmt(worst.snapshotMsAvg, 1) + " ms · " +
        (worst.tickRate || "-") + "Hz tick / " + (worst.snapshotRate || "-") + "Hz snapshots" : "no rooms",
      tickP95, function (p) { return "peak " + fmt(p, 1) + " ms"; });

    var lag = v.eventLoopLagMs || 0;
    cards.lag.sparkCap = v.eventLoopHardLagMs || 80;
    setCard(cards.lag,
      fmt(lag, 1) + "<small> ms</small>",
      (lag / (v.eventLoopHardLagMs || 80)) * 100,
      stateFor(lag, v.eventLoopSoftLagMs || 40, v.eventLoopHardLagMs || 80),
      "soft cap " + (v.eventLoopSoftLagMs || 40) + " ms · hard cap " + (v.eventLoopHardLagMs || 80) + " ms",
      lag, function (p) { return "peak " + fmt(p, 1) + " ms"; });

    setCard(cards.rss,
      fmt(v.rssMb) + "<small> MB / " + fmt(v.memoryHardCapMb) + " hard</small>",
      (v.rssMb / (v.memoryHardCapMb || 1150)) * 100,
      stateFor(v.rssMb, v.memorySoftCapMb || 950, v.memoryHardCapMb || 1150),
      "heap " + fmt(v.heapUsedMb) + "/" + fmt(v.heapTotalMb) + " MB · system free " +
        fmt((v.systemFreeMb || 0) / 1024, 1) + "/" + fmt((v.systemTotalMb || 0) / 1024, 1) + " GB · soft cap " + fmt(v.memorySoftCapMb) + " MB",
      v.rssMb, function (p) { return "peak " + fmt(p) + " MB"; });

    var outMbit = outBps == null ? null : (outBps * 8) / 1e6;
    setCard(cards.out,
      outMbit == null ? "-" : fmt(outMbit, 2) + "<small> Mbit/s</small>",
      outMbit == null ? 0 : (outMbit / 200) * 100,
      outMbit == null ? "" : stateFor(outMbit, 140, 180),
      fmtRate(outBps) + (totalPlayers && outBps != null ? " · " + fmtRate(outBps / totalPlayers) + "/player" : "") +
        " · " + fmt(snapsPerSec) + " snapshots/s" +
        (snapsPerSec && outBps != null ? " · avg " + fmt(outBps / snapsPerSec / 1024, 1) + " KB" : "") +
        " · bar vs 200 Mbit/s port",
      outMbit, function (p) { return "peak " + fmt(p, 2) + " Mbit/s"; });

    var inMbit = inBps == null ? null : (inBps * 8) / 1e6;
    setCard(cards.inbound,
      inMbit == null ? "-" : fmt(inMbit, 2) + "<small> Mbit/s</small>",
      inMbit == null ? 0 : (inMbit / 200) * 100,
      "",
      fmtRate(inBps) + " · " + fmt(inMsgsPerSec) + " msgs/s" +
        (totalPlayers && inMsgsPerSec != null ? " · " + fmt(inMsgsPerSec / totalPlayers, 1) + "/player/s" : ""),
      inMbit, function (p) { return "peak " + fmt(p, 2) + " Mbit/s"; });

    setCard(cards.rooms,
      fmt(rooms.length) + "<small> / " + fmt(v.maxRoomsHard) + " max</small>",
      v.maxRoomsHard ? (rooms.length / v.maxRoomsHard) * 100 : 0,
      stateFor(rooms.length, (v.maxRoomsHard || 8) * 0.75, v.maxRoomsHard || 8),
      "recommended max " + fmt(v.recommendedMaxRooms) + " · vehicles " + vehicles.total +
        " (" + vehicles.traffic + " traffic, " + vehicles.driven + " driven)",
      rooms.length, function (p) { return "peak " + fmt(p); });

    var diskUsedPct = v.diskTotalMb ? ((v.diskTotalMb - v.diskFreeMb) / v.diskTotalMb) * 100 : null;
    setCard(cards.disk,
      diskUsedPct == null ? "-" : fmt(diskUsedPct, 1) + "<small>% disk</small>",
      diskUsedPct || 0, diskUsedPct == null ? "" : stateFor(diskUsedPct, 85, 95),
      v.diskTotalMb ? fmt((v.diskTotalMb - v.diskFreeMb) / 1024, 1) + "/" + fmt(v.diskTotalMb / 1024, 0) +
        " GB used · uptime " + fmtUptime(h.uptimeSec) : "disk n/a · uptime " + fmtUptime(h.uptimeSec),
      diskUsedPct, "");

    loadRoomRowsEl.textContent = "";
    rooms.slice().sort(function (a, b) { return (b.players || 0) - (a.players || 0); }).forEach(function (r) {
      var tr = el("tr");
      function td(n, num) {
        var c = el("td", { className: num ? "num" : "" });
        c.appendChild(document.createTextNode(n));
        tr.appendChild(c);
        return c;
      }
      td(r.roomId + (r.pinned ? " (pinned)" : ""));
      td(r.regionId || "-");
      td(fmt(r.players) + " / " + fmt(r.maxPlayers), true);
      td(fmt(r.reservedTickets || 0), true);
      td(fmt(r.tickAvgMs, 1) + " ms", true);
      td(fmt(r.tickP95Ms, 1) + " ms", true);
      td(fmt(r.tickMaxMs, 1) + " ms", true);
      td(fmt(r.snapshotMsAvg, 1) + " ms", true);
      td(fmtRate(roomOut.get(r.roomId)), true);
      td(r.vehicles ? r.vehicles.traffic + "/" + r.vehicles.driven + "/" + r.vehicles.total : "-", true);
      loadRoomRowsEl.appendChild(tr);
    });
    if (!rooms.length) {
      var tr = el("tr");
      tr.appendChild(el("td", { colSpan: 10, textContent: "No active rooms." }));
      loadRoomRowsEl.appendChild(tr);
    }
  }
  function resetLoadMetrics(){
    loadPrev=null;loadLastUptime=null;loadPeaks={};
    for(const c of Object.values(cards)){
      loadHistory[c.key]=[];c.line.setAttribute("points","");c.value.textContent="-";
      c.sub.textContent="";c.peak.textContent="";c.barFill.style.width="0%";
      c.barFill.className="";c.card.className="load-card";
    }
    loadRoomRowsEl.replaceChildren();
    const status=document.getElementById("load-status");status.textContent="Checking";status.className="badge badge-off";
    document.getElementById("load-admission").textContent="";
    document.getElementById("load-updated").textContent="";
  }
  async function pollLoad(force=false){
    const now=performance.now(),detailed=!document.getElementById("server-panel").hidden;
    if(!shouldPollAdminHealth({now,last:lastHealthPoll,detailed,hidden:document.hidden,ready:window.__adminOk,force}))return;
    const epoch=reads.epoch;lastHealthPoll=now;
    try{
      await readLane("health","/health",async (data,request)=>{
        if(!localAccess&&!data.rooms){
          // Public-only health can also mean a transient auth/DB failure.
          // Confirm session expiry instead of treating a network issue as logout.
          const response=await session("GET","");
          if(reads.current(request)&&response.status===401)showRemoteGate("Your admin session expired. Sign in again.");
          else if(reads.current(request))throw new Error("Detailed health unavailable.");
          return;
        }
        onlineBadge.textContent=(data.mapAvailable===false||data.ok===false?"Map unavailable · ":"")+"Online: "+(data.totalPlayers??data.players??"?");
        if(!document.getElementById("server-panel").hidden)renderLoad(data);
      },{singleFlight:true,allowUnavailableHealth:true});
    }catch(error){
      if(epoch!==reads.epoch)return;
      onlineBadge.textContent="Online: unavailable";
      const status=document.getElementById("load-status");status.className="badge badge-off";status.textContent="Health unavailable";
      document.getElementById("load-admission").textContent="Last successful sample shown, current status unverified.";
      loadPrev=null;
    }
  }
  function clearDashboardData(){
    clearTimeout(timer);clearTimeout(searchTimer);
    reports.replaceChildren();
    document.getElementById("chat-review").open = false;
    qEl.value="";rowsEl.replaceChildren();islandRowsEl.replaceChildren();
    document.getElementById("total").textContent="";usersPage.textContent="";
    usersPrev.disabled=usersNext.disabled=true;
    const stats=document.getElementById("user-stats");stats.hidden=true;
    for(const stat of stats.querySelectorAll("b"))stat.textContent="…";
    say("");onlineBadge.textContent="Online: …";onlineBadge.hidden=true;document.getElementById("create-test-user").disabled=false;
    for(const id of ["summary","rows","header","page"])payment(id).replaceChildren();
    payment("search").value="";payment("prev").disabled=payment("next").disabled=true;reportPage=0;
    resetEconomyPanel();
    for(const id of ["funnel-rows","funnel-legend","funnel-totals"])document.getElementById(id).replaceChildren();
    funnelData=null;funnelChart={days:[],hidden:{},hover:-1};document.getElementById("funnel-tooltip").hidden=true;
    const canvas=document.getElementById("funnel-chart");canvas.width=canvas.width;
    settingsRecord=null;settingsDraft=null;settingsSaving=false;
    for(const field of Object.values(settingsFields))field.value="";
    renderSettingsDraft();resetLoadMetrics();lastHealthPoll=-Infinity;
  }
  setInterval(pollLoad,2000);
  setInterval(refreshVersion,30000);
  document.addEventListener("visibilitychange",()=>{
    if(document.hidden){reads.invalidate("health");loadPrev=null;return;}
    refreshVersion();pollLoad(true);
  });
  refreshVersion();

  var timer;
  qEl.addEventListener("input", function () {
    clearTimeout(timer);reads.invalidate("users");userOffset=0;rowsEl.replaceChildren();usersPrev.disabled=usersNext.disabled=true;document.getElementById("total").textContent="Loading users…";
    timer=setTimeout(()=>{if(window.__adminOk)loadUsers();},250);
  });
  userSortEl?.addEventListener("change", function () {
    clearTimeout(timer);reads.invalidate("users");userOffset=0;rowsEl.replaceChildren();usersPrev.disabled=usersNext.disabled=true;document.getElementById("total").textContent="Loading users…";
    if(window.__adminOk)loadUsers();
  });
  usersPrev.onclick=()=>{if(!usersPageState.previous)return;userOffset=Math.max(0,userOffset-USER_PAGE_SIZE);rowsEl.replaceChildren();loadUsers();};
  usersNext.onclick=()=>{if(!usersPageState.next)return;userOffset+=USER_PAGE_SIZE;rowsEl.replaceChildren();loadUsers();};
  document.getElementById("refresh").addEventListener("click",()=>{clearTimeout(timer);loadUsers();});
  var funnelDays = document.getElementById("funnel-days");
  if (funnelDays) funnelDays.addEventListener("change", function () {
    funnelData=null;funnelChart.days=[];document.getElementById("funnel-legend").replaceChildren();document.getElementById("funnel-rows").replaceChildren();
    document.getElementById("funnel-totals").textContent="Loading funnel…";const canvas=document.getElementById("funnel-chart");canvas.width=canvas.width;
    loadAnalytics().catch(function (e) { document.getElementById("funnel-totals").textContent="Funnel unavailable.";say(e.message); });
  });
  var createTestBtn = document.getElementById("create-test-user");
  createTestBtn.addEventListener("click", function () {
    const epoch=reads.epoch;
    createTestBtn.disabled = true;
    say("");
    api("POST", "/admin/users/test-user").then(function (b) {
      clearTimeout(timer);qEl.value = b.user.username;userOffset=0;
      say("Created test user " + b.user.username + " (" + b.user.email + "). Use Login as... to play as them.", true);
      return loadUsers();
    }).catch(function(e){if(epoch===reads.epoch&&e.name!=="AbortError")say(e.message);})
      .finally(function(){if(epoch===reads.epoch)createTestBtn.disabled=false;});
  });
  if (localAccess) startDashboard();
  else session("GET", "").then(function (response) {
    if (response.ok) startDashboard();
    else showRemoteGate();
  }).catch(function () { showRemoteGate(); });
})();
