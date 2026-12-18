
import * as THREE from "three";
import { docksideLocations, soleDocksideMarina, DOCKSIDE_MARINA_ID } from "../shared/dockside-playtest.js";
import { STORY_MISSIONS, STORY_POINTS, STORY_REGION } from "../shared/story-anchors.js";
import { wakeUpBrokeLocations } from "../shared/wake-up-broke.js";
import { travisOpeningLocations } from "../shared/travis-opening-layout.js";
import { martaLocations } from "../shared/marta-locations.js";
import { viceKeyLocations } from "../shared/vice-key-locations.js";
import { BUILDING_CATEGORIES } from "../buildings3d/recipes.js";
import { getMangroveAsset } from "../shared/mangrove-assets.js";
import { getHarborAsset } from "../shared/rust-harbor.js";
import { canGarageStoreKind } from "../shared/vehicle-ownership.js";
import { bridgeProfiles, isOnLandOrBridge, bridgeHeight } from "../shared/island-math.js";
import { buildMissionRoadGraph, findMissionRoadRoute } from "./mission-road-route.js";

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
    if (["loft", "tenement", "duplex", "panel", "highrise"].includes(id)) return "residential";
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

function pointsForMap(raw) {
  if (raw.regionId !== STORY_REGION) return {};
  const map = raw;
  // A deleted required landmark should not crash map editing. Existing
  // explicit points can still be inspected while replacing that landmark.
  let wake, dock;
  try { wake = wakeUpBrokeLocations(map, { allowUnplaced: true }); } catch {}
  try { dock = docksideLocations(map, { allowUnplaced: true }); } catch {}
  const marta = martaLocations(map, { allowUnplaced: true });
  const travis = wake ? travisOpeningLocations(map, wake) : null;
  const points = {
    ...Object.fromEntries(Object.entries(viceKeyLocations(map)).map(([key, value]) => ["vicekey." + key.toLowerCase(), value])),
    "marta.pickup": marta.MARTA_TRAILER, "marta.hotel": marta.MARTA_HOTEL,
    "wake.spawn": wake?.spawn, "wake.jake": wake?.positions["jake-duval"],
    "wake.luana": wake?.positions["luana-caminos"], "wake.travis": wake?.positions["travis-philips"],
    "wake.crash": wake?.crash,
    "wake.redban": dock?.meet, "wake.bob": wake?.positions["bob-mechanic"],
    "wake.car": wake?.signatureCar, "travis.return": wake?.returnCar,
    "travis.spray": travis?.PAY_N_SPRAY, "travis.handoff": travis?.TRAVIS_HANDOFF,
    "dockside.car": dock?.car, "dockside.pickup": dock?.MARINA,
    "dockside.drop": dock?.BAIT_SHOP, "dockside.spawn": dock?.spawn,
  };
  for (const [id, override] of Object.entries(raw.storyAnchors || {})) points[id] ??= override;
  return Object.fromEntries(Object.entries(points).filter(([, point]) => point));
}

function buildingName(rec) {
  const name = String(rec.name ?? "").trim();
  if (name && !/^(building|house|unknown|untitled)$/i.test(name)) return name;
  const type = String(rec.assetType ?? "").replace(/^house:(?:detailed_)?/, "").replace(/[-_]+/g, " ").trim();
  return type ? type.replace(/\b\w/g, (s) => s.toUpperCase()) : "Building";
}

