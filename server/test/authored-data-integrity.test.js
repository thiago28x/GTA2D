import { expect, mock, test } from "bun:test";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import * as THREE from "../../game3d/vendor/three.module.min.js";
import { REGIONS, REGIONS_BY_ID, getRegion } from "../../shared/regions.js";
import { createDefaultIslandMap, validateIslandMap } from "../../shared/island-map-schema.js";
import { MAP_ASSET_TYPES, mapAssetCategory } from "../../shared/map-asset-catalog.js";
import { VEHICLE_IDS, VEHICLE_SPECS, getVehicleSpec, isPoliceVehicle } from "../../shared/vehicle-catalog.js";
import { NPC_CARDS, NPCS_BY_ID } from "../../shared/npc-registry.js";
import { NPC_PRESETS, NPC_PRESETS_BY_ID } from "../../npcs3d/presets.js";
import { hasMissionAnchors, validateMissionSteps } from "../../shared/missions.js";
import { addCourierOvertime, materializeWorkshop, validateWorkshop } from "../../shared/story-workshop.js";
import { resolveMenu, shopForAnchor } from "../../shared/items-catalog.js";
import { isDirectMapEditorRequest, mapSaveRegion } from "../http/map-save-guard.js";
import { writeIslandMapFile } from "../world/map-writer.js";
import { BOOT_COPY } from "../../game3d/boot-copy.js";
import { GAME_UI_COPY } from "../../game3d/game-ui-copy.js";
import { GAME_SERVICE_COPY } from "../../game3d/game-service-copy.js";
import { GAME_EXTRA_COPY } from "../../game3d/game-extra-copy.js";
import { GAME_MAP_COPY } from "../../game3d/game-map-copy.js";
import { NPC_UI_COPY } from "../../game3d/npc-ui-copy.js";
import { COMPANION_LINES } from "../../shared/companion-copy.js";
import { VICE_KEY_MISSION_COPY } from "../../game3d/vice-key-mission-copy.js";
import { SHOP_COPY } from "../../shared/auto-shop-i18n-copy.js";
import { gameText } from "../../game3d/game-ui-locale.js";
import { viceKeyText } from "../../game3d/vice-key-mission-i18n.js";
import { ENTRY_COPY } from "../../shared/entry-copy.js";
import { SHOWROOM_COPY } from "../../shared/showroom-copy.js";

mock.module("three", () => THREE);
const { assetByType } = await import("../../game3d/editor-assets.js");
const { CAR_CATALOG } = await import("../../cars3d/builders.js");
const data = resolve(import.meta.dir, "../../data");
const locales = ["pt", "es", "it"];

test("renderer-free map registry exactly mirrors editor assets, and every authored map preserves object identities", () => {
  expect(new Set(MAP_ASSET_TYPES)).toEqual(new Set(assetByType.keys()));
  for (const [type, asset] of assetByType) expect(mapAssetCategory(type)).toBe(asset.category);
  expect(new Set(CAR_CATALOG.map(c => c.id))).toEqual(new Set(VEHICLE_IDS));
  expect(new Set(NPC_PRESETS.map(c => c.id)).size).toBe(NPC_PRESETS.length);
  for (const {id} of REGIONS) {
    const raw = JSON.parse(readFileSync(join(data, "island-maps", `${id}.json`), "utf8"));
    const result = validateIslandMap(raw, id);
    expect(result.ok, `${id}: ${result.errors?.join("; ")}`).toBe(true);
    expect(result.map.objects.map(o => o.id)).toEqual(raw.objects.map(o => o.id));
    for (const object of raw.objects) if (object.source === "added" && !object.deleted) {
      expect(assetByType.has(object.assetType), `${id}/${object.id}`).toBe(true);
      expect(mapAssetCategory(object.assetType)).toBe(object.category);
    }
    expect(validateIslandMap(result.map, id).ok).toBe(true);
  }
});

