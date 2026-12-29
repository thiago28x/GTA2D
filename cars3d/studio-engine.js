import { evaluateOceanWave } from "../game3d/water-waves.js";
import { isWaterCapableVehicle } from "../shared/seaplane-physics.js";
import { vehicleThrottle } from "../shared/vehicle-physics.js";
import { getYacht } from "../shared/yachts.js";

// OpenAI Sound recordings shared by the vehicle studio and the game.
// Keep everyday engines dry. Tire sounds only play during braking or loss of grip.
const banks = {
  cruiser: [["pulse", 1700]],
  sportbike: [["low", 3800], ["high", 8500]],
  dirt: [["pulse", 2450]],
  scooter: [["pulse", 1450]],
  four: [["low", 1500], ["high", 4200]],
  six: [["idle", 900], ["low", 1950], ["mid", 3400]],
  v8: [["idle", 720], ["low", 1200], ["mid", 1800], ["high", 2400], ["full", 3600]],
  v12: [["idle", 950], ["low", 2200], ["mid", 4500]],
};
const overrun = [["idle", 720], ["coast", 1200], ["lift", 2160]];

// Matched acceleration loudness across recordings at the same SFX setting.
const compact = { bank: "four", idle: 920, top: 4200, gain: 0.45 };
const sedan = { bank: "four", idle: 830, top: 3650, gain: 0.48 };
const utility = { bank: "six", idle: 760, top: 2950, gain: 0.56 };
const touring = { bank: "six", idle: 820, top: 3400, gain: 0.60 };
const sport = { bank: "six", idle: 900, top: 4350, gain: 0.61, sportShift: true };
const muscle = { bank: "v8", idle: 720, top: 3600, gain: 0.45, sportShift: true };
const heavy = { bank: "v8", idle: 650, top: 2450, gain: 0.43 };
const exotic = { bank: "v12", idle: 900, top: 4200, gain: 0.73, sportShift: true };

const categories = {
  economy: compact, sedan, utility, offroad: utility, emergency: utility, heavy,
  luxury: touring, classic: muscle, sports: sport, exotic, hypercar: exotic,
};
const models = {
  harleyCruiser: { bank: "cruiser", idle: 920, top: 2970, gain: 0.42 },
  sportBike: { bank: "sportbike", idle: 1800, top: 9000, gain: 0.51, sportShift: true },
  dirtBike: { bank: "dirt", idle: 1420, top: 4300, gain: 0.44, sportShift: true },
  scooter: { bank: "scooter", idle: 1100, top: 2930, gain: 0.50 },
  quadBike: { bank: "dirt", idle: 1260, top: 3480, gain: 0.42 },
  redConvertible: muscle, classicMuscle: muscle, elCamino: muscle,
  flameSabre: muscle, batmobile66: muscle, kittTransAm: muscle, shelbyCobra: muscle,
  gt40Gulf: muscle, screaminChicken: muscle, monsterTruck: muscle,
  ae86Tofu: compact, fiorino: compact, saveiro: compact, beachBuggy: compact,
  silverLuxurySedan: touring, townBarge: touring, policeCruiser: touring,
  opalaDiplomata: touring, fireTruck: heavy, repoTruck: heavy,
  cybertruck: null, golfCart: null, flintstoneCar: null,
  forklift: null, tractor: null, conchTrain: null,
};

export function engineProfile({ carId, category }) {
  return Object.hasOwn(models, carId) ? models[carId] : categories[category];
}

const clamp = x => Math.max(0, Math.min(1, x));
function volume() {
  try {
    const value = parseFloat(localStorage.getItem("turboHeatSfxVolume"));
    if (Number.isFinite(value)) return clamp(value);
  } catch { /* Storage can be disabled. */ }
  return 0.8;
}

// The recordings share harmonics. A softer midpoint than an equal-power
// crossfade keeps the exhaust from booming as the next layer comes in.
function blend(weights, bank, rpm, level) {
  if (bank.length === 1) {
    weights[bank[0][0]] += level;
    return;
  }
  let i = 0;
  while (i < bank.length - 2 && rpm > bank[i + 1][1]) i++;
  const [a, lo] = bank[i], [b, hi] = bank[i + 1];
  const angle = clamp(Math.log(rpm / lo) / Math.log(hi / lo)) * Math.PI / 2;
  weights[a] += level * Math.cos(angle) ** 1.4;
  weights[b] += level * Math.sin(angle) ** 1.4;
}

