import {APPROVED_STORY_ROUTE} from "./shared/workshop-approved-plan.js";
import {TRAVIS_CAR_PHASES,DOCKSIDE_PHASES,travisSceneMission,revisedOpeningLoaded,workshopMissingPins,workshopReadiness,workshopErrorTarget} from "./shared/workshop-dashboard-state.js";

const api = "/__story-workshop";
const byId = (id) => document.getElementById(id);
const list = byId("missionList");
const detail = byId("missionDetail");
const feedback = byId("feedback");
const search = byId("search");
const filter = byId("categoryFilter");
const saveButton = byId("save");
const reloadButton = byId("reload");
const newButton = byId("newMission");
const dialog = byId("createDialog");
let revision,catalog,meta,selected,baseline,sourceError=null;
let isDirty=false,savedItems=new Map(),peopleById=new Map(),npcChoices=[];
let busy = false;
let missionStatuses = new Map();

const dollars = (value) => new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", maximumFractionDigits: 0,
}).format(value);
const soloStep = (id, anchor) => ({
  id, type: "reach_zone", anchor, label: "Reach this location.",
});
function el(tag, classes, label) {
  const node = document.createElement(tag);
  if (classes) node.className = classes;
  if (label !== undefined) node.textContent = label;
  return node;
}
function button(label, action, { classes, disabled = false, title } = {}) {
  const node = el("button", classes, label);
  node.type = "button";
  node.disabled = disabled;
  if (title) node.title = title;
  node.addEventListener("click", action);
  return node;
}
const category = (key) => meta.categories[key] ?? key;
const person=id=>peopleById.get(id)??id;
const npcOptions=()=>npcChoices;
const dirty=()=>isDirty;
function status(text, level = "info") {
  feedback.textContent = text;
  feedback.dataset.level = level;
}
function controls() {
  saveButton.disabled=busy||!catalog||(!dirty()&&!sourceError);
  saveButton.textContent=sourceError?"Restore valid catalog":"Save changes";
  newButton.disabled=busy||!catalog||catalog.missions.length>=40;
  reloadButton.disabled=busy;
  search.disabled=filter.disabled=busy||!catalog;
  detail.inert=busy;list.inert=busy;
}
function recoveryWarning(){
  return "The source catalog is invalid: "+sourceError+". Showing the last playable catalog. Review any edits and explicitly restore a valid file, or repair the original manually.";
}
function updateLocationWarning(){
  const unplaced=workshopMissingPins(catalog,meta),warning=byId("locationWarning");
  warning.hidden=!unplaced.length;
  warning.textContent=unplaced.length?"Place missing pins in Map Editor → Story Mode: "+unplaced.map(key=>Object.hasOwn(meta.anchors,key)?meta.anchors[key]:key).join(", ")+". Start a fresh playtest to load changed pins.":"";
}
function renderLiveCaption(){
  byId("routeLiveView").querySelector("p").textContent=sourceError?
    "Invalid source file. This editable recovery draft starts from the last playable catalog. Restore only after reviewing it.":
    dirty()?"Unsaved draft preview. The approved plan badges still reflect the saved catalog. Save and start a fresh playtest to use the draft.":
    revisedOpeningLoaded(meta)?"Saved catalog and loaded map. Choose a card to edit; a fresh playtest uses saved changes.":
    "Saved catalog and earlier Wake Up Broke. Choose a card to edit; a fresh playtest uses saved changes.";
}
function edit({refreshList=false}={}){
  if(!catalog)return;
  isDirty=baseline!==JSON.stringify(catalog);
  status(sourceError?recoveryWarning():dirty()?"Unsaved changes.":"",sourceError?"error":"info");
  controls();updateLocationWarning();renderLiveCaption();
  if(refreshList)renderList();
  scheduleRoute();
}
function records() {
  return [
    {
      id: meta.wake.id, category: catalog.wake.category, kind: "opening",
      title: catalog.wake.copy["wake.title"] ?? meta.wake.english["wake.title"] ?? "Wake Up Broke",
    },
    ...catalog.missions.map((mission) => ({ ...mission, kind: "story" })),
    ...meta.legacy.map((mission) => ({ ...mission, kind: "legacy" })),
  ];
}
function refreshApprovedStatus(){
  missionStatuses=workshopReadiness(catalog,meta);
  for(const badge of byId("storyRoute").querySelectorAll("[data-plan-live-id]")){
    const id=badge.dataset.planLiveId;
    const label=id==="wake_up_broke"?(revisedOpeningLoaded(meta)?"Playable":"Planned revision"):missionStatuses.get(id)??"Planned";
    badge.classList.toggle("is-playable",label==="Playable");
    badge.textContent=label;
  }
  renderLiveCaption();
}
function renderApprovedRoute() {
  const selectors = byId("planIslands");
  const route = byId("storyRoute");
  for (const [index, island] of APPROVED_STORY_ROUTE.entries()) {
    const name = island.name + " (" + island.missions.length + ")";
    const panel = el("section", "plan-island");
    panel.id = "plan-" + island.id;
    panel.hidden = index !== 0;
    const heading = el("h3", "", island.name);
    heading.id = panel.id + "-heading";
    panel.setAttribute("aria-labelledby", heading.id);
    const choose = button(name, () => {
      for (const group of route.children) group.hidden = group !== panel;
      for (const sibling of selectors.children) sibling.setAttribute("aria-pressed", String(sibling === choose));
    });
    choose.setAttribute("aria-pressed", String(index === 0));
    choose.setAttribute("aria-controls", panel.id);
    selectors.append(choose);
    const cards = el("ol", "route-cards plan-cards");
    for (const [step, mission] of island.missions.entries()) {
      const card = el("li", "route-card");
      const rank = island.id !== "vice-key" ? String(step + 1).padStart(2, "0")
        : step === 0 ? "Opening" : "Mission " + step;
      const title = el("h4", "plan-name", rank + " · " + mission.name);
      const state = mission.revision ? "Planned revision" : "Planned";
      const status = el("span", "badge plan-status", state);
      if (mission.liveId) status.dataset.planLiveId = mission.liveId;
      const places = el("p", "plan-stops", mission.stops.join(" → "));
      card.append(title, status, el("p", "route-deps", mission.kind), places, el("p", "plan-beat", mission.beat));
      cards.append(card);
    }
    panel.append(heading, el("p", "subtle", island.note), cards);
    route.append(panel);
  }
}
function initRouteViews() {
  const planTab = byId("routePlanTab");
  const liveTab = byId("routeLiveTab");
  function showPlan(plan) {
    byId("routePlanView").hidden = !plan;
    byId("routeLiveView").hidden = plan;
    planTab.setAttribute("aria-pressed", String(plan));
    liveTab.setAttribute("aria-pressed",String(!plan));
    if(!plan&&routeDirty)renderRoute();
  }
  planTab.addEventListener("click", () => showPlan(true));
  liveTab.addEventListener("click", () => showPlan(false));
  renderApprovedRoute();
}
// Display-only labels for the opening's code-owned beats and legacy contracts.
const openingStops = {
  take: ["Jake Blue Stilt", "Take Jake's Caminbro"],
  redban: ["Redban Marina", "Bring the Caminbro to Redban"],
  bob: ["Redban Marina", "Talk to Bob"],
};
const menuPlaces = {
  TRAILER_HOUSE: "Trailer Row",
  VICE_KEY_HOTEL: "Vice Key Hotel",
  NORTH_LOOP_HOUSE: "North Loop",
  SURF_SHOP: "South Beach Loop Surf Shop",
  SOUTH_LOOP_HOUSE: "South Loop",
  PARKWAY_DINER: "Seagrape Diner",
};
function chooseMission(id, fromRoute = false) {
  if(busy||!catalog)return;
  selected = id;
  if (fromRoute) search.value = filter.value = "";
  renderList();
  renderDetail();
  if (fromRoute) detail.querySelector("h2")?.focus();
}
function routeStops(item) {
  if (item.kind === "opening") {
    return [
      { place: "Travis's trailer", action: "Opening Corsa crash" },
      ...meta.wake.steps.filter((step) => !(revisedOpeningLoaded(meta) && ["intro", "cutscene"].includes(step.kind))).map((step) => {
        const [place, action] = openingStops[step.id] ?? [
          "Story location", catalog.wake.copy[step.label] ?? meta.wake.english[step.label] ?? step.id,
        ];
        return { place, action };
      }),
    ];
  }
  return [
    ...(item.steps ?? []).map((step) => ({
      place: (item.kind === "legacy" ? menuPlaces[step.anchor] : meta.anchors[step.anchor]) ?? "Location not set",
      action: (travisSceneMission(item) && TRAVIS_CAR_PHASES.find(({ id }) => id === step.id)?.action)
        || (item.id==="dockside_drop"&&DOCKSIDE_PHASES.find(({id})=>id===step.id)?.action)
        || (step.modifiers?.curbsideHandoff ? "Park for a handoff" : step.modifiers?.driveThrough ? "Drive through checkpoint" : step.type === "interaction" ? "Interact on foot" : step.type === "choice" ? "Make a choice"
        : step.role === "ride" ? "Keep " + (person(step.passenger?.npcId) ?? "passenger") + " aboard"
        : step.modifiers?.escort ? "Escort the repair vehicle"
        : step.role === "pickup" ? "Pick up " + (person(step.passenger?.npcId) ?? "passenger")
        : step.role === "dropoff" ? "Drop off " + (person(step.passenger?.npcId) ?? "passenger")
        : step.mode === "vehicle" ? "Drive to checkpoint" : "Reach checkpoint"),
      unplaced: !(item.kind === "legacy" ? menuPlaces[step.anchor] : meta.anchors[step.anchor])
        || (meta.unplacedAnchors ?? []).includes(step.anchor)
        || step.options?.some(({ route }) => route?.anchor && (meta.unplacedAnchors ?? []).includes(route.anchor)),
    })),
  ];
}
function renderRoute() {
  if(!catalog||byId("routeLiveView").hidden)return;
  routeDirty=false;
  const readiness=dirty()?workshopReadiness(catalog,meta):missionStatuses;
  const items = records();
  const titles = new Map(items.map(({ id, title }) => [id, title]));
  const story = byId("liveRoute");
  const side = byId("sideRoute");
  const mainCards = [], sideCards = [];
  for (const item of items) {
    const legacy = item.kind === "legacy";
    const index = mainCards.length;
    const card = el("li", "route-card");
    card.dataset.routeMission = item.id;
    const rank = item.kind === "opening" ? "Opening" : "Mission " + index;
    const name = legacy ? item.title : rank + " · " + item.title;
    const heading = el("h3");
    heading.append(button(name, () => chooseMission(item.id, true), { classes: "route-title", title: "Open mission details" }));
    const after = item.requires?.map((id) => titles.get(id) ?? id).join(" + ");
    const depText = legacy ? "Optional contract" : item.kind === "opening" ? "Story start"
      : after ? "After " + after + (item.id === "dockside_drop" ? " and a brief wait for Redban’s text" : "") : "No prerequisite";
    const stops = el("ol", "route-stops", undefined);
    stops.setAttribute("aria-label", item.title + " stops");
    for (const { place, action, unplaced } of routeStops(item)) {
      const stop = el("li", "route-stop");
      stop.append(el("span", "route-place", place));
      if (unplaced) stop.append(el("span", "route-unplaced", "Unplaced"));
      stop.append(el("span", "route-action", action));
      stops.append(stop);
    }
    card.append(heading, el("p", "route-deps", depText));
    const ready=readiness.get(item.id),draft=dirty()&&item.kind!=="legacy"&&
      (savedItems.get(item.id)!==JSON.stringify(item.kind==="opening"?catalog.wake:catalog.missions.find(m=>m.id===item.id))||ready!==missionStatuses.get(item.id));
    if(draft)card.append(el("p","route-unplaced",ready==="Playable"?"Draft · ready by route/pin checks, not saved":"Draft · "+(ready??"not saved")));
    else if(ready&&ready!=="Playable")card.append(el("p","route-unplaced",ready));
    card.append(stops);
    (legacy ? sideCards : mainCards).push(card);
  }
  story.replaceChildren(...mainCards);
  side.replaceChildren(...sideCards);
  side.closest("details").hidden = !sideCards.length;

}
let routeQueued=false,routeDirty=true;
function scheduleRoute(){
  routeDirty=true;
  if(routeQueued||byId("routeLiveView").hidden)return;
  routeQueued=true;
  requestAnimationFrame(()=>{routeQueued=false;if(routeDirty)renderRoute();});
}
function renderList() {
  const items = records();
  const query = search.value.trim().toLowerCase();
  list.replaceChildren();
  let visible = 0;
  let storyIndex = 0;
  for (const item of items) {
    const isLegacy = item.kind === "legacy";
    const rank = isLegacy ? "-" : item.kind === "opening" ? "00" : String(++storyIndex).padStart(2, "0");
    const from = item.giver ? item.giverName ?? person(item.giver.npcId) : "";
    if (filter.value && filter.value !== item.category) continue;
    if (query && ![item.title, from, item.id].join(" ").toLowerCase().includes(query)) continue;
    visible++;
    const row = el("li");
    const select = button("", () => chooseMission(item.id), { classes: "mission-link" });
    select.dataset.missionId = item.id;
    select.setAttribute("aria-current", item.id === selected ? "true" : "false");
    const summary = el("span");
    summary.append(el("strong", "", item.title), el("small", "", [
      category(item.category), isLegacy ? "Reference only" : from || (item.kind === "opening" ? "Opening" : ""),
    ].filter(Boolean).join(" · ")));
    select.append(el("span", "number", rank), summary);
    row.append(select);
    list.append(row);
  }
  byId("count").textContent = visible + " of " + items.length + " entries";
  if (!visible) list.append(el("li", "subtle", "No missions match."));
}
function labeled(label, input, { hint, full } = {}) {
  const wrap = el("label", full ? "control full" : "control");
  wrap.append(el("span", "", label), input);
  if (hint) wrap.append(el("small", "", hint));
  return wrap;
}
function field(label, value, set, options = {}) {
  const { textarea = false, type = "text", maxLength, min, max, required = false, readOnly = false } = options;
  const input = el(textarea ? "textarea" : "input");
  if (!textarea) input.type = type;
  if (maxLength !== undefined) input.maxLength = maxLength;
  if (min !== undefined) input.min = String(min);
  if (max !== undefined) input.max = String(max);
  if (type === "number") input.step = "1";
  input.required = required;
  input.readOnly = readOnly;
  input.disabled = !!options.disabled;
  input.autocomplete = "off";
  input.value = value ?? "";
  if (type === "text" || textarea) input.spellcheck = !!options.spellcheck;
  if (options.pattern) input.pattern = options.pattern;
  if (set) input.addEventListener("input", () => {
    set(type === "number" ? (input.value === "" ? undefined : input.valueAsNumber) : input.value);
    edit({ refreshList: options.refreshList });
  });
  return labeled(label, input, options);
}
function choice(label, value, options, set, config = {}) {
  const input = el("select");
  for (const [key, name] of options) {
    const option = el("option", "", name);
    option.value = key;
    input.append(option);
  }
  input.value = value ?? "";
  input.disabled = !!config.disabled;
  input.addEventListener("change", () => {
    set(input.value);
    edit({ refreshList: config.refreshList });
    if (config.rerender) renderDetail();
  });
  return labeled(label, input, config);
}
function header(title, badge, subtitle) {
  const group = el("div");
  const line = el("div", "detail-head");
  const heading = el("h2", "", title);
  heading.tabIndex = -1;
  line.append(heading, el("span", "badge", badge));
  group.append(line, el("p", "subtle", subtitle));
  return group;
}
function section(label, help) {
  const group = el("section", "section");
  group.append(el("h3", "", label));
  if (help) group.append(el("p", "hint", help));
  return group;
}
function renderDetail() {
  detail.replaceChildren();
  if (!catalog) return;
  const item = records().find((row) => row.id === selected);
  if (!item) return;
  if (item.kind === "opening") return renderWake(item);
  if (item.kind === "legacy") return renderLegacy(item);
  return renderStory(catalog.missions.find((mission) => mission.id === item.id));
}
function renderWake(item) {
  detail.append(header(item.title, "Editable script", "Opening cutscene · In-game story start · " + dollars(meta.wake.reward)));
  const settings = el("div", "grid");
  settings.append(
    choice("Category", catalog.wake.category, Object.entries(meta.categories),
      (value) => { catalog.wake.category = value; }, { refreshList: true }),
    field("Mission ID", item.id, null, { readOnly: true }),
  );
  detail.append(settings);
  const english = meta.wake.english;
  function copyField(key, title, multiline = true) {
    const tokens = [...new Set(english[key].match(/\$\{\w+\}/g) ?? [])].join(", ");
    return field(title, catalog.wake.copy[key] ?? english[key], (value) => {
      if (value === english[key]) delete catalog.wake.copy[key];
      else catalog.wake.copy[key] = value;
    }, { textarea: multiline, full: multiline, required: true, maxLength: 900, spellcheck: true, refreshList: key === "wake.title",
      hint: tokens ? "Keep " + tokens + " in this text." : undefined });
  }
  const opening = section("Opening dialogue", "The timing, speaker and camera cues are part of the cutscene. Its text is editable here.");
  const openingGrid = el("div", "grid");
  const shown = new Set(["wake.title", "wake.briefing"]);
  for (const [time, speaker, key] of meta.wake.cues) {
    shown.add(key);
    openingGrid.append(copyField(key, time + "s · " + person(speaker)));
  }
  opening.append(openingGrid);
  const objectives = section("Story objectives", "Wake Up Broke’s cutscene, car theft and dialogue triggers stay in code.");
  const objectiveGrid = el("div", "grid");
  objectiveGrid.append(copyField("wake.title", "Mission title", false), copyField("wake.briefing", "Briefing"));
  for (const [index, step] of meta.wake.steps.entries()) {
    for (const [key, suffix] of [[step.label, "objective"], [step.line, "dialogue"]]) {
      if (!key || shown.has(key)) continue;
      shown.add(key);
      objectiveGrid.append(copyField(key, (index + 1) + " · " + person(step.npcId) + " · " + suffix));
    }
  }
  objectives.append(objectiveGrid);
  const more = el("details", "section");
  more.append(el("summary", "", "Other opening text"));
  const otherGrid = el("div", "grid");
  for (const key of Object.keys(english)) {
    if (!shown.has(key)) otherGrid.append(copyField(key, key.replace(/^wake\./, "")));
  }
  more.append(otherGrid);
  detail.append(opening, objectives, more);
}
function renderLegacy(item) {
  detail.append(header(item.title, "Reference only", "Legacy menu contract · " + dollars(item.reward.cash)));
  const info = section("Briefing", item.briefing);
  const fields = section("Contract parameters", "This menu contract is visible for reference, but isn’t edited by the Story Workshop.");
  fields.append(el("pre", "", JSON.stringify(item, null, 2)));
  detail.append(info, fields);
}
function prerequisites(mission) {
  const fieldset = el("fieldset", "fieldset full");
  fieldset.append(el("legend", "", "Requires completion of"));
  const checks = el("div", "checks");
  const candidates = records().slice(0, catalog.missions.indexOf(mission) + 1);
  for (const { id, title } of candidates) {
    const label = el("label");
    const input = el("input");
    input.type = "checkbox";
    input.checked = mission.requires.includes(id);
    input.addEventListener("change", () => {
      if (input.checked) mission.requires.push(id);
      else mission.requires = mission.requires.filter((key) => key !== id);
      edit();
    });
    label.append(input, el("span", "", title));
    checks.append(label);
  }
  fieldset.append(checks);
  return fieldset;
}
function focusStep(index, label) {
  const steps = detail.querySelectorAll(".step");
  const target = steps[index];
  if (!target) return;
  (label && [...target.querySelectorAll("button")].find((node) => !node.disabled && node.textContent === label) || target).focus();
}
function addMissionStep(mission, type) {
  const ids = new Set(mission.steps.map((step) => step.id));
  let n = 1;
  while (ids.has("step_" + n)) n++;
  const step = soloStep("step_" + n, Object.keys(meta.anchors)[0]);
  if (type === "interaction") {
    step.type = "interaction";
    step.anchor = Object.keys(meta.anchors).find(key => key.startsWith("VENUE_") && !(meta.unplacedAnchors ?? []).includes(key)) ?? step.anchor;
    step.mode = "foot";
    step.label = "Speak to the mission contact.";
    step.interaction = { action: "talk", npcId: mission.giver.npcId };
  } else if (type === "choice") {
    step.type = "choice";
    step.label = "What do you choose?";
    step.options = [{ id: "first", label: "First option" }, { id: "second", label: "Second option" }];
  }
  mission.steps.push(step);
  edit();
  renderDetail();
  focusStep(mission.steps.length - 1);
}
function toggleField(label, checked, set, { disabled = false, hint = "" } = {}) {
  const row = el("div", "checks full");
  const toggle = el("label", "control");
  const input = el("input");
  input.type = "checkbox";
  input.checked = checked;
  input.disabled = disabled;
  input.addEventListener("change", () => { set(input.checked); edit(); });
  toggle.append(input, el("span", "", label));
  row.append(toggle);
  if (hint) row.append(el("small", "hint", hint));
  return row;
}
function renderStory(mission) {
  const sceneLocked = travisSceneMission(mission);
  detail.append(header(mission.title, "Editable mission", "Story mission · Phone offer"));
  const overview = el("div", "grid");
  const messageHint = 'Use ${cash} for reward' + (mission.id === "dockside_drop" ? ' and ${car} for the assigned car.' : '.');
  overview.append(
    field("Title", mission.title, (value) => { mission.title = value; },
      { required: true, maxLength: 80, refreshList: true, spellcheck: true }),
    choice("Category", mission.category, Object.entries(meta.categories),
      (value) => { mission.category = value; }, { refreshList: true }),
    choice("Mission giver", mission.giver.npcId, npcOptions(), (value) => { mission.giver.npcId = value; }, { refreshList: true }),
    field("Reward ($)", mission.reward.cash, (value) => { mission.reward.cash = value; },
      { type: "number", min: 0, max: 100000, required: true }),
    ...(mission.reward.debtCash !== undefined ? [
      field("Debt to settle ($)", mission.reward.debtCash, null, { readOnly: true,
        hint: "Fixed story debt, separate from base payout. Settlement grants the authored trailer as your story home." }),
    ] : []),
    field("Mission ID", mission.id, null, { readOnly: true, hint: "Stable ID used by prerequisites and saved progress." }),
    field("Version", mission.version, (value) => { mission.version = value; }, { type: "number", readOnly: sceneLocked, required: true, min: 1 }),
    prerequisites(mission),
    field("SMS preview", mission.preview, (value) => { mission.preview = value; },
      { full: true, required: true, maxLength: 200, spellcheck: true, hint: messageHint }),
    field("SMS briefing", mission.briefing, (value) => { mission.briefing = value; },
      { textarea: true, full: true, required: true, maxLength: 900, spellcheck: true }),
  );
  detail.append(overview);
  if (sceneLocked) detail.append(el("p", "hint section", "The four scene beats stay in order for the garage and Travis’s departure. Edit the wording here and move the pins in Map Editor."));
  const steps = section("Ordered steps", "Use arrival steps for drives, and interaction steps for real people or props. Set outdoor pins in Map Editor → Story Mode; venue doors follow their buildings.");
  const rows = el("div", "step-list");
  for (const [index, step] of mission.steps.entries()) rows.append(stepEditor(mission, step, index));
  steps.append(rows);
  const actions = el("div", "actions");
  actions.style.marginTop = ".65rem";
  if (!sceneLocked) actions.append(
    button("+ Step", () => addMissionStep(mission, "reach_zone"), { disabled: mission.steps.length >= 12 }),
    button("+ Interaction", () => addMissionStep(mission, "interaction"), { disabled: mission.steps.length >= 12 }),
    button("+ Choice", () => addMissionStep(mission, "choice"), { disabled: mission.steps.length >= 12 }),
  );
  if (mission.id !== "dockside_drop" && !sceneLocked) {
    const dependents = catalog.missions.filter((item) => item.requires.includes(mission.id));
    actions.append(button("Remove mission", () => {
      if (!window.confirm('Remove "' + mission.title + '" from the draft catalog?')) return;
      catalog.missions.splice(catalog.missions.indexOf(mission), 1);
      selected = meta.wake.id;
      edit({ refreshList: true });
      renderDetail();
    }, { classes: "danger", disabled: dependents.length > 0, title: dependents.length ? "Remove references from dependent missions first." : "" }));
  }
  steps.append(actions);
  detail.append(steps);
}
function optional(target, key, value) {
  if (value === undefined || value === "") delete target[key];
  else target[key] = value;
}
function modify(step, key, value) {
  if (value !== undefined) (step.modifiers ??= {})[key] = value;
  else if (step.modifiers) {
    delete step.modifiers[key];
    if (!Object.keys(step.modifiers).length) delete step.modifiers;
  }
}
function changeRoute(option, key, value) {
  if (value === undefined || value === "") {
    if (!option.route) return;
    delete option.route[key];
    if (!Object.keys(option.route).length) delete option.route;
  } else (option.route ??= {})[key] = value;
}
function choiceOptions(mission, step, index) {
  const box = el("section", "section");
  box.append(el("h3", "", "Player options"),
    el("p", "hint", "Two to four options. Routes affect only the immediately following arrival or interaction."));
  const nextType = mission.steps[index + 1]?.type;
  const canRoute = ["reach_zone", "interaction"].includes(nextType);
  const routeLocations = Object.entries(meta.anchors)
    .filter(([key]) => nextType === "interaction" || !key.startsWith("VENUE_"));
  const list = el("div", "step-list");
  for (const [i, option] of step.options.entries()) {
    const row = el("fieldset", "fieldset");
    row.append(el("legend", "", "Option " + (i + 1)));
    const fields = el("div", "grid");
    fields.append(
      field("Option ID", option.id, (value) => { option.id = value; },
        { required: true, maxLength: 48, pattern: "[a-z][a-z0-9_]{0,47}" }),
      field("Option label", option.label, (value) => { option.label = value; },
        { required: true, maxLength: 160, spellcheck: true }),
    );
    if (canRoute || option.route) {
      fields.append(
        choice("Next location override", option.route?.anchor, [["", "Use next step location"], ...routeLocations],
          (value) => changeRoute(option, "anchor", value)),
        field("Bonus cash ($)", option.route?.bonusCash, (value) => changeRoute(option, "bonusCash", value),
          { type: "number", min: 0, max: 5000, hint: "Added to the base reward on success." }),
        field("Raise wanted level on next step", option.route?.startWantedStars,
          (value) => changeRoute(option, "startWantedStars", value),
          { type: "number", min: 1, max: 5, hint: "Leave blank for no change." }),
        toggleField("Next step requires losing wanted level", !!option.route?.requireWantedClear,
          (value) => changeRoute(option, "requireWantedClear", value ? true : undefined)),
      );
      if (!canRoute) fields.append(el("p", "hint full", "Move an arrival or interaction after this choice, or clear its route settings before saving."));
    }
    const actions = el("div", "actions");
    actions.append(button("Remove option", () => {
      step.options.splice(i, 1);
      edit();
      renderDetail();
      focusStep(index);
    }, { classes: "danger", disabled: step.options.length <= 2 }));
    row.append(fields, actions);
    list.append(row);
  }
  box.append(list, button("+ Option", () => {
    const ids = new Set(step.options.map((option) => option.id));
    let n = 1;
    while (ids.has("option_" + n)) n++;
    step.options.push({ id: "option_" + n, label: "New option" });
    edit();
    renderDetail();
    focusStep(index);
  }, { disabled: step.options.length >= 4 }));
  return box;
}
function stepEditor(mission, step, index) {
  const isChoice = step.type === "choice";
  const isInteraction = step.type === "interaction";
  const isCurbside = Boolean(step.modifiers?.curbsideHandoff);
  const venueBound = step.anchor.startsWith("VENUE_");
  const sceneLocked = travisSceneMission(mission);
  const node = el("div", "step");
  node.tabIndex=-1;node.dataset.stepId=step.id;
  const heading = el("div", "step-head");
  const actions = el("div", "actions");
  function shift(delta, label) {
    const to = index + delta;
    if (to < 0 || to >= mission.steps.length) return;
    mission.steps.splice(index, 1);
    mission.steps.splice(to, 0, step);
    edit();
    renderDetail();
    focusStep(to, label);
  }
  actions.append(
    button("↑ Up", () => shift(-1, "↑ Up"), { disabled: sceneLocked || index === 0, title: "Move step earlier" }),
    button("↓ Down", () => shift(1, "↓ Down"), { disabled: sceneLocked || index === mission.steps.length - 1, title: "Move step later" }),
    button("Remove", () => {
      mission.steps.splice(index, 1);
      edit();
      renderDetail();
      focusStep(Math.min(index, mission.steps.length - 1));
    }, { classes: "danger", disabled: sceneLocked || mission.steps.length <= 1 }),
  );
  heading.append(el("h3", "", "Step " + (index + 1) + " · " + (isChoice ? "Player choice" : isInteraction ? "Interaction" : isCurbside ? "Curbside handoff" : "Reach location")), actions);
  const fields = el("div", "grid");
  fields.append(
    field("Objective text", step.label, (value) => { step.label = value; },
      { full: true, required: true, maxLength: 240, spellcheck: true }),
    field("Step ID", step.id, (value) => { step.id = value; },
      { required: true, readOnly: sceneLocked, maxLength: 48, pattern: "[a-z][a-z0-9_]{0,47}" }),
    choice("Location", step.anchor, Object.entries(meta.anchors)
      .filter(([key]) => isChoice || isInteraction || !key.startsWith("VENUE_")), value => {
        step.anchor = value;
        if (value.startsWith("VENUE_")) step.mode = "foot";
      }, { disabled: sceneLocked, rerender: true }),
    choice("How to arrive", step.mode, isInteraction || venueBound
      ? [["foot", "On foot"]]
      : isCurbside ? [["vehicle", "In a vehicle"]]
      : isChoice ? [["", "Any"], ["foot", "On foot"]]
        : [["", "Any"], ["foot", "On foot"], ["vehicle", "In a vehicle"], ["swim", "Swimming"]], (value) => {
      const vehicleFields = ["vehicleModel", "vehiclePaint", "vehicleKind", "role", "passenger"];
      if (value !== "vehicle" && (vehicleFields.some((key) => Object.hasOwn(step, key)) || step.modifiers?.escort || step.modifiers?.repairedEscortCar)) {
        if (!window.confirm("Changing arrival mode clears the car, passenger and escort/test-drive settings on this step. Continue?")) return;
        for (const key of vehicleFields) delete step[key];
        modify(step, "escort", undefined);
        modify(step, "repairedEscortCar", undefined);
      }
      if (value !== "vehicle") modify(step, "driveThrough", undefined);
      optional(step, "mode", value);
    }, { disabled: sceneLocked || isInteraction || isCurbside || venueBound, rerender: true }),
  );
  const special = step.role || step.passenger || step.modifiers?.escort || step.modifiers?.repairedEscortCar
    || step.modifiers?.depotCab || step.modifiers?.docksideStage || step.modifiers?.travisStage;
  if (!isChoice && !isInteraction) fields.append(toggleField(
    "Curbside handoff (stop in the arrival bay)", isCurbside,
    enabled => {
      modify(step, "curbsideHandoff", enabled ? true : undefined);
      if (enabled) {
        modify(step, "driveThrough", undefined);
        step.interaction ??= { action: "receive", npcId: mission.giver.npcId };
      } else delete step.interaction;
      // Re-render once toggleField edits the draft, refreshing type-specific
      // fields without exposing incompatible passenger/escort settings.
      queueMicrotask(renderDetail);
    }, { disabled: sceneLocked || step.mode !== "vehicle" || (!isCurbside && !!special), hint: "Requires a real parking approach; the contact walks to the stopped car." }
  ));
  if (!isChoice && !isInteraction) fields.append(toggleField(
    "Drive through without stopping", !!step.modifiers?.driveThrough || step.role === "ride",
    enabled => modify(step, "driveThrough", enabled ? true : undefined),
    { disabled: sceneLocked || step.mode !== "vehicle" || isCurbside || !!step.role
      || !!step.modifiers?.depotCab || !!step.modifiers?.docksideStage || !!step.modifiers?.travisStage,
      hint: "Use for route checkpoints instead of parking arrivals." }
  ));
  if (isChoice || isInteraction || isCurbside) {
    const getInteraction = () => (step.interaction ??= { action: "talk" });
    const npcList = [["", "Mission giver"], ...npcOptions(), ...(meta.additionalPassengers ?? []).map(({ id, name }) => [id, name])];
    const currentActor = step.interaction?.npcId;
    if (currentActor && !npcList.some(([id]) => id === currentActor)) npcList.push([currentActor, currentActor]);
    fields.append(
      choice("Interaction action", step.interaction?.action ?? "", [
        ...(!isCurbside ? [["", "Default"]] : []), ["talk", "Talk"], ["receive", "Receive item"], ["deliver", "Deliver item"], ["inspect", "Inspect"],
      ], value => {
        if (!value) delete step.interaction;
        else {
          getInteraction().action = value;
          if (value !== "deliver") delete getInteraction().cargoAfter;
        }
      }, { rerender: true, disabled: sceneLocked }),
      choice("Interaction NPC", step.interaction?.npcId ?? "", npcList,
        value => optional(getInteraction(), "npcId", value), { disabled: sceneLocked }),
      field("NPC message", step.interaction?.line, value => optional(getInteraction(), "line", value),
        { maxLength: 140, full: true, spellcheck: true, disabled: sceneLocked, hint: "Optional, one short message." }),
      ...(step.interaction?.action === "deliver" ? [toggleField("Receive return cargo in this handoff", !!step.interaction.cargoAfter,
        enabled => optional(getInteraction(), "cargoAfter", enabled ? true : undefined), { disabled: sceneLocked })] : []),
    );
  }
  if (!isChoice && !isInteraction) fields.append(
    choice("Vehicle class", step.vehicleKind, [["", "Any"], ["roadCar", "Road car"]], (value) => optional(step, "vehicleKind", value),
      { disabled: sceneLocked || step.mode !== "vehicle" }),
    choice("Specific vehicle model", step.vehicleModel, [["", "Any"], ...meta.cars.map((id) => [id, id])],
      (value) => { optional(step, "vehicleModel", value); if (!value) delete step.vehiclePaint; },
      { disabled: sceneLocked || step.mode !== "vehicle", rerender: true }),
    field("Exact vehicle paint", step.vehiclePaint, (value) => optional(step, "vehiclePaint", value ? value.toLowerCase() : value),
      { pattern: "#[a-f0-9A-F]{6}", disabled: sceneLocked || !step.vehicleModel, hint: "Optional #RRGGBB." }),
    choice("Passenger action", step.role, [["", "None"], ["pickup", "Pick up"], ["ride", "Keep aboard"], ["dropoff", "Drop off"]], (value) => {
      optional(step, "role", value);
      if (value) {
        step.passenger ??= { npcId: mission.giver.npcId };
        if (value !== "ride") modify(step, "driveThrough", undefined);
      } else delete step.passenger;
    }, { disabled: sceneLocked || isCurbside || step.mode !== "vehicle", rerender: true }),
    choice("Passenger", step.passenger?.npcId, [["", "None"], ...npcOptions(),
      ...(meta.additionalPassengers ?? []).map(({ id, name }) => [id, name])], (value) => {
      if (value) step.passenger = { npcId: value };
      else delete step.passenger;
    }, { disabled: sceneLocked || isCurbside || !step.role }),
    toggleField("Escort the mission vehicle to this checkpoint", !!step.modifiers?.escort,
      (value) => modify(step, "escort", value ? true : undefined),
      { disabled: sceneLocked || isCurbside || step.mode !== "vehicle", hint: "Uses the escort mechanic, not a physical tow." }),
    ...(step.modifiers?.repairedEscortCar || mission.steps.some((item) => item.modifiers?.escort) ? [
      toggleField("Require the actual repaired escort car", !!step.modifiers?.repairedEscortCar,
        (value) => modify(step, "repairedEscortCar", value ? true : undefined),
        { disabled: sceneLocked || isCurbside || step.mode !== "vehicle", hint: "Use at a test-drive checkpoint after the escort." }),
    ] : []),
  );
  fields.append(
    field("Time limit (seconds)", step.modifiers?.timeLimitSec, (value) => modify(step, "timeLimitSec", value),
      { type: "number", disabled: sceneLocked, min: 1, max: 7200, hint: "Leave blank for untimed." }),
    field("Late payout (%)", step.modifiers?.latePayoutPercent, (value) => modify(step, "latePayoutPercent", value),
      { type: "number", disabled: sceneLocked, min: 0, max: 99, hint: "Timed final step only. Blank means timeout fails the job." }),
    field("Raise wanted level to", step.modifiers?.startWantedStars, (value) => modify(step, "startWantedStars", value),
      { type: "number", disabled: sceneLocked, min: 1, max: 5, hint: "Leave blank for no scripted pursuit." }),
    choice("Police condition", step.modifiers?.requireWantedClear ? "lose" : step.modifiers?.failIfWanted ? "clean" : "",
      [["", "None"], ["lose", "Lose wanted level before progressing"], ["clean", "Fail if wanted"]],
      (value) => { modify(step, "requireWantedClear", value === "lose" ? true : undefined);
        modify(step, "failIfWanted", value === "clean" ? true : undefined); }, { disabled: sceneLocked }),
  );
  node.append(heading, fields);
  if (isChoice) node.append(choiceOptions(mission, step, index));
  return node;
}
async function request(options = {}) {
  const rsp=await fetch(api,{cache:"no-store",signal:AbortSignal.timeout(15000),...options});
  const data = await rsp.json().catch(() => null);
  if (!rsp.ok) {
    const message=rsp.status===409?(data?.error??"The catalog changed on disk.")+" Reload data to start from the current version.":
      rsp.status===404?"Start the local mission playtest server to use Mission Workshop.":data?.error??"Mission Workshop could not load or save the catalog.";
    const error=new Error(message);error.status=rsp.status;throw error;
  }
  if (!data?.catalog || !data?.meta || !data.revision) throw new Error("The mission catalog response is incomplete.");
  return data;
}
function update(payload){
  ({revision,catalog,meta}=payload);sourceError=payload.sourceError??null;
  baseline=JSON.stringify(catalog);isDirty=false;
  savedItems=new Map([[meta.wake.id,JSON.stringify(catalog.wake)],...catalog.missions.map(m=>[m.id,JSON.stringify(m)])]);
  peopleById=new Map([...meta.npcs,...(meta.additionalPassengers??[])].map(({id,name})=>[id,name]));
  npcChoices=meta.npcs.map(({id,name})=>[id,name]);
  refreshApprovedStatus();updateLocationWarning();
  const previous = filter.value;
  filter.replaceChildren();
  for (const [key, label] of [["", "All categories"], ...Object.entries(meta.categories)]) {
    const option = el("option", "", label);
    option.value = key;
    filter.append(option);
  }
  filter.value = Object.hasOwn(meta.categories, previous) ? previous : "";
  if (!records().some((row) => row.id === selected)) selected = meta.wake.id;
  renderList();
  renderDetail();
  scheduleRoute();
}
async function load() {
  if (busy) return;
  busy = true;
  controls();
  status("Loading the mission catalog…");
  try {
    update(await request());
    status(sourceError?recoveryWarning():"",sourceError?"error":"info");
  } catch (error) {
    status(error.message, "error");
  } finally {
    busy = false;
    controls();
  }
}
async function save() {
  if(busy||!catalog||(!dirty()&&!sourceError))return;
  if(sourceError&&!window.confirm("Restore a valid catalog over the malformed source file? The original invalid bytes will be backed up before replacing the file with the reviewed draft. Cancel to repair the original manually instead."))return;
  const invalid = detail.querySelector("input:invalid, textarea:invalid, select:invalid");
  if (invalid) {
    if (invalid.closest("details")) invalid.closest("details").open = true;
    invalid.reportValidity();
    return;
  }
  busy = true;
  controls();
  status("Validating and saving…");
  let errorTarget=null;
  try {
    const payload=await request({
      method:"PUT",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({revision,catalog,...(sourceError?{recover:true}:{})}),
    });
    update(payload);
    status(payload.recoveryBackup?"Restored. Original invalid bytes backed up beside the catalog at "+payload.recoveryBackup+". Start a fresh playtest to use these changes.":"Saved. Start a fresh playtest to use these changes.");
  }catch(error){
    if(error.status===400)errorTarget=workshopErrorTarget(error.message,catalog,meta);
    status(error.name==="TimeoutError"?"Save confirmation timed out. The draft is retained. Reload the disk revision before retrying.":error.message,"error");
  }finally{
    busy=false;controls();
    if(errorTarget&&records().some(row=>row.id===errorTarget.missionId)){
      chooseMission(errorTarget.missionId,true);
      if(errorTarget.stepId){
        [...detail.querySelectorAll(".step")].find(step=>step.dataset.stepId===errorTarget.stepId)?.focus();
      }
      const invalid=detail.querySelector("input:invalid,textarea:invalid,select:invalid");
      if(invalid){if(invalid.closest("details"))invalid.closest("details").open=true;invalid.reportValidity();}
    }
  }
}
search.addEventListener("input", () => { if (catalog) renderList(); });
filter.addEventListener("change", () => { if (catalog) renderList(); });
saveButton.addEventListener("click", save);
reloadButton.addEventListener("click", () => {
  if (!dirty() || window.confirm("Reload the saved catalog and discard unsaved changes?")) load();
});
newButton.addEventListener("click", () => {
  if(busy||!catalog)return;
  byId("createForm").reset();
  byId("createError").textContent = "";
  dialog.showModal();
});
byId("cancelCreate").addEventListener("click", () => dialog.close());
byId("createForm").addEventListener("submit", (event) => {
  event.preventDefault();
  if(busy||!catalog||catalog.missions.length>=40)return;
  const id = byId("newId").value.trim();
  const title = byId("newTitle").value.trim();
  if (!title) { byId("createError").textContent = "Enter a mission title."; return; }
  if((meta.reservedMissionIds??[]).includes(id)){byId("createError").textContent="That ID is reserved for an existing menu or generated mission.";return;}
  if(records().some(row=>row.id===id)){byId("createError").textContent="That mission ID already exists.";return;}
  catalog.missions.push({
    id, version: 1, category: "story", title, giver: { npcId: meta.npcs[0].id },
    requires: [catalog.missions.at(-1)?.id ?? meta.wake.id], briefing: "I have a job for you.",
    preview: "A new job.", reward: { cash: 0 }, steps: [soloStep("arrive", Object.keys(meta.anchors)[0])],
  });
  selected = id;
  search.value = filter.value = "";
  dialog.close();
  edit({ refreshList: true });
  renderDetail();
  detail.querySelector("h2")?.focus();
});
window.addEventListener("beforeunload", (event) => {
  if (!dirty()) return;
  event.preventDefault();
  event.returnValue = "";
});
initRouteViews();
load();
