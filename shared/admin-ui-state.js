// Pure state helpers for the admin client. Keep authorization on the server;
// these are UI consistency, validation, and request-lifecycle guards only.
export const USER_PAGE_SIZE = 50;
export const USER_SORTS = Object.freeze(["online-desc", "online-asc", "signup-desc", "signup-asc"]);
export const DEFAULT_USER_SORT = "online-desc";
export function normalizeUserSort(sort) {
  return USER_SORTS.includes(sort) ? sort : DEFAULT_USER_SORT;
}
export function compareUsers(a, b, sort) {
  const key = normalizeUserSort(sort);
  const field = key.startsWith("online") ? "lastLoginAt" : "createdAt";
  const dir = key.endsWith("desc") ? -1 : 1;
  const at = a?.[field] ? Date.parse(a[field]) : NaN, bt = b?.[field] ? Date.parse(b[field]) : NaN;
  const aMissing = Number.isNaN(at), bMissing = Number.isNaN(bt);
  if (aMissing || bMissing) {
    if (aMissing && bMissing) return String(a?.id ?? "").localeCompare(String(b?.id ?? ""));
    return aMissing ? 1 : -1; // never-online / unknown timestamps sink last in both directions
  }
  if (at !== bt) return dir * (at - bt);
  return String(a?.id ?? "").localeCompare(String(b?.id ?? ""));
}
export const USER_EDIT_FIELDS = Object.freeze(["username", "level", "role", "money", "avatar", "playerMesh"]);
export const SETTINGS_EDIT_FIELDS = Object.freeze(["maxPlayers", "maxRooms"]);
const stringValue = value => value == null ? "" : String(value).trim();

export function createAdminReadScope() {
  let epoch = 0;
  const lanes = new Map();
  function invalidate(lane) {
    const old = lanes.get(lane);
    lanes.delete(lane);
    old?.controller.abort();
  }
  return {
    get epoch() { return epoch; },
    begin(lane, { singleFlight = false } = {}) {
      if (singleFlight && lanes.has(lane)) return null;
      invalidate(lane);
      const controller = new AbortController();
      const request = { lane, epoch, controller, signal: controller.signal };
      lanes.set(lane, request);
      return request;
    },
    current(request) { return request?.epoch === epoch && lanes.get(request.lane) === request && !request.signal.aborted; },
    end(request) { if (lanes.get(request?.lane) === request) lanes.delete(request.lane); },
    invalidate,
    reset() { epoch++; for (const lane of [...lanes.keys()]) invalidate(lane); },
  };
}

export function recordFields(record, fields = USER_EDIT_FIELDS) {
  return Object.fromEntries(fields.map(key => [key, stringValue(record?.[key])]));
}

// A draft records the last visible server value when an edit started; when
// a newer query/refresh changes a different field, never overwrite that
// field with a stale snapshot. Explicit edits survive page/filter changes.
export function updateAdminDraft(record, prior, key, value) {
  const draft = { ...(prior || {}) };
  const server = stringValue(record?.[key]), edited = stringValue(value);
  if (edited === server) delete draft[key];
  else draft[key] = { base: prior?.[key]?.base ?? server, value: edited };
  return Object.keys(draft).length ? draft : null;
}

export function reconcileAdminDraft(record, prior, fields = USER_EDIT_FIELDS) {
  const values = recordFields(record, fields), conflict = [], draft = {};
  for (const key of fields) {
    const entry = prior?.[key];
    if (!entry || stringValue(entry.value) === values[key]) continue;
    if (entry.base !== values[key]) conflict.push(key);
    draft[key] = entry;
    values[key] = stringValue(entry.value);
  }
  return { values, conflict, draft: Object.keys(draft).length ? draft : null };
}

export function adminInteger(value, name, min, max) {
  const text = stringValue(value), number = Number(text);
  if (!/^\d+$/.test(text) || !Number.isSafeInteger(number) || number < min || number > max) {
    throw new Error(`${name} must be a whole number from ${min} to ${max}.`);
  }
  return number;
}

export function changedUserPatch(user, values) {
  const before = recordFields(user), patch = {};
  for (const key of USER_EDIT_FIELDS) {
    if (!Object.hasOwn(values,key)) continue;
    const value = stringValue(values[key]);
    if (value === before[key]) continue;
    switch (key) {
      case "username":
        if (!/^[A-Za-z0-9_]{3,20}$/.test(value)) throw new Error("Username must have 3–20 letters, numbers or underscores.");
        patch[key] = value;
        break;
      case "level":
      case "money": {
        const number = key === "level" ? adminInteger(value,"Level",1,999) : adminInteger(value,"Money",0,1_000_000_000);
        if (number !== Number(before[key])) patch[key] = number;
        break;
      }
      case "role":
        if (!["player", "admin"].includes(value)) throw new Error("Invalid role.");
        patch[key] = value;
        break;
      case "avatar":
        if (!/^(\/|https?:\/\/)/.test(value) || value.length > 300) throw new Error("Avatar must be a path or http(s) URL.");
        patch[key] = value;
        break;
      case "playerMesh":
        if (!value) throw new Error("Select a valid player mesh.");
        patch[key] = value;
        break;
    }
  }
  return patch;
}

