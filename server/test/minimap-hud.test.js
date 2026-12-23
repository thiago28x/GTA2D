import { expect, test } from "bun:test";
import { createMinimapHud, isMinimapVisible } from "../../game3d/minimap-hud.js";

function recordedContext() {
  const calls = [];
  const ctx = { lineWidth: 1 };
  for (const fn of ["fillRect", "beginPath", "moveTo", "lineTo", "closePath", "fill", "stroke", "arc",
    "save", "restore", "drawImage", "translate", "rotate"]) {
    ctx[fn] = (...args) => { calls.push({ fn, args, color: ctx.fillStyle }); };
  }
  return { ctx, calls };
}

function fixture() {
  const stage = recordedContext(), raster = recordedContext();
  const canvas = { width: 100, height: 80, getContext: () => stage.ctx };
  let created = 0;
  const hud = createMinimapHud({
    canvas, outline: { x: 0, z: 0, spanX: 136, spanZ: 96 },
    map: { terrain: { polygon: [[-50,-50],[50,-50],[50,50],[-50,50]],
      holes: [[[30,30],[32,30],[32,32]]], walkways: [{ points: [[0,0],[1,1]] }],
    } },
    roads: [{ samples: [[-11,0],[15,0]], width: 6 }],
    footprints: [{ x: 0, z: 0, color: "#bbb" }],
    createCanvas: () => { created++; return { width: 0, height: 0, getContext: () => raster.ctx }; },
  });
  return { hud, stage, raster, created: () => created };
}

test("map draws only when settings and the matching visible HUD allow it", () => {
  const f = fixture();
  const enabled = true, touch = true;
  for (const key of ["npc-dialogue-open", "chat-open", "game-ui-hidden"]) {
    expect(isMinimapVisible({ enabled, touch, classes: { contains: name => name === key } })).toBe(false);
  }
  expect(isMinimapVisible({ enabled, touch: false, classes: { contains: name => name === "chat-open" } })).toBe(true);
  expect(isMinimapVisible({ enabled, interior: true })).toBe(false);
  expect(isMinimapVisible({ enabled: false })).toBe(false);
  expect(isMinimapVisible({ enabled })).toBe(true);
  expect(f.created()).toBe(0);
  expect(f.stage.calls).toHaveLength(0);
});

test("visible maps reuse exact authored raster and only paint active in-crop patrol/remote markers", () => {
  const f = fixture();
  const player = { x: 10, z: 20, heading: 0, isInVehicle: false };
  const far = { x: 1800, z: 1800, heading: 0, routineId: "police_patrol", tier: 2 };
  const near = { x: 13, z: 21, heading: 0, routineId: "police_patrol" };
  const race = {}, objective = {};
  let route, mission = 0, races = 0;
  const input = {
    player, patrols: [far, near, { ...near, inVehicle: true }],
    policePeople: [{ ...near, armed: true }], policeLast: far,
    namedNpcs: [far, { ...near, tier: 2, npcId: "travis-philips" }], hidesTravis: true,
    remotes: new Map([["far", far], ["near", near]]).values(),
    navObjective: objective, waypoint: race,
    missionNav: { drawMinimap: (_ctx, project, target, nav, waypoint, opts) => {
      route = { position: project(target.x, target.z), nav, waypoint, dashed: opts.dashed };
    } },
    missionMarker: { drawMinimap: () => mission++ },
    raceMarker: { drawMinimap: () => races++ },
  };
  f.hud.draw(input);
  expect(f.created()).toBe(1);
  expect(f.raster.calls.filter(log => log.fn === "fill" && log.args[0] === "evenodd")).toHaveLength(1);
  expect(f.stage.calls.filter(log => log.fn === "drawImage")).toHaveLength(1);
  expect(f.stage.calls.filter(log => log.fn === "translate")).toHaveLength(2); // Player and nearby remote.
  expect(f.stage.calls.filter(log => log.fn === "arc")).toHaveLength(0);
  expect(f.stage.calls.filter(log => log.fn === "fillRect" && log.color === "#60a5fa")).toHaveLength(1);
  expect(f.stage.calls.filter(log => log.fn === "fillRect" && log.color === "#ffd166")).toHaveLength(0);
  expect(route).toEqual({ position: [50,40], nav: objective, waypoint: race, dashed: true });
  expect([mission, races]).toEqual([1,1]);
  const rasterPass = f.raster.calls.length;
  f.hud.draw({ ...input, remotes: [] });
  expect(f.raster.calls.length).toBe(rasterPass);
});

test("unavailable 2D resources do not fail the game or repeatedly allocate a raster", () => {
  let attempts = 0;
  const hud = createMinimapHud({
    canvas: { width: 100, height: 80, getContext: () => ({}) },
    map: {}, outline: { x: 0, z: 0, spanX: 120, spanZ: 80 },
    north: [], south: [], roads: [], footprints: [],
    createCanvas: () => { attempts++; return { getContext: () => null }; },
  });
  expect(() => hud.draw({})).not.toThrow();
  expect(() => hud.draw({})).not.toThrow();
  expect(attempts).toBe(1);
});
