
import * as THREE from "three";
import { createCatchRouteEditor } from "./editor-catch-route.js";
import { soleDocksideMarina, DOCKSIDE_MARINA_ID } from "../shared/dockside-playtest.js";
import { STORY_POINTS, STORY_REGION } from "../shared/story-anchors.js";
import { createStoryRouter, routeLines, storyCatalog, storyScene, storySteps } from "./editor-story-routes.js";
import { BUILDING_CATEGORIES } from "../buildings3d/recipes.js";
import { getMangroveAsset } from "../shared/mangrove-assets.js";
import { getHarborAsset } from "../shared/rust-harbor.js";
import { canGarageStoreKind } from "../shared/vehicle-ownership.js";
import { surfaceHeight } from "../shared/island-math.js";
import { storyBuildingIssue } from "./editor-story-issues.js";
import { createEditorProjectionFrame, positionProjectionChanged, sameProjectionValues, cachedGroundHeight } from "./editor-projection-state.js";

const SVG = "http://www.w3.org/2000/svg";
// Light backgrounds keep the small dark lettering legible against the map.
const buildingFilters = new Map([
  ["mission", { name: "Mission buildings", color: "#ffe09a", border: "#975600" }],
  ["garages", { name: "Car storage garages", color: "#f6bbd6", border: "#87385e" }],
  ["commercial", { name: "Commercial", color: "#ffc4ab", border: "#94452f" }],
  ["residential", { name: "Residential", color: "#c0e6a5", border: "#4f7036" }],
  ["civic", { name: "Civic & landmarks", color: "#b9d2ff", border: "#355b94" }],
  ["tourism", { name: "Hotels", color: "#e7c9fa", border: "#7b4997" }],
  ["marina", { name: "Marinas", color: "#a7e7e3", border: "#337579" }],
  ["other", { name: "Other", color: "#e3e2de", border: "#66625d" }],
]);
const recipeZones = new Map(BUILDING_CATEGORIES.map(({ id, zone }) => [id, zone]));
const archetypeZones = {
  bungalow: "residential", porchCottage: "residential", stiltHouse: "residential",
  mobileHome: "residential", mansion: "residential", trailerHome: "residential", travisMotorhome: "residential",
  roadsideStand: "commercial", commercialHall: "commercial", payNSpray: "commercial",
  redbanMarina: "marina", miamiHotel: "tourism", civicStation: "civic", landmark: "civic", waterTower: "civic",
};

function buildingFilter(rec, mission) {
  // A mission shop/home belongs only to Mission buildings, so that checkbox
  // can hide it even while its ordinary category is enabled.
  if (mission) return "mission";
  const { buildingCategory, buildingArchetype } = rec.obj.userData;
  const recipeZone = recipeZones.get(buildingCategory) ?? archetypeZones[buildingArchetype];
  if (recipeZone) return recipeZone;
  const mangrove = getMangroveAsset(rec.assetType);
  if (mangrove?.kind === "bayhome") return "residential";
  if (mangrove?.kind === "fishshop" || mangrove?.kind === "netshed") return "commercial";
  const harbor = getHarborAsset(rec.assetType);
  if (harbor) {
    const id = rec.assetType.slice(9);
    if (harbor.kind === "duplex" || ["loft", "tenement", "panel", "highrise"].includes(id)) return "residential";
    if (["customs", "gate"].includes(id) || harbor.kind === "prison") return "civic";
    if (id === "drydock") return "marina";
    if (["shop", "fuel", "shed"].includes(harbor.kind) || id === "bond") return "commercial";
  }
  return "other";
}
function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function buildingName(rec) {
  const name = String(rec.name ?? "").trim();
  if (name && !/^(building|house|unknown|untitled)$/i.test(name)) return name;
  const type = String(rec.assetType ?? "").replace(/^house:(?:detailed_)?/, "").replace(/[-_]+/g, " ").trim();
  return type ? type.replace(/\b\w/g, (s) => s.toUpperCase()) : "Building";
}

