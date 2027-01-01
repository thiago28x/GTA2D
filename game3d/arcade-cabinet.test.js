import { describe, expect, test } from "bun:test";
import { arcadeCabinet, arcadePlayPose, nearestArcadeCabinet } from "../shared/arcade-cabinets.js";
import { createArcadeGame } from "../shared/arcade-games.js";
import { BAR_LAYOUTS } from "../shared/bar-layouts.js";
import { splitDecisionRoom } from "../shared/landmark-entertainment-rooms.js";
import { HOME_PROP_CATALOG } from "../shared/home-prop-catalog.js";

describe("reusable arcade cabinets", () => {
  test("bowling, bar and catalog all place the same cabinet furniture", () => {
    const bowling = splitDecisionRoom.props.filter(p => p.type === "arcadeCabinet");
    expect(bowling.map(p => p.variant)).toEqual(["space", "racer", "fruit", "space", "racer", "fruit"]);
    const bar = BAR_LAYOUTS.neonBar.fixtures.filter(([kind]) => kind === "arcadeCabinet");
    expect(bar.map(f => f[6])).toEqual(["space", "racer"]);
    for (const [, , , w, d] of bar) {
      expect(w).toBe(HOME_PROP_CATALOG.arcadeCabinet.w);
      expect(d).toBe(HOME_PROP_CATALOG.arcadeCabinet.d);
    }
    // Legacy bowling-era id still resolves for saved placements.
    expect(HOME_PROP_CATALOG.bowArcade.w).toBe(HOME_PROP_CATALOG.arcadeCabinet.w);
  });

  test("prompt reach is front-only and the play pose faces the screen", () => {
    const cabinet = arcadeCabinet({ x: 12.91, z: -2.6, heading: -Math.PI / 2, variant: "space" });
    expect(nearestArcadeCabinet([cabinet], { x: 11.9, z: -2.6 })).toBe(cabinet);
    expect(nearestArcadeCabinet([cabinet], { x: 13.9, z: -2.6 })).toBeNull(); // behind it
    expect(nearestArcadeCabinet([cabinet], { x: 9, z: -2.6 })).toBeNull(); // too far
    const pose = arcadePlayPose(cabinet);
    expect(pose.camera.x).toBeLessThan(pose.screen.x); // camera in the room, west of the glass
    expect(pose.stand.x).toBeLessThan(cabinet.x);
    expect(Math.sin(pose.heading)).toBeCloseTo(1); // facing east, into the cabinet
  });

  test("star invaders moves, fires, scores and ends", () => {
    const game = createArcadeGame("space");
    expect(createArcadeGame("racer")).toBeNull(); // attract mode until its game lands
    const startX = game.state.shipX;
    for (let i = 0; i < 30; i++) game.update(1 / 60, { left: true });
    expect(game.state.shipX).toBeLessThan(startX);
    game.update(1 / 60, { fire: true });
    expect(game.state.bullets.length).toBe(1);
    // Park a bullet on an invader: it dies and scores.
    const invader = game.state.invaders[0];
    game.state.bullets = [{ x: invader.x, y: invader.y }];
    const score = game.state.score;
    game.update(0.001, {});
    expect(invader.alive).toBe(false);
    expect(game.state.score).toBeGreaterThan(score);
    // Invaders reaching the ship end the run; paint never throws.
    for (const i of game.state.invaders) i.y = game.state.height;
    game.update(0.001, {});
    expect(game.state.over).toBe(true);
    const calls = [];
    const ctx = new Proxy({}, { get: (t, k) => t[k] ?? ((...a) => calls.push(k)), set: () => true });
    game.paint(ctx);
    expect(calls).toContain("fillRect");
  });
});
