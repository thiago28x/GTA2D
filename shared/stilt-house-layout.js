/**
 * Pure-JS single source of truth for stilt house deck & stair dimensions.
 * Shared between the Three.js mesh builder (buildings3d/archetypes/stiltHouse.js)
 * and the deterministic client/server player physics (shared/island-layout.js &
 * shared/player-physics.js).
 */

export function getStiltHouseMetrics(cfg) {
  const isBayou = cfg.variant === "bayouCabin";
  const isJake = cfg.variant === "jakeBlue";
  const w = cfg.width;
  const d = cfg.depth;
  const stiltH = cfg.stiltHeight;
  const floorY = stiltH + 0.11;

  // Wider upper decks across all 3 variants so a player (radius 0.42m) can
  // comfortably climb the stairs and walk around the entire veranda/deck.
  const deckW = isJake ? w + 3.9 : isBayou ? w + 2.9 : w + 2.2;
  const deckD = isJake ? d + 5.2 : isBayou ? d + 2.3 : d + 1.0;
  const deckOffX = isJake ? -0.1 : isBayou ? -0.6 : 0.95;
  const deckOffZ = isJake ? -0.2 : isBayou ? 0.9 : 0.25;

  const xMin = deckOffX - deckW * 0.5 + 0.24;
  const xMax = deckOffX + deckW * 0.5 - 0.24;
  const zMin = deckOffZ - deckD * 0.5 + 0.24;
  const zMax = deckOffZ + deckD * 0.5 - 0.24;

  const deckObstacles = [
    { minX: -w * 0.5, maxX: w * 0.5, minZ: -d * 0.5, maxZ: d * 0.5 },
  ];
  const stairs = [];

  if (isJake) {
    const stairW = 1.25;
    const stairDepth = stiltH * 0.98;
    const stairX = 1.15;
    const backStairX = xMin + 1.35;
    const frontStartZ = zMax + 0.12;
    const backStartZ = zMin - 0.12;

    stairs.push({
      id: "front",
      width: stairW,
      depth: stairDepth,
      x: stairX,
      z: frontStartZ,
      rotY: 0,
      dirX: 0,
      dirZ: 1,
      minX: stairX - stairW * 0.5,
      maxX: stairX + stairW * 0.5,
      minZ: zMax - 0.55,
      maxZ: frontStartZ + stairDepth,
      rampMinX: stairX - stairW * 0.5,
      rampMaxX: stairX + stairW * 0.5,
      rampMinZ: frontStartZ,
      rampMaxZ: frontStartZ + stairDepth,
      rampStart: frontStartZ,
      rampEnd: frontStartZ + stairDepth,
    });

    stairs.push({
      id: "back",
      width: stairW,
      depth: stairDepth,
      x: backStairX,
      z: backStartZ,
      rotY: Math.PI,
      dirX: 0,
      dirZ: -1,
      minX: backStairX - stairW * 0.5,
      maxX: backStairX + stairW * 0.5,
      minZ: backStartZ - stairDepth,
      maxZ: zMin + 0.55,
      rampMinX: backStairX - stairW * 0.5,
      rampMaxX: backStairX + stairW * 0.5,
      rampMinZ: backStartZ - stairDepth,
      rampMaxZ: backStartZ,
      rampStart: backStartZ,
      rampEnd: backStartZ - stairDepth,
    });
  } else if (isBayou) {
    const addW = 2.0;
    const addD = d - 0.5;
    const addCenterX = w * 0.5 + addW * 0.5 - 0.15;
    const addCenterZ = -0.15;
    deckObstacles.push({
      minX: addCenterX - addW * 0.5,
      maxX: addCenterX + addW * 0.5,
      minZ: addCenterZ - addD * 0.5,
      maxZ: addCenterZ + addD * 0.5,
    });

    const stairW = 1.15;
    const stairDepth = stiltH * 0.95;
    const stairZ = zMax - 0.72;
    const stairStartX = xMax + 0.18;

    stairs.push({
      id: "side",
      width: stairW,
      depth: stairDepth,
      x: stairStartX,
      z: stairZ,
      rotY: Math.PI / 2,
      dirX: 1,
      dirZ: 0,
      minX: xMax - 0.55,
      maxX: stairStartX + stairDepth,
      minZ: stairZ - stairW * 0.5,
      maxZ: stairZ + stairW * 0.5,
      rampMinX: stairStartX,
      rampMaxX: stairStartX + stairDepth,
      rampMinZ: stairZ - stairW * 0.5,
      rampMaxZ: stairZ + stairW * 0.5,
      rampStart: stairStartX,
      rampEnd: stairStartX + stairDepth,
    });
  } else {
    // coastalHip
    const bumpW = 1.55;
    const bumpD = 1.15;
    const bumpCenterX = w * 0.22;
    const bumpCenterZ = d * 0.5 + bumpD * 0.45;
    deckObstacles.push({
      minX: bumpCenterX - bumpW * 0.5,
      maxX: bumpCenterX + bumpW * 0.5,
      minZ: bumpCenterZ - bumpD * 0.5,
      maxZ: bumpCenterZ + bumpD * 0.5,
    });

    const stairW = 1.15;
    const stairDepth = stiltH * 0.92;
    const stairX = w * 0.5 + 0.95;
    const stairStartZ = zMax + 0.18;

    stairs.push({
      id: "front",
      width: stairW,
      depth: stairDepth,
      x: stairX,
      z: stairStartZ,
      rotY: 0,
      dirX: 0,
      dirZ: 1,
      minX: stairX - stairW * 0.5,
      maxX: stairX + stairW * 0.5,
      minZ: zMax - 0.55,
      maxZ: stairStartZ + stairDepth,
      rampMinX: stairX - stairW * 0.5,
      rampMaxX: stairX + stairW * 0.5,
      rampMinZ: stairStartZ,
      rampMaxZ: stairStartZ + stairDepth,
      rampStart: stairStartZ,
      rampEnd: stairStartZ + stairDepth,
    });
  }

  return {
    isBayou,
    isJake,
    w,
    d,
    stiltH,
    floorY,
    deckW,
    deckD,
    deckOffX,
    deckOffZ,
    xMin,
    xMax,
    zMin,
    zMax,
    deckObstacles,
    stairs,
  };
}

