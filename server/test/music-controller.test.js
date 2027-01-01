import { expect, test } from "bun:test";
import { createMusicController, isWaterVehicleAfloat } from "../../game3d/music-controller.js";

class MediaFixture {
  paused = true;
  volume = 0;
  currentTime = 2;
  calls = [];
  serial = 0;
  play() {
    const serial = ++this.serial;
    return new Promise((resolve, reject) => this.calls.push({
      allow: () => { if (this.serial === serial) this.paused = false; resolve(); },
      deny: () => reject(new DOMException("fixture autoplay denied", "NotAllowedError")),
    }));
  }
  pause() { this.serial++; this.paused = true; }
}

const track = name => ({ id: name, title: name, src: `about:blank#${name}` });
const tracks = { morning: [track("morning")], day: [track("day")], night: [track("night")],
  beach: [track("Island Breezes"), track("Seaside Drift")],
  safehouse: track("Safehouse Lounge"),
  rustyAnchor: track("rusty"), saltyParrot: track("salty") };

function setup(overrides = {}) {
  let time = 0, inactive = false, writes = 0;
  const decks = [], errors = [], state = new Map();
  const caption = { set textContent(value) { this.value = value; writes++; }, get textContent() { return this.value; } };
  const toggle = { setAttribute: (key, value) => state.set(key, value), textContent: "" };
  const storage = new Map();
  const music = createMusicController({
    label: caption, toggle, tracks, inactive: () => inactive, now: () => time,
    onError: error => errors.push(error.name),
    getStorage: () => ({ getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) }),
    createAudio: () => { const media = new MediaFixture(); decks.push(media); return media; },
    ...overrides,
  });
  return { music, decks, errors, caption, toggle, state, storage, writes: () => writes,
    time(value) { time = value; }, inactive(value) { inactive = value; } };
}

test("capture mutes both music decks across unlock and restores them without changing volume", () => {
  const { music, decks } = setup();
  music.setVolume(0.6);
  music.setMuted(true);
  expect(decks).toHaveLength(0);
  music.unlock(0.55);
  expect(decks.map(deck => deck.muted)).toEqual([true, true]);
  music.setMuted(false);
  expect(decks.map(deck => deck.muted)).toEqual([false, false]);
  music.setMuted(true);
  expect(decks.map(deck => deck.muted)).toEqual([true, true]);
  expect(music.volume).toBe(0.6);
});

test("music allocates lazily and fades only after the replacement actually starts", async () => {
  const f = setup();
  const { music } = f;
  for (let frame = 0; frame < 60; frame++) music.update(0.55);
  expect(f.decks).toHaveLength(0);
  expect(f.writes()).toBe(1);
  music.unlock(0.55);
  music.resume(0.55);
  const [a, b] = f.decks;
  expect(a.calls).toHaveLength(1);
  a.calls[0].allow();
  await Promise.resolve();
  expect(a.paused).toBe(false);
  expect(a.volume).toBe(0.35);
  music.update(0.95);
  expect(b.calls).toHaveLength(1);
  expect(b.volume).toBe(0);
  f.time(6500);
  music.update(0.95);
  expect(a.volume).toBe(0.35); // Slow buffering did not begin a fade.
  b.calls[0].allow();
  await Promise.resolve();
  f.time(8000);
  music.update(0.95);
  expect(a.volume).toBeCloseTo(0.175);
  expect(b.volume).toBeCloseTo(0.175);
  f.time(9600);
  music.update(0.95);
  expect(a.paused).toBe(true);
  expect(b.volume).toBe(0.35);
});

test("blocked or slow playback leaves the old track playing and retries on actual gesture", async () => {
  const f = setup();
  f.music.unlock(0.55);
  const [a, b] = f.decks;
  a.calls[0].allow();
  await Promise.resolve();
  f.music.update(0.95);
  b.calls[0].deny();
  await Promise.resolve();
  f.music.resume(0.95);
  expect(b.calls).toHaveLength(1);
  expect(a.volume).toBe(0.35);
  expect(a.paused).toBe(false);
  expect(f.errors).toEqual(["NotAllowedError"]);
  f.music.unlock(0.95);
  expect(b.calls).toHaveLength(2);
  f.time(13000);
  f.music.update(0.95);
  expect(a.paused).toBe(false);
  expect(b.paused).toBe(true);
  b.calls[1].allow(); // Late media event must not silence the old track.
  await Promise.resolve();
  expect(a.volume).toBe(0.35);
  expect(b.paused).toBe(true);
});