test("schema rejects duplicate identity, unknown or mismatched active assets, corrupt transforms and conflicting region aliases", () => {
  const base = createDefaultIslandMap();
  const placement = {id: "one", source: "added", category: "building", assetType: "house:ref1", pos: [2, 0, -5]};
  const accepts = object => validateIslandMap({...base, objects: [object]}).ok;
  expect(accepts(placement)).toBe(true);
  for (const object of [null, {}, { ...placement, id: "constructor" }, { ...placement, id: "__proto__" },
      { ...placement, assetType: "house:broken" }, { ...placement, assetType: "car:constructor" },
      { ...placement, category: "car" }, { ...placement, source: "imported" },
      { ...placement, deleted: "false" }, { ...placement, pos: [1, 2] }, { ...placement, pos: [1, null, 2] },
      { ...placement, scale: Infinity }, { ...placement, rotY: null }]) expect(accepts(object)).toBe(false);
  expect(validateIslandMap({...base, objects: [placement, {...placement, id: " one "}]}).ok).toBe(false);
  expect(validateIslandMap({...base, mapId: "mangrove-bay-2"}).ok).toBe(false);
  expect(validateIslandMap({...base, version: 99}).ok).toBe(false);
  expect(validateIslandMap(base, "mangrove-bay-2").ok).toBe(false);
  // Legacy and historical deleted placements can still import without a
  // current palette entry; the deleted record must not return as a live mesh.
  expect(accepts({ ...placement, deleted:true, assetType: "old-removed-asset" })).toBe(true);
  expect(accepts({ id:"legacy-default-lot", deleted:true })).toBe(true);
  const { category: unused, ...withoutCategory } = placement;
  expect(validateIslandMap({...base, objects: [withoutCategory]}).map.objects[0].category).toBe("building");
});

test("inherited object names are never canonical regions, vehicle specs, NPCs or shop menus", () => {
  for (const name of ["constructor", "__proto__", "toString", "valueOf", "hasOwnProperty"]) {
    expect(REGIONS_BY_ID[name]).toBeUndefined();
    expect(getRegion(name)).toBeNull();
    expect(validateIslandMap({regionId:name}).ok).toBe(false);
    expect(VEHICLE_SPECS[name]).toBeUndefined();
    expect(getVehicleSpec(name)).toBe(VEHICLE_SPECS.redHatchback);
    expect(isPoliceVehicle(name)).toBe(false);
    expect(NPC_PRESETS_BY_ID[name]).toBeUndefined();
    expect(NPCS_BY_ID[name]).toBeUndefined();
    expect(resolveMenu(name)).toEqual({});
    expect(shopForAnchor({presetKey:name})).toBeNull();
  }
  expect(resolveMenu("diner").coffee.label).toBe("Coffee");
  expect(shopForAnchor({presetKey:"tacoStand"}).menuId).toBe("tacoStand");
});

test("mission catalog rejects unknown vehicle IDs or irrelevant modes and requires every choice route destination", () => {
  const step = {id:"drive", type:"reach_zone", anchor:"A", mode:"vehicle", vehicleModel:"redHatchback", label:"Drive"};
  const row = {id:"test", steps:[step]};
  expect(() => validateMissionSteps(row)).not.toThrow();
  for (const override of [{vehicleModel:"constructor"}, {vehicleModel:"not-present"}, {mode:"foot"}, {anchor:undefined}]) {
    expect(() => validateMissionSteps({...row, steps:[{...step, ...override}]})).toThrow();
  }
  const choice = {id:"choose", type:"choice", anchor:"A", label:"Choose", options:[{id:"normal",label:"Normal"},{id:"alternate",label:"Alternate",route:{anchor:"B"}}]};
  const routed = {...row, steps:[choice,step]};
  expect(() => validateMissionSteps(routed)).not.toThrow();
  expect(hasMissionAnchors(routed, {A:{}})).toBe(false);
  expect(hasMissionAnchors(routed, {A:{},B:{}})).toBe(true);
  const workshop = validateWorkshop(JSON.parse(readFileSync(join(data,"missions/story-workshop.json"),"utf8")));
  for (const mission of addCourierOvertime(materializeWorkshop(workshop))) {
    expect(() => validateMissionSteps(mission)).not.toThrow();
  }
});

