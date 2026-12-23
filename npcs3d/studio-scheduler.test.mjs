import { describe, expect, test } from "bun:test";
import { createNpcStudioScheduler, npcStudioConfigChangeNeedsRebuild } from "./studio-scheduler.js";
import { NPC_PRESETS } from "./presets.js";

function fixture() {
  let playing = false, frames = 0, seq = 0;
  const scheduled = new Map();
  const rebuilt = [], advanced = [];
  let loop;
  loop = createNpcStudioScheduler({
    requestFrame(cb) { scheduled.set(++seq, cb); return seq; },
    cancelFrame(id) { scheduled.delete(id); },
    render() { frames++; },
    rebuild(refocus) { rebuilt.push(refocus); loop.invalidate(); },
    advance(dt) { advanced.push(dt); },
    playing: () => playing,
  });
  return {
    loop, scheduled, rebuilt, advanced, frames: () => frames,
    playing(next) { playing = next; loop.invalidate(); },
    tick(now) {
      const next = scheduled.entries().next().value;
      if (!next) return;
      const [id, cb] = next;
      scheduled.delete(id);
      cb(now);
    },
  };
}

describe("NPC studio scheduler", () => {
  test("paused 10 seconds at 60 Hz: only initial draw; camera and renderer changes invalidate once", () => {
    const f = fixture();
    f.loop.invalidate();
    for (let i = 0; i < 600; i++) f.tick(i * 1000 / 60);
    expect(f.frames()).toBe(1);
    expect(f.scheduled.size).toBe(0);
    for (let i = 0; i < 25; i++) f.loop.invalidate();
    expect(f.scheduled.size).toBe(1);
    f.tick(12000);
    expect(f.frames()).toBe(2);
    expect(f.scheduled.size).toBe(0);
  });

  test("playing frames advance continuously; pause finishes and resumes without time jumps", () => {
    const f = fixture();
    f.playing(true);
    f.tick(0);
    f.tick(16);
    f.tick(32);
    expect(f.frames()).toBe(3);
    expect(f.advanced).toEqual([0, .016, .016]);
    f.playing(false);
    f.tick(48);
    expect(f.frames()).toBe(4);
    expect(f.scheduled.size).toBe(0);
    f.playing(true);
    f.tick(90000);
    expect(f.advanced.at(-1)).toBe(0);
  });

  test("hidden tab cancels animation but retains latest requested rebuild", () => {
    const f = fixture();
    f.playing(true);
    f.tick(1);
    f.loop.setVisible(false);
    expect(f.scheduled.size).toBe(0);
    for (let i = 0; i < 25; i++) f.loop.queueRebuild(i === 5);
    expect(f.rebuilt).toHaveLength(0);
    expect(f.scheduled.size).toBe(0);
    f.loop.setVisible(true);
    f.tick(60000);
    expect(f.rebuilt).toEqual([true]);
    expect(f.advanced.at(-1)).toBe(0);
    expect(f.frames()).toBe(2);
  });

  test("coalesce palette inputs and preserve requested refocus", () => {
    const f = fixture();
    for (let i = 0; i < 60; i++) f.loop.queueRebuild(i === 9);
    expect(f.scheduled.size).toBe(1);
    f.tick(100);
    expect(f.rebuilt).toEqual([true]);
    expect(f.frames()).toBe(1);
    expect(f.scheduled.size).toBe(0);
  });

  test("read-only crowd mode does not rebuild unchanged authored roster when custom fields change", () => {
    expect(NPC_PRESETS.length).toBeGreaterThan(44);
    expect(npcStudioConfigChangeNeedsRebuild("crowd")).toBe(false);
    expect(npcStudioConfigChangeNeedsRebuild("single")).toBe(true);
    expect(npcStudioConfigChangeNeedsRebuild("archetypes")).toBe(true);
  });
});