test("Rusty Anchor stays exclusive; inactive tabs and disabled music release pending decks", async () => {
  const f = setup();
  f.music.unlock(0.55);
  const [a, b] = f.decks;
  a.calls[0].allow();
  await Promise.resolve();
  f.music.update(0.55, "neonBar");
  expect(a.paused).toBe(true); // Entering an exclusive venue cannot leak exterior music.
  b.calls[0].allow();
  await Promise.resolve();
  expect(b.volume).toBe(0.35);
  f.inactive(true);
  f.music.pause();
  expect(b.paused).toBe(true);
  f.music.resume(0.55, "neonBar");
  expect(b.calls).toHaveLength(1);
  f.inactive(false);
  f.music.resume(0.55, "neonBar");
  expect(b.calls).toHaveLength(2);
  f.music.setEnabled(false, 0.55, "neonBar");
  b.calls[1].allow();
  await Promise.resolve();
  expect(b.paused).toBe(true);
  expect(f.state.get("aria-pressed")).toBe("false");
  expect(f.state.get("aria-label")).toBe("Play music");
  f.music.setVolume(0.2);
  expect(f.music.volume).toBe(0.2);
  expect(f.storage.get("turboHeatMusicVolume")).toBe("0.2");
  f.music.setEnabled(true, 0.55, "neonBar");
  b.calls[2].allow();
  await Promise.resolve();
  expect(b.volume).toBe(0.2);
  f.music.update(0.55);
  expect(b.paused).toBe(true); // Exiting Rusty is also exclusive.
});

test("water navigation alternates both beach tracks and crossfades to and from the previous song", async () => {
  const f = setup();
  const { music } = f;
  music.unlock(0.55);
  const [a, b] = f.decks;
  a.calls[0].allow();
  await Promise.resolve();
  expect(f.caption.value).toBe("day");

  // Entering water crossfades from the outdoor song.
  music.update(0.55, undefined, undefined, true);
  expect(f.caption.value).toBe("Island Breezes");
  expect(b.calls).toHaveLength(1);
  expect(a.paused).toBe(false);
  b.calls[0].allow();
  await Promise.resolve();
  f.time(1500);
  music.update(0.55, undefined, 1500, true);
  expect(a.volume).toBeCloseTo(0.175);
  expect(b.volume).toBeCloseTo(0.175);
  f.time(3000);
  music.update(0.55, undefined, 3000, true);
  expect(a.paused).toBe(true);
  expect(b.volume).toBe(0.35);

  // Leaving water crossfades back to the previous outdoor song.
  music.update(0.55, undefined, 3000, false);
  expect(f.caption.value).toBe("day");
  expect(b.paused).toBe(false);
  a.calls[1].allow();
  await Promise.resolve();
  f.time(4500);
  music.update(0.55, undefined, 4500, false);
  expect(b.volume).toBeCloseTo(0.175);
  expect(a.volume).toBeCloseTo(0.175);
  f.time(6000);
  music.update(0.55, undefined, 6000, false);
  expect(b.paused).toBe(true);
  expect(a.volume).toBe(0.35);

  // The next water trip plays the second beach track.
  music.update(0.55, undefined, 6000, true);
  expect(f.caption.value).toBe("Seaside Drift");
  b.calls[1].allow();
  await Promise.resolve();
  f.time(7500);
  music.update(0.55, undefined, 7500, true);
  expect(a.volume).toBeCloseTo(0.175);
  expect(b.volume).toBeCloseTo(0.175);
});

test("beach music crossfades even through the exclusive Rusty Anchor interior", async () => {
  const f = setup();
  f.music.unlock(0.55, undefined, true);
  const [a, b] = f.decks;
  a.calls[0].allow();
  await Promise.resolve();
  expect(f.caption.value).toBe("Island Breezes");

  f.music.update(0.55, "neonBar", 0, true);
  expect(a.paused).toBe(false);
  b.calls[0].allow();
  await Promise.resolve();
  f.time(1500);
  f.music.update(0.55, "neonBar", 1500, true);
  expect(a.volume).toBeCloseTo(0.175);
  expect(b.volume).toBeCloseTo(0.175);
  f.time(3000);
  f.music.update(0.55, "neonBar", 3000, true);
  expect(a.paused).toBe(true);

  f.music.update(0.55, undefined, 3000, true);
  expect(f.caption.value).toBe("Seaside Drift");
  expect(b.paused).toBe(false);
  a.calls[1].allow();
  await Promise.resolve();
  f.time(4500);
  f.music.update(0.55, undefined, 4500, true);
  expect(b.volume).toBeCloseTo(0.175);
  expect(a.volume).toBeCloseTo(0.175);
});