/**
 * Builds the scaled local-space walkable platform descriptor attached to a
 * stilt house collider (`collider.platform`).
 */
export function buildStiltPlatform(recipe, scale = 1.0) {
  if (recipe?.archetype !== "stiltHouse" || !recipe.stilt) return null;
  const factor = scale * (recipe.modelScale ?? 1);
  const m = getStiltHouseMetrics(recipe.stilt);

  const deck = {
    minX: m.xMin * factor,
    maxX: m.xMax * factor,
    minZ: m.zMin * factor,
    maxZ: m.zMax * factor,
  };

  const deckObstacles = m.deckObstacles.map((o) => ({
    minX: o.minX * factor,
    maxX: o.maxX * factor,
    minZ: o.minZ * factor,
    maxZ: o.maxZ * factor,
  }));

  const stairs = m.stairs.map((s) => ({
    dirX: s.dirX,
    dirZ: s.dirZ,
    minX: s.minX * factor,
    maxX: s.maxX * factor,
    minZ: s.minZ * factor,
    maxZ: s.maxZ * factor,
    rampMinX: s.rampMinX * factor,
    rampMaxX: s.rampMaxX * factor,
    rampMinZ: s.rampMinZ * factor,
    rampMaxZ: s.rampMaxZ * factor,
    rampStart: s.rampStart * factor,
    rampEnd: s.rampEnd * factor,
    topY: m.floorY * factor,
  }));

  let boundRadius = Math.hypot(
    Math.max(Math.abs(deck.minX), Math.abs(deck.maxX)),
    Math.max(Math.abs(deck.minZ), Math.abs(deck.maxZ))
  );
  for (const s of stairs) {
    const r = Math.hypot(
      Math.max(Math.abs(s.minX), Math.abs(s.maxX)),
      Math.max(Math.abs(s.minZ), Math.abs(s.maxZ))
    );
    if (r > boundRadius) boundRadius = r;
  }

  return {
    floorY: m.floorY * factor,
    deck,
    deckObstacles,
    stairs,
    boundRadius: boundRadius + 0.6,
  };
}