test("map save guard accepts only direct local same-origin requests and known region paths", () => {
  const url = "http://127.0.0.1:5173/__save-map/vice-key-1";
  const request = (headers = {}) => new Request(url, {method:"PUT", headers});
  expect(isDirectMapEditorRequest(request(), "127.0.0.1")).toBe(true);
  expect(isDirectMapEditorRequest(request({origin:"http://127.0.0.1:5173"}), "::1")).toBe(true);
  expect(isDirectMapEditorRequest(request({origin:"http://other.invalid"}), "127.0.0.1")).toBe(false);
  expect(isDirectMapEditorRequest(request({"sec-fetch-site":"cross-site"}), "127.0.0.1")).toBe(false);
  for (const name of ["forwarded", "x-forwarded-for", "x-forwarded-host", "x-forwarded-proto", "x-real-ip", "cf-connecting-ip"]) {
    expect(isDirectMapEditorRequest(request({[name]:""}), "127.0.0.1")).toBe(false);
  }
  expect(isDirectMapEditorRequest(request(), "192.0.2.1")).toBe(false);
  expect(isDirectMapEditorRequest(new Request("http://elsewhere.invalid/__save-map/vice-key-1"), "127.0.0.1")).toBe(false);
  expect(mapSaveRegion("/__save-map/vice-key-1")).toBe("vice-key-1");
  for (const region of ["constructor", "__proto__", "../map", "%2E%2E%2Fmap", "%ZZ", "missing"]) {
    expect(mapSaveRegion("/__save-map/" + region)).toBeNull();
  }
});

test("map writer replaces a complete valid JSON file and never damages the previous map on serialization/target errors", () => {
  const dir = mkdtempSync(join(tmpdir(), "map-save-atomic-"));
  const path = join(dir, "vice-key-1.json");
  try {
    const first = createDefaultIslandMap();
    const second = { ...first, name:"Updated" };
    writeIslandMapFile(path, first);
    expect(JSON.parse(readFileSync(path,"utf8"))).toEqual(first);
    writeIslandMapFile(path, second);
    const old = readFileSync(path,"utf8");
    expect(JSON.parse(old)).toEqual(second);
    const circular = {}; circular.self = circular;
    expect(() => writeIslandMapFile(path,circular)).toThrow();
    expect(() => writeIslandMapFile(path,undefined)).toThrow();
    expect(readFileSync(path,"utf8")).toBe(old);
    const blocked = join(dir,"blocked.json"); mkdirSync(blocked);
    expect(() => writeIslandMapFile(blocked, first)).toThrow();
    expect(readdirSync(dir).sort()).toEqual(["blocked.json", "vice-key-1.json"]);
  } finally { rmSync(dir,{recursive:true,force:true}); }
});

test("localized authored UI rows preserve substitution tokens; actual NPC portraits/lines and workshop objectives resolve", () => {
  const rowSets = [BOOT_COPY,GAME_UI_COPY,GAME_SERVICE_COPY,GAME_EXTRA_COPY,GAME_MAP_COPY,NPC_UI_COPY,Object.values(COMPANION_LINES),VICE_KEY_MISSION_COPY,SHOP_COPY];
  const signature = (text, regexp) => [...text.matchAll(regexp)].map(m => m[1]).sort().join(",");
  for (const rows of rowSets) for (const row of rows) {
    expect(row).toHaveLength(4);
    expect(row.every(s => typeof s === "string" && s.trim())).toBe(true);
    expect(row.slice(1).every(s => signature(s,/\$\{(\w+)\}/g) === signature(row[0],/\$\{(\w+)\}/g))).toBe(true);
  }
  for (const rows of [...Object.values(ENTRY_COPY), SHOWROOM_COPY]) for (const row of Object.values(rows)) {
    expect(row).toHaveLength(4);
    expect(row.every(s => typeof s === "string" && s.trim())).toBe(true);
    expect(row.slice(1).every(s => signature(s,/\{(\w+)\}/g) === signature(row[0],/\{(\w+)\}/g))).toBe(true);
  }
  for (const card of NPC_CARDS) {
    expect(NPC_PRESETS_BY_ID[card.bodyPreset]).toBeTruthy();
    if (card.portrait) expect(existsSync(resolve(data,"..",card.portrait)), card.id).toBe(true);
    if (card.tier > 0) for (const lines of Object.values(card.dialogue)) for (const line of lines) {
      if (line === "...") continue;
      for (const locale of locales) expect(gameText(line,locale), `${card.id} ${locale}: ${line}`).not.toBe(line);
    }
  }
  const workshop = validateWorkshop(JSON.parse(readFileSync(join(data,"missions/story-workshop.json"),"utf8")));
  for (const mission of addCourierOvertime(materializeWorkshop(workshop))) {
    for (const text of [mission.title, mission.briefing, mission.preview, ...mission.steps.flatMap(s=>[s.label,...(s.options??[]).map(o=>o.label)])]) {
      for (const locale of locales) expect(viceKeyText(text,locale), `${mission.id} ${locale}: ${text}`).not.toBe(text);
    }
  }
});
