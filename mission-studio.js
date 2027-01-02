import { appendPresentation } from "./game3d/mission-presentation-editor.js";
import { presentObjective } from "./shared/mission-presentation.js";
import { currentLanguage, makeUiTranslator, translateStaticUi } from "./shared/ui-locale.js";
import { viceKeyText } from "./game3d/vice-key-mission-i18n.js";
import { STUDIO_COPY } from "./mission-studio-copy.js";
import { docksideSessionKey } from "./game3d/dockside-session.js";
import { CATCH_CARD, CATCH_ID, CATCH_COPY, CATCH_COPY_KEY, CATCH_BOAT, CATCH_PLANE, readCatchRoute, normalizeCatchCopy } from "./shared/catch-day-studio.js";
import { getVehicleSpec } from "./shared/vehicle-catalog.js";

const locale = currentLanguage();
const t = makeUiTranslator(STUDIO_COPY);
const storyText = text => viceKeyText(text, locale);
const byId = id => document.getElementById(id);
const frame = byId("missionStudioGame");
const missionList = byId("mission");
const timeline = byId("timeline");
const beats = byId("beats");
const branches = byId("branches");
const status = byId("status");
const testActions = ["wreck", "lose", "expire", "abandon"];
const config = window.__GAME_CONFIG__;
let cards = [], mission = null, index = 0, selection = Object.create(null);
let live = null, busy = false, connected = false, pollEpoch = 0;
let viewTime = null, connectBy = Infinity;
const scenario = byId("scenario");
const backend = (config?.missionStudioMount || "") + "/__mission-studio/";
const tokenKey = docksideSessionKey(config);
const readCatchCopy=()=>{try{return normalizeCatchCopy(JSON.parse(localStorage.getItem(CATCH_COPY_KEY)));}catch{return normalizeCatchCopy();}};
let catchCopy=readCatchCopy(), pendingCatchCopy=null;
document.documentElement.lang = locale === "pt" ? "pt-BR" : locale;
translateStaticUi(document.body, t, locale);
document.title = "Turbo Vice | " + t("Mission Studio");

