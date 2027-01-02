import { expect, test } from "bun:test";
import { createVenueAudio, venueMix, VENUE_TRACKS } from "../../game3d/venue-audio.js";

class AudioFixture {
  paused = true; volume = 0; preload = ""; loop = false; src = "";
  play() { this.paused = false; return Promise.resolve(); }
  pause() { this.paused = true; }
  removeAttribute() { this.src = ""; }
  load() {}
}

const doors = [
  { type: "bar", x: 0, z: 0 },
  { type: "grocery", x: 5, z: 0 },
];

test("every bar/club has exactly one venue track, Marea included", () => {
  expect(Object.keys(VENUE_TRACKS).sort()).toEqual(
    ["badInfluence", "bar", "clubMarea", "fishBar", "neonBar", "tikiBar", "velvetHour"]);
});

test("venue mix is muffled and quiet far away, clear at the door, full inside", () => {
  const far = venueMix(44, 0, false), near = venueMix(2, 0, false), inside = venueMix(0, 0, true);
  expect(far.gain).toBeLessThan(0.02);
  expect(far.lowpassHz).toBeLessThan(600);
  expect(near.gain).toBeGreaterThan(0.8);
  expect(near.lowpassHz).toBeGreaterThan(2500);
  expect(inside).toEqual({ gain: 1, lowpassHz: 18000, pan: 0 });
  expect(venueMix(10, Math.PI / 2, false).pan).toBeGreaterThan(0.6);
});

test("venue audio lazy-loads near a door, plays inside, releases after leaving", () => {
  const made = [];
  const venue = createVenueAudio({
    doors, getVolume: () => 0.5,
    createAudio: () => { const a = new AudioFixture(); made.push(a); return a; },
  });
  // Far away: no element created, nothing fetched.
  expect(venue.update({ player: { x: 200, z: 200, heading: 0 } })).toBe(false);
  expect(made).toHaveLength(0);
  // Near the Midnight Bar door: lazy element, src set, playing.
  expect(venue.update({ player: { x: 0, z: 10, heading: Math.PI } })).toBe(true);
  expect(made).toHaveLength(1);
  expect(made[0].preload).toBe("none");
  expect(made[0].src).toContain("midnight-drop.m4a");
  expect(made[0].paused).toBe(false);
  // Inside: same element/track continues.
  expect(venue.update({ player: { x: 0, z: 0, heading: 0 }, interiorType: "bar" })).toBe(true);
  expect(made).toHaveLength(1);
  // Leaving the area releases the src so the file can be evicted.
  expect(venue.update({ player: { x: 200, z: 200, heading: 0 } })).toBe(false);
  expect(made[0].src).toBe("");
  expect(venue.currentType).toBeNull();
});

test("only the live Bad Influence track is tapped; muting and leaving detach it", () => {
  const link = { tap:0, sound:0 };
  const audio = Object.assign(new AudioFixture(), { readyState:4, muted:false, seeking:false });
  const tap = { frequencyBinCount:1024, getFloatFrequencyData: bins => bins.fill(-65) };
  const ctx = {
    sampleRate:48000, currentTime:0, state:"running", destination:{},
    createMediaElementSource: () => ({ connect(){} }),
    createBiquadFilter: () => ({ connect(){}, frequency:{} }),
    createGain: () => ({ gain:{}, connect(to){ if(to===tap) link.tap++; else link.sound++; },
      disconnect(to){ expect(to).toBe(tap); link.tap--; } }),
    createAnalyser: () => tap,
  };
  const venue = createVenueAudio({
    getContext: () => ctx, createAudio: () => audio,
    doors: [{ type:"badInfluence", x:0, z:0 }],
  });
  const player = {x:0,z:0};
  venue.update({player});
  expect(link).toEqual({tap:0,sound:1});
  venue.update({player,interiorType:"badInfluence"});
  expect(venue.sampleBeat()).toEqual({bass:0,accent:0,bands:new Float32Array(8)});
  expect(link).toEqual({tap:1,sound:1});
  audio.muted = true;
  expect(venue.sampleBeat()).toBeNull();
  expect(link.tap).toBe(0);
  audio.muted = false;
  expect(venue.sampleBeat()).not.toBeNull();
  venue.update({player});
  expect(link).toEqual({tap:0,sound:1});
});
