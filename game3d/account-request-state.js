// In-game panels can remain alive across menu navigation or token rotation.
// Keep request/DOM action identity tied to the actual captured account.
export function createAccountRequestScope(getToken) {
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

export function createLatestAccountRead() {
  let active = null;
  function clear() {
    active?.controller.abort();
    active = null;
  }
  return {
    begin(owner, force = false) {
      if (!force && active?.owner === owner) return { read: active, reused: true };
      clear();
      active = { owner, controller: new AbortController(), promise: null };
      return { read: active, reused: false };
    },
    current(read) { return active === read; },
    finish(read) {
      if (active !== read) return false;
      active = null;
      return true;
    },
    clear,
  };
}

export class AccountActionLocks {
  constructor() { this.pending = new Map(); }
  begin(owner,key,kind) {
    const existing = this.pending.get(key);
    if (existing) return { action: existing, reused: existing.owner===owner && existing.kind===kind, blocked: true };
    const action={owner,key,kind,promise:null};
    this.pending.set(key,action);
    return {action,reused:false,blocked:false};
  }
  has(key) { return this.pending.has(key); }
  hasKind(kind) { return [...this.pending.values()].some(action=>action.kind===kind); }
  finish(action) {
    if (this.pending.get(action.key)!==action) return false;
    this.pending.delete(action.key);
    return true;
  }
  clear() { this.pending.clear(); }
}

export function friendJoinDestination(response,language) {
  if (response?.ok!==true) return null;
  if (response.status==="queued") {
    if(typeof response.regionId!=="string"||!response.regionId||!Number.isSafeInteger(response.position)||response.position<1)return null;
    return "lobby.html?"+new URLSearchParams({lang:language}).toString();
  }
  if (response.status!=="admitted" || ![response.ticket,response.roomId,response.regionId].every(v=>typeof v==="string" && v.length)) return null;
  return "game.html?"+new URLSearchParams({ticket:response.ticket,roomId:response.roomId,regionId:response.regionId,lang:language}).toString();
}