function stepContext(step, distance) {
  const m = step.modifiers ?? {};
  return [
    distance && Math.round(distance) + " m",
    step.mode === "foot" && "On foot", step.type === "choice" && "Choice",
    step.type === "interaction" && "Interaction", step.point?.venue && "Inside venue",
    m.curbsideHandoff && "Curbside handoff", m.driveThrough && "Drive through",
    step.role, m.timeLimitSec && m.timeLimitSec + " s",
    m.latePayoutPercent != null && m.latePayoutPercent + "% late pay",
    m.escort && "Escort", m.repairedEscortCar && "Repaired car",
    m.startWantedStars && m.startWantedStars + " ★", m.requireWantedClear && "Lose police",
    m.failIfWanted && "Stay clean",
  ].filter(Boolean).join(" · ");
}

export function createStoryEditor({ canvas, panel, overlay, readMap, readBuildings, readBuilding, pointAt, waterPointAt, isDry, focus, write, status, requestDraw, modelName, actOnBuildingIssue }) {
  const labels = element("div", "story-map-labels");
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("aria-hidden", "true");
  const pins = element("div", "story-map-labels");
  const lotMarker = element("div", "story-lot-marker");
  lotMarker.hidden = true;
  overlay.append(labels, svg, pins, lotMarker);

  const title = element("h2", null, "Story Mode");
  const note = element("p", "note", "Select a mission for its route. Drag a pin or select a step to edit it. Shared pins move in every mission.");
  const settings = element("details", "story-filters");
  const onRoute = element("input");
  onRoute.type = "checkbox";
  const routeToggle = element("label", "check", " Show buildings on routes");
  routeToggle.prepend(onRoute);
  onRoute.addEventListener("change", requestDraw);
  const visibility = element("label", "check", " Show all buildings");
  const show = element("input");
  show.type = "checkbox";
  show.checked = false;
  show.title = "Turn all categories on, or return to mission buildings only";
  visibility.prepend(show);
  const filterControls = element("div", "row");
  filterControls.setAttribute("role", "group");
  filterControls.setAttribute("aria-label", "Building label filters");
  const filters = new Map([...buildingFilters].map(([id, { name, color, border }]) => {
    const label = element("label", "check", name);
    const checkbox = element("input");
    checkbox.type = "checkbox";
    checkbox.checked = id === "mission";
    const swatch = element("span");
    swatch.setAttribute("aria-hidden", "true");
    Object.assign(swatch.style, {
      width: "10px", height: "10px", borderRadius: "2px",
      backgroundColor: color, border: "1px solid " + border, flexShrink: "0",
    });
    label.prepend(checkbox, swatch);
    filterControls.append(label);
    return [id, checkbox];
  }));
  const list = element("div", "story-step-list");
  const fields = element("form", "story-point-fields");
  const detail = element("strong", "story-point-title");
  const shared = element("p", "story-preview");
  const grid = element("div", "fields");
  const input = (name, step) => {
    const label = element("label", null, name);
    const node = element("input");
    node.type = "number"; node.step = step; node.required = true;
    label.append(node); grid.append(label);
    return [node, label];
  };
  // The editor displays and saves hundredths; native validation must agree.
  const [xInput] = input("X", "0.01");
  const [zInput] = input("Map Y (world Z)", "0.01");
  const [hInput, hLabel] = input("Heading °", "1");
  const rowControls = element("div", "row");
  const set = element("button", null, "Set on map");
  const reset = element("button", null, "Reset point");
  const submit = element("button", "primary", "Apply");
  set.type = reset.type = "button";
  submit.type = "submit";
  rowControls.append(set, submit, reset);
  const issuePanel = element("div", "story-site-warning");
  issuePanel.hidden = true;
  fields.append(detail, shared, issuePanel, grid, rowControls);
  settings.append(element("summary", null, "Building labels"), routeToggle, visibility, filterControls);
  const catchRoute = createCatchRouteEditor({
    canvas, overlay, pointAt:waterPointAt, focus, requestDraw, status,
    onToggle(open) {
      list.hidden=settings.hidden=labels.hidden=pins.hidden=open;
      svg.style.display=open?"none":"";
      fields.hidden=open||!selected;
      if(open) { cancelPlacement(); lotMarker.hidden=true; }
      else if(active) renderMissions();
    },
  });
  panel.append(title, note, catchRoute.section, settings, list, fields);

  let active = false, selected = null, places = {}, raw = null, shownLot = null;
  let pinLabels = [], buildingLabels = [];
  let clickPlace = false, drag = null, draft = null;
  const catalog = storyCatalog();
  const pinUsers = new Map();
  for (const mission of catalog) {
    for (const pin of storySteps(mission, {}).pins) {
      if (!pinUsers.has(pin)) pinUsers.set(pin, []);
      pinUsers.get(pin).push(mission);
    }
  }
  const choices = new Map();
  let selectedMission = null, router = null, route = null, sceneError;
  const aim = new THREE.Vector3();
  const projectionFrame=createEditorProjectionFrame();
  let routeProjectionStamp=null;

  function cancelPlacement() {
    const pending = clickPlace || !!drag;
    clickPlace = false; drag = null; draft = null;
    set.classList.remove("active");
    canvas.classList.remove("story-placing");
    if (pending) requestDraw();
    return pending;
  }

  const getIssue = id => storyBuildingIssue(raw, id, modelName, places);
  function locateLot(issue) {
    if (!Array.isArray(issue.lot?.pos)) return;
    const [x, y, z] = issue.lot.pos;
    shownLot = { id: issue.lot.id, x, y, z };
    lotMarker.textContent = issue.name;
    focus(shownLot);
    requestDraw();
  }
  function issueButton(text, handler) {
    const button = element("button", null, text);
    button.type = "button";
    button.addEventListener("click", handler);
    return button;
  }

  function syncPanel() {
    const def = STORY_POINTS[selected], point = places[selected];
    fields.hidden = !def || !active || catchRoute.open;
    let row;
    for (const button of list.querySelectorAll("[data-story-step]")) {
      const match = button.dataset.storyStep === selected;
      button.classList.toggle("selected", match);
      if (match) row ??= button;
    }
    if (row) {
      const drawer = row.closest("details");
      if (drawer) drawer.open = true;
      row.after(fields);
    } else panel.insertBefore(fields, list);
    if (!def) return;
    detail.textContent = row?.dataset.placeName ?? def.label;
    const others = (pinUsers.get(selected) ?? []).filter(m => m !== selectedMission);
    shared.hidden = !others.length;
    shared.textContent = (selectedMission ? "Also used in " : "Used in ") + others.map(m => m.title).join(", ");
    const siteBound = Boolean(def.siteBound);
    const issue = getIssue(selected);
    issuePanel.replaceChildren();
    issuePanel.hidden = !issue;
    if (issue) {
      issuePanel.append(element("p", "story-warning", issue.message));
      const actions = element("div", "row");
      if (issue.lot) actions.append(issueButton("Show lot", () => locateLot(issue)));
      if (issue.kind === "wrong-building") {
        actions.append(issueButton("Restore " + issue.model, () => {
          if (actOnBuildingIssue(issue)) { refresh(); locateLot(issue); }
        }));
      } else if (issue.kind === "missing-building" && issue.model) {
        actions.append(issueButton("Place " + issue.model, () => actOnBuildingIssue(issue)));
      }
      issuePanel.append(actions);
    }
    grid.hidden = rowControls.hidden = siteBound || Boolean(issue?.blocking && !issue.allowsPin);
    if (siteBound) detail.textContent += " · Move the lot in Objects to change this stop.";
    if (point?.venue) {
      const room = point.venue;
      const info = "Indoor target: " + room.type + " · X " + room.x.toFixed(2) + ", Z " + room.z.toFixed(2);
      shared.textContent = (others.length ? shared.textContent + " · " : "") + info +
        (Number.isFinite(room.elevY) && room.elevY > 0 ? " · Elevation " + room.elevY.toFixed(2) + " m" : "");
      shared.hidden = false;
    }
    xInput.value = point ? point.x.toFixed(2) : "";
    zInput.value = point ? point.z.toFixed(2) : "";
    hInput.value = point ? Math.round(THREE.MathUtils.radToDeg(point.heading || 0)) : 0;
    hInput.required = !!def.heading;
    hLabel.hidden = !def.heading;
    reset.disabled = !Object.hasOwn(raw?.storyAnchors ?? {}, selected);
  }

  function fitRoute() {
    if (!route?.markers.length) return;
    const points = [...route.legs.flat(), ...route.markers.map(({ point: { x, z } }) => [x, surfaceHeight(x, z, raw), z])];
    focus(null, points);
  }

  function choose(id, center = false) {
    if (!STORY_POINTS[id]) return;
    cancelPlacement();
    if (selected !== id) shownLot = null;
    selected = id;
    if (route) {
      const group = route.markers.find(m => m.stops.some(s => s.pin === id));
      // Shared locations can have distinct editable pins, e.g. return / handoff.
      if (group) {
        const marker = pinLabels.find(m => m.stops === group.stops);
        marker.id = id;
        marker.label.dataset.storyMarker = id;
      }
      pinLabels = pinLabels.filter(marker => {
        if (marker.stops || marker.id === id) return true;
        marker.label.remove();
        return false;
      });
      if (places[id] && !pinLabels.some(m => m.id === id)) addPin(id, STORY_POINTS[id].label);
    }
    syncPanel();
    if (center) {
      const issue = getIssue(id);
      if (issue?.lot) locateLot(issue);
      else if (places[id]) focus(places[id]);
    }
    fields.scrollIntoView({ block: "nearest" });
    requestDraw();
  }

  function commit(id, point, heading) {
    if (STORY_POINTS[id]?.siteBound) {
      status("Move the bound building to change this stop.");
      return false;
    }
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.z) || !isDry(point.x, point.z)) {
      status("Choose a point on land or a bridge.");
      return false;
    }
    const existing = raw?.storyAnchors?.[id];
    const p = { x: Math.round(point.x * 100) / 100, z: Math.round(point.z * 100) / 100 };
    if (Number.isFinite(heading)) p.heading = Math.atan2(Math.sin(heading), Math.cos(heading));
    else if (existing?.heading !== undefined) p.heading = existing.heading;
    if (existing?.x === p.x && existing?.z === p.z && existing?.heading === p.heading) return true;
    write(id, p);
    refresh();
    status(STORY_POINTS[id].label + " updated. Save File to use it in the next playtest.");
    return true;
  }

  function bindPin(marker) {
    const { label } = marker;
    label.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      event.stopPropagation();
      choose(marker.id);
      if (STORY_POINTS[marker.id]?.siteBound) return;
      label.setPointerCapture(event.pointerId);
      drag = { id: marker.id, pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    });
    label.addEventListener("pointermove", (event) => {
      if (drag?.pointerId !== event.pointerId || drag.id !== marker.id) return;
      event.stopPropagation();
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 4 && !draft) return;
      draft = pointAt(event);
      requestDraw();
    });
    label.addEventListener("pointerup", (event) => {
      if (drag?.pointerId !== event.pointerId || drag.id !== marker.id) return;
      event.stopPropagation();
      const point = draft;
      cancelPlacement();
      if (point) commit(marker.id, point);
    });
    label.addEventListener("pointercancel", cancelPlacement);
    label.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault(); event.stopPropagation(); choose(marker.id, true);
      }
    });
  }

  function refresh() {
    if (!active) return;
    ({ map: raw, places, error: sceneError } = storyScene(readMap()));
    labels.replaceChildren();
    router = null;
    buildingLabels = [];
    catchRoute.setMap(raw);
    const known = raw.regionId === STORY_REGION;
    if (!known) selected = selectedMission = null;
    const marinaId = soleDocksideMarina(raw)?.id;
    const landmarkIds = new Set(known ? Object.values(STORY_POINTS).map((point) =>
      point.buildingId === DOCKSIDE_MARINA_ID ? marinaId : point.buildingId,
    ) : []);
    for (const rec of readBuildings()) {
      const mission = landmarkIds.has(rec.id);
      const garage = canGarageStoreKind(rec.garage, "car");
      const name = (garage && rec.garage.label?.trim()) || buildingName(rec);
      const filter = garage ? "garages" : buildingFilter(rec, mission);
      const label = element("span", "story-map-building" + (mission ? " is-landmark" : ""), name);
      const { name: category, color, border } = buildingFilters.get(filter);
      label.title = name + " | " + category;
      label.style.backgroundColor = color;
      label.style.borderColor = border;
      labels.append(label);
      buildingLabels.push({ rec, label, filter, projection:{} });
    }

    renderMissions();
  }

  function addPin(id, text, stops) {
    const def = STORY_POINTS[id];
    const label = element("button", "story-map-pin " + (stops ? "is-route" : def.auxiliary ? "is-aux" : ""), text);
    label.type = "button";
    label.dataset.storyMarker = id;
    label.title = stops?.map(s => s.number + ". " + s.label).join("\n") ?? def.label;
    label.setAttribute("aria-label", label.title);
    if (stops) label.append(element("span", "story-stop-name", stops[0].name));
    pins.append(label);
    const marker = { id, label, stops, ground:{} };
    pinLabels.push(marker);
    bindPin(marker);
  }

  function addStep(section, step) {
    const { pin, number, name, point } = step;
    const button = element("button", "item story-list-point");
    button.type = "button";
    button.disabled = !pin;
    button.dataset.placeName = name;
    if (pin) button.dataset.storyStep = pin;
    const content = element("span", null, name);
    if (step.label) content.append(element("small", null, step.label));
    const context = stepContext(step, route?.distances.get(number));
    if (context) content.append(element("small", "story-context", context));
    const issue = getIssue(pin);
    if (issue) {
      const label = issue.kind === "wrong-building" ? "! Wrong building · Show lot"
        : issue.kind === "missing-building" ? (issue.blocking ? "! Building missing" : "Building missing · Saved pin in use")
        : issue.kind === "venue-door" ? "! Venue door unavailable · Show lot" : "! Pin away from lot · Show lot";
      content.append(element("small", "story-warning", label));
    } else if (!point) content.append(element("small", "story-warning",
      pin?.startsWith("vicekey.venue_") ? "! No usable venue door" : STORY_POINTS[pin]?.siteBound
        ? "! Bound building unavailable" : pin ? "! No usable pin · Set on map" : "! Unknown location"));
    button.append(element("span", "story-list-number", number ? String(number) : "·"), content);
    button.addEventListener("click", () => choose(pin, true));
    section.append(button);
    if (!step.options) return;
    const mission = selectedMission;
    const current = choices.get(mission.id) ?? {};
    for (const option of step.options) {
      const optionButton = element("button", "story-choice", option.label);
      optionButton.type = "button";
      optionButton.setAttribute("aria-pressed", String((current[step.id] ?? step.options[0].id) === option.id));
      optionButton.addEventListener("click", () => {
        choices.set(mission.id, { ...current, [step.id]: option.id });
        showMission(mission);
      });
      section.append(optionButton);
    }
  }

  function showMission(mission) {
    cancelPlacement();
    selected = null;
    shownLot = null;
    selectedMission = mission;
    renderMissions();
    fitRoute();
    list.querySelector('[aria-expanded="true"]')?.scrollIntoView({ block: "start" });
    status(mission ? mission.title + " · Select a numbered step to edit its location." : "Showing all story pins.");
  }

  function renderMissions() {
    list.replaceChildren();
    pins.replaceChildren();
    svg.replaceChildren();
    pinLabels = [];
    route = null;
    if (raw.regionId !== STORY_REGION) {
      list.append(element("p", "story-warning", "! No story locations are authored for this island yet."));
    } else {
      if (sceneError) list.append(element("p", "story-warning", "! " + sceneError));
      for (const [i, mission] of catalog.entries()) {
        const { stops, missing, extras } = storySteps(mission, places, choices.get(mission.id));
        const expanded = selectedMission === mission;
        const section = element("section", "story-mission-list");
        const button = element("button", "item story-list-mission");
        button.type = "button";
        button.dataset.storyMission = mission.id;
        button.setAttribute("aria-expanded", String(expanded));
        button.setAttribute("aria-pressed", String(expanded));
        button.title = missing.length ? "Story issues: " + missing.join(", ") : mission.preview;
        button.append(element("span", "story-index", mission.overtime ? "+" : String(i + 1).padStart(2, "0")),
          element("span", null, mission.title), element("span", missing.length ? "story-warning" : "story-count",
            missing.length ? "!" : expanded ? "−" : String(stops.length)));
        button.addEventListener("click", () => showMission(expanded ? null : mission));
        section.append(button);
        list.append(section);
        if (!expanded) continue;
        router ??= createStoryRouter(raw);
        route = router(stops);
        const fit = element("button", "story-fit", route.markers.length === 1 ? "Center location" : "Fit route");
        fit.disabled = !route.markers.length;
        fit.addEventListener("click", fitRoute);
        const summary = element("div", "story-summary");
        summary.append(element("span", null, stops.length + (stops.length === 1 ? " step" : " steps") +
          (route.distance ? " · " + Math.round(route.distance) + " m" : "")), fit);
        section.append(summary, element("p", "story-preview", mission.preview));
        if (missing.length) section.append(element("p", "story-warning", "! Needs attention · " + missing.join(", ")));
        if (route.gaps.length) section.append(element("p", "story-warning", "! No road connection · " + route.gaps.join(", ")));
        for (const step of stops) addStep(section, step);
        for (const id of extras) addStep(section, { pin: id, name: STORY_POINTS[id].label, point: places[id], label: "Unlocked after settlement" });
        route.lines = routeLines(route.legs);
        for (const line of route.lines) svg.append(document.createElementNS(SVG, "polyline"));
        for (const { stops: group } of route.markers) {
          const primary = group.find(s => s.pin === selected) ?? group[0];
          addPin(primary.pin, group.map(s => s.number).join("/"), group);
        }
        if (places[selected] && !pinLabels.some(m => m.id === selected)) addPin(selected, STORY_POINTS[selected].label);
      }
      // Expose staging pins and any anchor no longer used by the Workshop.
      const other = element("details", "story-filters");
      other.append(element("summary", null, "All editable pins"));
      for (const def of Object.values(STORY_POINTS)) {
        addStep(other, { pin: def.id, name: def.label, point: places[def.id] });
        if (!selectedMission && places[def.id]) addPin(def.id, def.label);
      }
      list.append(other);
    }
    syncPanel();
    requestDraw();
  }

  set.addEventListener("click", () => {
    const was = clickPlace;
    cancelPlacement();
    clickPlace = !was;
    set.classList.toggle("active", clickPlace);
    canvas.classList.toggle("story-placing", clickPlace);
    if (clickPlace) status("Click the map to set " + STORY_POINTS[selected].label + ". Esc cancels.");
  });
  reset.addEventListener("click", () => {
    cancelPlacement();
    write(selected, null);
    refresh();
    status(STORY_POINTS[selected].label + " restored to its building-relative position.");
  });
  fields.addEventListener("submit", (event) => {
    event.preventDefault();
    cancelPlacement();
    commit(selected, { x: xInput.valueAsNumber, z: zInput.valueAsNumber },
      STORY_POINTS[selected].heading ? THREE.MathUtils.degToRad(hInput.valueAsNumber) : undefined);
  });
  function updateFilters() {
    const enabled = [...filters.values()].filter(({ checked }) => checked).length;
    show.checked = enabled === filters.size;
    show.indeterminate = enabled !== 0 && enabled !== filters.size;
    requestDraw();
  }
  show.addEventListener("change", () => {
    for (const [id, checkbox] of filters) checkbox.checked = show.checked || id === "mission";
    updateFilters();
  });
  for (const checkbox of filters.values()) checkbox.addEventListener("change", updateFilters);
  updateFilters();

  function project(x, y, z, camera, rect) {
    aim.set(x, y, z).project(camera);
    return { x: (aim.x / 2 + .5) * rect.width, y: (.5 - aim.y / 2) * rect.height,
      visible: Math.abs(aim.x) <= 1.05 && Math.abs(aim.y) <= 1.05 && Math.abs(aim.z) <= 1 };
  }

  function pinPoint(id) {
    return drag?.id === id && draft ? draft : places[id];
  }

  function positionLabel(label, pos, visible) {
    if(label.hidden===visible)label.hidden=!visible;
    if(visible){
      const transform="translate("+Math.round(pos.x)+"px,"+Math.round(pos.y)+"px)";
      if(label.style.transform!==transform)label.style.transform=transform;
    }
  }

  function drawRoute(camera, rect, rightEdge, epoch) {
    const stamp=[epoch,rightEdge,route,pinLabels,selected,raw,drag?.id,draft?.x,draft?.z];
    if(sameProjectionValues(routeProjectionStamp,stamp))return;
    routeProjectionStamp=stamp;
    route?.lines.forEach((leg, i) => {
      const points = leg.map(([x, y, z]) => project(x, y, z, camera, rect));
      const valid = points.every(p => Number.isFinite(p.x) && Number.isFinite(p.y));
      const value=valid?points.map(p=>Math.round(p.x)+","+Math.round(p.y)).join(" "):"";
      const line=svg.children[i];
      if(line&&line.getAttribute("points")!==value)line.setAttribute("points",value);
    });
    const occupied = [];
    for (const { id, label, stops, ground } of pinLabels) {
      const p = pinPoint(id);
      if(!p){if(!label.hidden)label.hidden=true;continue;}
      const y=cachedGroundHeight(ground,raw,p.x,p.z,surfaceHeight);
      const xy = project(p.x, y + .15, p.z, camera, rect);
      label.classList.toggle("selected", stops ? stops.some(s => s.pin === selected) : id === selected);
      if (stops && xy.visible) {
        const name = label.firstElementChild;
        const overlap = occupied.some(pos => Math.abs(pos.x - xy.x) < 165 && Math.abs(pos.y - xy.y) < 45);
        name.classList.toggle("below", overlap);
        const shift = Math.max(85 - xy.x, Math.min(0, rightEdge - 85 - xy.x));
        const left="calc(50% + "+Math.round(shift)+"px)";
        if(name.style.left!==left)name.style.left=left;
        occupied.push(xy);
      }
      positionLabel(label, xy, xy.visible);
    }
  }

  return {
    setActive(enabled) {
      active = enabled;
      if(!enabled) catchRoute.setOpen(false);
      shownLot = null;
      cancelPlacement();
      overlay.hidden = panel.hidden = !enabled;
      if (active) refresh();
    },
    refresh,
    openCatchRoute() { if(active)catchRoute.setOpen(true); },
    showWarning(id, startPlacement = false) {
      if (!active) return;
      selectedMission = (pinUsers.get(id) ?? [])[0] ?? null;
      renderMissions();
      choose(id, true);
      const issue = getIssue(id);
      if (startPlacement && issue?.kind === "missing-building") actOnBuildingIssue(issue);
    },
    cancelPlacement() { return catchRoute.cancel() || cancelPlacement(); },
    undoCatchRoute: () => catchRoute.open && (catchRoute.undo() || true),
    placeOnCanvas(event) {
      if (!active || !clickPlace) return;
      if (commit(selected, pointAt(event))) cancelPlacement();
    },
    update(camera) {
      if (!active) return;
      // Read layout dimensions before writing any overlay styles.
      const rect=canvas.getBoundingClientRect(),rightEdge=panel.getBoundingClientRect().left-12;
      const epoch=projectionFrame.update(camera,rect.width,rect.height);
      if(catchRoute.open) { catchRoute.update((x,y,z)=>project(x,y,z,camera,rect),epoch);return; }
      for (const { rec, label, filter, projection } of buildingLabels) {
        if ((selectedMission && !onRoute.checked) || !filters.get(filter).checked || rec.deleted) {
          if(!label.hidden)label.hidden=true;
          projection.epoch=null;
          continue;
        }
        const { x, y, z } = rec.obj.position;
        if(!positionProjectionChanged(projection,epoch,x,y,z))continue;
        const pos = project(x, y + 2.25, z, camera, rect);
        positionLabel(label, pos, pos.visible);
      }
      drawRoute(camera,rect,rightEdge,epoch);
      const lot = shownLot;
      const rec = lot && readBuilding(lot.id);
      const pos = rec?.obj.position;
      if (lot) {
        const xy = project(pos?.x ?? lot.x, (pos?.y ?? lot.y) + 1.3, pos?.z ?? lot.z, camera, rect);
        positionLabel(lotMarker, xy, xy.visible);
      } else lotMarker.hidden = true;
    },
  };
}