function feedback(message, error = false) {
  status.textContent = message;
  status.dataset.error = String(error);
}
function setControls() {
  timeline.disabled = !connected || busy || !!mission?.blocked || (mission?.steps.length ?? 0) < 2;
  byId("prev").disabled = !connected || busy || !!mission?.blocked || index < 1;
  byId("next").disabled = !connected || busy || !!mission?.blocked || index >= (mission?.steps.length ?? 0) - 1;
  byId("retry").disabled = !connected || busy || !!mission?.blocked || !mission;
  byId("apply").disabled = !connected || busy;
  missionList.disabled = busy;
  for (const b of beats.children) b.disabled = !connected || busy || !!mission?.blocked;
  for (const select of branches.querySelectorAll("select")) select.disabled = !connected || busy || !!mission?.blocked;
  for (const action of testActions) {
    byId(action).disabled = !connected || busy ||
      (action === "abandon" ? live?.run?.status !== "active" || !live?.step : !live?.actions?.[action]);
  }
}
function settings() {
  frame.contentWindow?.postMessage({ type: "mission-studio:view",
    time: viewTime, sky: byId("sky").value, fast: byId("graphics").value === "fast" }, location.origin);
}
function inspect(view) {
  live = view;
  const dl = byId("inspect");
  const definition = (label, value) => {
    const dt = document.createElement("dt"), dd = document.createElement("dd");
    dt.textContent = t(label);
    dd.textContent = value === null || value === undefined || value === "" ? "—" : String(value);
    return [dt, dd];
  };
  const { run, step, phase, speaker, player, vehicle, catchView } = view ?? {};
  if(playing)frame.contentWindow?.postMessage({type:"mission-studio:catch",view:catchView??null},location.origin);
  const words = { active: "Active", succeeded: "Completed", failed: "Failed", abandoned: "Abandoned",
    foot: "On foot", vehicle: "In vehicle", choice: "Choice", interaction: "Interaction", reach_zone: "Reach zone", intro: "Intro" };
  const describe = key => words[key] ? t(words[key]) : key;
  const trigger = [run?.objective?.curbside ? t("Curbside handoff") : describe(step?.type ?? run?.objective?.kind), step?.anchor, describe(step?.mode)]
    .filter(Boolean).join(" · ");
  const fmt = Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  dl.replaceChildren(
    ...definition("Status", [describe(run?.status), run?.failureReason].filter(Boolean).join(" · ")),
    ...definition("Objective", run?.objective?.label ? storyText(run.objective.label) : null),
    ...definition("Trigger", trigger),
    ...definition("Venue", (step?.venue ?? run?.objective?.venue)?.type),
    ...definition("Time remaining", Number.isFinite(run?.remainingSec) ? run.remainingSec + " s" : null),
    ...definition("Phase", phase),
    ...definition("NPC", speaker ?? run?.objective?.passenger?.name ?? run?.objective?.interaction?.speaker?.name ?? run?.objective?.interaction?.npcId ?? run?.objective?.npcId),
    ...definition("Vehicle", vehicle?.modelId),
    ...(catchView ? definition("Cargo", catchView.cargo+" / 3 parcels") : []),
    ...definition("Health", player?.hp === undefined ? null : fmt.format(player.hp)),
    ...definition("Cash", player?.money === undefined ? null : "$" + fmt.format(player.money)),
    ...definition("Wanted stars", player?.wanted),
  );
  for (const [i, button] of Array.from(beats.children).entries()) {
    button.dataset.live = String(run?.missionId === mission?.id && run.stepIndex === i && run.status === "active");
  }
  setControls();
}
function render() {
  const steps = mission?.steps ?? [];
  timeline.max = String(Math.max(0, steps.length - 1));
  timeline.value = String(index);
  timeline.setAttribute("aria-valuetext", steps[index] ? storyText(steps[index].label) : "");
  beats.replaceChildren(...steps.map((step, i) => {
    const button = document.createElement("button"), badge = document.createElement("b");
    button.type = "button";
    badge.textContent = String(i + 1).padStart(2, "0");
    button.append(badge, document.createTextNode(storyText(step.label)));
    button.setAttribute("aria-current", i === index ? "step" : "false");
    button.addEventListener("click", () => void jump(i));
    return button;
  }));
  branches.replaceChildren();
  for (const step of steps.slice(0, index)) {
    if (!step.options?.length) continue;
    const label = document.createElement("label"), name = document.createElement("span"), select = document.createElement("select");
    name.textContent = storyText(step.label);
    for (const option of step.options) select.add(new Option(storyText(option.label), option.id));
    select.value = selection[step.id] ?? step.options[0].id;
    select.addEventListener("change", () => { selection[step.id] = select.value; void jump(index); });
    label.append(name, select);
    branches.append(label);
  }
  inspect(live);
}
async function read(endpoint, command) {
  const token = sessionStorage.getItem(tokenKey);
  const res = await fetch(backend + endpoint, {
    cache: "no-store", signal: AbortSignal.timeout(5000), credentials: "same-origin",
    ...(command ? { method: "POST", body: JSON.stringify(command) } : {}),
    headers: { ...(command ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: "Bearer " + token } : {}) },
  });
  if (!res.ok && res.headers.get("content-type")?.includes("text/plain")) throw new Error(await res.text());
  let result;
  try { result = await res.json(); } catch { throw { code: "disconnected" }; }
  if (!res.ok) throw result;
  return result;
}
function message(error) {
  if (error?.code === "catch_route") return error.detail;
  if (error?.code === "missing_anchor") return t("Cannot load this beat. Missing map marker:") + " " + error.detail;
  if (error?.code === "no_safe_spawn") return t("No safe spawn near the marker:") + " " + error.detail;
  if (error?.code === "vehicle_setup") return t("Could not set up the checkpoint vehicle.") + " " + error.detail;
  if (error?.code === "busy") return t("Mission state is busy. Try again in a moment.");
  if (error?.code === "finish_transition") return t("Finish leaving the interior or respawning first.");
  if (!error?.code || ["disconnected","world_unavailable","not_ready"].includes(error.code)) {
    return t("Could not connect. Reload once the local server is running.");
  }
  return t("This action is unavailable at the current beat.");
}
async function command(body, done) {
  if (!connected || busy) return;
  busy = true;
  const epoch = ++pollEpoch;
  setControls();
  try {
    const result = await read("control", body);
    if (epoch !== pollEpoch) return;
    inspect(result.state);
    if (body.action === "scenario") viewTime = body.time;
    if (body.action === "jump") {
      viewTime = null;
      byId("time").value = "";
      byId("hp").value = result.state.player.hp;
      byId("cash").value = result.state.player.money;
      byId("wanted").value = result.state.player.wanted;
    }
    settings();
    const objective = result.state?.run?.objective;
    const checkpointHint = body.action === "jump" && objective?.curbside
      ? "Checkpoint loaded. Park and stop for the handoff."
      : body.action === "jump" && objective?.venue
      ? "Checkpoint loaded. Enter the venue and interact with the objective."
      : body.action === "jump" && ["interaction", "choice"].includes(objective?.kind)
        ? "Checkpoint loaded. Approach and interact with the objective."
        : done;
    feedback(t(checkpointHint));
    frame.contentWindow?.focus();
  } catch (error) { if (epoch === pollEpoch) feedback(message(error), true); }
  finally { if (epoch === pollEpoch) { busy = false; setControls(); } }
}
async function jump(to) {
  const step = mission?.steps[to];
  if (!step || !connected || busy || mission.blocked) return;
  index = to;
  render();
  feedback(t("Starting checkpoint…"));
  const draft=mission.id===CATCH_ID;
  const body={action:"jump",missionId:mission.id,stepId:step.id,choices:{...selection},
    ...(draft?{route:readCatchRoute(localStorage),copy:readCatchCopy()}:{} )};
  if(JSON.stringify(body).length>8192){
    feedback("This draft exceeds the local checkpoint request’s 8 KB budget. Remove unused plane waypoints or shorten dialogue.",true);
    return;
  }
  await command(body,draft?"Checkpoint loaded. Follow Travis and bring Luana alongside the parcels."
    :"Checkpoint loaded. Drive or walk into the objective to continue.");
}

