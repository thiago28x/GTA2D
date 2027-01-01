import { isOnLandOrBridge } from "../shared/island-math.js";
import { isHomeInterior } from "../shared/interiors.js";
import { isWaterCapableVehicle } from "../shared/seaplane-physics.js";
import { getPlatformConfig, isBundledCapacitorOrigin } from "../shared/platform-runtime.js";

function resolveMusicSrc(src) {
  if (!isBundledCapacitorOrigin()) return src;
  const { apiBaseUrl } = getPlatformConfig();
  if (!apiBaseUrl) return src;
  try {
    const parsed = new URL(src);
    if (parsed.pathname.includes("/assets/music/")) {
      const idx = parsed.pathname.indexOf("/assets/music/");
      return apiBaseUrl + parsed.pathname.slice(idx);
    }
  } catch {}
  return src;
}

const MUSIC_TRACKS = {
  safehouse: {
    id: "safehouse-lounge",
    title: "Safehouse Lounge",
    src: new URL("../assets/music/safehouse/Safehouse-Lounge.m4a", import.meta.url).href,
  },
  beach: [
    {
      id: "beach-aquatic-kisses",
      title: "Aquatic Kisses",
      src: new URL("../assets/music/beach/aquatic-kisses.m4a", import.meta.url).href,
    },
    {
      id: "beach-island-breezes",
      title: "Island Breezes",
      src: new URL("../assets/music/beach/Island Breezes.m4a", import.meta.url).href,
    },
    {
      id: "beach-seaside-drift",
      title: "Seaside Drift",
      src: new URL("../assets/music/beach/Seaside Drift.m4a", import.meta.url).href,
    },
  ],
  saltyParrot: {
    id: "salty-parrot-neon-tropicana",
    title: "Neon Tropicana",
    src: new URL("../assets/music/interior/saltyparrot/NeonTropicana.m4a", import.meta.url).href,
  },
  rustyAnchor: {
    id: "rusty-anchor",
    title: "Rusty Anchor",
    src: new URL("../assets/music/interior/rusty-anchor/Rusty Anchor.m4a", import.meta.url).href,
  },
  clubMarea: {
    id: "club-marea-melodia-romantica",
    title: "Melodia Romantica",
    src: new URL("../assets/music/interior/marea-club-puerto-rico/puerto-rico-MelodiaRomantica.m4a", import.meta.url).href,
  },
  aquarium: [
    {
      id: "aquarium-jungle-bass",
      title: "Jungle Bass",
      src: new URL("../assets/music/jungle-bass.m4a", import.meta.url).href,
    },
    {
      id: "aquarium",
      title: "Aquarium",
      src: new URL("../assets/music/aquarium.m4a", import.meta.url).href,
    },
  ],
  casino: [
    {
      id: "casino-1",
      title: "Casino 1",
      src: new URL("../assets/music/interior/casino/casino1.m4a", import.meta.url).href,
    }
 
  ],
  morning: [{
    id: "morning",
    title: "Miami Sunrise Loop",
    src: new URL("../assets/music/morning/Miami Sunrise Loop.mp3", import.meta.url).href,
  }, {
    id: "morning-neon-skyline",
    title: "Neon Skyline",
    src: new URL("../assets/music/morning/neon-skyline.m4a", import.meta.url).href,
  }],
  day: [
    {
      id: "day",
      title: "Palm & Pastel",
      src: new URL("../assets/music/day/Palm & Pastel.mp3", import.meta.url).href,
    },
    {
      id: "day-neon-coastline-cruise",
      title: "Neon Coastline Cruise",
      src: new URL("../assets/music/day/day-Neon Coastline Cruise.m4a", import.meta.url).href,
    },
    {
      id: "day-coral-aero",
      title: "Coral Aero",
      src: new URL("../assets/music/day/coral-aero.mp3", import.meta.url).href,
    },
    {
      id: "day-psx-beach-circuit",
      title: "PSX Beach Circuit",
      src: new URL("../assets/music/day/psx-beach-circuit.mp3", import.meta.url).href,
    },
    {
      id: "day-jungle-coast-liquid",
      title: "Jungle Coast Liquid",
      src: new URL("../assets/music/day/jungle-coast-liquid.mp3", import.meta.url).href,
    },
    {
      id: "day-sirens-over-coral",
      title: "Sirens Over Coral",
      src: new URL("../assets/music/day/sirens-over-coral.mp3", import.meta.url).href,
    },
    {
      id: "day-boardwalk-getaway",
      title: "Boardwalk Getaway",
      src: new URL("../assets/music/day/boardwalk-getaway.mp3", import.meta.url).href,
    },
    {
      id: "day-pastel-marina-funk",
      title: "Pastel Marina Funk",
      src: new URL("../assets/music/day/pastel-marina-funk.mp3", import.meta.url).href,
    },
  ],
  night: [
    {
      id: "night",
      title: "Midnight Coastal Drive",
      src: new URL("../assets/music/night/Midnight Coastal Drive.mp3", import.meta.url).href,
    },
    {
      id: "night-foggy-boulevard",
      title: "Foggy Boulevard",
      src: new URL("../assets/music/night/night-Foggy Boulevard.m4a", import.meta.url).href,
    },
    {
      id: "night-magenta-dusk-roam",
      title: "Magenta Dusk Roam",
      src: new URL("../assets/music/night/MagentaDuskRoam.m4a", import.meta.url).href,
    },
    {
      id: "night-midnight-highway",
      title: "Midnight Highway",
      src: new URL("../assets/music/night/Midnight Highway.m4a", import.meta.url).href,
    },
    {
      id: "night-neon-drift",
      title: "Neon Drift",
      src: new URL("../assets/music/night/NeonDrift.m4a", import.meta.url).href,
    },
    {
      id: "night-blade-driver",
      title: "Blade Driver",
      src: new URL("../assets/music/night/night-blade-driver.m4a", import.meta.url).href,
    },
    {
      id: "night-midnight-juno-rain",
      title: "Midnight Juno Rain",
      src: new URL("../assets/music/night/midnight-juno-rain.mp3", import.meta.url).href,
    },
    {
      id: "night-aquarium-after-dark",
      title: "Aquarium After Dark",
      src: new URL("../assets/music/night/aquarium-after-dark.mp3", import.meta.url).href,
    },
    {
      id: "night-psx-neon-jungle",
      title: "PSX Neon Jungle",
      src: new URL("../assets/music/night/psx-neon-jungle.mp3", import.meta.url).href,
    },
    {
      id: "night-magenta-pursuit",
      title: "Magenta Pursuit",
      src: new URL("../assets/music/night/magenta-pursuit.mp3", import.meta.url).href,
    },
    {
      id: "night-aquarium-riot",
      title: "Aquarium Riot",
      src: new URL("../assets/music/night/aquarium-riot.mp3", import.meta.url).href,
    },
    {
      id: "night-magenta-boardwalk",
      title: "Magenta Boardwalk",
      src: new URL("../assets/music/night/magenta-boardwalk.mp3", import.meta.url).href,
    },
  ],
};

