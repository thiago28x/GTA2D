import { buildCompanionLook } from "./companion-look.js";
import { batchNpcBody } from "./static-batches.js";

// Shared in-world body and paint path. Posing and venue lighting remain
// independent; sealed wardrobe rigs keep their own fitted fabric.
export const NPC_FLOOR_OFFSET = .04;

export function buildWorldNpc(presetId, { outfitId, articulated = false, atlasCache } = {}) {
  const built = buildCompanionLook(presetId, outfitId, {articulated});
  const disposePaint = built.garment ? null : batchNpcBody(built, {atlasCache});
  const disposeBody = built.dispose;
  built.dispose = () => {
    disposePaint?.();
    disposeBody();
  };
  return built;
}
