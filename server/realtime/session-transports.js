// Track WebSocket principals by their hashed session token, never raw token.
// Recent revocations fence upgrades already in flight while an account or
// token is being revoked. Periodic checks cover expiry and other processes.
const REVOCATION_WINDOW_MS=120_000;

export function createSessionTransports() {
  const sockets=new Set();
  const bySession=new Map(),byPlayer=new Map();
  const revokedSessions=new Map();
  const revokedPlayers=new Map();
  function prune(now=Date.now()) {
    for(const [key,at] of revokedSessions)if(at+REVOCATION_WINDOW_MS<now)revokedSessions.delete(key);
    for(const [key,at] of revokedPlayers)if(at+REVOCATION_WINDOW_MS<now)revokedPlayers.delete(key);
  }
  function add(index,key,ws) {
    let bucket=index.get(key);
    if(!bucket){bucket=new Set();index.set(key,bucket);}
    bucket.add(ws);
  }
  function drop(index,key,ws) {
    const bucket=index.get(key);
    if(!bucket)return;
    bucket.delete(ws);
    if(!bucket.size)index.delete(key);
  }
  function remove(ws) {
    if(!sockets.delete(ws))return false;
    drop(bySession,ws.data?.sessionHash,ws);
    drop(byPlayer,ws.data?.user?.id,ws);
    return true;
  }
  function register(ws) {
    prune();
    const data=ws.data;
    if(!data?.sessionHash||revokedSessions.has(data.sessionHash)||
      (revokedPlayers.get(data.user?.id)??-Infinity)>=data.authStartedAt) return false;
    sockets.add(ws);
    add(bySession,data.sessionHash,ws);
    add(byPlayer,data.user?.id,ws);
    return true;
  }
  function revokeSession(hash) {
    if(!hash)return[];
    prune();
    revokedSessions.set(hash,Date.now());
    return [...(bySession.get(hash)??[])];
  }
  function revokePlayer(id) {
    prune();
    revokedPlayers.set(id,Date.now());
    return [...(byPlayer.get(id)??[])];
  }
  return {register,revokeSession,revokePlayer,
    remove,
    all:()=>[...sockets],
    sessionHashes:()=>[...bySession.keys()],
    has:ws=>sockets.has(ws),
  };
}

// Cross-process revocation/expiry sweep: one bounded query per distinct
// token batch, rather than per socket. Revoke through the same indexed
// fence as explicit logout so an upgrade racing the sweep can't slip in.
export async function sweepSessionTransports({registry,store,close,isStopping=()=>false}) {
  const hashes=registry.sessionHashes();
  for(let i=0;i<hashes.length;i+=128){
    if(isStopping())break;
    const batch=hashes.slice(i,i+128);
    let active;
    try{active=await store.getActiveSessionHashes(batch);}
    catch{continue;} // outage is not proof of revocation
    if(isStopping())break;
    if(!(active instanceof Set))continue; // malformed response isn't proof of revocation
    for(const hash of batch){
      if(active.has(hash))continue;
      for(const ws of registry.revokeSession(hash))if(registry.has(ws))close(ws);
    }
  }
}