// Per-map identity pools. A region pool replaces the default outdoor pool
// for that period; scenario energy still steers inside the pool.
const REGION_TRACKS = {
  "mangrove-bay-2": {
    morning: [{ id: "mangrove-morning", title: "Mangrove Morning", energy: 1,
      src: new URL("../assets/music/regions/mangrove-bay/mangrove-morning.m4a", import.meta.url).href }],
    day: [
      { id: "mangrove-morning", title: "Mangrove Morning", energy: 1,
        src: new URL("../assets/music/regions/mangrove-bay/mangrove-morning.m4a", import.meta.url).href },
      { id: "mangrove-boardwalk-pickup", title: "Boardwalk Pickup", energy: 2,
        src: new URL("../assets/music/regions/mangrove-bay/boardwalk-pickup.m4a", import.meta.url).href },
      { id: "mangrove-muddy-dock-funk", title: "Muddy Dock Funk", energy: 3,
        src: new URL("../assets/music/regions/mangrove-bay/muddy-dock-funk.m4a", import.meta.url).href },
      { id: "mangrove-swamp-pursuit", title: "Swamp Pursuit", energy: 5,
        src: new URL("../assets/music/regions/mangrove-bay/swamp-pursuit.m4a", import.meta.url).href },
    ],
    night: [
      { id: "mangrove-firefly-bayou", title: "Firefly Bayou", energy: 1,
        src: new URL("../assets/music/regions/mangrove-bay/firefly-bayou.m4a", import.meta.url).href },
      { id: "mangrove-dock-row-lanterns", title: "Dock Row Lanterns", energy: 3,
        src: new URL("../assets/music/regions/mangrove-bay/dock-row-lanterns.m4a", import.meta.url).href },
      { id: "mangrove-swamp-pursuit", title: "Swamp Pursuit", energy: 5,
        src: new URL("../assets/music/regions/mangrove-bay/swamp-pursuit.m4a", import.meta.url).href },
    ],
  },
  "rust-harbor-3": {
    morning: [{ id: "rust-dry-dock-coffee", title: "Dry Dock Coffee", energy: 1,
      src: new URL("../assets/music/regions/rust-harbor/dry-dock-coffee.m4a", import.meta.url).href }],
    day: [
      { id: "rust-dry-dock-coffee", title: "Dry Dock Coffee", energy: 1,
        src: new URL("../assets/music/regions/rust-harbor/dry-dock-coffee.m4a", import.meta.url).href },
      { id: "rust-container-yard-cruise", title: "Container Yard Cruise", energy: 2,
        src: new URL("../assets/music/regions/rust-harbor/container-yard-cruise.m4a", import.meta.url).href },
      { id: "rust-muscle-car-avenue", title: "Muscle Car Avenue", energy: 3,
        src: new URL("../assets/music/regions/rust-harbor/muscle-car-avenue.m4a", import.meta.url).href },
      { id: "rust-harbor-chase", title: "Rust Harbor Chase", energy: 5,
        src: new URL("../assets/music/regions/rust-harbor/rust-harbor-chase.m4a", import.meta.url).href },
    ],
    night: [
      { id: "rust-harbor-fog-lanterns", title: "Harbor Fog Lanterns", energy: 1,
        src: new URL("../assets/music/regions/rust-harbor/harbor-fog-lanterns.m4a", import.meta.url).href },
      { id: "rust-electric-avenue-nights", title: "Electric Avenue Nights", energy: 3,
        src: new URL("../assets/music/regions/rust-harbor/electric-avenue-nights.m4a", import.meta.url).href },
      { id: "rust-harbor-chase", title: "Rust Harbor Chase", energy: 5,
        src: new URL("../assets/music/regions/rust-harbor/rust-harbor-chase.m4a", import.meta.url).href },
    ],
  },
};
MUSIC_TRACKS.regions = REGION_TRACKS;