async function loadSample(context, path) {
  const url = new URL(path, import.meta.url);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Cannot load ${url.pathname}`);
  return context.decodeAudioData(await response.arrayBuffer());
}

const effects = {
  tires: ["scrub", "drift", "braking"],
  cycle: ["chain", "hub"],
  water: ["wake", "motor", "slosh", "chop", "swell", "spray", "slap"],
};

async function loadLoops(context, bank) {
  const bands = new Map(effects[bank]?.map(name => [name]) ?? banks[bank]);
  if (bank === "v8") for (const [name, rpm] of overrun) bands.set(name, rpm);
  return Promise.all(Array.from(bands, async ([name, rpm]) => {
    const buffer = await loadSample(context, `./engine-loops/${bank}-${name}.wav`);
    return { name, rpm, buffer };
  }));
}

// Pedal bikes and watercraft have no car transmission or road tire effects.
function startMotion(context, buffers, entry, level, output) {
  const bus = context.createGain();
  bus.gain.value = level;
  bus.connect(output ?? context.destination);
  const sounds = new Map(buffers.map(({ name, buffer }) => [name, buffer]));
  const loops = [];
  function loop(name) {
    const source = context.createBufferSource();
    const gain = context.createGain();
    gain.gain.value = 0;
    source.buffer = sounds.get(name);
    source.loop = true;
    source.connect(gain).connect(bus);
    source.start();
    loops.push(source);
    return (rate, volume) => {
      source.playbackRate.setTargetAtTime(rate, context.currentTime, 0.09);
      gain.gain.setTargetAtTime(volume, context.currentTime, 0.075);
    };
  }

  function stop() {
    const now = context.currentTime;
    bus.gain.setTargetAtTime(0, now, 0.025);
    for (const source of loops) source.stop(now + 0.18);
    loops[0].onended = () => bus.disconnect();
  }

  if (entry.category === "bicycle") {
    const chain = loop("chain"), hub = loop("hub");
    const gearing = entry.carId === "bmxBike" ? 1.12 : 0.95;
    return {
      stop,
      update(keys) {
        const speed = Math.abs(entry.speed);
        const rolling = clamp(speed / 2);
        const rate = gearing * (0.48 + 0.075 * speed);
        const pedaling = !keys.brake && (keys.up ? entry.speed > 0 : keys.down && entry.speed < 0);
        chain(rate, pedaling ? rolling * 0.24 : 0);
        hub(rate, rolling * (pedaling ? 0.085 : 0.19));
      },
    };
  }

  const wake = loop("wake");
  const motor = entry.carId === "sailboat" ? null : loop("motor");
  const pitch = entry.carId === "jetSki" ? 1.28 : getYacht(entry.carId) ? 0.78 : 1;
  const wave = {};
  let rise = 0, rising = false, lastSplash = -Infinity, previous;
  function splash(force, speed) {
    const choices = force > 0.72 ? ["swell", "spray", "slap"] : ["slosh", "chop", "swell"];
    const pool = choices.filter(name => name !== previous);
    previous = pool[Math.floor(Math.random() * pool.length)];
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = sounds.get(previous);
    source.playbackRate.value = 0.88 + Math.random() * 0.24;
    gain.gain.value = (0.21 + 0.28 * force) * clamp(speed / 7);
    source.connect(gain).connect(bus);
    source.onended = () => gain.disconnect();
    source.start();
    lastSplash = context.currentTime;
  }
  return {
    stop,
    update(keys, waveTime, landing) {
      const speed = Math.abs(entry.speed);
      const pace = clamp(speed / entry.spec.maxSpeed);
      const moving = clamp(speed / 4) * (1 - 0.85 * clamp(entry.waveAirborne || 0));
      const turn = keys.left !== keys.right ? pace : 0;
      wake(0.72 + 0.43 * pace, moving * (0.11 + 0.19 * pace + 0.065 * turn));
      const powered = !keys.brake && (keys.up || keys.down);
      motor?.(pitch * (0.68 + 0.55 * pace + (powered ? 0.14 : 0)), moving * (powered ? 0.115 : 0.048));

      // Use the renderer's wave clock and sheltered-water attenuation in
      // game. The dry studio track previews the same swell in open water.
      const now = context.currentTime;
      evaluateOceanWave(entry.x, entry.z, waveTime ?? now, entry.waveMotion?.calmFactor ?? 1, wave);
      const next = wave.dhdt + entry.speed * (wave.dhdx * Math.sin(entry.heading) + wave.dhdz * Math.cos(entry.heading));
      if (landing > 0 && now - lastSplash > 0.25) {
        splash(clamp(0.48 + landing), speed);
      } else if (moving > 0.25 && rising && next < rise && rise > 0.42 && now - lastSplash > 0.42) {
        splash(clamp(rise / 3.4 + 0.2 * turn), speed);
      }
      rising = next > rise;
      rise = next;
    },
  };
}

function startLoops(context, buffers, profile, level, output) {
  const master = context.createGain();
  master.gain.value = 0;
  const tone = context.createBiquadFilter();
  tone.type = "highshelf";
  tone.frequency.value = 950;
  master.connect(tone).connect(output ?? context.destination);
  const start = context.currentTime + 0.02;
  const weights = {};
  const layers = buffers.map(({ name, rpm, buffer }) => {
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.playbackRate.value = profile.idle / rpm;
    const gain = context.createGain();
    gain.gain.value = 0;
    source.connect(gain).connect(master);
    source.start(start);
    return { name, rpm, source, gain };
  });

  const bank = banks[profile.bank];
  // The V12's short top loop needs more of its longer low recording.
  const blendDepth = profile.bank === "v12" ? 0.42 : 0.16;
  let lastRPM, lastLoad, lastCruise;
  return {
    mix(revs, load, cruise) {
      const rpm = profile.idle + (profile.top - profile.idle) * revs;
      if (Math.abs(rpm - lastRPM) < 0.2 && Math.abs(load - lastLoad) < 0.001 &&
          Math.abs(cruise - lastCruise) < 0.001) return;
      lastCruise = cruise;
      lastRPM = rpm;
      lastLoad = load;
      const now = context.currentTime;
      tone.gain.setTargetAtTime(-7 * cruise, now, 0.14);
      const release = profile.bank === "v8" ? (1 - load) * clamp((rpm - 760) / 450) : 0;
      for (const { name } of layers) weights[name] = 0;
      // Ease some lower-band texture back in, even when the top recording
      // is pitched up beyond its native RPM.
      const blendRPM = Math.min(rpm, bank.at(-1)[1] * (1 - blendDepth * cruise));
      blend(weights, bank, blendRPM, 1 - release);
      if (release) blend(weights, overrun, rpm, release);
      for (const layer of layers) {
        layer.source.playbackRate.setTargetAtTime(rpm / layer.rpm, now, 0.035);
        layer.gain.gain.setTargetAtTime(weights[layer.name], now, 0.035);
      }
      const gain = profile.gain * level * (0.18 + 0.24 * revs + 0.58 * load);
      master.gain.setTargetAtTime(gain, now, 0.06);
    },
    stop() {
      const now = context.currentTime;
      master.gain.setTargetAtTime(0, now, 0.03);
      for (const { source } of layers) source.stop(now + 0.2);
      layers[0].source.onended = () => { master.disconnect(); tone.disconnect(); };
    },
  };
}

// Audio-only automatic shifts. Separate up/down thresholds avoid hunting.
const ratios = [2.55, 1.55, 1];
function driveInput(entry, keys, gear, sportShift) {
  const { speed, spec } = entry;
  const throttle = vehicleThrottle(keys);
  const power = !keys.brake && !keys.serviceBrake && throttle * speed >= 0 ? Math.abs(throttle) : 0;
  const limit = speed < 0 ? Math.abs(spec.reverseMax ?? -8) : spec.maxSpeed ?? 22;
  const fraction = clamp(Math.abs(speed) / Math.max(1, limit));
  if (speed < 0 || fraction < 0.24) gear = 0;
  else if (fraction > 0.62) gear = 2;
  else if ((gear === 0 && fraction > 0.37) || (gear === 2 && fraction < 0.47)) gear = 1;
  // Regular transmissions change pitch more gently, without a second
  // volume swell every time the gear changes.
  const ratio = sportShift ? ratios[gear] : 1 + (ratios[gear] - 1) * 0.58;
  const road = fraction * (speed < 0 ? 0.66 : ratio);
  const atLimit = gear === 2 && fraction >= 0.98 && power === 1;
  return { gear, atLimit, target: clamp(road * 0.9 + power * 0.1), power };
}

// At the speed cap the drivetrain stops changing. Let the engine settle
// into a lighter, gently varying load without cycling the rev limiter.
const cruiseDelay = 0.45;
function updateCruise(run, input, dt) {
  run.cruiseTimer -= dt;
  if (!input.atLimit) {
    run.cruiseTimer = cruiseDelay;
    run.cruiseTarget = 0;
  } else if (run.cruiseTimer <= 0) {
    run.cruiseTimer = 0.58 + Math.random() * 1.05;
    run.cruiseTarget = 0.23 + Math.random() * 0.77;
  }
  run.cruise += (run.cruiseTarget - run.cruise) * (1 - Math.exp(-dt / 0.36));
  if (input.atLimit) {
    input.target -= 0.095 * run.cruise;
    input.power -= 0.17 * run.cruise;
  }
}

// In game the SFX bus owns volume, mute and audio context lifecycle.
// The standalone studio unlocks its own context on the first driving key.
export function createVehicleAudio(output = null) {
  const cache = new Map();
  let context = output?.context, current;
  const wallSamples = new Map();
  let lastHit, previousHit;
  const light = ["bumper", "clunk", "impact"];
  const medium = ["clunk", "impact", "rattle", "crumple"];
  const hard = ["impact", "rattle", "crumple", "smash"];

  const impacts = new Set([...light, ...medium, ...hard]);

  function loadImpacts() {
    for (const name of impacts) {
      if (wallSamples.has(name)) continue;
      wallSamples.set(name, null);
      loadSample(context, `./wall-${name}.wav`).then(buffer => {
        wallSamples.set(name, buffer);
      }).catch(error => {
        wallSamples.delete(name);
        console.warn("Vehicle impact unavailable", error);
      });
    }
  }

  function impact(speed) {
    if (!current) return;
    const now = context.currentTime;
    // Continuous pressure against the wall produces repeated small rebounds.
    const gap = now - current.lastContact;
    current.lastContact = now;
    if (speed < 2 || gap < 0.35) return;

    const group = speed < 8 ? light : speed < 18 ? medium : hard;
    let choices = group.filter(name => wallSamples.get(name));
    if (!choices.length) choices = [...impacts].filter(name => wallSamples.get(name));
    if (!choices.length) return;
    // Avoid repeats, but leave at least two choices for the light hits.
    if (choices.length > 1) choices = choices.filter(name => name !== lastHit);
    if (choices.length > 2) choices = choices.filter(name => name !== previousHit);
    const hit = choices[Math.floor(Math.random() * choices.length)];
    previousHit = lastHit;
    lastHit = hit;

    const strength = clamp(speed / 25);
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = wallSamples.get(hit);
    source.playbackRate.value = 1.08 - 0.23 * strength + (Math.random() - 0.5) * 0.08;
    gain.gain.value = current.level * (0.19 + 0.58 * strength);
    if (!current.impactBus) {
      current.impactBus = context.createGain();
      current.impactBus.connect(output ?? context.destination);
    }
    source.connect(gain).connect(current.impactBus);
    source.onended = () => gain.disconnect();
    source.start();
  }

  function stop() {
    current?.impactBus?.gain.setTargetAtTime(0, context.currentTime, 0.015);
    current?.motion?.stop();
    current?.voice?.stop();
    current?.tires?.stop();
    current = null;
  }

  // Called from a driving keydown so the browser can unlock audio directly.
  async function drive(entry) {
    if (current?.entry === entry) return;
    stop();
    const profile = engineProfile(entry);
    const level = output ? 1 : volume();
    if (!level) return;
    const run = {
      entry, level, lastContact: -Infinity, sportShift: profile?.sportShift,
      revs: 0, load: 0, gear: 0, shift: 0, parked: 0,
      cruise: 0, cruiseTarget: 0, cruiseTimer: cruiseDelay,
    };
    current = run;
    try {
      context ??= new AudioContext();
      const ready = output ? undefined : context.resume();
      loadImpacts();
      function getLoops(key) {
        if (!cache.has(key)) {
          cache.set(key, loadLoops(context, key).catch(error => {
            cache.delete(key);
            throw error;
          }));
        }
        return cache.get(key);
      }
      const motion = entry.category === "bicycle" ? "cycle" : isWaterCapableVehicle(entry.spec) ? "water" : null;
      if (motion) {
        const [, buffers] = await Promise.all([ready, getLoops(motion)]);
        if (current === run) run.motion = startMotion(context, buffers, entry, level, output);
        return;
      }
      if (!profile) return await ready;
      const { bank } = profile;
      getLoops("tires").then(buffers => {
        if (current === run) run.tires = startTires(context, buffers, entry.category === "motorcycle" ? level * 0.58 : level, output);
      }).catch(error => console.warn("Vehicle tires unavailable", error));
      const [, buffers] = await Promise.all([ready, getLoops(bank)]);
      if (current !== run) return; // Switched cars or left the track while loading.
      run.voice = startLoops(context, buffers, profile, level, output);
    } catch (error) {
      if (current !== run) return;
      stop();
      console.warn("Vehicle engine unavailable", error);
    }
  }

  function update(keys, dt, waveTime, landing = 0) {
    const run = current;
    if (!run) return;
    const input = driveInput(run.entry, keys, run.gear, run.sportShift);
    run.parked = !input.power && Math.abs(run.entry.speed) < 0.05 ? run.parked + dt : 0;
    if (!output && run.parked > 1.25) return stop();

    if (run.motion) return run.motion.update(keys, waveTime, landing);
    updateCruise(run, input, dt);
    if (run.sportShift && input.gear > run.gear && input.power) run.shift = 0.12;
    run.gear = input.gear;
    if (run.shift > 0) {
      run.shift -= dt;
      input.target = Math.max(0, input.target - 0.08);
      input.power *= 0.4;
    }
    run.revs += (input.target - run.revs) * (1 - Math.exp(-dt / 0.065));
    run.load += (input.power - run.load) * (1 - Math.exp(-dt / 0.085));
    run.voice?.mix(run.revs, run.load, run.cruise);
    run.tires?.update(run.entry, keys);
  }

  return { drive, impact, update, stop, get active() { return Boolean(current); } };
}

// A straight rear lock drags rubber. The sharper squeal follows lateral
// velocity, including the short recovery after the driver releases Space.
export function tireLevels(entry, keys) {
  const speed = Math.abs(entry.speed);
  const rolling = clamp((speed - 1) / 6);
  const intensity = clamp(speed / 24);
  const lateral = speed * Math.abs(Math.sin(entry.slipAngle || 0));
  const slide = clamp((lateral - 1) / 11) * (entry.driftFactor || 0);
  const lock = keys.brake && entry.speed > 0 ? clamp((speed - 3) / 5) : 0;
  const pedal = vehicleThrottle(keys) * entry.speed < 0;
  return {
    scrub: rolling * Math.max(lock, slide) * (0.09 + 0.12 * intensity),
    drift: rolling * slide * 0.30,
    driftCents: 300 + 150 * slide,
    braking: rolling * (lock ? 0.10 * lock : pedal || keys.brake || keys.serviceBrake ? 0.15 * intensity : 0),
    rate: 0.78 + 0.23 * intensity + 0.09 * slide,
  };
}

function startTires(context, buffers, level, output) {
  const layers = buffers.map(({ name, buffer }) => {
    const source = context.createBufferSource();
    const gain = context.createGain();
    gain.gain.value = 0;
    source.buffer = buffer;
    source.loop = true;
    source.connect(gain).connect(output ?? context.destination);
    source.start();
    return { name, source, gain };
  });
  let audible = false;
  return {
    update(entry, keys) {
      const levels = tireLevels(entry, keys);
      const active = levels.scrub + levels.drift + levels.braking > 0;
      if (!active && !audible) return;
      audible = active;
      const now = context.currentTime;
      for (const { name, source, gain } of layers) {
        if (name === "drift") source.detune.setTargetAtTime(levels.driftCents, now, 0.035);
        source.playbackRate.setTargetAtTime(levels.rate, now, 0.05);
        gain.gain.setTargetAtTime(level * levels[name], now, active ? 0.035 : 0.065);
      }
    },
    stop() {
      const now = context.currentTime;
      for (const { source, gain } of layers) {
        gain.gain.setTargetAtTime(0, now, 0.025);
        source.stop(now + 0.18);
        source.onended = () => gain.disconnect();
      }
    },
  };
}
