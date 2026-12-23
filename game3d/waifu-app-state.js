// Keep browser-side private history cache and requests scoped to the actual
// authenticated account. No token is persisted or exposed in logs.
export function createWaifuAccountScope(getToken) {
  let scope = Object.freeze({ token: getToken() || null });
  return {
    sync() {
      const token = getToken() || null;
      if (token === scope.token) return { scope, changed: false };
      scope = Object.freeze({ token });
      return { scope, changed: true };
    },
    isCurrent(candidate) { return candidate === scope && candidate.token === (getToken() || null); },
    get current() { return scope; },
  };
}

// Ordinary 25s polls can share a request; an explicit billing reconciliation
// may not be satisfied by a poll without the server's billing=1 flag.
export function createWaifuStatusReads(isCurrent) {
  let active = null;
  function run(scope, billing, work) {
    if (!isCurrent(scope)) return Promise.resolve(null);
    if (active?.scope === scope) {
      if (!billing || active.billing) return active.promise;
      return active.promise.then(() => run(scope, true, work), () => run(scope, true, work));
    }
    const read = { scope, billing, promise: null };
    active = read;
    read.promise = Promise.resolve().then(() => isCurrent(scope) ? work(scope, billing) : null)
      .finally(() => { if (active === read) active = null; });
    return read.promise;
  }
  return { run, clear() { active = null; }, get pending() { return active?.promise ?? null; } };
}

// A thread can load its older page while a separate latest refresh completes.
// Preserve exact cursor ownership and suppress duplicate clicks/network calls.
export class WaifuHistoryReads {
  constructor() { this.threads = new Map(); }
  begin(scope, npc, before, force = false) {
    let lanes = this.threads.get(npc);
    if (!lanes) this.threads.set(npc, lanes = new Map());
    const lane = before ? "older" : "latest";
    const existing = lanes.get(lane);
    if (!force && existing?.scope === scope && existing.before === before) return { request: existing, reused: true };
    const request = { scope, npc, before, lane, promise: null };
    lanes.set(lane, request);
    return { request, reused: false };
  }
  isCurrent(request) { return this.threads.get(request.npc)?.get(request.lane) === request; }
  finish(request) {
    if (!this.isCurrent(request)) return false;
    const lanes = this.threads.get(request.npc);
    lanes.delete(request.lane);
    if (!lanes.size) this.threads.delete(request.npc);
    return true;
  }
  has(npc, lane) { return this.threads.get(npc)?.has(lane) ?? false; }
  invalidate(npc) { this.threads.delete(npc); }
  clear() { this.threads.clear(); }
}

export function mergeWaifuHistory(previous, page, before = null) {
  if (!Array.isArray(page?.messages)) throw new TypeError("Invalid message history");
  const incoming = [...new Map(page.messages.map(msg => [msg.id, msg])).values()];
  const old = previous?.messages ?? [];
  if (before) {
    // A newer disjoint history may have replaced the oldest known cursor.
    if (old[0]?.id !== before) return null;
    const seen = new Set(old.map(msg => msg.id));
    return { messages: [...incoming.filter(msg => !seen.has(msg.id)), ...old], more: Boolean(page.more) };
  }
  // Thread deletes remove the whole history. A disjoint/empty latest page
  // must replace local history, never resurrect old private messages.
  const first = incoming[0]?.id;
  const index = first ? old.findIndex(msg => msg.id === first) : -1;
  if (index > 0) return { messages: [...old.slice(0, index), ...incoming], more: Boolean(previous.more) };
  return { messages: incoming, more: Boolean(page.more) };
}

export function waifuHistoryScroll({ mode, top, height, viewport, nextHeight, sameThread }) {
  if (mode === true || !sameThread || mode === "latest" && top + viewport >= height - 40) return nextHeight;
  if (mode === "prepend") return Math.max(0, top + nextHeight - height);
  return top;
}

function laterMessageId(id, baseline) {
  if (typeof id !== "string" || !/^[1-9][0-9]{0,17}$/.test(id)) return false;
  if (baseline == null) return true;
  return id.length > baseline.length || id.length === baseline.length && id > baseline;
}
export function waifuMessageBaseline(a,b) { return laterMessageId(a,b) ? a : b ?? null; }
export function waifuPendingText(pending, messages = []) {
  if (!pending || pending.accepted) return null;
  // A server history can arrive before the send response. Hide the duplicate
  // optimistic bubble, but don't treat matching text as a billing receipt.
  return messages.some(msg => msg.kind === "player" && msg.text === pending.text &&
    laterMessageId(msg.id,pending.afterId)) ? null : pending.text;
}
export function waifuSendAttempt(previous,text,makeId) {
  return previous?.text===text ? previous : {id:makeId(),text};
}
export function retainWaifuAttempt(error) {
  return Boolean(error?.ambiguous || error instanceof TypeError || error?.name==="TimeoutError" || error?.message==="WAIFU_PENDING");
}