// Scenario energy per outdoor track (catalog + prompts: assets/music/songs.json).
// chill 1-2: fruit/beach/islet. cruise: default. groove/tension 3-4: fast
// driving, wanted 1-2. heat 4+: wanted 3+, shooting, full chase.
const TRACK_ENERGY = {
  morning: 1, "morning-neon-skyline": 2,
  day: 1, "day-neon-coastline-cruise": 3, "day-coral-aero": 1,
  "day-psx-beach-circuit": 4, "day-jungle-coast-liquid": 4, "day-pastel-marina-funk": 2,
  "day-sirens-over-coral": 5, "day-boardwalk-getaway": 5,
  night: 2, "night-foggy-boulevard": 1, "night-magenta-dusk-roam": 2,
  "night-midnight-highway": 3, "night-neon-drift": 3, "night-blade-driver": 4,
  "night-midnight-juno-rain": 1, "night-aquarium-after-dark": 2,
  "night-psx-neon-jungle": 4, "night-magenta-boardwalk": 3,
  "night-magenta-pursuit": 5, "night-aquarium-riot": 5,
};
for (const pool of [MUSIC_TRACKS.morning, MUSIC_TRACKS.day, MUSIC_TRACKS.night]) {
  for (const track of pool) track.energy = TRACK_ENERGY[track.id] ?? 2;
}

export const SCENARIO_ENERGY = { chill: 1, cruise: 2, groove: 3, tension: 3, heat: 4 };

/** Desired outdoor scenario from live game context. Pure; hysteresis lives in the controller. */
export function scenarioForContext({ wantedStars = 0, vehicleSpeed = 0, nearCollectible = false, swimming = false } = {}) {
  if (wantedStars >= 3) return "heat";
  if (wantedStars >= 1) return "tension";
  if (Math.abs(vehicleSpeed) > 15) return "groove";
  if (nearCollectible || swimming) return "chill";
  return "cruise";
}

function scenarioPool(choices, scenario) {
  if (scenario === "cruise") return choices;
  const target = SCENARIO_ENERGY[scenario] ?? 2;
  const pool = choices.filter(track => scenario === "chill"
    ? (track.energy ?? 2) <= 1
    : scenario === "heat"
      ? (track.energy ?? 2) >= 5
      : (track.energy ?? 2) >= target);
  if (pool.length) return pool;
  const relaxed = choices.filter(track => scenario === "heat" ? (track.energy ?? 2) >= 4 : (track.energy ?? 2) <= 2);
  return relaxed.length ? relaxed : choices;
}

