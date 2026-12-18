(function () {
  var API = (window.__GAME_CONFIG__ && window.__GAME_CONFIG__.apiUrl) || (location.port !== "5173" && location.origin !== "null" ? location.origin : "http://localhost:3001");
  var token = localStorage.getItem("vk_token");
  var localAccess = ["localhost", "127.0.0.1", "::1", "[::1]"].indexOf(location.hostname) !== -1;
  var rowsEl = document.getElementById("rows"), islandRowsEl = document.getElementById("island-rows"), msgEl = document.getElementById("msg");
  var qEl = document.getElementById("q");
  var settingsFields = {
    roomId: document.getElementById("setting-room"), maxPlayers: document.getElementById("setting-cap"),
    maxRooms: document.getElementById("setting-max-rooms"), db: document.getElementById("setting-db"),
    vehicles: document.getElementById("setting-vehicles"), colliders: document.getElementById("setting-colliders"),
    http: document.getElementById("setting-http"), ws: document.getElementById("setting-ws")
  };

  function toLanding() { location.replace("landing.html"); }
  if (!token && !localAccess) return toLanding();

  function say(t, ok) { msgEl.textContent = t || ""; msgEl.className = ok ? "ok" : ""; }
  function api(method, path, body) {
    return fetch(API + path, {
      method: method,
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (b) {
        if (r.status === 401 || r.status === 403) {
          if (r.status === 401) localStorage.removeItem("vk_token");
          if (!window.__adminOk) { toLanding(); return new Promise(function () {}); }
        }
        if (!r.ok) throw new Error(b.message || b.error || ("HTTP " + r.status));
        return b;
      });
    });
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
  function act(label, fn, cls) {
    return el("button", { type: "button", textContent: label, className: cls || "", onclick: function () {
      say("");
      Promise.resolve(fn()).then(load).catch(function (e) { say(e.message); });
    } });
  }

  function missionPicker(u) {
    var details = el("details", {}, [el("summary", { textContent: "Jump to mission" })]);
    var select = el("select", { ariaLabel: "Mission for " + u.username, disabled: true });
    var status = el("small", { textContent: "" });
    var path = "/admin/users/" + encodeURIComponent(u.id) + "/playtest-mission", choices;
    var button = el("button", { type: "button", textContent: "Start fresh", disabled: true });
    details.append(select, button, status);
    details.ontoggle = function () {
      if (!details.open) return;
      select.disabled = button.disabled = true;
      status.textContent = "Loading...";
      api("GET", path).then(function (data) {
        choices = data;
        select.replaceChildren(el("option", { value: "", textContent: "Select a mission" }));
        data.missions.forEach(function (m) {
          select.appendChild(el("option", { value: m.id, textContent: m.title }));
        });
        status.textContent = data.missions.length ? data.regionName : "No playable missions here.";
        select.disabled = !data.missions.length;
      }).catch(function (e) { status.textContent = e.message; });
    };
    select.onchange = function () {
      var mission = choices.missions.find(function (m) { return m.id === select.value; });
      button.disabled = !mission;
      status.textContent = mission && mission.vehicleModel ? "A matching vehicle is still required." : choices.regionName;
    };
    button.onclick = function () {
      var missionId = select.value;
      var mission = choices.missions.find(function (m) { return m.id === missionId; });
      if (!mission || !confirm("Clear the current mission and start " + mission.title + " for " + u.username + "? This playtest won't award permanent rewards.")) return;
      select.disabled = button.disabled = true;
      api("POST", path, { missionId: missionId, regionId: choices.regionId }).then(function (b) {
        say(b.queued ? mission.title + " will start when " + u.username + " joins " + choices.regionName + "."
          : "Started " + mission.title + " for " + u.username + ".", true);
      }).catch(function (e) { say(e.message); }).finally(function () { select.disabled = button.disabled = false; });
    };
    return details;
  }

  function renderRow(u, canJumpMissions) {
    var name = field(u.username, "name"), level = field(u.level, "num"), avatar = field(u.avatar, "mono"),
        mesh = field(u.playerMesh, "mono"), money = field(u.money, "num");
    var role = el("select", {}, [el("option", { value: "player", textContent: "player" }), el("option", { value: "admin", textContent: "admin" })]);
    role.value = u.role;
    var tr = el("tr", { className: u.banned ? "banned" : "" });
    function td(n) { var c = el("td"); c.appendChild(typeof n === "string" ? document.createTextNode(n) : n); tr.appendChild(c); return c; }
    td(String(u.id).slice(0, 8)).className = "id";
    var nameTd = td(name);
    if (u.online) nameTd.appendChild(el("span", { className: "on", textContent: " ●" }));
    td(u.email || "").className = "email";
    td(level); td(role); td(money); td(avatar); td(mesh);
    var statusTd = td(el("span", {
      className: "badge " + (u.banned ? "badge-banned" : "badge-ok"),
      textContent: u.banned ? "Banned" : "Active"
    }));
    if (u.banned && u.banReason) statusTd.appendChild(el("span", { className: "ban-reason", textContent: u.banReason }));
    td(u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : "-");
    var actions = el("td", { className: "actions" });
    var loginAs = el("button", { type: "button", textContent: "Login as...", className: "btn-primary", onclick: function () {
      if (!confirm("Login as " + u.username + "? This replaces your admin session in this browser.")) return;
      loginAs.disabled = true;
      say("");
      api("POST", "/admin/users/" + u.id + "/login-as").then(function (b) {
        localStorage.setItem("vk_token", b.token);
        location.href = b.user && !b.user.onboarded ? "setup.html" : "lobby.html";
      }).catch(function (e) { say(e.message); loginAs.disabled = false; });
    } });
    actions.appendChild(loginAs);
    actions.appendChild(act("Save", function () {
      return api("PATCH", "/admin/users/" + u.id, {
        username: name.value.trim(), level: Number(level.value), avatar: avatar.value.trim(),
        playerMesh: mesh.value.trim(), money: Number(money.value), role: role.value
      });
    }));
    if (u.banned) actions.appendChild(act("Unban", function () { return api("POST", "/admin/users/" + u.id + "/unban"); }, "btn-good"));
    else actions.appendChild(act("Ban", function () {
      var reason = prompt("Ban reason for " + u.username + "?");
      if (reason === null) return;
      return api("POST", "/admin/users/" + u.id + "/ban", { reason: reason });
    }, "btn-danger"));
    actions.appendChild(act("Kick", function () { return api("POST", "/admin/users/" + u.id + "/kick"); }));
    actions.appendChild(act("Logout", function () { return api("POST", "/admin/users/" + u.id + "/logout"); }));
    if (canJumpMissions) actions.appendChild(missionPicker(u));
    tr.appendChild(actions);
    return tr;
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
        say((r.enabled ? "Disabled " : "Enabled ") + r.name + ".");
      });
    }, r.enabled ? "btn-danger" : "btn-good"));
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
  function loadAnalytics() {
    var daysEl = document.getElementById("funnel-days");
    var rowsEl2 = document.getElementById("funnel-rows");
    if (!daysEl || !rowsEl2) return Promise.resolve();
    return api("GET", "/admin/analytics?days=" + daysEl.value).then(function (b) {
      document.getElementById("funnel-totals").textContent =
        funnelLine(b.totals, "Total (" + b.days + "d)");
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
    });
  }
  function load() {
    var q = encodeURIComponent(qEl.value.trim());
    return api("GET", "/admin/users?limit=200&q=" + q).then(function (b) {
      window.__adminOk = true;
      rowsEl.textContent = "";
      (b.users || []).forEach(function (u) { rowsEl.appendChild(renderRow(u, b.missionPlaytest === true)); });
      document.getElementById("total").textContent = "Total: " + (b.total != null ? b.total : (b.users || []).length);
    }).then(function () {
      return api("GET", "/admin/regions").then(function (regData) {
        if (!islandRowsEl) return;
        islandRowsEl.textContent = "";
        (regData.regions || []).forEach(function (r) { islandRowsEl.appendChild(renderIslandRow(r)); });
      });
    }).then(function () {
      return loadAnalytics();
    }).then(function () {
      return api("GET", "/admin/settings").then(function (settings) {
        Object.keys(settingsFields).forEach(function (k) {
          if (settingsFields[k]) settingsFields[k].value = settings[k] == null ? "" : settings[k];
        });
        document.getElementById("online").textContent = "Online: " + (settings.players != null ? settings.players : "?");
      });
    }).catch(function (e) { say(e.message); });
  }

  document.querySelectorAll('[role="tab"]').forEach(function (tab) {
    tab.addEventListener("click", function () {
      document.querySelectorAll('[role="tab"]').forEach(function (t) { t.setAttribute("aria-selected", String(t === tab)); });
      document.querySelectorAll('[role="tabpanel"]').forEach(function (panel) { panel.hidden = panel.id !== tab.getAttribute("aria-controls"); });
    });
  });
  document.getElementById("save-settings").addEventListener("click", function () {
    say("");
    var button = this;
    button.disabled = true;
    api("PATCH", "/admin/settings", {
      maxPlayers: Number(settingsFields.maxPlayers.value), maxRooms: Number(settingsFields.maxRooms.value)
    }).then(function () { say("Server settings saved."); return load(); })
      .catch(function (e) { say(e.message); })
      .then(function () { button.disabled = false; });
  });

  var timer;
  qEl.addEventListener("input", function () { clearTimeout(timer); timer = setTimeout(load, 250); });
  document.getElementById("refresh").addEventListener("click", load);
  var funnelDays = document.getElementById("funnel-days");
  if (funnelDays) funnelDays.addEventListener("change", function () {
    loadAnalytics().catch(function (e) { say(e.message); });
  });
  var createTestBtn = document.getElementById("create-test-user");
  createTestBtn.addEventListener("click", function () {
    createTestBtn.disabled = true;
    say("");
    api("POST", "/admin/users/test-user").then(function (b) {
      qEl.value = b.user.username;
      say("Created test user " + b.user.username + " (" + b.user.email + "). Use Login as... to play as them.", true);
      return load();
    }).catch(function (e) { say(e.message); })
      .then(function () { createTestBtn.disabled = false; });
  });
  load();
})();
