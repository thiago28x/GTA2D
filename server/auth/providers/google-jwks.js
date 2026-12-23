const GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const DEFAULT_TTL_MS = 60 * 60 * 1000;
const FORCED_REFRESH_MS = 5000;
const FAILED_REFRESH_MS = 1000;

function maxAgeMs(cacheControl) {
  const match = String(cacheControl || "").match(/max-age=(\d+)/i);
  const ttl = match ? Number(match[1]) * 1000 : DEFAULT_TTL_MS;
  return Number.isFinite(ttl) ? ttl : DEFAULT_TTL_MS;
}

// One source shared by ordinary and console Google verification. Cold-cache
// requests and legitimate rotation refreshes coalesce; untrusted unknown kids
// can force a fetch only at a bounded rate. No expired-key fallback.
export function createGoogleJwksSource({fetchImpl=(...args)=>fetch(...args),now=Date.now}={}) {
  let cache=null, pending=null, lastAttempt=-Infinity, lastFailure=-Infinity;
  function keys(force=false) {
    const at=now(),fresh=cache && at<cache.expiresAt;
    if (!force && fresh) return Promise.resolve(cache.keys);
    if (pending) return pending;
    if (force && fresh && at-lastAttempt<FORCED_REFRESH_MS) return Promise.resolve(cache.keys);
    // A brief failure cooldown avoids a stampede against an unhealthy identity
    // provider; it never authenticates with expired or unknown signing keys.
    if (at-lastFailure<FAILED_REFRESH_MS) return Promise.reject(Error("Google key refresh temporarily unavailable"));
    lastAttempt=at;
    const operation=(async()=>{
      const response=await fetchImpl(GOOGLE_JWKS_URL,{signal:AbortSignal.timeout(8000)});
      if(!response.ok)throw Error("Google signing keys unavailable");
      const data=await response.json();
      if (!Array.isArray(data?.keys) || !data.keys.length ||
          data.keys.some(key=>!key || typeof key!=="object")) throw Error("Invalid Google signing keys");
      const fetchedAt=now();
      cache={keys:data.keys,expiresAt:at+maxAgeMs(response.headers.get("cache-control"))};
      lastAttempt=fetchedAt;
      lastFailure=-Infinity;
      return cache.keys;
    })();
    pending=operation;
    const finish=()=>{if(pending===operation)pending=null;};
    operation.then(finish,()=>{lastFailure=now();finish();});
    return operation;
  }
  return keys;
}