test("water vehicle predicate requires a water-capable vehicle afloat on the surface", () => {
  expect(isWaterVehicleAfloat({ spec: { category: "watercraft" }, x: 0, z: 500 })).toBe(true);
  expect(isWaterVehicleAfloat({ spec: { category: "watercraft" }, x: 0, z: 0 })).toBe(false);
  expect(isWaterVehicleAfloat({ spec: { category: "car" }, x: 0, z: 500 })).toBe(false);
  expect(isWaterVehicleAfloat({ spec: { id: "seaplane", flight: "water" }, x: 0, z: 500,
    altitude: 10.5, flightPhase: "cruise" })).toBe(false);
  expect(isWaterVehicleAfloat({ spec: { id: "seaplane", flight: "water" }, x: 0, z: 500,
    altitude: 0, flightPhase: "water" })).toBe(true);
});

test("entering a home interior fades in the Safehouse Lounge track from silence", async () => {
  const f = setup();
  f.music.unlock(0.55);
  const [a, b] = f.decks;
  a.calls[0].allow();
  await Promise.resolve();
  expect(f.caption.value).toBe("day");

  f.music.update(0.55, "biscayne_l_wing", 0, false);
  expect(f.caption.value).toBe("Safehouse Lounge");
  expect(b.calls).toHaveLength(1);
  b.calls[0].allow();
  await Promise.resolve();
  // The fade-in starts from volume 0.
  expect(b.volume).toBe(0);
  f.time(1500);
  f.music.update(0.55, "biscayne_l_wing", 1500, false);
  expect(b.volume).toBeCloseTo(0.175);
  f.time(3000);
  f.music.update(0.55, "biscayne_l_wing", 3000, false);
  expect(b.volume).toBe(0.35);
  expect(a.paused).toBe(true);
});

test("re-entering a water vehicle resumes the beach track from where it left off with a fade-in", async () => {
  const singleBeachTracks = { ...tracks, beach: [track("Aquatic Kisses")] };
  const f = setup({ tracks: singleBeachTracks });
  const { music } = f;
  music.unlock(0.55, undefined, true);
  const [a, b] = f.decks;
  a.calls[0].allow();
  await Promise.resolve();
  expect(f.caption.value).toBe("Aquatic Kisses");

  // Simulate playback advancing, then leaving the water vehicle.
  a.currentTime = 42.5;
  music.update(0.55, undefined, 0, false);
  expect(f.caption.value).toBe("day");
  b.calls[0].allow();
  await Promise.resolve();
  f.time(3000);
  music.update(0.55, undefined, 3000, false);
  expect(a.paused).toBe(true);
  expect(a.currentTime).toBe(42.5);

  // Re-entering the water vehicle resumes from 42.5 and fades in from silence.
  music.update(0.55, undefined, 3000, true);
  expect(f.caption.value).toBe("Aquatic Kisses");
  expect(a.currentTime).toBe(42.5);
  expect(a.volume).toBe(0);
  a.calls[1].allow();
  await Promise.resolve();
  f.time(4500);
  music.update(0.55, undefined, 4500, true);
  expect(a.volume).toBeCloseTo(0.175);
  expect(b.volume).toBeCloseTo(0.175);
  f.time(6000);
  music.update(0.55, undefined, 6000, true);
  expect(a.volume).toBe(0.35);
  expect(b.paused).toBe(true);

  // Even after the beach deck is reused by another station, returning restores saved playback time.
  a.currentTime = 87.25;
  music.update(0.55, undefined, 6000, false);
  b.calls[1].allow();
  await Promise.resolve();
  f.time(9000);
  music.update(0.55, undefined, 9000, false);
  music.update(0.55, "biscayne_l_wing", 9000, false);
  a.calls[2].allow();
  await Promise.resolve();
  f.time(12000);
  music.update(0.55, "biscayne_l_wing", 12000, false);
  // Deck a now holds Safehouse Lounge; returning to water loads Aquatic Kisses onto deck b.
  b.currentTime = 0;
  music.update(0.55, undefined, 12000, true);
  expect(b.currentTime).toBe(87.25);
});

test("Club Marea Social plays only puerto-rico-MelodiaRomantica.m4a inside the interior", async () => {
  const f = setup({ tracks: undefined });
  f.music.unlock(0.55, "clubMarea");
  const [a] = f.decks;
  expect(f.caption.value).toBe("Melodia Romantica");
  expect(a.loop).toBe(true);
  expect(a.src).toContain("puerto-rico-MelodiaRomantica.m4a");
  a.calls[0].allow();
  await Promise.resolve();
  f.music.update(0.95, "clubMarea");
  expect(f.caption.value).toBe("Melodia Romantica");
  expect(a.calls).toHaveLength(1);
  expect(f.decks[1].calls).toHaveLength(0);
});

