import os from "os";
import { statfsSync } from "fs";

function readCpuTimes() {
  const cpus = os.cpus();
  let idle = 0;
  let total = 0;
  for (let i = 0; i < cpus.length; i++) {
    const t = cpus[i].times;
    idle += t.idle;
    total += t.user + t.nice + t.sys + t.idle + t.irq;
  }
  return { idle, total, cores: cpus.length || 1 };
}

/**
 * Live VPS telemetry & dynamic capacity guard.
 * Samples CPU %, process RSS MB, system free RAM, event-loop lag, and GameRoom tick duration
 * to decide whether new rooms can spin and whether new players can be admitted.
 */
export function createSystemMonitor(options = {}) {
  const sampleIntervalMs = Math.max(200, Number(options.sampleIntervalMs ?? 1000));
  const memoryBudgetMb = Number(options.memoryBudgetMb ?? 1200);
  const memorySoftCapMb = Number(options.memorySoftCapMb ?? 950);
  const memoryHardCapMb = Number(options.memoryHardCapMb ?? 1150);
  const cpuSoftCapPct = Number(options.cpuSoftCapPct ?? 78);
  const cpuHardCapPct = Number(options.cpuHardCapPct ?? 90);
  const eventLoopSoftLagMs = Number(options.eventLoopSoftLagMs ?? 40);
  const eventLoopHardLagMs = Number(options.eventLoopHardLagMs ?? 80);
  const tickSoftMs = Number(options.tickSoftMs ?? 35);
  const tickHardMs = Number(options.tickHardMs ?? 45);
  let maxRoomsHard = Math.max(1, Math.floor(Number(options.maxRoomsHard ?? 8)));
  const perRoomRamEstimateMb = Math.max(16, Number(options.perRoomRamEstimateMb ?? 60));
  let getMaxRoomTickMs = typeof options.getMaxRoomTickMs === "function" ? options.getMaxRoomTickMs : () => 0;

  let prevCpu = readCpuTimes();
  let prevProcCpu = process.cpuUsage();
  let prevSampleWallMs = Date.now();
  let override = options.overrideMetrics ? { ...options.overrideMetrics } : null;
  let timer = null;
  let expectedNextTickMs = 0;

  const current = {
    cpuPct: 0,
    // CPU used by this process alone, where 100 = one fully busy core.
    // The game loop is single-threaded, so this (not whole-box cpuPct)
    // is the number that saturates first as players join.
    processCpuPct: 0,
    rssMb: Number((process.memoryUsage().rss / (1024 * 1024)).toFixed(1)),
    heapUsedMb: 0,
    heapTotalMb: 0,
    systemFreeMb: Math.round(os.freemem() / (1024 * 1024)),
    systemTotalMb: Math.round(os.totalmem() / (1024 * 1024)),
    loadAvg: [0, 0, 0],
    diskFreeMb: null,
    diskTotalMb: null,
    eventLoopLagMs: 0,
    maxTickMs: 0,
    cores: prevCpu.cores,
    sampledAt: Date.now(),
  };

  function sampleNow() {
    const now = performance.now();
    const lag = expectedNextTickMs > 0 ? Math.max(0, now - expectedNextTickMs) : 0;
    expectedNextTickMs = now + sampleIntervalMs;

    const nextCpu = readCpuTimes();
    const totalDelta = nextCpu.total - prevCpu.total;
    const idleDelta = nextCpu.idle - prevCpu.idle;
    prevCpu = nextCpu;

    const rawCpuPct = totalDelta > 0 ? ((totalDelta - idleDelta) / totalDelta) * 100 : 0;
    current.cpuPct = Number(Math.max(0, Math.min(100, rawCpuPct)).toFixed(1));

    const wallNowMs = Date.now();
    const procCpu = process.cpuUsage(prevProcCpu);
    const wallDeltaUs = Math.max(1, (wallNowMs - prevSampleWallMs) * 1000);
    prevProcCpu = process.cpuUsage();
    prevSampleWallMs = wallNowMs;
    current.processCpuPct = Number((((procCpu.user + procCpu.system) / wallDeltaUs) * 100).toFixed(1));

    const mem = process.memoryUsage();
    current.rssMb = Number((mem.rss / (1024 * 1024)).toFixed(1));
    current.heapUsedMb = Number((mem.heapUsed / (1024 * 1024)).toFixed(1));
    current.heapTotalMb = Number((mem.heapTotal / (1024 * 1024)).toFixed(1));
    current.systemFreeMb = Math.round(os.freemem() / (1024 * 1024));
    current.systemTotalMb = Math.round(os.totalmem() / (1024 * 1024));
    current.loadAvg = os.loadavg().map((n) => Number(n.toFixed(2)));
    try {
      const disk = statfsSync("/");
      current.diskFreeMb = Math.round((disk.bavail * disk.bsize) / (1024 * 1024));
      current.diskTotalMb = Math.round((disk.blocks * disk.bsize) / (1024 * 1024));
    } catch {
      current.diskFreeMb = null;
      current.diskTotalMb = null;
    }
    current.eventLoopLagMs = Number(lag.toFixed(1));
    current.maxTickMs = Number((Number(getMaxRoomTickMs()) || 0).toFixed(2));
    current.cores = nextCpu.cores;
    current.sampledAt = Date.now();
    return getSnapshotValues();
  }

  function getSnapshotValues() {
    return override ? { ...current, ...override } : { ...current };
  }

  function setOverrideMetrics(nextOverride) {
    override = nextOverride ? { ...nextOverride } : null;
  }

  function setMaxRoomTickProvider(fn) {
    if (typeof fn === "function") getMaxRoomTickMs = fn;
  }

  function setMaxRoomsHard(value) {
    const n = Number(value);
    if (Number.isInteger(n) && n >= 1) maxRoomsHard = n;
  }

  function canAdmitPlayer(values = getSnapshotValues()) {
    if (values.rssMb >= memoryHardCapMb) {
      return { ok: false, reason: `Server memory critical (${values.rssMb}/${memoryHardCapMb} MB)` };
    }
    if (values.cpuPct >= cpuHardCapPct) {
      return { ok: false, reason: `Server CPU critical (${values.cpuPct}%/${cpuHardCapPct}%)` };
    }
    if (values.eventLoopLagMs >= eventLoopHardLagMs) {
      return { ok: false, reason: `Server event loop lag high (${values.eventLoopLagMs}ms)` };
    }
    if (values.maxTickMs >= tickHardMs) {
      return { ok: false, reason: `Simulation tick overloaded (${values.maxTickMs}ms)` };
    }
    return { ok: true, reason: null };
  }

  function canSpinRoom(activeRoomCount = 0, values = getSnapshotValues()) {
    if (activeRoomCount >= maxRoomsHard) {
      return { ok: false, reason: `Max active rooms reached (${activeRoomCount}/${maxRoomsHard})` };
    }
    if (values.rssMb >= memorySoftCapMb) {
      return { ok: false, reason: `Memory soft cap reached (${values.rssMb}/${memorySoftCapMb} MB)` };
    }
    if (values.cpuPct >= cpuSoftCapPct) {
      return { ok: false, reason: `CPU soft cap reached (${values.cpuPct}%/${cpuSoftCapPct}%)` };
    }
    if (values.eventLoopLagMs >= eventLoopSoftLagMs) {
      return { ok: false, reason: `Event loop lag soft cap (${values.eventLoopLagMs}ms)` };
    }
    if (values.maxTickMs >= tickSoftMs) {
      return { ok: false, reason: `Room tick soft cap (${values.maxTickMs}ms)` };
    }
    return { ok: true, reason: null };
  }

  function getRecommendedMaxRooms(activeRoomCount = 1, values = getSnapshotValues()) {
    const remainingRamMb = Math.max(0, memorySoftCapMb - values.rssMb);
    const extraRoomsByRam = Math.floor(remainingRamMb / perRoomRamEstimateMb);
    const ramBound = Math.max(1, activeRoomCount + extraRoomsByRam);

    const cpuHeadroom = Math.max(0, cpuHardCapPct - values.cpuPct);
    const cpuRatio = cpuHeadroom / Math.max(1, cpuHardCapPct);
    const cpuBound = values.cpuPct >= cpuSoftCapPct
      ? Math.max(1, activeRoomCount)
      : Math.max(1, Math.ceil(maxRoomsHard * Math.min(1, cpuRatio + 0.25)));

    return Math.max(1, Math.min(maxRoomsHard, ramBound, cpuBound));
  }

  function getStatus(activeRoomCount = 0, values = getSnapshotValues()) {
    if (!canAdmitPlayer(values).ok) return "critical";
    if (!canSpinRoom(activeRoomCount, values).ok) return "saturated";
    if (
      values.rssMb >= memorySoftCapMb * 0.8 ||
      values.cpuPct >= cpuSoftCapPct * 0.8 ||
      values.eventLoopLagMs >= eventLoopSoftLagMs * 0.75 ||
      values.maxTickMs >= tickSoftMs * 0.75
    ) {
      return "elevated";
    }
    return "healthy";
  }

  function getMetrics(activeRoomCount = 0) {
    const values = getSnapshotValues();
    const admit = canAdmitPlayer(values);
    const spin = canSpinRoom(activeRoomCount, values);
    return {
      ...values,
      memoryBudgetMb,
      memorySoftCapMb,
      memoryHardCapMb,
      cpuSoftCapPct,
      cpuHardCapPct,
      eventLoopSoftLagMs,
      eventLoopHardLagMs,
      tickSoftMs,
      tickHardMs,
      maxRoomsHard,
      status: getStatus(activeRoomCount, values),
      canAdmitPlayer: admit,
      canSpinRoom: spin,
      recommendedMaxRooms: getRecommendedMaxRooms(activeRoomCount, values),
    };
  }

  function start() {
    if (timer) return;
    expectedNextTickMs = performance.now() + sampleIntervalMs;
    timer = setInterval(() => {
      sampleNow();
    }, sampleIntervalMs);
    timer.unref?.();
  }

  function stop() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  return {
    start,
    stop,
    sampleNow,
    setOverrideMetrics,
    setMaxRoomsHard,
    setMaxRoomTickProvider,
    canAdmitPlayer: () => canAdmitPlayer(),
    canSpinRoom: (activeRoomCount) => canSpinRoom(activeRoomCount),
    getRecommendedMaxRooms: (activeRoomCount) => getRecommendedMaxRooms(activeRoomCount),
    getStatus: (activeRoomCount) => getStatus(activeRoomCount),
    getMetrics,
  };
}
