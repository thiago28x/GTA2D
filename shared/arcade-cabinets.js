// One reusable arcade cabinet for every interior: Split Decision Lanes, the
// neon bar, and anywhere else the furniture catalog places one. Variants are
// the three games; only "space" is playable so far, the others run attract
// mode until their minigames land. Local +Z is the player/front face.
export const ARCADE_CABINET_TYPE = "arcadeCabinet";
// Saved rooms/catalog placements may still carry the bowling-era type id.
export const ARCADE_CABINET_ALIASES = Object.freeze([ARCADE_CABINET_TYPE, "bowArcade"]);
export const isArcadeCabinetType = type => ARCADE_CABINET_ALIASES.includes(type);

// Physical metres, shared by the catalog spec, colliders and the mesh recipe.
export const ARCADE_CABINET_SIZE = Object.freeze({ w: .78, d: .75, h: 1.77 });

export const ARCADE_GAMES = Object.freeze({
  space: Object.freeze({ variant: "space", title: "Star Invaders", playable: true, color: "#427f81" }),
  racer: Object.freeze({ variant: "racer", title: "Palm Racer", playable: false, color: "#777d9a" }),
  fruit: Object.freeze({ variant: "fruit", title: "Fruit Catch", playable: false, color: "#a87586" }),
});
export const ARCADE_VARIANTS = Object.freeze(Object.keys(ARCADE_GAMES));
export const arcadeGame = variant => ARCADE_GAMES[variant] ?? ARCADE_GAMES.space;

// Normalize any placement (catalog prop, bar fixture tuple already expanded,
// editor placement) into the cabinet record the prompt, camera and screens use.
export function arcadeCabinet(placement = {}) {
  const game = arcadeGame(placement.variant);
  return {
    type: ARCADE_CABINET_TYPE,
    variant: game.variant,
    title: game.title,
    playable: game.playable,
    x: placement.x ?? 0,
    z: placement.z ?? 0,
    y: placement.y ?? 0,
    heading: placement.heading ?? placement.angle ?? 0,
    w: placement.w ?? ARCADE_CABINET_SIZE.w,
    d: placement.d ?? ARCADE_CABINET_SIZE.d,
    h: placement.h ?? ARCADE_CABINET_SIZE.h,
  };
}

// Screen plane in cabinet-local space; the mesh recipe leaves this exact
// window open, so attract mode and gameplay paint onto the same surface.
export const arcadeScreenRect = cabinet => ({
  width: cabinet.w * .60,
  height: cabinet.h * .192,
  y: cabinet.h * .748,
  z: cabinet.d * .351,
});

// World pose of the screen centre plus where a player stands / the camera
// sits for the first-person play view.
export function arcadePlayPose(cabinet) {
  const screen = arcadeScreenRect(cabinet);
  const sin = Math.sin(cabinet.heading), cos = Math.cos(cabinet.heading);
  const at = (localZ, y) => ({
    x: cabinet.x + sin * localZ,
    y: (cabinet.y ?? 0) + y,
    z: cabinet.z + cos * localZ,
  });
  return {
    screen: at(screen.z, screen.y),
    // Just in front of the glass, eye level with the screen centre.
    camera: at(screen.z + .58, screen.y + .02),
    // Where the (hidden) player stands while playing.
    stand: at(cabinet.d / 2 + .42, 0),
    heading: Math.atan2(-sin, -cos),
  };
}

// Nearest cabinet the player can actually reach from its front or side.
// Standing behind a cabinet never prompts, so back-to-back rows stay sane.
export function nearestArcadeCabinet(cabinets, player, reach = 1.05) {
  if (!cabinets?.length || player.isInVehicle) return null;
  let best = null, bestRank = Infinity;
  for (const cabinet of cabinets) {
    if (Math.abs((player.elevY ?? 0) - (cabinet.y ?? 0)) > .42) continue;
    const dx = player.x - cabinet.x, dz = player.z - cabinet.z;
    const cos = Math.cos(cabinet.heading), sin = Math.sin(cabinet.heading);
    const u = dx * cos - dz * sin;   // along the cabinet's width
    const v = dx * sin + dz * cos;   // out of its front face (+Z local)
    if (v < -.05 || Math.abs(u) > cabinet.w * .95) continue;
    const gap = Math.hypot(Math.max(0, Math.abs(u) - cabinet.w / 2),
      Math.max(0, v - cabinet.d / 2));
    if (gap > reach) continue;
    const rank = gap + Math.abs(u) * .5;
    if (rank < bestRank) { best = cabinet; bestRank = rank; }
  }
  return best;
}