test("both aquarium interiors alternate between jungle-bass.m4a and aquarium.m4a", async () => {
  const f = setup({ tracks: undefined });
  f.music.unlock(0.55, "deepEndAquarium");
  const [a, b] = f.decks;
  expect(f.caption.value).toBe("Jungle Bass");
  expect(a.src).toContain("jungle-bass.m4a");
  a.calls[0].allow();
  await Promise.resolve();

  f.music.update(0.55);
  b.calls[0].allow();
  await Promise.resolve();
  f.time(3000);
  f.music.update(0.55);

  f.music.update(0.55, "tidalWaveMall", 3000);
  expect(f.caption.value).toBe("Aquarium");
  expect(a.src).toContain("aquarium.m4a");
});

test("scenarioForContext maps wanted, speed and collecting to music energy", async () => {
  const { scenarioForContext } = await import("../../game3d/music-controller.js");
  expect(scenarioForContext({ wantedStars: 3 })).toBe("heat");
  expect(scenarioForContext({ wantedStars: 1 })).toBe("tension");
  expect(scenarioForContext({ vehicleSpeed: 25 })).toBe("groove");
  expect(scenarioForContext({ nearCollectible: true })).toBe("chill");
  expect(scenarioForContext({ swimming: true })).toBe("chill");
  expect(scenarioForContext({})).toBe("cruise");
  expect(scenarioForContext({ wantedStars: 5, nearCollectible: true })).toBe("heat");
});

test("wanted stars switch to heat tracks immediately and calm drops back only after a long hold", () => {
  const f = setup({ tracks: undefined });
  f.music.unlock(0.55);
  expect(f.caption.value).toBe("Palm & Pastel");
  f.music.update(0.55, undefined, 1000, false, { wantedStars: 3 });
  expect(f.music.scenario).toBe("heat");
  expect(f.caption.value).toBe("Sirens Over Coral");
  f.music.update(0.55, undefined, 2000, false, {});
  expect(f.music.scenario).toBe("heat");
  f.music.update(0.55, undefined, 15000, false, {});
  expect(f.music.scenario).toBe("heat");
  f.music.update(0.55, undefined, 60000, false, {});
  expect(f.music.scenario).toBe("cruise");
});

test("collecting fruit switches outdoor music to the chill pool", () => {
  const f = setup({ tracks: undefined });
  f.music.unlock(0.95, undefined, false, { nearCollectible: true });
  expect(f.music.scenario).toBe("chill");
  expect(f.caption.value).toBe("Foggy Boulevard");
});

test("map 2 and map 3 use their own region music pools", () => {
  const mangrove = setup({ tracks: undefined });
  mangrove.music.unlock(0.55, undefined, false, { regionId: "mangrove-bay-2" });
  expect(mangrove.caption.value).toBe("Mangrove Morning");
  mangrove.music.update(0.55, undefined, 1000, false, { regionId: "mangrove-bay-2", wantedStars: 4 });
  expect(mangrove.caption.value).toBe("Swamp Pursuit");
  const rust = setup({ tracks: undefined });
  rust.music.unlock(0.95, undefined, false, { regionId: "rust-harbor-3", nearCollectible: true });
  expect(rust.caption.value).toBe("Harbor Fog Lanterns");
});

test("a quick gas tap and stop never flips the song; sustained speed does", () => {
  const f = setup({ tracks: undefined });
  f.music.unlock(0.55);
  const first = f.caption.value;
  // Gas hard for 2s, stop: still cruise, same song.
  f.music.update(0.55, undefined, 1000, false, { vehicleSpeed: 20 });
  f.music.update(0.55, undefined, 3000, false, { vehicleSpeed: 20 });
  f.music.update(0.55, undefined, 4000, false, { vehicleSpeed: 0 });
  expect(f.music.scenario).toBe("cruise");
  expect(f.caption.value).toBe(first);
  // Sustained fast driving for 8s+: groove.
  f.music.update(0.55, undefined, 10000, false, { vehicleSpeed: 20 });
  f.music.update(0.55, undefined, 19000, false, { vehicleSpeed: 20 });
  expect(f.music.scenario).toBe("groove");
  // Stopping does not drop back for at least 45s of scenario age + 20s calm.
  f.music.update(0.55, undefined, 20000, false, {});
  f.music.update(0.55, undefined, 45000, false, {});
  expect(f.music.scenario).toBe("groove");
  f.music.update(0.55, undefined, 70000, false, {});
  expect(f.music.scenario).toBe("cruise");
});
