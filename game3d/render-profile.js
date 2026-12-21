// Local solo QA only. Stand still with auto distance off in
// /game.html?offline=1&debug=1, then run in the browser console:
// await __TV_DEBUG__.profileRender()
const median = values => {
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return (sorted[mid] + sorted[sorted.length - 1 - mid]) / 2;
};

let running = false;

export async function profileRender(ocean, cullables, rounds = 12, foliageBatches = []) {
  const view = window.__TV_DEBUG__?.renderer;
  if (!view || !window.__TV_DEBUG__.net.soloRoom || running ||
      document.getElementById("autoDrawDistance").checked) {
    throw new Error("Use a local offline debug session, disable automatic distance and run one profile at a time.");
  }
  if (!Number.isInteger(rounds) || rounds < 2 || rounds > 100) throw new Error("Use 2–100 rounds.");
  const renderer = view.renderer;
  const gl = renderer.getContext();
  const timer = gl.getExtension("EXT_disjoint_timer_query_webgl2");
  if (!timer) throw new Error("GPU timer queries are unavailable in this browser.");
  const find = name => view.scene.getObjectByName(name);
  const foliageVisibility = new Map(cullables.filter(e => e.setFoliageVisibility).map(e => [e.obj, e.setFoliageVisibility]));
  const tier = (...names) => cullables.filter(e => names.includes(e.tier)).map(e => e.obj);
  const cases = [
    ["Control (no change)", []],
    ["Land surface", find("IslandLandGroup")], ["Sea", ocean],
    ["Clouds", find("CloudsCanopy")], ["Buildings and foliage", find("IslandBuildingsAndFoliage")],
    ["Buildings", tier("building")], ["Trees and grass", tier("tree", "grass")],
    ["Fences and props", tier("fence", "prop")],
    ["Vehicles", find("AuthoritativeVehicles")], ["NPCs", find("NPCs")],
    ["Shadow refresh", null],
  ];
  if (cases.some(([, obj]) => obj === undefined)) throw new Error("Missing scene group.");
  const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));
  const queries = new Set();
  const results = new Map(cases.map(([name]) => [name, []]));
  const target = view.colorTarget;
  const distance = document.getElementById("drawDistance").value;
  const check = () => {
    if (gl.isContextLost() || gl.getParameter(timer.GPU_DISJOINT_EXT)) throw new Error("Invalid GPU timing. Retry.");
    if (view.mode === "overview" || view.interiorCamera || view.colorTarget !== target ||
        document.getElementById("drawDistance").value !== distance ||
        document.getElementById("autoDrawDistance").checked) throw new Error("Keep the outdoor view fixed.");
  };

  // Time just the rendering commands. Don't stop physics, change the camera,
  // or wait for GPU completion on the main thread.
  function measure(obj, skipShadowUpdate) {
    const query = gl.createQuery();
    queries.add(query);
    const hidden = (Array.isArray(obj) ? obj : [obj]).filter(o => o?.visible);
    const { info } = renderer;
    const reset = info.autoReset;
    const calls = info.render.calls;
    info.autoReset = false;
    for (const item of hidden) {
      item.visible = false;
      foliageVisibility.get(item)?.(false);
    }
    for (const batch of foliageBatches) batch.flush();
    gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
    try {
      view.render({ skipShadowUpdate });
    } finally {
      gl.endQuery(timer.TIME_ELAPSED_EXT);
      for (const item of hidden) {
        item.visible = true;
        foliageVisibility.get(item)?.(true);
      }
      for (const batch of foliageBatches) batch.flush();
      info.autoReset = reset;
    }
    return { query, calls: info.render.calls - calls };
  }

  running = true;
  try {
    // Discard the warm-up round. Reverse the order to reduce queue bias.
    gl.getParameter(timer.GPU_DISJOINT_EXT);
    for (let round = 0; round <= rounds; round++) {
      for (const [name, obj] of cases) {
        await nextFrame();
        check();
        const first = round % 2 === 0;
        const full = first ? measure(null, false) : null;
        const off = measure(obj, obj === null);
        const baseline = full ?? measure(null, false);
        if (first) view.render(); // Never present the incomplete scene.
        const deadline = performance.now() + 5000;
        while (!gl.getQueryParameter(baseline.query, gl.QUERY_RESULT_AVAILABLE) ||
               !gl.getQueryParameter(off.query, gl.QUERY_RESULT_AVAILABLE)) {
          await nextFrame();
          check();
          if (performance.now() > deadline) throw new Error("GPU timer timed out.");
        }
        check();
        for (const sample of [baseline, off]) {
          sample.ms = gl.getQueryParameter(sample.query, gl.QUERY_RESULT) / 1e6;
          gl.deleteQuery(sample.query);
          queries.delete(sample.query);
        }
        if (round) results.get(name).push({ baseline, off });
      }
    }
    const rows = Array.from(results, ([part, samples]) => {
      const base = median(samples.map(s => s.baseline.ms));
      const saved = median(samples.map(s => s.baseline.ms - s.off.ms));
      return {
        part, fullMs: +base.toFixed(2), savedMs: +saved.toFixed(2),
        savedPercent: +(100 * saved / base).toFixed(1),
        savedDraws: median(samples.map(s => s.baseline.calls - s.off.calls)),
        fasterPairs: samples.filter(s => s.off.ms < s.baseline.ms).length,
        rounds,
      };
    });
    console.table(rows);
    return rows;
  } finally {
    for (const query of queries) gl.deleteQuery(query);
    running = false;
  }
}
