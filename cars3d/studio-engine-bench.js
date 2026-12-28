// OpenAI Sound recordings edited into four steady loops per engine.
// These are audition points, not measured RPM or vehicle tuning data.
const profiles = {
  v8:  { name: "Vintage V8", rpm: [870, 1950, 3300, 5610] },
  six: { name: "Turbo inline-six", rpm: [900, 1950, 3400, 7000] },
  v12: { name: "Italian V12", rpm: [950, 2200, 4500, 8000] },
};
const bands = ["idle", "low", "mid", "high"];

export function installEngineBench() {
  const panel = document.getElementById("engineBench");
  const buttons = panel.querySelectorAll("[data-engine]");
  const throttle = panel.querySelector("#engineThrottle");
  const follow = panel.querySelector("#engineFollow");
  const stop = panel.querySelector("#engineStop");
  const readout = panel.querySelector("#engineRpm");
  const hint = panel.querySelector("#engineHint");
  const cache = new Map();
  let context, selected, playing, request = 0;
  let revs = 0, lastTime = 0;

  function load(id) {
    if (!cache.has(id)) {
      const buffers = Promise.all(bands.map(async band => {
        const url = new URL(`./engine-loops/${id}-${band}.wav`, import.meta.url);
        const response = await fetch(url);
        if (!response.ok) throw new Error(`Cannot load ${url.pathname}`);
        return context.decodeAudioData(await response.arrayBuffer());
      }));
      cache.set(id, buffers.catch(error => { cache.delete(id); throw error; }));
    }
    return cache.get(id);
  }

  function fadeOut() {
    if (!playing) return;
    const now = context.currentTime;
    playing.master.gain.setTargetAtTime(0, now, 0.025);
    for (const { source } of playing.layers) source.stop(now + 0.18);
    playing = null;
  }

  function select(id) {
    selected = id;
    stop.disabled = !id;
    for (const button of buttons) button.setAttribute("aria-pressed", button.dataset.engine === id);
  }

  function silence() {
    request++;
    fadeOut();
    select(null);
    readout.textContent = "Off";
    hint.textContent = "Pick an engine to play. Switch to compare.";
    revs = 0;
  }

  async function audition(id) {
    const ticket = ++request;
    select(id);
    hint.textContent = `Loading ${profiles[id].name}…`;
    try {
      context ??= new AudioContext();
      await context.resume();
      const buffers = await load(id);
      if (ticket !== request) return;
      fadeOut();
      const master = context.createGain();
      master.gain.value = 0;
      master.connect(context.destination);
      const layers = buffers.map(buffer => {
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        const gain = context.createGain();
        gain.gain.value = 0;
        source.connect(gain).connect(master);
        source.start();
        return { source, gain };
      });
      playing = { id, layers, master };
      lastTime = context.currentTime;
    } catch (error) {
      if (ticket !== request) return;
      silence();
      hint.textContent = "Audio unavailable. Pick an engine to retry.";
      console.warn("Engine audition", error);
    }
  }

  for (const button of buttons) button.onclick = () => {
    if (selected !== button.dataset.engine) audition(button.dataset.engine);
  };
  follow.onchange = () => { throttle.disabled = follow.checked; };
  stop.onclick = silence;
  window.addEventListener("pagehide", silence);
  document.addEventListener("visibilitychange", () => { if (document.hidden) silence(); });

  return function update(entry, keys, paused) {
    if (!playing) return;
    const { id, layers, master } = playing;
    const profile = profiles[id];
    const now = context.currentTime;
    const dt = Math.min(0.1, now - lastTime);
    lastTime = now;
    let load = throttle.valueAsNumber / 100;
    let target = load;
    let message = profile.name;
    if (follow.checked) {
      const speed = entry?.speed || 0;
      const direction = Number(keys.up) - Number(keys.down);
      load = entry && !keys.brake && direction && direction * speed >= 0 ? 1 : 0;
      // The studio has no gearbox. Estimate revs from road speed and load.
      const limit = speed < 0 ? Math.abs(entry?.spec?.reverseMax ?? -8) : entry?.spec?.maxSpeed ?? 22;
      target = Math.min(1, Math.abs(speed) / Math.max(1, limit) * 0.88 + load * 0.12);
      message = entry ? `${profile.name} · W/S to drive` : "Select a car to drive.";
    }
    if (selected === id && hint.textContent !== message) hint.textContent = message;
    revs += (target - revs) * (1 - Math.exp(-dt / (target > revs ? 0.16 : 0.27)));
    const anchors = profile.rpm;
    const rpm = anchors[0] + revs * (anchors[3] - anchors[0]);
    const label = `${Math.round(rpm / 10) * 10} RPM`;
    if (readout.textContent !== label) readout.textContent = label;

    // Blend adjacent recordings in log pitch with an equal-power crossfade.
    const low = rpm < anchors[1] ? 0 : rpm < anchors[2] ? 1 : 2;
    const mix = Math.log(rpm / anchors[low]) / Math.log(anchors[low + 1] / anchors[low]);
    const angle = mix * Math.PI / 2;
    layers.forEach(({ source, gain }, i) => {
      const weight = i === low ? Math.cos(angle) : i === low + 1 ? Math.sin(angle) : 0;
      gain.gain.setTargetAtTime(weight, now, 0.035);
      source.playbackRate.setTargetAtTime(rpm / anchors[i], now, 0.035);
    });
    master.gain.setTargetAtTime(paused ? 0 : 0.36 + 0.39 * load, now, 0.04);
  };
}