const VOLUME_KEY = "turboHeatMusicVolume";
const DEFAULT_VOLUME = 0.35;
const CROSSFADE_MS = 3000;
const PLAY_DEADLINE_MS = 12000;

function outdoorPeriod(time) {
  const normalized = Number.isFinite(time) ? ((time % 1) + 1) % 1 : 0;
  const minutes = Math.floor(normalized * 24 * 60);
  if (minutes >= 4 * 60 + 3 && minutes < 12 * 60) return "morning";
  return minutes >= 12 * 60 && minutes < 20 * 60 + 47 ? "day" : "night";
}

/**
 * True while a water-capable vehicle is floating on the water surface
 * (not parked on land/a pier, and not flying).
 */
export function isWaterVehicleAfloat(vehicle, map = null) {
  return Boolean(vehicle && isWaterCapableVehicle(vehicle.spec)
    && (vehicle.altitude || 0) <= 0.05
    && (!vehicle.flightPhase || vehicle.flightPhase === "water")
    && !isOnLandOrBridge(vehicle.x, vehicle.z, 0.8, map));
}

export function createMusicController({
  label, toggle, tracks = MUSIC_TRACKS, createAudio = () => new Audio(),
  inactive = () => document.hidden || !document.hasFocus(),
  translate = text => text, getStorage = () => localStorage,
  now = () => performance.now(), onError = error => console.warn("Could not play background music.", error),
} = {}) {
  const indexes = { morning: 0, day: 0, night: 0, beach: 0, casino: 0, aquarium: 0 }, heard = new Set();
  const reported = new Set();
  const deckTracks = new WeakMap(), savedTimes = new Map();
  const isBeach = id => (tracks.beach ?? []).some(item => item.id === id);
  let period = null, station = null;
  let scenario = "cruise", pendingScenario = null, pendingSince = 0, scenarioSince = 0;
  let decks, active = null, selected = null, pending = null, fade = null;
  let needsGesture = null;
  let enabled = true, unlocked = false, volume = DEFAULT_VOLUME;
  let muted = false, ducked = false;
  try {
    const saved = parseFloat(getStorage().getItem(VOLUME_KEY));
    if (Number.isFinite(saved)) volume = Math.max(0, Math.min(1, saved));
  } catch { /* Browser storage is optional. */ }

  // Scenario changes must be rare and sticky: a quick gas tap or walking
  // past a fruit tree must never flip the song. Wanted heat/tension answer
  // immediately; groove needs 8s of sustained speed, chill needs 6s of
  // sustained collecting, and any energy drop needs 20s of calm plus a
  // 45s minimum stay in the current scenario.
  const SCENARIO_HOLD_MS = { heat: 0, tension: 0, groove: 8000, chill: 6000, cruise: 20000 };
  function resolveScenario(context, timestamp) {
    const desired = scenarioForContext(context);
    if (!station) {
      scenario = desired;
      scenarioSince = timestamp;
      pendingScenario = null;
      return scenario;
    }
    if (desired === scenario) { pendingScenario = null; return scenario; }
    if (pendingScenario !== desired) {
      pendingScenario = desired;
      pendingSince = timestamp;
      if ((SCENARIO_HOLD_MS[desired] ?? 20000) > 0) return scenario;
    }
    const heldMs = timestamp - pendingSince;
    const up = desired === "heat" || desired === "tension" || (SCENARIO_ENERGY[desired] ?? 2) > (SCENARIO_ENERGY[scenario] ?? 2);
    const needMs = SCENARIO_HOLD_MS[desired] ?? 20000;
    if (heldMs >= needMs && (up || timestamp - scenarioSince >= 45000)) {
      scenario = desired;
      scenarioSince = timestamp;
      pendingScenario = null;
    }
    return scenario;
  }

  function select(time, interiorType, onWater = false, context = {}, timestamp = now()) {
    let track, nextStation;
    if (tracks.safehouse && isHomeInterior(interiorType)) {
      track = tracks.safehouse;
      nextStation = "home";
    } else if (interiorType === "neonBar") {
      track = tracks.rustyAnchor;
      nextStation = "neonBar";
    } else if (interiorType === "tikiBar") {
      track = tracks.saltyParrot;
      nextStation = "tikiBar";
    } else if (interiorType === "clubMarea" && tracks.clubMarea) {
      track = tracks.clubMarea;
      nextStation = "clubMarea";
    } else if ((interiorType === "deepEndAquarium" || interiorType === "tidalWaveMall") && tracks.aquarium?.length) {
      const choices = tracks.aquarium;
      if (station !== "aquarium") {
        if (heard.has("aquarium")) indexes.aquarium = (indexes.aquarium + 1) % choices.length;
        heard.add("aquarium");
      }
      track = choices[indexes.aquarium];
      nextStation = "aquarium";
    } else if (interiorType === "luckyTideCasino") {
      const choices = tracks.casino;
      if (station !== "casino") {
        if (heard.has("casino")) indexes.casino = (indexes.casino + 1) % choices.length;
        heard.add("casino");
      }
      track = choices[indexes.casino];
      nextStation = "casino";
    } else if (onWater) {
      const choices = tracks.beach;
      if (station !== "beach") {
        if (heard.has("beach")) indexes.beach = (indexes.beach + 1) % choices.length;
        heard.add("beach");
      }
      track = choices[indexes.beach];
      nextStation = "beach";
    } else {
      const nextPeriod = outdoorPeriod(time);
      const activeScenario = resolveScenario(context, timestamp);
      const regionPool = tracks.regions?.[context.regionId]?.[nextPeriod];
      const choices = scenarioPool(regionPool?.length ? regionPool : tracks[nextPeriod], activeScenario);
      const key = `${context.regionId ?? "default"}:${nextPeriod}:${activeScenario}`;
      if (station !== `outdoor:${key}`) {
        if (heard.has(key)) indexes[key] = ((indexes[key] ?? 0) + 1) % choices.length;
        heard.add(key);
        period = nextPeriod;
      }
      // Keep the current song if it already fits the new scenario pool:
      // a scenario change alone should not restart the music.
      track = choices.find(item => item.id === selected?.id)
        ?? choices[(indexes[key] ?? 0) % choices.length];
      nextStation = `outdoor:${key}`;
    }
    station = nextStation;
    if (selected?.id === track.id) return false;
    selected = track;
    if (label && label.textContent !== track.title) label.textContent = track.title;
    return true;
  }

  function ensureDecks() {
    if (!decks) decks = [createAudio(), createAudio()].map(player => {
      player.loop = true;
      player.preload = "none";
      player.muted = muted;
      player.volume = 0;
      return player;
    });
    return decks;
  }

  function saveBeachTime(player) {
    const id = deckTracks.get(player);
    if (id && isBeach(id) && Number.isFinite(player.currentTime) && player.currentTime > 0) {
      savedTimes.set(id, player.currentTime);
    }
  }

  function endFade(reset = false, settleVolume = true) {
    if (!fade) return;
    fade.from.pause();
    saveBeachTime(fade.from);
    if (reset && !isBeach(deckTracks.get(fade.from))) {
      try { fade.from.currentTime = 0; } catch { /* The media may already be closing. */ }
    }
    fade.from.volume = 0;
    if (settleVolume) fade.to.volume = volume;
    fade = null;
  }

  function stopPending() {
    if (!pending) return;
    const { player } = pending;
    pending = null;
    player.pause();
    player.volume = 0;
  }

  function pause() {
    stopPending();
    endFade();
    for (const player of decks ?? []) {
      player.pause();
      saveBeachTime(player);
      player.volume = 0;
    }
  }

  function settle(attempt, error = null) {
    if (pending !== attempt) return;
    if (!enabled || inactive() || selected?.id !== attempt.track.id) {
      stopPending();
      return;
    }
    if (error) {
      stopPending();
      needsGesture = attempt.track.id;
      if (error.name !== "AbortError" && !reported.has(attempt.track.id)) {
        reported.add(attempt.track.id);
        onError(error);
      }
      return;
    }

    pending = null;
    needsGesture = null;
    active = { player: attempt.player, track: attempt.track };
    // Do not fade out the previous station while the new audio is still
    // loading or if entirely denied by the browser.
    if (attempt.crossfade && !attempt.outgoing.paused) {
      fade = { from: attempt.outgoing, to: attempt.player, startedAt: now(), fromVolume: attempt.outgoing.volume };
    } else {
      if (attempt.outgoing) { attempt.outgoing.pause(); saveBeachTime(attempt.outgoing); attempt.outgoing.volume = 0; }
      attempt.player.volume = volume;
    }
  }

  function start(gesture = false) {
    const track = selected;
    if (!enabled || ducked || !unlocked || !track || inactive() || pending?.track.id === track.id) return;
    stopPending();
    if (needsGesture === track.id && !gesture) return;
    if (active?.track.id === track.id && !active.player.paused) return;

    // Keep the incoming deck at its current level when interrupting a fade,
    // so switching stations mid-crossfade never jumps in volume.
    endFade(false, false);
    const [a, b] = ensureDecks();
    const same = active?.track.id === track.id;
    const player = same ? active.player : active?.player === a ? b : a;
    const outgoing = same ? null : active?.player;
    const exclusive = tracks.rustyAnchor.id;
    const isSafehouse = tracks.safehouse && track.id === tracks.safehouse.id;
    const crossfade = Boolean(outgoing && !outgoing.paused && (isBeach(active?.track.id) || isBeach(track.id)
      || (active?.track.id !== exclusive && track.id !== exclusive) || isSafehouse));
    if (!same) {
      player.pause();
      saveBeachTime(player);
      const trackSrc = resolveMusicSrc(track.src);
      const alreadyLoaded = deckTracks.get(player) === track.id && player.src === trackSrc;
      if (!alreadyLoaded) {
        player.src = trackSrc;
        deckTracks.set(player, track.id);
        if (isBeach(track.id)) {
          const resumeAt = savedTimes.get(track.id);
          if (Number.isFinite(resumeAt) && resumeAt > 0) {
            const seek = () => {
              if (deckTracks.get(player) !== track.id) return;
              try { player.currentTime = resumeAt; } catch { /* Ignore seek errors before metadata. */ }
            };
            seek();
            player.addEventListener?.("loadedmetadata", seek, { once: true });
          }
        }
      }
    }
    if (outgoing && !crossfade) { outgoing.pause(); saveBeachTime(outgoing); outgoing.volume = 0; }
    player.volume = crossfade ? 0 : volume;
    // When entering a safehouse, always fade in from 0 volume.
    if (isSafehouse) {
      player.volume = 0;
      fade = { from: player, to: player, startedAt: now(), fromVolume: 0 };
    }
    const attempt = { player, track, outgoing, crossfade, requestedAt: now() };
    pending = attempt;
    try {
      Promise.resolve(player.play()).then(() => settle(attempt), error => settle(attempt, error));
    } catch (error) {
      settle(attempt, error);
    }
  }

  function updateFade(timestamp) {
    if (!fade || inactive()) return;
    const portion = Math.max(0, Math.min(1, (timestamp - fade.startedAt) / CROSSFADE_MS));
    fade.from.volume = (fade.fromVolume ?? volume) * (1 - portion);
    fade.to.volume = volume * portion;
    if (portion === 1) endFade(true);
  }

  function updateToggle() {
    if (!toggle) return;
    toggle.textContent = translate(enabled ? "Music: On" : "Music: Off");
    toggle.setAttribute("aria-pressed", String(enabled));
    toggle.setAttribute("aria-label", translate(enabled ? "Pause music" : "Play music"));
  }

  updateToggle();
  return {
    get enabled() { return enabled; },
    get volume() { return volume; },
    // Venue spatial audio takes over near/inside bars and clubs.
    setDucked(value) {
      ducked = Boolean(value);
      if (ducked) pause();
    },
    get ducked() { return ducked; },
    setMuted(value) {
      muted = value;
      if (decks) for (const player of decks) player.muted = muted;
    },
    get scenario() { return scenario; },
    update(time, interiorType, timestamp = now(), onWater = false, context = {}) {
      if (pending && timestamp - pending.requestedAt >= PLAY_DEADLINE_MS) {
        settle(pending, new Error("Music did not start in time."));
      }
      if (select(time, interiorType, onWater, context, timestamp)) start();
      updateFade(timestamp);
    },
    unlock(time, interiorType, onWater = false, context = {}) {
      unlocked = true;
      select(time, interiorType, onWater, context);
      start(true);
    },
    pause,
    resume(time, interiorType, onWater = false, context = {}) {
      select(time, interiorType, onWater, context);
      start();
    },
    setEnabled(value, time, interiorType, onWater = false, context = {}) {
      if (enabled === Boolean(value)) return;
      enabled = Boolean(value);
      updateToggle();
      if (!enabled) pause();
      else { select(time, interiorType, onWater, context); start(true); }
    },
    setVolume(value) {
      if (!Number.isFinite(value)) return;
      volume = Math.max(0, Math.min(1, value));
      try { getStorage().setItem(VOLUME_KEY, String(volume)); } catch { }
      if (!enabled || inactive()) return;
      if (fade) updateFade(now());
      else if (active && !active.player.paused) active.player.volume = volume;
      if (pending && !pending.crossfade) pending.player.volume = volume;
    },
  };
}