export function createStoryEditor({ canvas, panel, overlay, readMap, readBuildings, getGround, pointAt, isDry, focus, write, status, requestDraw }) {
  const labels = element("div", "story-map-labels");
  const svg = document.createElementNS(SVG, "svg");
  const route = document.createElementNS(SVG, "polyline");
  svg.setAttribute("aria-hidden", "true");
  Object.assign(route.style, { stroke: "#c078ff", strokeWidth: "3.5px", strokeDasharray: "8 6",
    strokeLinecap: "round", strokeLinejoin: "round", opacity: "1", filter: "drop-shadow(0 1px 1px #22113d)" });
  const stopHalo = document.createElementNS(SVG, "circle");
  stopHalo.setAttribute("r", "19");
  Object.assign(stopHalo.style, { fill: "#a855f733", stroke: "#c078ff", strokeWidth: "3.5px",
    strokeDasharray: "5 4", filter: "drop-shadow(0 1px 1px #22113d)", display: "none" });
  const haloLayer = document.createElementNS(SVG, "svg");
  haloLayer.setAttribute("aria-hidden", "true");
  haloLayer.style.zIndex = "5";
  haloLayer.append(stopHalo);
  svg.append(route);
  overlay.append(svg, labels, haloLayer);

  const title = element("h2", null, "Story Mode");
  const note = element("p", "note", "Select a mission title for its route. Drag a mission pin, or select a step and use Set on map. Save File writes changes to the game’s map.");
  const visibility = element("label", "check", " Show all buildings");
  const show = element("input");
  show.type = "checkbox";
  show.checked = true;
  show.title = "Turn all categories on, or return to mission buildings only";
  visibility.prepend(show);
  const filterControls = element("div", "row");
  filterControls.setAttribute("role", "group");
  filterControls.setAttribute("aria-label", "Building label filters");
  const filters = new Map([...buildingFilters].map(([id, { name, color, border }]) => {
    const label = element("label", "check", name);
    const checkbox = element("input");
    checkbox.type = "checkbox";
    checkbox.checked = true;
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
  const row = element("div", "row");
  const set = element("button", null, "Set on map");
  const reset = element("button", null, "Reset point");
  const submit = element("button", "primary", "Apply");
  set.type = reset.type = "button";
  submit.type = "submit";
  row.append(set, submit, reset);
  fields.append(detail, grid, row);
  panel.append(title, note, visibility, filterControls, list, fields);

  let active = false, selected = null, places = {}, raw = null;
  let pinLabels = [], buildingLabels = [];
  let clickPlace = false, drag = null, draft = null;
  const sliders = new Map();
  const missionButtons = new Map();
  let selectedMission = null, roadGraph = null, worldRoute = [];
  const aim = new THREE.Vector3();
  const routePath = [];
  const keys = () => STORY_MISSIONS.flatMap((mission) => mission.points);

  function cancelPlacement() {
    const pending = clickPlace || !!drag;
    clickPlace = false; drag = null; draft = null;
    set.classList.remove("active");
    canvas.classList.remove("story-placing");
    if (pending) requestDraw();
    return pending;
  }

  function syncPanel() {
    const def = STORY_POINTS[selected], point = places[selected];
    fields.hidden = !def || !active;
    for (const [id, button] of sliders) button.classList.toggle("selected", id === selected);
    for (const [id, button] of missionButtons) {
      const pressed = selectedMission?.id === id;
      button.setAttribute("aria-pressed", String(pressed));
      button.classList.toggle("selected", pressed);
      button.style.color = pressed ? "#dac2ff" : "#ffd15d";
    }
    if (!def) return;
    detail.textContent = def.label;
    xInput.value = point ? point.x.toFixed(2) : "";
    zInput.value = point ? point.z.toFixed(2) : "";
    hInput.value = point ? Math.round(THREE.MathUtils.radToDeg(point.heading || 0)) : 0;
    hInput.required = !!def.heading;
    hLabel.hidden = !def.heading;
    reset.disabled = !Object.hasOwn(raw?.storyAnchors ?? {}, selected);
  }

  function rebuildMissionRoute() {
    worldRoute = [];
    if (!selectedMission || !raw) return;
    const stops = [];
    for (const def of selectedMission.points) {
      const p = places[def.id];
      if (def.auxiliary || !p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) continue;
      const previous = stops.at(-1);
      if (!previous || Math.hypot(p.x - previous.x, p.z - previous.z) > 0.1) stops.push(p);
    }
    if (stops.length < 2) {
      if (stops.length) {
        const { x, z } = stops[0];
        worldRoute.push([x, getGround(x, z) + .15, z]);
      }
      return;
    }
    if (!roadGraph) {
      const bridges = [...(bridgeProfiles(raw)?.profiles.values() ?? [])];
      roadGraph = buildMissionRoadGraph(bridges, {
        deckHeights: (profile) => profile.heights,
        roadPointIsClear: (x, z) => isOnLandOrBridge(x, z, 0, raw),
      });
    }
    for (let i = 1; i < stops.length; i++) {
      const from = stops[i - 1], to = stops[i];
      // Non-road legs still show the authored order as a direct connector.
      const leg = findMissionRoadRoute(roadGraph, from, to) ?? [[from.x, from.z], [to.x, to.z]];
      for (const [x, z] of i > 1 ? leg.slice(1) : leg) {
        worldRoute.push([x, Math.max(getGround(x, z), bridgeHeight(x, z, raw)) + .12, z]);
      }
    }
  }

  function chooseMission(mission) {
    cancelPlacement();
    selectedMission = selectedMission?.id === mission.id ? null : mission;
    selected = null;
    rebuildMissionRoute();
    syncPanel();
    if (worldRoute.length) {
      const xs = worldRoute.map(([x]) => x), zs = worldRoute.map(([, , z]) => z);
      const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
      focus({ x: (minX + maxX) / 2, z: (minZ + maxZ) / 2 }, Math.hypot(maxX - minX, maxZ - minZ));
    }
    if (selectedMission && worldRoute.length === 1) status(mission.name + " takes place at one location, marked in purple.");
    else if (selectedMission && !worldRoute.length) status(mission.name + " has no placed route stops.");
    requestDraw();
  }

  function choose(id, center = false) {
    if (!STORY_POINTS[id]) return;
    cancelPlacement();
    selected = id;
    syncPanel();
    if (center && places[id]) focus(places[id]);
    requestDraw();
  }

  function commit(id, point, heading) {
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

  function bindPin(label, id) {
    label.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      event.stopPropagation();
      choose(id);
      label.setPointerCapture(event.pointerId);
      drag = { id, pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    });
    label.addEventListener("pointermove", (event) => {
      if (drag?.pointerId !== event.pointerId || drag.id !== id) return;
      event.stopPropagation();
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 4 && !draft) return;
      draft = pointAt(event);
      requestDraw();
    });
    label.addEventListener("pointerup", (event) => {
      if (drag?.pointerId !== event.pointerId || drag.id !== id) return;
      event.stopPropagation();
      const point = draft;
      cancelPlacement();
      if (point) commit(id, point);
    });
    label.addEventListener("pointercancel", cancelPlacement);
    label.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault(); event.stopPropagation(); choose(id, true);
      }
    });
  }

  function refresh() {
    if (!active) return;
    raw = readMap();
    places = pointsForMap(raw);
    labels.replaceChildren();
    list.replaceChildren();
    sliders.clear();
    missionButtons.clear();
    roadGraph = null;
    pinLabels = [];
    buildingLabels = [];
    const known = raw.regionId === STORY_REGION;
    if (!known) {
      list.append(element("p", "note", "No mission beats are authored for this island yet. Building names are still visible."));
      selected = null;
      selectedMission = null;
    } else if (!selected && !selectedMission) {
      selected = "wake.spawn";
    }
    const marinaId = soleDocksideMarina(raw)?.id;
    const landmarkIds = new Set(known ? keys().map((point) =>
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
      buildingLabels.push({ rec, label, filter });
    }

    if (known) for (const mission of STORY_MISSIONS) {
      const section = element("section", "story-mission-list");
      const heading = element("h3");
      const missionButton = element("button", "item story-list-mission", mission.name);
      missionButton.type = "button";
      missionButton.title = "Show or hide the full mission route";
      Object.assign(missionButton.style, { width: "100%", textAlign: "left", fontSize: "12px", padding: "5px 7px" });
      missionButton.addEventListener("click", () => chooseMission(mission));
      missionButtons.set(mission.id, missionButton);
      heading.append(missionButton);
      section.append(heading);
      let order = 0;
      for (const point of mission.points) {
        const number = point.auxiliary ? null : ++order;
        const prefix = mission.id === "wake_up_broke" ? "W" : "D";
        const button = element("button", "item story-list-point");
        button.type = "button";
        button.dataset.storyStep = point.id;
        button.append(element("span", "story-list-number", number ? String(number) : "·"), element("span", null, point.label));
        button.append(element("small", null, point.role));
        section.append(button);
        sliders.set(point.id, button);
        button.addEventListener("click", () => choose(point.id, true));
        if (!places[point.id]) continue;
        const label = element("button", "story-map-pin " + (number ? "is-main" : "is-aux"), number ? prefix + number + " · " + point.label : point.label);
        label.type = "button";
        label.dataset.storyMarker = point.id;
        label.setAttribute("aria-label", point.label + " mission pin");
        label.hidden = true;
        labels.append(label);
        pinLabels.push({ point, label, number });
        bindPin(label, point.id);
      }
      list.append(section);
    }
    rebuildMissionRoute();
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

  function project(x, y, z, camera, rect) {
    aim.set(x, y, z).project(camera);
    return { x: (aim.x / 2 + .5) * rect.width, y: (.5 - aim.y / 2) * rect.height,
      visible: Math.abs(aim.x) <= 1.05 && Math.abs(aim.y) <= 1.05 && Math.abs(aim.z) <= 1 };
  }

  function pinPoint(id) {
    return drag?.id === id && draft ? draft : places[id];
  }

  function positionLabel(label, pos, visible) {
    label.hidden = !visible;
    if (visible) label.style.transform = "translate(" + Math.round(pos.x) + "px," + Math.round(pos.y) + "px)";
  }

  return {
    setActive(enabled) {
      active = enabled;
      cancelPlacement();
      overlay.hidden = panel.hidden = !enabled;
      if (active) refresh();
    },
    refresh,
    cancelPlacement,
    placeOnCanvas(event) {
      if (!active || !clickPlace) return;
      if (commit(selected, pointAt(event))) cancelPlacement();
    },
    update(camera) {
      if (!active) return;
      const rect = canvas.getBoundingClientRect();
      for (const { rec, label, filter } of buildingLabels) {
        if (!filters.get(filter).checked || rec.deleted) {
          label.hidden = true;
          continue;
        }
        const { x, y, z } = rec.obj.position;
        const pos = project(x, y + 2.25, z, camera, rect);
        positionLabel(label, pos, pos.visible);
      }
      routePath.length = 0;
      for (const [x, y, z] of worldRoute) {
        const xy = project(x, y, z, camera, rect);
        routePath.push(Math.round(xy.x) + "," + Math.round(xy.y));
      }
      route.setAttribute("points", routePath.length > 1 ? routePath.join(" ") : "");
      stopHalo.style.display = routePath.length === 1 ? "" : "none";
      if (routePath.length === 1) {
        const [x, y] = routePath[0].split(",");
        stopHalo.setAttribute("cx", x);
        stopHalo.setAttribute("cy", y);
      }
      for (const { point, label } of pinLabels) {
        const p = pinPoint(point.id);
        const xy = project(p.x, getGround(p.x, p.z) + .15, p.z, camera, rect);
        label.classList.toggle("selected", point.id === selected);
        positionLabel(label, xy, xy.visible);
      }
    },
  };
}
