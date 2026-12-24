import { currentLanguage, makeUiTranslator, translateStaticUi } from "./shared/ui-locale.js";
import { viceKeyText } from "./game3d/vice-key-mission-i18n.js";
import { STUDIO_COPY } from "./mission-studio-copy.js";
import { docksideSessionKey } from "./game3d/dockside-session.js";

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
  const { run, step, phase, speaker, player, vehicle } = view ?? {};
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
  let result;
  try { result = await res.json(); } catch { throw { code: "disconnected" }; }
  if (!res.ok) throw result;
  return result;
}
function message(error) {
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
  ++pollEpoch;
  setControls();
  try {
    const result = await read("control", body);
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
  } catch (error) { feedback(message(error), true); }
  finally { busy = false; setControls(); }
}
async function jump(to) {
  const step = mission?.steps[to];
  if (!step || !connected || busy || mission.blocked) return;
  index = to;
  render();
  feedback(t("Starting checkpoint…"));
  await command({ action: "jump", missionId: mission.id, stepId: step.id, choices: { ...selection } },
    "Checkpoint loaded. Drive or walk into the objective to continue.");
}

function pickMission() {
  mission = cards.find(card => card.id === missionList.value);
  index = 0;
  selection = Object.create(null);
  render();
  if (mission?.blocked) feedback(t("Cannot load this beat. Missing map marker:") + " " + mission.blocked, true);
  else if (connected) void jump(0);
}
async function poll() {
  const epoch = pollEpoch;
  try {
    const view = await read("state");
    if (!busy && epoch === pollEpoch) {
      const first = !connected;
      connected = true;
      byId("loading").hidden = true;
      inspect(view);
      if (first) {
        settings();
        if (!mission.blocked) await jump(index);
      }
    }
  } catch (error) {
    if ((connected || performance.now() > connectBy) && !busy && epoch === pollEpoch) {
      connected = false;
      setControls();
      feedback(message(error), true);
    }
  } finally {
    setTimeout(poll, connected ? 1000 : 600);
  }
}
async function start() {
  if (!config?.missionStudio) {
    byId("launch").hidden = false;
    return;
  }
  byId("studio").hidden = false;
  feedback(t("Connecting to the game…"));
  try {
    cards = (await read("catalog")).missions;
    if (!cards.length) throw { code: "world_unavailable" };
    for (const card of cards) missionList.add(new Option(storyText(card.title), card.id));
    pickMission();
    const gameUrl = new URL("/game.html", location.href);
    gameUrl.searchParams.set("lang", locale);
    if (config.missionStudioMount) gameUrl.searchParams.set("missionStudio", "1");
    frame.src = gameUrl.href;
    connectBy = performance.now() + 35_000;
    void poll();
  } catch (error) {
    feedback(message(error), true);
  }
}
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
void start();
