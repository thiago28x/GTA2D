import { expect, test } from "bun:test";
import { createMusicController } from "../../game3d/music-controller.js";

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