let source, baseline, playing = false, session = 0, timer;
const number = i => String(i + 1).padStart(2, "0");
function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function action(text, click) {
  const button = element("button", text);
  button.onclick = click;
  return button;
}
function dirty() {
  return Boolean(pendingCatchCopy)||source && JSON.stringify(source.catalog) !== baseline;
}
function editorControls() {
  const changed = dirty();
  byId("save").disabled = busy || !changed;
  byId("discard").disabled = busy || !changed;
  byId("play").disabled = busy || !mission || mission.enabled === false || changed;
  byId("editor").inert = busy;
  missionList.disabled = busy;
  for (const button of byId("sequence").querySelectorAll("button")) button.disabled = changed || mission?.enabled === false;
}
function buildCards(id) {
  const { meta, catalog } = source;
  const wake = { ...meta.wake.english, ...catalog.wake.copy };
  cards = [
    { id: meta.wake.id, title: wake["wake.title"], briefing: wake["wake.briefing"],
      steps: meta.wake.steps.map(s => ({ ...s, label: wake[s.label] })) },
    ...catalog.missions, ...meta.generated, ...meta.legacy.filter(m => m.trigger.type === "menu"), CATCH_CARD,
  ];
  missionList.replaceChildren(...cards.map((card, i) => new Option(
    number(i) + "  " + card.title + (card.enabled === false ? " (" + t("Disabled") + ")" : card.studioDraft ? " (Studio draft)" : ""), card.id)));
  if (cards.some(m => m.id === id)) missionList.value = id;
  pickMission();
}
async function loadSource(save = false) {
  busy = true;
  editorControls();
  feedback(save ? "Saving story…" : "Loading story…");
  try {
    if(save&&pendingCatchCopy){
      localStorage.setItem(CATCH_COPY_KEY,JSON.stringify(pendingCatchCopy));
      catchCopy=readCatchCopy();pendingCatchCopy=null;
      if(JSON.stringify(source.catalog)===baseline) {
        transcript();feedback("Studio draft dialogue saved in this browser.");return;
      }
    }
    const response = await fetch("/__mission-editor", { cache: "no-store", signal: AbortSignal.timeout(15000),
      ...(save ? { method:"PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ revision: source.revision, catalog: source.catalog }) } : {}) });
    const data = await response.json();
    if (!response.ok || data.sourceError) throw new Error(data.error || data.sourceError || "Story unavailable.");
    source = data;
    baseline = JSON.stringify(data.catalog);
    buildCards(mission?.id || new URLSearchParams(location.search).get("mission"));
    byId("editor").hidden = false;
    feedback(save ? "Saved. Playtest to try the updated story." : "");
  } catch (error) { feedback(error.message, true); }
  finally { busy = false; editorControls(); }
}
function npc(id) {
  return [...source.meta.npcs, ...source.meta.additionalPassengers].find(n => n.id === id)?.name || id;
}
function currentVehicles() {
  if(mission.id===CATCH_ID)return {steps:Object.fromEntries(CATCH_CARD.steps.map(s=>[s.id,
    [{id:CATCH_BOAT,role:"Player boat",paints:["#1e8d9e"]},{id:CATCH_PLANE,role:"Travis’s plane",paints:["#ffcc80"]}]]))};
  return source.meta.vehicles.jobs[mission.id];
}
function resolved(text) {
  return text?.replaceAll("${cash}", "$" + mission.reward?.cash.toLocaleString("en-US"))
    .replaceAll("${car}", currentVehicles()?.car ?? "${car}");
}
function copyChanged() {
  feedback(dirty() ? "Unsaved changes · Save before playtesting." : "");
  overview();
  editorControls();
}
function overview() {
  const { meta } = source, script = meta.script;
  if (mission.id === meta.wake.id) {
    const key = meta.wake.steps[0].label;
    mission.steps[0].label = source.catalog.wake.copy[key] ?? meta.wake.english[key];
  }
  const summary = byId("summary"), sequence = byId("sequence");
  const details = element("dl");
  function fact(label, value) {
    if (value) details.append(element("dt", label), element("dd", value));
  }
  fact("Giver", mission.giverName || npc(mission.giver?.npcId));
  const requires = meta.activeRequires?.[mission.id] ?? mission.requires;
  fact("Requires", requires?.map(id => cards.find(m => m.id === id)?.title || id).join(", "));
  if (mission.reward?.cash != null) fact("Reward", "$" + mission.reward.cash.toLocaleString("en-US"));
  const delivery = mission.steps.find(s => s.modifiers?.docksideStage === "delivery");
  if (delivery) {
    fact("Companion", "Travis · loads the crate and rides shotgun");
    fact("Pursuit", script.waves.length + " biker waves · " + delivery.modifiers.timeLimitSec + " s");
    fact("Fails if", "Driver or van lost, cargo destroyed, or time runs out");
  }
  summary.replaceChildren(element("h2", mission.title), element("p", resolved(mission.briefing)), details);
  if(mission.studioDraft) {
    const route=element("a","Edit route in Map Editor → Stories");
    route.href="/map-editor.html?story=catch_of_the_day";route.target="_blank";route.rel="noopener";
    summary.append(element("p","Studio draft only. Route and dialogue are saved in this browser.","hint"),route);
  }
  if (mission.enabled === false) summary.append(element("p", t("Disabled in the story. You can still edit its text here."), "hint"));
  sequence.replaceChildren();
  mission.steps.forEach((step, i) => {
    const row = element("article"), head = element("div", null, "pickrow");
    head.append(element("strong", number(i) + "  " + (meta.anchors[step.anchor] || step.anchor || "Opening")),
      action("▶ Play from here", () => play(i)));
    const mods = step.modifiers || {};
    const tags = [step.mode === "foot" ? "On foot" : null, step.role, npc(step.passenger?.npcId),
      npc(step.interaction?.npcId), step.interaction?.action, mods.timeLimitSec && mods.timeLimitSec + " s",
      mods.requireWantedClear && "Lose wanted level", mods.failIfWanted && "Stay clean", mods.escort && "Escort"];
    row.append(head, element("p", resolved(presentObjective(step, { elapsed: 0 }).label)));
    const vehicles = currentVehicles()?.steps[step.id] ?? [];
    const names = vehicles.map(v => [v.role, (source.meta.vehicles.models[v.id]??getVehicleSpec(v.id))?.name].filter(Boolean).join(" · "));
    row.append(element("small", [...names, ...tags].filter(Boolean).join(" · ")));
    if (mods.docksideStage === "load") {
      row.append(element("p", "Stop the van. Travis carries the crate, loads it and boards in " + script.loadMs / 1000 + " s.", "hint"));
    }
    if (step === delivery) {
      const rules = element("ul");
      rules.append(element("li", "Bikers fire at the van. Travis shoots visible attackers from the passenger seat."));
      script.waves.forEach((w, j) => rules.append(element("li", "Wave " + (j + 1) + " · " + w.traveled +
        " m driven or under " + w.remaining + " m left" + (j ? ", after the previous wave clears and cooldown ends." : "."))));
      rules.append(element("li", "Escape or defeat the bikers. Stop in the delivery zone for " + script.unloadMs / 1000 + " s to unload."));
      row.append(rules);
    }
    sequence.append(row);
  });
}
const messageTypes = {
  sms: ["SMS", "M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2ZM10 5h4m-3 14h2"],
  offer: ["Offer", "M3 7h18v13H3zM9 7V4h6v3M3 12h18m-9-1v3"],
  objective: ["Objective", "M5 22V3m0 1h14l-3 5 3 5H5"],
  dialogue: ["Dialogue", "M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6 4V6a2 2 0 0 1 2-2ZM8 10h8m-8 4h5"],
  choice: ["Choice", "M12 21v-7L5 7m0 5V5h7m0 9 7-7m-5-2h5v7"],
  briefing: ["Briefing", "M5 3h14v18H5zM9 8h6m-6 4h6m-6 4h4"],
};
function messageBadge(type) {
  const [name, path] = messageTypes[type];
  const badge = element("span", name, "message-type");
  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("aria-hidden", "true");
  const shape = document.createElementNS(icon.namespaceURI, "path");
  shape.setAttribute("d", path);
  icon.append(shape);
  badge.prepend(icon);
  return badge;
}
function avatar(id) {
  const name = npc(id);
  const initials = name.split(/\s+/).slice(0, 2).map(word => word[0]).join("").toUpperCase();
  const node = element("span", initials, "cast-face");
  node.title = name;
  const portrait = source.meta.npcs.find(person => person.id === id)?.portrait;
  if (portrait) {
    const img = element("img");
    img.alt = name;
    img.onerror = () => { node.textContent = initials; };
    img.src = "/" + portrait;
    node.replaceChildren(img);
  }
  return node;
}
let openVehicle, preview;
function closeVehicle() {
  if (openVehicle) openVehicle.open = false;
  openVehicle = null;
  preview?.dispose();
  preview = null;
}
function vehicleCard({ id, role, paints }) {
  const spec = source.meta.vehicles.models[id] ?? (mission.id===CATCH_ID&&id ? getVehicleSpec(id) : null);
  const card = element(spec ? "details" : "div", null, "vehicle-card");
  const summary = element(spec ? "summary" : "span");
  const icon = element("span", spec?.category === "motorcycle" ? "🏍" : "🚗");
  icon.setAttribute("aria-hidden", "true");
  summary.append(icon, element("b", spec?.name ?? role));
  card.append(summary);
  if (!spec) return card;
  for (const paint of paints) {
    const swatch = element("span", null, "paint");
    swatch.style.backgroundColor = paint;
    swatch.title = paint;
    summary.append(swatch);
  }
  summary.append(element("small", role));
  const stats = element("dl");
  for (const [key, value] of [
    ["Model", id], ["Class", spec.category], ["Paint", paints.join(" / ") || "Player choice"],
    ["Appraisal", "$" + spec.price.toLocaleString("en-US")], ["Health", spec.maxHp + " HP"],
    ["Top speed", Math.round(spec.maxSpeed * 3.6) + " km/h"], ["Acceleration", +spec.accel.toFixed(2) + " m/s²"],
  ]) stats.append(element("dt", key), element("dd", value));
  const body = element("div", null, "vehicle-spec");
  const view = element("div");
  const hint = element("small", "Drag to rotate");
  view.append(hint);
  body.append(view, stats);
  card.append(body);
  card.ontoggle = async () => {
    if (!card.open || !card.isConnected || playing) {
      if (openVehicle === card) closeVehicle();
      return;
    }
    closeVehicle();
    openVehicle = card;
    const canvas = element("canvas");
    canvas.setAttribute("aria-label", spec.name + " · Drag to rotate");
    hint.textContent = "Loading model…";
    view.replaceChildren(canvas, hint);
    try {
      const { dealerPreview } = await import("./game3d/dealer-preview.js");
      if (openVehicle !== card || !card.open || !canvas.isConnected) return;
      preview = dealerPreview(canvas);
      preview.show(id, paints[0]);
      hint.textContent = paints.length > 1 ? "Drag to rotate · First paint shown" : "Drag to rotate";
    } catch {
      if (openVehicle !== card) return;
      preview?.dispose();
      preview = null;
      canvas.hidden = true;
      hint.textContent = "3D preview unavailable";
    }
  };
  return card;
}
function transcript() {
  closeVehicle();
  const { meta, catalog } = source, script = meta.script;
  const list = byId("transcript"), filter = byId("filter").value;
  const catchDraft=mission.id===CATCH_ID;
  const editable = catchDraft || catalog.missions.includes(mission);
  const travis = mission.id === "get_travis_a_car";
  const giver = mission.giver?.npcId;
  const wake = mission.id === meta.wake.id;
  let count = 0;
  list.replaceChildren();
  function line(type, who, detail, value, write, { limit = 240, phone = false, related, step } = {}) {
    if (value == null) return;
    const order = number(count++);
    if (filter && filter !== type && !(filter === "phone" && phone)) return;
    const row = element("article"), head = element("div", null, "pickrow");
    row.dataset.type = type;
    const faces = element("div", null, "cast");
    if (who) faces.append(avatar(who));
    if (related && related !== who) faces.append(avatar(related));
    const caption = element("div", null, "message-heading");
    const speaker = who ? npc(who) : "";
    const label = [messageTypes[type][0], speaker, detail].filter(Boolean).join(" · ");
    caption.append(element("span", order, "line-order"), messageBadge(type));
    if (speaker) caption.append(element("strong", speaker));
    if (detail) caption.append(element("small", detail));
    head.append(caption);
    const copy = element("p", resolved(value));
    row.append(faces, head, copy);
    if (step) for (const vehicle of currentVehicles()?.steps[step.id] ?? []) row.append(vehicleCard(vehicle));
    if (write && (editable || wake)) {
      const edit = action("Edit", () => {
        if (row.querySelector("textarea")) { transcript(); return; }
        const field = element("textarea");
        field.value = value;
        field.rows = 3;
        field.maxLength = limit;
        field.setAttribute("aria-label", label);
        field.oninput = () => {
          write(field.value);
          copy.textContent = resolved(field.value);
          copyChanged();
        };
        edit.textContent = "Done";
        row.insertBefore(field, copy);
        if (currentVehicles()?.car) {
          const insert = action("+ Vehicle name", () => {
            if (field.value.length - (field.selectionEnd - field.selectionStart) + 6 > limit) return;
            field.setRangeText("${car}", field.selectionStart, field.selectionEnd, "end");
            field.dispatchEvent(new Event("input"));
            field.focus();
          });
          insert.title = "Insert ${car} · " + currentVehicles().car;
          row.insertBefore(insert, copy);
        }
        field.focus();
      });
      head.append(edit);
    } else head.append(element("small", "Scripted"));
    list.append(row);
  }
  if(catchDraft){
    line("briefing",null,"Studio draft",CATCH_CARD.briefing);
    const detail={launch:"Departure radio",castOff:"Cast off",splash1:"First splash",splash2:"Second splash",
      splash3:"Third splash",miss:"Missed approach",pickup:"Parcel recovered",reboard:"Boat left",finish:"Tied up"};
    for(const [key,[speaker]] of Object.entries(CATCH_COPY))line("dialogue",speaker,detail[key],
      (pendingCatchCopy??catchCopy)[key], value=>{(pendingCatchCopy??={...catchCopy})[key]=value;});
    mission.steps.forEach((s,i)=>line("objective",null,"Step "+(i+1),s.label,null,{step:s}));
  } else if (wake) {
    const wakeLine = (type, who, detail, key) => line(type, who, detail, catalog.wake.copy[key] ?? meta.wake.english[key],
      text => { catalog.wake.copy[key] = text; }, { limit: 900 });
    wakeLine("objective", null, "Opening", meta.wake.steps[0].label);
    for (const [time, who, key] of meta.wake.cues) wakeLine("dialogue", who, time + " s", key);
  } else {
    const phone = !travis && mission.trigger?.type !== "menu";
    const delay = mission.id === "dockside_drop" ? script.delayMs / 1000 + " s after handoff" : "";
    line(phone ? "sms" : "briefing", giver, phone ? delay : "Preview",
      mission.preview, v => mission.preview = v, { limit: 200, phone });
    line(phone ? "offer" : "briefing", giver, phone ? "Opened" : "", mission.briefing,
      v => mission.briefing = v, { limit: 900, phone });
    mission.steps.forEach((s, i) => {
      const stage = s.modifiers?.docksideStage;
      if (s.modifiers?.travisStage === "take") line("objective", "luana-caminos", "Approach · On foot", script.approach);
      const opening = presentObjective(s, { elapsed: 0 });
      line("objective", phone ? giver : null, "Step " + (i + 1) + (phone ? " · Phone" : ""),
        opening.label, v => {
          if (opening.presentationEvent) (s.presentation.objectives ??= {})[opening.presentationEvent] = v;
          else s.label = v;
        }, { phone, step: s, related: s.passenger?.npcId || s.interaction?.npcId });
      if (editable) appendPresentation(list, s, {
        index: i, filter, element, avatar, action, changed: copyChanged,
        refresh() { copyChanged(); transcript(); },
      });
      if (stage === "meet") script.intro.forEach(({ line: text, durationMs }, j) =>
        line("dialogue", "redban", durationMs / 1000 + " s", j ? text : mission.docksideDialogue?.intro ?? text,
          j ? null : v => (mission.docksideDialogue ??= {}).intro = v));
      if (stage === "load") line("dialogue", "travis-philips", "Loading", mission.docksideDialogue?.loading ?? script.loading,
        v => (mission.docksideDialogue ??= {}).loading = v);
      if (s.modifiers?.travisStage === "spray") line("sms", "travis-philips", "Respray receipt", script.respray, null, { phone: true });
      if (s.interaction?.line) line("dialogue", s.interaction.npcId || giver, "", s.interaction.line, v => s.interaction.line = v);
      for (const option of s.options || []) line("choice", null, option.id, option.label, v => option.label = v);
    });
    if (["martas_check_in", "taxi_hotel_run"].includes(mission.id)) {
      line("dialogue", "marta", "Start of drop-off leg", script.marta[0]);
      line("dialogue", "marta", "Fare complete", script.marta[2]);
      if (mission.id === "martas_check_in") line("sms", "nico-belic", "Taxi jobs unlocked in live play", script.taxi, null, { phone: true });
    }
    if (travis) line("dialogue", script.reaction.npcId, "Handoff", script.reaction.text);
  }
  if (!list.childElementCount) list.append(element("p", "No matching lines.", "hint"));
}
function pickMission() {
  mission = cards.find(card => card.id === missionList.value);
  index = 0;
  selection = Object.create(null);
  if (!playing) {
    overview();
    transcript();
    editorControls();
    for (const panel of document.querySelectorAll(".panel")) panel.scrollTop = 0;
    return;
  }
  render();
  if (mission?.blocked) feedback(t("Cannot load this beat. Missing map marker:") + " " + mission.blocked, true);
  else if (connected) void jump(0);
}
function showGame(active) {
  if (active) closeVehicle();
  playing = active;
  for (const id of ["playTimeline", "playActions", "game"]) byId(id).hidden = !active;
  for (const id of ["editor", "editorActions"]) byId(id).hidden = active;
}
function stop(reason = "") {
  ++session;
  ++pollEpoch;
  clearTimeout(timer);
  connected = busy = false;
  frame.removeAttribute("src");
  live = viewTime = null;
  showGame(false);
  buildCards(mission.id);
  feedback(reason, !!reason);
}
async function poll(run) {
  const epoch = pollEpoch;
  try {
    const view = await read("state");
    if (session !== run || busy || epoch !== pollEpoch) return;
    const first = !connected;
    connected = true;
    byId("loading").hidden = true;
    inspect(view);
    if (first) {
      settings();
      if (!mission.blocked) await jump(index);
    }
  } catch (error) {
    if (session !== run || epoch !== pollEpoch) return;
    const detail = frame.contentDocument?.querySelector("#loadingScreen.error #loadingErrorDetail")?.textContent;
    if (detail || connected || performance.now() > connectBy) stop(detail || message(error));
  } finally {
    if (session === run) timer = setTimeout(() => poll(run), connected ? mission?.id===CATCH_ID ? 160 : 1000 : 600);
  }
}
async function play(to) {
  if (busy || dirty() || playing || mission?.enabled === false) return;
  const run = ++session;
  busy = true;
  editorControls();
  feedback(t("Connecting to the game…"));
  try {
    const runtime = (await read("catalog")).missions;
    const card = runtime.find(m => m.id === mission.id);
    if (!card || card.steps[to]?.id !== mission.steps[to]?.id) throw new Error("Checkpoint changed. Reload the editor.");
    if (card.blocked) throw new Error(t("Cannot load this beat. Missing map marker:") + " " + card.blocked);
    cards = runtime;
    mission = card;
    index = to;
    missionList.replaceChildren(...cards.map((m, i) => new Option(number(i) + "  " + storyText(m.title), m.id)));
    missionList.value = mission.id;
    showGame(true);
    byId("loading").hidden = false;
    render();
    const gameUrl = new URL("/game.html", location.href);
    gameUrl.searchParams.set("lang", locale);
    if (config.missionStudioMount) gameUrl.searchParams.set("missionStudio", "1");
    frame.src = gameUrl.href;
    connectBy = performance.now() + 35_000;
    busy = false;
    missionList.disabled = true;
    void poll(run);
  } catch (error) {
    stop(error.message || message(error));
  }
}
byId("play").onclick = () => play(0);
byId("back").onclick = () => stop();
byId("filter").onchange = transcript;
byId("save").onclick = () => loadSource(true);
byId("discard").onclick = () => {
  if (!confirm("Discard unsaved changes across all missions?")) return;
  pendingCatchCopy=null;
  source.catalog = JSON.parse(baseline);
  buildCards(mission.id);
  feedback("");
};
window.addEventListener("beforeunload", event => {
  if (dirty()) { event.preventDefault(); event.returnValue = ""; }
});
missionList.addEventListener("change", pickMission);
timeline.addEventListener("change", () => void jump(Number(timeline.value)));
byId("prev").addEventListener("click", () => void jump(index - 1));
byId("next").addEventListener("click", () => void jump(index + 1));
byId("retry").addEventListener("click", () => void jump(index));
byId("graphics").addEventListener("change", settings);
byId("sky").addEventListener("change", settings);
scenario.addEventListener("submit", event => {
  event.preventDefault();
  const time = byId("time").value;
  void command({ action: "scenario", time: time === "" ? null : Number(time),
    hp: byId("hp").valueAsNumber, cash: byId("cash").valueAsNumber, wanted: byId("wanted").valueAsNumber },
  "Scenario applied.");
});
for (const action of testActions) byId(action).addEventListener("click", () => void command({ action }, "Test action applied."));
window.addEventListener("message", event => {
  if (event.origin === location.origin && event.source === frame.contentWindow &&
      event.data?.type === "mission-studio:ready") settings();
});
if (config?.missionStudio) {
  byId("studio").hidden = false;
  void loadSource();
} else byId("launch").hidden = false;
