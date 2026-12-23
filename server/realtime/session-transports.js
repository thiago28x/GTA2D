// Track WebSocket principals by their hashed session token, never raw token.
// Recent revocations fence upgrades already in flight while an account or
// token is being revoked. Periodic checks cover expiry and other processes.
const REVOCATION_WINDOW_MS=120_000;

export function createSessionTransports() {
  const sockets=new Set();
  const revokedSessions=new Map();
  const revokedPlayers=new Map();
  function prune(now=Date.now()) {
    for(const [key,at] of revokedSessions)if(at+REVOCATION_WINDOW_MS<now)revokedSessions.delete(key);
    for(const [key,at] of revokedPlayers)if(at+REVOCATION_WINDOW_MS<now)revokedPlayers.delete(key);
  }
  function register(ws) {
    prune();
    const data=ws.data;
    if(!data?.sessionHash||revokedSessions.has(data.sessionHash)||
      (revokedPlayers.get(data.user?.id)??-Infinity)>=data.authStartedAt) return false;
    sockets.add(ws);
    return true;
  }
  function revokeSession(hash) {
    if(!hash)return[];
    prune();
    revokedSessions.set(hash,Date.now());
    return [...sockets].filter(ws=>ws.data?.sessionHash===hash);
  }
  function revokePlayer(id) {
    prune();
    revokedPlayers.set(id,Date.now());
    return [...sockets].filter(ws=>ws.data?.user?.id===id);
  }
  return {register,revokeSession,revokePlayer,
    remove:ws=>sockets.delete(ws),
    all:()=>[...sockets],
    has:ws=>sockets.has(ws),
  };
}
