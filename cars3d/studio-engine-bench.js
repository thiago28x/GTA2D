// Studio only. OpenAI Sound V8 recordings, aligned to whole combustion cycles.
// The RPM values are playback references, independent of vehicle physics.
const pull = [["idle", 720], ["low", 1200], ["mid", 1800], ["high", 2400], ["full", 3600]];
const coast = [["idle", 720], ["coast", 1200], ["lift", 2160]];
const idleRPM = pull[0][1];
const maxRPM = pull[pull.length - 1][1];
const bands = new Map([...pull, ...coast]);
const clamp = x => Math.max(0, Math.min(1, x));

// The recordings share harmonics. A softer midpoint than an equal-power
// crossfade keeps the exhaust from booming as the next layer comes in.
function blend(weights, bank, rpm, level) {
  let i = 0;
  while (i < bank.length - 2 && rpm > bank[i + 1][1]) i++;
  const [a, lo] = bank[i], [b, hi] = bank[i + 1];
  const angle = clamp(Math.log(rpm / lo) / Math.log(hi / lo)) * Math.PI / 2;
  weights[a] += level * Math.cos(angle) ** 1.4;
  weights[b] += level * Math.sin(angle) ** 1.4;
}

async function loadLoops(context) {
  return Promise.all(Array.from(bands, async ([name, rpm]) => {
    const url = new URL(`./engine-loops/v8-${name}.wav`, import.meta.url);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Cannot load ${url.pathname}`);
    return { name, rpm, buffer: await context.decodeAudioData(await response.arrayBuffer()) };
  }));
}

function startLoops(context, buffers) {
  const master = context.createGain();
  master.gain.value = 0;
  master.connect(context.destination);
  const start = context.currentTime + 0.02;
  const weights = {};
  const layers = buffers.map(({ name, rpm, buffer }) => {
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.playbackRate.value = idleRPM / rpm;
    const gain = context.createGain();
    gain.gain.value = 0;
    source.connect(gain).connect(master);
    source.start(start);
    return { name, rpm, source, gain };
  });

  let lastRPM, lastLoad, lastPaused;
  return {
    mix(rpm, load, paused) {
      if (lastPaused === paused && Math.abs(rpm - lastRPM) < 0.2 && Math.abs(load - lastLoad) < 0.001) return;
      lastRPM = rpm;
      lastLoad = load;
      lastPaused = paused;
      const now = context.currentTime;
      const release = (1 - load) * clamp((rpm - 760) / 450);
      for (const { name } of layers) weights[name] = 0;
      blend(weights, pull, rpm, 1 - release);
      blend(weights, coast, rpm, release);
      for (const layer of layers) {
        layer.source.playbackRate.setTargetAtTime(rpm / layer.rpm, now, 0.035);
        layer.gain.gain.setTargetAtTime(weights[layer.name], now, 0.035);
      }
      master.gain.setTargetAtTime(paused ? 0 : 0.33 + 0.44 * load, now, 0.04);
    },
    stop() {
      const now = context.currentTime;
      master.gain.setTargetAtTime(0, now, 0.018);
      for (const { source } of layers) source.stop(now + 0.14);
      layers[0].source.onended = () => master.disconnect();
    },
  };
}

// Approximate a three-speed automatic from normalized road speed. Separate
// up/down thresholds prevent repeated shifts when cruising near a boundary.
function driveInput(entry, keys, gear) {
  const speed = entry?.speed || 0;
  const direction = Number(keys.up) - Number(keys.down);
  const power = entry && !keys.brake && direction && direction * speed >= 0 ? 1 : 0;
  const limit = speed < 0 ? Math.abs(entry.spec?.reverseMax ?? -8) : entry?.spec?.maxSpeed ?? 22;
  const fraction = clamp(Math.abs(speed) / Math.max(1, limit));
  const ratios = [2.55, 1.55, 1];
  if (speed < 0 || fraction < 0.24) gear = 0;
  else if (fraction > 0.62) gear = 2;
  else if ((gear === 0 && fraction > 0.37) || (gear === 2 && fraction < 0.47)) gear = 1;
  const road = fraction * (speed < 0 ? 0.66 : ratios[gear]);
  return { gear, target: clamp(road * 0.9 + power * 0.1), power };
}

export function installEngineBench() {
  const panel = document.getElementById("engineBench");
  const power = panel.querySelector("#enginePower");
  const rev = panel.querySelector("#engineRev");
  const throttle = panel.querySelector("#engineThrottle");
  const follow = panel.querySelector("#engineFollow");
  const readout = panel.querySelector("#engineRpm");
  const hint = panel.querySelector("#engineHint");
  const initialHint = hint.textContent;
  const readyHint = () => follow.checked ? "Start V8 to follow the test drive." : initialHint;
  let context, buffers, playing, request = 0;
  let enabled = false;
  let revTime = null, revs = 0, load = 0, gear = 0, lastTime = 0, shiftEnd = 0;

  function stop() {
    request++;
    playing?.stop();
    playing = null;
    enabled = false;
    power.textContent = "Start V8";
    power.setAttribute("aria-pressed", "false");
    readout.textContent = "Off";
    hint.textContent = readyHint();
    revTime = null;
    revs = load = gear = shiftEnd = 0;
    throttle.value = 0;
  }

  async function start() {
    const ticket = ++request;
    enabled = true;
    power.textContent = "Stop";
    power.setAttribute("aria-pressed", "true");
    hint.textContent = "Loading V8…";
    try {
      context ??= new AudioContext();
      await context.resume();
      buffers ??= loadLoops(context);
      const decoded = await buffers;
      if (ticket !== request) return;
      playing = startLoops(context, decoded);
      lastTime = context.currentTime;
    } catch (error) {
      buffers = null;
      if (ticket !== request) return;
      stop();
      hint.textContent = "Audio unavailable. Start V8 to retry.";
      console.warn("V8 audition", error);
    }
  }

  power.onclick = () => enabled ? stop() : start();
  rev.onclick = () => {
    revTime = 0;
    throttle.value = 0;
    if (!enabled) start();
  };
  throttle.oninput = () => { revTime = null; };
  follow.onchange = () => {
    revTime = null;
    gear = shiftEnd = 0;
    throttle.value = 0;
    throttle.disabled = rev.disabled = follow.checked;
    if (!enabled) hint.textContent = readyHint();
    follow.blur(); // Return WASD to the test track.
  };
  window.addEventListener("pagehide", stop);
  document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });

  return function update(entry, keys, paused) {
    if (!playing) return;
    const now = context.currentTime;
    const dt = paused ? 0 : Math.min(0.1, now - lastTime);
    lastTime = now;
    let target = throttle.valueAsNumber / 100;
    let demand = target;
    let message = "Use the throttle to hold a steady note.";
    if (follow.checked) {
      const drive = driveInput(entry, keys, gear);
      // Let the V8 unload briefly when the simulated automatic shifts up.
      if (drive.gear > gear && drive.power) shiftEnd = now + 0.12;
      gear = drive.gear;
      target = drive.target;
      demand = drive.power;
      if (now < shiftEnd) {
        target = Math.max(0, target - 0.08);
        demand *= 0.4;
      }
      message = entry ? "W/S to drive · Space to brake" : "Select a car to drive.";
    } else if (revTime !== null) {
      revTime += dt;
      target = revTime < 4.2 ? clamp((revTime - 0.8) / 2.9) : 0;
      demand = target > 0 ? 0.55 + 0.45 * target : 0;
      message = revTime < 4.2 ? "Revving…" : "Coasting back to idle…";
      if (revTime > 6.5) revTime = null;
    }
    if (follow.checked || revTime !== null) {
      const percent = Math.round(demand * 100);
      if (throttle.valueAsNumber !== percent) throttle.value = percent;
    }
    if (hint.textContent !== message) hint.textContent = message;

    // Load changes faster than crank speed, especially on throttle lift.
    const tau = follow.checked ? 0.065 : target > revs ? 0.23 : 0.35;
    const delta = (target - revs) * (1 - Math.exp(-dt / tau));
    revs += follow.checked ? delta : Math.max(-0.85 * dt, delta);
    load += (demand - load) * (1 - Math.exp(-dt / 0.085));
    const rpm = idleRPM + (maxRPM - idleRPM) * revs;
    const label = `${Math.round(rpm / 10) * 10} RPM`;
    if (readout.textContent !== label) readout.textContent = label;
    playing.mix(rpm, load, paused);
  };
}
