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
let revision, catalog, meta, selected, baseline;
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
const person = (id) => [...meta.npcs, ...(meta.additionalPassengers ?? [])].find((entry) => entry.id === id)?.name ?? id;
const npcOptions = () => meta.npcs.map(({ id, name }) => [id, name]);
const dirty = () => !!catalog && baseline !== JSON.stringify(catalog);
function status(text, level = "info") {
  feedback.textContent = text;
  feedback.dataset.level = level;
}
function controls() {
  saveButton.disabled = busy || !dirty();
  newButton.disabled = busy || !catalog || catalog.missions.length >= 40;
  reloadButton.disabled = busy;
  search.disabled = filter.disabled = busy && !catalog;
}
function edit({ refreshList = false } = {}) {
  if (feedback.dataset.level !== "error") {
    status(dirty() ? "Unsaved changes." : "");
  }
  controls();
  if (refreshList) renderList();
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
// Approved route plan (display only). Keep authoring locations in Map Editor,
// and runnable mission data in data/missions/story-workshop.json.
const APPROVED_STORY_ROUTE = [
  {
    id: "vice-key", name: "Vice Key",
    note: "The opening cutscene is separate from the 11 numbered missions. Badges reflect what the current playtest has loaded.",
    missions: [
      { name: "Wake Up Broke", kind: "Opening", liveId: "wake_up_broke", revision: true, stops: ["Travis’s trailer"], beat: "Broke after Miami, the Corsa crashes, and Travis needs a replacement." },
      { name: "Get Travis a Car", kind: "Vehicle fetch / respray", liveId: "get_travis_a_car",
        stops: ["Jake Blue Stilt", "Pay ’n Spray", "Travis’s trailer", "Travis’s handoff"],
        beat: "Steal Jake’s yellow Caminbro. The garage door closes and the car comes out blue. Bring it back, step out, and let Travis drive off to deliver the stuff." },
      { name: "Dockside Drop", kind: "Courier", liveId: "dockside_drop", stops: ["Redban Marina", "Sundial Bait & Ice"],
        beat: "Redban texts after Travis leaves. This is a separate paid parcel job with 45 seconds to deliver." },
      { name: "Marta’s Check-In", kind: "Passenger", liveId: "martas_check_in", stops: ["Trailer Row", "Laurel Bay Art Deco Hotel"], beat: "$350 on time, $175 late. Marta mentions Raul buying trailers." },
      { name: "Rosa’s Diner Run", liveId: "rosas_diner_run", kind: "Fetch", stops: ["Seagrape Diner", "Hotel", "Seagrape Diner"], beat: "Deliver food, then bring back the empty crates." },
      { name: "Ray’s Beach Rescue", liveId: "rays_beach_rescue", kind: "Driving", stops: ["Surf shop", "Beach loop", "Surf shop"], beat: "Four checkpoints; bring the swimmer back safe." },
      { name: "Bob Fixes It", liveId: "bob_fixes_it", kind: "Tow / repair", stops: ["Marina", "Travis’s trailer", "Marina garage"], beat: "Bring Bob to the wrecked Corsa, tow or escort it back, then test-drive it." },
      { name: "Jake’s Boat Run", liveId: "jakes_boat_run", kind: "Delivery / escape", stops: ["Marina", "Bait shop", "Surf shop", "Road behind Seagrape Diner"], beat: "Run Jake’s crate, lose the heat, and make the handoff behind the diner. The first version is by car." },
      { name: "Luana’s Getaway Test", liveId: "luanas_getaway_test", kind: "Driving / escape", stops: ["Travis’s trailer", "Street checkpoints", "Marina"], beat: "Take Luana along and finish without a wanted level." },
      { name: "Parole Check", liveId: "parole_check", kind: "Story / choice", stops: ["Travis’s trailer", "Seagrape Diner"], beat: "Meet Stephanie, drive clean, and decide what to do with Raul’s flyer." },
      { name: "Pay Redban", liveId: "pay_redban", kind: "Delivery / choice", stops: ["Marina", "Bait shop or hotel", "Marina"], beat: "Deliver straight or skim and risk it. Settle the $2,500 debt and get your own trailer." },
      { name: "Leave Vice Key", liveId: "leave_vice_key", kind: "Finale", stops: ["Travis’s trailer", "Marina crossing"], beat: "Get the crew out. The story unlocks Mangrove Bay, with no XP gate." },
    ],
  },
  {
    id: "mangrove-bay", name: "Mangrove Bay",
    note: "6 planned story beats. Stops are proposed, not authored map pins; Nico’s depot is a planning landmark only.",
    missions: [
      { name: "Nico’s Taxi License", kind: "Driving tutorial", stops: ["Depot front lobby", "Training cab in the big lot", "Practice pickup and drop-off", "Depot"], beat: "Earn a taxi license." },
      { name: "First Fares", kind: "Repeatable passenger jobs", stops: ["Depot dispatch", "Pickup", "Destination"], beat: "Run a straightforward fare, such as Mrs. Alvarez’s market trip." },
      { name: "Ramon’s Special Fare", kind: "Passenger / favor", stops: ["Depot", "Passenger pickup", "Bowling stop"], beat: "An ordinary trip turns into Ramon’s problem." },
      { name: "Kai’s Fishing Run", kind: "Local favor / boat tutorial", stops: ["Fishing docks", "Nearby water route", "Fishing docks"], beat: "Learn boating on a short fishing run." },
      { name: "Carl’s Radio Lead", kind: "Investigation", stops: ["Carl’s radio spot", "Evidence stops", "Carl’s radio spot"], beat: "Find a clue tying the Miami fall to the setup." },
      { name: "Legit Fares or Quiet Cargo", kind: "Story choice", stops: ["Nico’s depot or Travis’s docks"], beat: "Drive fares or run cargo. Both routes advance the story and record your choice." },
    ],
  },
];
function revisedOpeningLoaded() {
  return meta?.wake?.id === "wake_up_broke" && meta.wake.version >= 3
    && !meta.wake.steps.some(({ id }) => ["take", "redban", "bob"].includes(id));
}
// These four IDs are part of the garage and departure scene contract.
const TRAVIS_CAR_PHASES = [
  { id: "take", anchor: "JAKE_BLUE_STILT", action: "Steal Jake’s yellow Chevre El Caminbro" },
  { id: "spray", anchor: "PAY_N_SPRAY", action: "Garage door closes on yellow; the Caminbro comes out blue" },
  { id: "return", anchor: "TRAVIS_TRAILER", action: "Bring the blue Caminbro back to Travis" },
  { id: "handoff", anchor: "TRAVIS_HANDOFF", action: "Get out; Travis takes the blue Caminbro and drives off" },
];
const travisSceneMission = (mission) => mission.id === "get_travis_a_car" && mission.version >= 2;
function hasTravisCarPhases(mission) {
  return travisSceneMission(mission) && mission.steps.length === TRAVIS_CAR_PHASES.length
    && TRAVIS_CAR_PHASES.every(({ id, anchor }, index) =>
      mission.steps[index]?.id === id && mission.steps[index]?.anchor === anchor)
    && mission.steps[0].vehiclePaint === "#ffc52e" && mission.steps[2].vehiclePaint === "#2f78d2";
}
function routeOnly(mission) {
  const steps = mission.steps;
  const any = (key) => steps.some((step) => step.modifiers?.[key]);
  const choice = steps.some((step) => step.type === "choice");
  const role = (value) => steps.some((step) => step.role === value);
  switch (mission.id) {
    case "get_travis_a_car": return !hasTravisCarPhases(mission);
    case "rays_beach_rescue": return !role("pickup") || !role("dropoff");
    case "bob_fixes_it": return !any("escort") || !any("repairedEscortCar");
    case "jakes_boat_run": return !any("startWantedStars") || !any("requireWantedClear");
    case "luanas_getaway_test": return !role("ride") || !any("requireWantedClear");
    case "parole_check": return !choice || !any("failIfWanted");
    case "pay_redban": return !mission.reward.debtCash || !choice;
    case "leave_vice_key": return !role("pickup") || !role("dropoff") || !any("requireWantedClear");
    default: return false;
  }
}
function refreshApprovedStatus() {
  byId("routeLiveView").querySelector("p").textContent = revisedOpeningLoaded()
    ? "What the playtest runs today. Choose a card to edit its live mission data."
    : "What the playtest runs today, including the earlier Wake Up Broke. Choose a card to edit its live mission data.";
  const unplaced = new Set(meta.unplacedAnchors ?? []);
  const status = missionStatuses = new Map();
  for (const mission of catalog.missions) {
    const missingPin = (mission.reward.debtCash && unplaced.has("OWNED_TRAILER"))
      || mission.steps.some(({ anchor, options }) => unplaced.has(anchor)
        || options?.some(({ route }) => route?.anchor && unplaced.has(route.anchor)));
    const earlierBlocked = mission.requires.some((id) => status.has(id) && status.get(id) !== "Playable");
    status.set(mission.id, missingPin ? "Needs map pins" : routeOnly(mission) ? "Route only"
      : earlierBlocked ? "Earlier mission blocked" : "Playable");
  }
  for (const badge of byId("storyRoute").querySelectorAll("[data-plan-live-id]")) {
    const id = badge.dataset.planLiveId;
    const label = id === "wake_up_broke" ? (revisedOpeningLoaded() ? "Playable" : "Planned revision")
      : status.get(id) ?? "Planned";
    badge.classList.toggle("is-playable", label === "Playable");
    badge.textContent = label;
  }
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
    liveTab.setAttribute("aria-pressed", String(!plan));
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
      ...meta.wake.steps.filter((step) => !(revisedOpeningLoaded() && ["intro", "cutscene"].includes(step.kind))).map((step) => {
        const [place, action] = openingStops[step.id] ?? [
          "Story location", catalog.wake.copy[step.label] ?? meta.wake.english[step.label] ?? step.id,
        ];
        return { place, action };
      }),
    ];
  }
  return [
    ...(item.kind === "story" && item.id === "dockside_drop"
      ? [{ place: "Redban Marina", action: "Take Redban's Gulf" }] : []),
    ...(item.steps ?? []).map((step) => ({
      place: (item.kind === "legacy" ? menuPlaces[step.anchor] : meta.anchors[step.anchor]) ?? "Location not set",
      action: (travisSceneMission(item) && TRAVIS_CAR_PHASES.find(({ id }) => id === step.id)?.action)
        || (step.type === "choice" ? "Make a choice"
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
  if (!catalog) return;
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
    const readiness = missionStatuses.get(item.id);
    if (readiness && readiness !== "Playable") card.append(el("p", "route-unplaced", readiness));
    card.append(stops);
    (legacy ? sideCards : mainCards).push(card);
  }
  story.replaceChildren(...mainCards);
  side.replaceChildren(...sideCards);
  side.closest("details").hidden = !sideCards.length;

}
let routeQueued = false;
function scheduleRoute() {
  if (routeQueued) return;
  routeQueued = true;
  requestAnimationFrame(() => { routeQueued = false; renderRoute(); });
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
  if (type === "choice") {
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
  const steps = section("Ordered steps", "Reuse the same reach-location step for deliveries, drives and passenger jobs. Set the physical pin in Map Editor → Story Mode.");
  const rows = el("div", "step-list");
  for (const [index, step] of mission.steps.entries()) rows.append(stepEditor(mission, step, index));
  steps.append(rows);
  const actions = el("div", "actions");
  actions.style.marginTop = ".65rem";
  if (!sceneLocked) actions.append(
    button("+ Step", () => addMissionStep(mission, "reach_zone"), { disabled: mission.steps.length >= 12 }),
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
    el("p", "hint", "Two to four options. Route settings affect only the immediately following reach-location step."));
  const canRoute = mission.steps[index + 1]?.type === "reach_zone";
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
        choice("Next location override", option.route?.anchor, [["", "Use next step location"], ...Object.entries(meta.anchors)],
          (value) => changeRoute(option, "anchor", value)),
        field("Bonus cash ($)", option.route?.bonusCash, (value) => changeRoute(option, "bonusCash", value),
          { type: "number", min: 0, max: 5000, hint: "Added to the base reward on success." }),
        field("Raise wanted level on next step", option.route?.startWantedStars,
          (value) => changeRoute(option, "startWantedStars", value),
          { type: "number", min: 1, max: 5, hint: "Leave blank for no change." }),
        toggleField("Next step requires losing wanted level", !!option.route?.requireWantedClear,
          (value) => changeRoute(option, "requireWantedClear", value ? true : undefined)),
      );
      if (!canRoute) fields.append(el("p", "hint full", "Move a reach-location step after this choice or clear these route settings before saving."));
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
  const sceneLocked = travisSceneMission(mission);
  const node = el("div", "step");
  node.tabIndex = -1;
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
  heading.append(el("h3", "", "Step " + (index + 1) + " · " + (isChoice ? "Player choice" : "Reach location")), actions);
  const fields = el("div", "grid");
  fields.append(
    field("Objective text", step.label, (value) => { step.label = value; },
      { full: true, required: true, maxLength: 240, spellcheck: true }),
    field("Step ID", step.id, (value) => { step.id = value; },
      { required: true, readOnly: sceneLocked, maxLength: 48, pattern: "[a-z][a-z0-9_]{0,47}" }),
    choice("Location", step.anchor, Object.entries(meta.anchors), (value) => { step.anchor = value; }, { disabled: sceneLocked }),
    choice("How to arrive", step.mode, isChoice
      ? [["", "Any"], ["foot", "On foot"]]
      : [["", "Any"], ["foot", "On foot"], ["vehicle", "In a vehicle"], ["swim", "Swimming"]], (value) => {
      const vehicleFields = ["vehicleModel", "vehiclePaint", "vehicleKind", "role", "passenger"];
      if (value !== "vehicle" && (vehicleFields.some((key) => Object.hasOwn(step, key)) || step.modifiers?.escort || step.modifiers?.repairedEscortCar)) {
        if (!window.confirm("Changing arrival mode clears the car, passenger and escort/test-drive settings on this step. Continue?")) return;
        for (const key of vehicleFields) delete step[key];
        modify(step, "escort", undefined);
        modify(step, "repairedEscortCar", undefined);
      }
      optional(step, "mode", value);
    }, { disabled: sceneLocked, rerender: true }),
  );
  if (!isChoice) fields.append(
    choice("Vehicle class", step.vehicleKind, [["", "Any"], ["roadCar", "Road car"]], (value) => optional(step, "vehicleKind", value),
      { disabled: sceneLocked || step.mode !== "vehicle" }),
    choice("Specific vehicle model", step.vehicleModel, [["", "Any"], ...meta.cars.map((id) => [id, id])],
      (value) => { optional(step, "vehicleModel", value); if (!value) delete step.vehiclePaint; },
      { disabled: sceneLocked || step.mode !== "vehicle", rerender: true }),
    field("Exact vehicle paint", step.vehiclePaint, (value) => optional(step, "vehiclePaint", value ? value.toLowerCase() : value),
      { pattern: "#[a-f0-9A-F]{6}", disabled: sceneLocked || !step.vehicleModel, hint: "Optional #RRGGBB." }),
    choice("Passenger action", step.role, [["", "None"], ["pickup", "Pick up"], ["ride", "Keep aboard"], ["dropoff", "Drop off"]], (value) => {
      optional(step, "role", value);
      if (value) step.passenger ??= { npcId: mission.giver.npcId };
      else delete step.passenger;
    }, { disabled: sceneLocked || step.mode !== "vehicle", rerender: true }),
    choice("Passenger", step.passenger?.npcId, [["", "None"], ...npcOptions(),
      ...(meta.additionalPassengers ?? []).map(({ id, name }) => [id, name])], (value) => {
      if (value) step.passenger = { npcId: value };
      else delete step.passenger;
    }, { disabled: sceneLocked || !step.role }),
    toggleField("Escort the mission vehicle to this checkpoint", !!step.modifiers?.escort,
      (value) => modify(step, "escort", value ? true : undefined),
      { disabled: sceneLocked || step.mode !== "vehicle", hint: "Uses the escort mechanic, not a physical tow." }),
    ...(step.modifiers?.repairedEscortCar || mission.steps.some((item) => item.modifiers?.escort) ? [
      toggleField("Require the actual repaired escort car", !!step.modifiers?.repairedEscortCar,
        (value) => modify(step, "repairedEscortCar", value ? true : undefined),
        { disabled: sceneLocked || step.mode !== "vehicle", hint: "Use at a test-drive checkpoint after the escort." }),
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
  const rsp = await fetch(api, { cache: "no-store", ...options });
  const data = await rsp.json().catch(() => null);
  if (!rsp.ok) {
    if (rsp.status === 409) throw new Error((data?.error ?? "The catalog changed on disk.") + " Reload data to start from the current version.");
    if (rsp.status === 404) throw new Error("Start the local mission playtest server to use Mission Workshop.");
    throw new Error(data?.error ?? "Mission Workshop could not load or save the catalog.");
  }
  if (!data?.catalog || !data?.meta || !data.revision) throw new Error("The mission catalog response is incomplete.");
  return data;
}
function update(payload) {
  ({ revision, catalog, meta } = payload);
  baseline = JSON.stringify(catalog);
  refreshApprovedStatus();
  const unplaced = meta.unplacedAnchors ?? [];
  const warning = byId("locationWarning");
  warning.hidden = !unplaced.length;
  warning.textContent = unplaced.length ? "Place missing pins in Map Editor → Story Mode: " + unplaced.map((key) => meta.anchors[key] ?? key).join(", ") + "." : "";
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
  renderRoute();
}
async function load() {
  if (busy) return;
  busy = true;
  controls();
  status("Loading the mission catalog…");
  try {
    update(await request());
    status("");
  } catch (error) {
    status(error.message, "error");
  } finally {
    busy = false;
    controls();
  }
}
async function save() {
  if (busy || !dirty()) return;
  const invalid = detail.querySelector("input:invalid, textarea:invalid, select:invalid");
  if (invalid) {
    if (invalid.closest("details")) invalid.closest("details").open = true;
    invalid.reportValidity();
    return;
  }
  busy = true;
  detail.inert = true;
  controls();
  status("Validating and saving…");
  try {
    update(await request({
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ revision, catalog }),
    }));
    status("Saved. Start a fresh playtest to use these changes.");
  } catch (error) {
    status(error.message, "error");
  } finally {
    busy = false;
    detail.inert = false;
    controls();
  }
}
search.addEventListener("input", () => { if (catalog) renderList(); });
filter.addEventListener("change", () => { if (catalog) renderList(); });
saveButton.addEventListener("click", save);
reloadButton.addEventListener("click", () => {
  if (!dirty() || window.confirm("Reload the saved catalog and discard unsaved changes?")) load();
});
newButton.addEventListener("click", () => {
  byId("createForm").reset();
  byId("createError").textContent = "";
  dialog.showModal();
});
byId("cancelCreate").addEventListener("click", () => dialog.close());
byId("createForm").addEventListener("submit", (event) => {
  event.preventDefault();
  const id = byId("newId").value.trim();
  const title = byId("newTitle").value.trim();
  if (!title) { byId("createError").textContent = "Enter a mission title."; return; }
  if (records().some((row) => row.id === id)) { byId("createError").textContent = "That mission ID already exists."; return; }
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