// The settings endpoint requires both caps, so fill an untouched field from
// a fresh read, never from a stale value visible before another admin's edit.
export function changedSettingsPatch(latest, draft) {
  const { values, conflict, draft: pending } = reconcileAdminDraft(latest,draft,SETTINGS_EDIT_FIELDS);
  if (!pending) return { patch:null, conflict:[] };
  const patch={maxPlayers:adminInteger(values.maxPlayers,"Cap",1,10000),maxRooms:adminInteger(values.maxRooms,"MaxRooms",1,1000)};
  if(patch.maxPlayers===Number(latest.maxPlayers)&&patch.maxRooms===Number(latest.maxRooms))return {patch:null,conflict:[]};
  return {patch,conflict};
}

export function userPage(total, offset, length, limit = USER_PAGE_SIZE) {
  const count = Math.max(0, Math.floor(Number(total) || 0));
  const size = Math.max(1, Math.floor(Number(limit) || USER_PAGE_SIZE));
  const pageOffset = Math.max(0, Math.min(Math.floor((Number(offset)||0)/size)*size, Math.max(0,Math.ceil(count/size)-1)*size));
  return { offset:pageOffset, total:count, page:Math.floor(pageOffset/size)+1, pages:Math.max(1,Math.ceil(count/size)),
    first:length ? pageOffset+1 : 0, last:length ? Math.min(count,pageOffset+length) : 0, previous:pageOffset>0, next:pageOffset+size<count };
}

function calendarDay(now, timezone) {
  const date = new Date(now);
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {timeZone:timezone,year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(date);
    const values = Object.fromEntries(parts.map(({type,value})=>[type,value]));
    return `${values.year}-${values.month}-${values.day}`;
  } catch { return date.toISOString().slice(0,10); }
}
function shiftDay(day, delta) {
  const date = new Date(day+"T12:00:00Z");
  date.setUTCDate(date.getUTCDate()+delta);
  return date.toISOString().slice(0,10);
}
export function dailyFunnelSeries(rows, rangeDays, timezone, now = Date.now()) {
  const count=Math.max(1,Math.min(90,Math.floor(Number(rangeDays)||30))), today=calendarDay(now,timezone);
  const start=shiftDay(today,-count), byDay=new Map();
  const keys=["signups","played","activated","d1","d7"];
  for(const row of rows||[]) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date) || row.date<start || row.date>today) continue;
    const day=byDay.get(row.date)??{date:row.date};
    for(const k of keys) day[k]=(day[k]||0)+(Number(row[k])||0);
    byDay.set(row.date,day);
  }
  // Rolling N*24-hour API window can include N+1 calendar days. Retain
  // that partial first day when data exists; always end at today's date.
  const days=[];
  for(let i=byDay.has(start)?count:count-1;i>=0;i--){const date=shiftDay(today,-i);days.push(byDay.get(date)??{date});}
  return days;
}

// Aggregate counters are only comparable while their room-generation set
// stays the same. Adding/replacing/reaping a room must not display a fake
// traffic spike, nor a rate derived from two unrelated generations.
export function sampleServerRates(health, nowMs, previous = null) {
  const rooms=new Map((health.rooms||[]).map(r=>[r.roomId,{generation:r.instanceNum??null,bytes:Number(r.snapshotBytes)||0,snaps:Number(r.snapshotsSent)||0}]));
  const baseline={t:nowMs,uptime:health.uptimeSec,rooms, inBytes:Number(health.wsInbound?.bytes)||0,inMsgs:Number(health.wsInbound?.messages)||0};
  const dt=previous?(nowMs-previous.t)/1000:0;
  const valid=!!previous && dt>0 && dt<=30 && !(health.uptimeSec<previous.uptime);
  const rate=(current,old)=>valid && current>=old ? (current-old)/dt : null;
  const roomOut=new Map();
  let stable=valid && rooms.size===previous.rooms.size, outgoing=0,snapshots=0;
  for(const [id,room] of rooms) {
    const old=previous?.rooms.get(id);
    const same=old && old.generation===room.generation;
    const bytes=same?rate(room.bytes,old.bytes):null, snaps=same?rate(room.snaps,old.snaps):null;
    if(bytes==null||snaps==null)stable=false;
    else {outgoing+=bytes;snapshots+=snaps;}
    roomOut.set(id,bytes);
  }
  return {baseline,roomOut,outBps:stable?outgoing:null,snapsPerSec:stable?snapshots:null,
    inBps:rate(baseline.inBytes,previous?.inBytes),inMsgsPerSec:rate(baseline.inMsgs,previous?.inMsgs)};
}

// Sample detailed health at 2 seconds when the Server panel is open, and
// keep the header current at 10 seconds on other panels. Hidden tabs and
// signed-out sessions never poll.
export function shouldPollAdminHealth({now,last,detailed,hidden,ready,force=false}){
  return Boolean(ready&&!hidden&&(force||now-last>=(detailed?2000:10000)));
}
