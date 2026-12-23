// Internal opt-in receipt data for callers that need the original paid
// amount and request metadata on an idempotent retry. Never send raw receipt
// metadata as a public response; each caller shapes its own result.
export function economyReceiptDetails(deltaMoney, meta) {
  if (typeof meta === "string") {
    try { meta = JSON.parse(meta); } catch { meta = null; }
  }
  return {
    deltaMoney: Number(deltaMoney),
    meta: meta && typeof meta === "object" && !Array.isArray(meta) ? structuredClone(meta) : {},
  };
}
