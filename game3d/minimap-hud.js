import { getBridgeExtent } from "../shared/island-math.js";
import { drawWaypointPin } from "./mission-nav.js";

const SEA = "#2bb5b8";

export function isMinimapVisible({ enabled, interior, touch, classes }) {
  return Boolean(enabled && !interior && !classes?.contains("game-ui-hidden") &&
    !classes?.contains("npc-dialogue-open") && !(touch && classes?.contains("chat-open")));
}

function drawTriangle(ctx, x, y, heading, color, lineWidth) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-heading + Math.PI);
  ctx.fillStyle = color;
  ctx.strokeStyle = "#181c22";
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.moveTo(0, -5);
  ctx.lineTo(3.5, 4);
  ctx.lineTo(-3.5, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function createMinimapHud({
  canvas, map, outline, north, south, roads, footprints,
  touch = false, harbor = false, createCanvas = () => canvas.ownerDocument.createElement("canvas"),
}) {
  const width = canvas?.width ?? 0, height = canvas?.height ?? 0;
  const halfX = outline ? outline.spanX / 2 + 32 : Math.max(165, getBridgeExtent(map) + 12);
  const halfZ = outline ? outline.spanZ / 2 + 32 : Math.max(72, (map?.terrain?.halfWidth ?? 52) + 28);
  const centerX = outline?.x ?? 0, centerZ = outline?.z ?? 0;
  const zoom = 1.3;
  // Keep the original square-scale touch crop while bounding the raster.
  const touchScale = zoom * Math.min(width / Math.min(halfX * 0.84, 210), 2048 / (2 * Math.max(halfX, halfZ)));
  const baseWidth = touch ? Math.ceil(2 * halfX * touchScale) : Math.ceil(width * zoom);
  const baseHeight = touch ? Math.ceil(2 * halfZ * touchScale) : Math.ceil(height * zoom);
  const scaleX = touch ? touchScale : baseWidth / (2 * halfX);
  const scaleZ = touch ? touchScale : baseHeight / (2 * halfZ);
  const baseX = x => baseWidth * 0.5 + (x - centerX) * scaleX;
  const baseZ = z => baseHeight * 0.5 + (z - centerZ) * scaleZ;
  let base, ctx, initialized = false;

  function drawBase() {
    if (initialized) return Boolean(base && ctx);
    initialized = true;
    ctx = canvas?.getContext("2d");
    if (!ctx || !baseWidth || !baseHeight) return false;
    const raster = createCanvas();
    raster.width = baseWidth;
    raster.height = baseHeight;
    const b = raster.getContext("2d");
    if (!b) return false; // Low-resource browsers should keep the game running.
    b.fillStyle = SEA;
    b.fillRect(0, 0, baseWidth, baseHeight);

    const terrain = map?.terrain;
    const polygon = terrain?.polygon;
    const coast = Array.isArray(polygon) && polygon.length >= 3 ? polygon : [...north, ...south.slice().reverse()];
    function trace(points, close) {
      for (let index = 0; index < points.length; index++) {
        const [x, z] = points[index];
        if (!index) b.moveTo(baseX(x), baseZ(z));
        else b.lineTo(baseX(x), baseZ(z));
      }
      if (close) b.closePath();
    }
    function traceRing(ring) { if (Array.isArray(ring) && ring.length >= 3) trace(ring, true); }
    b.fillStyle = harbor ? "#797e55" : "#7dc243";
    b.beginPath();
    traceRing(coast);
    for (const hole of terrain?.holes ?? []) traceRing(hole);
    for (const [outer, ...holes] of terrain?.islets ?? []) {
      traceRing(outer);
      for (const hole of holes) traceRing(hole);
    }
    b.fill("evenodd");
    b.strokeStyle = "#e8d7aa";
    b.lineWidth = 1.5;
    b.stroke();

    for (const walk of terrain?.walkways ?? []) {
      b.beginPath();
      trace(walk.points, false);
      b.strokeStyle = "#a79b7e";
      b.lineWidth = 0.76;
      b.stroke();
    }
    const roadScale = (scaleX + scaleZ) * 0.5;
    for (const { samples, width: roadWidth } of roads) {
      b.beginPath();
      trace(samples, false);
      b.strokeStyle = "#484d57";
      b.lineWidth = Math.max(1, roadWidth * roadScale);
      b.lineCap = "round";
      b.lineJoin = "round";
      b.stroke();
    }
    for (const fp of footprints) {
      const w = harbor || touch ? Math.max(1, fp.w * scaleX) : 5;
      const d = harbor || touch ? Math.max(1, fp.d * scaleZ) : 5;
      b.fillStyle = fp.color;
      b.fillRect(baseX(fp.x) - w / 2, baseZ(fp.z) - d / 2, w, d);
    }
    base = raster;
    return true;
  }

  let playerX = 0, playerZ = 0;
  const toX = x => width * 0.5 + (x - playerX) * scaleX;
  const toY = z => height * 0.5 + (z - playerZ) * scaleZ;
  const project = (x, z) => [toX(x), toY(z)];
  const onscreen = (x, y, margin) => x >= -margin && x <= width + margin && y >= -margin && y <= height + margin;

  function drawPatrols(npcs) {
    for (const npc of npcs) {
      if (npc.routineId !== "police_patrol" || npc.inVehicle || npc.armed || npc.dead) continue;
      const x = toX(npc.x), y = toY(npc.z);
      if (!onscreen(x, y, 2)) continue;
      ctx.fillStyle = npc.reaction ? "#ff6b6b" : "#60a5fa";
      ctx.fillRect(x - 1.1, y - 1.1, 2.2, 2.2);
    }
  }

  function draw({
    player, patrols = [], policePeople = [], namedNpcs = [], remotes = [], policeLast,
    passengerId, hidesTravis, wakeIntroPlaying, missionNav, missionMarker, raceMarker,
    navObjective, companionDestination, waypoint,
  }) {
    if (!drawBase()) return;
    playerX = player.x;
    playerZ = player.z;
    ctx.fillStyle = SEA;
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(base, width * 0.5 - baseX(playerX), height * 0.5 - baseZ(playerZ));
    drawPatrols(patrols);
    drawPatrols(policePeople);

    for (const npc of namedNpcs) {
      if (npc.tier !== 2 || npc.npcId === passengerId ||
          (hidesTravis && npc.npcId === "travis-philips") ||
          (wakeIntroPlaying && (npc.npcId === "luana-caminos" || npc.npcId === "travis-philips"))) continue;
      const x = toX(npc.x), y = toY(npc.z);
      if (!onscreen(x, y, 2)) continue;
      ctx.fillStyle = "#ffd166";
      ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
    }
    if (policeLast) {
      const x = toX(policeLast.x), y = toY(policeLast.z);
      // A previous marker may have left a wider stroke; keep epsilon
      // conservative so visible edges are not culled.
      if (onscreen(x, y, 7 + Math.max(1, ctx.lineWidth || 1) / 2)) {
        ctx.strokeStyle = "#ffca54";
        ctx.beginPath();
        ctx.arc(x, y, 7, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    for (const remote of remotes) {
      const x = toX(remote.x), y = toY(remote.z);
      if (onscreen(x, y, 7)) drawTriangle(ctx, x, y, remote.heading, "#ef4444", 1.2);
    }
    missionNav.drawMinimap(ctx, project, player, navObjective ?? companionDestination, waypoint, { dashed: !player.isInVehicle });
    missionMarker.drawMinimap(ctx, project);
    if (navObjective?.redirectedToCar && !waypoint) drawWaypointPin(ctx, project, navObjective, 5, "#27afff");
    raceMarker?.drawMinimap(ctx, project);
    drawTriangle(ctx, width * 0.5, height * 0.5, player.heading, "#3b82f6", 1.4);
  }

  return { draw };
}
