import { createGoogleJwksSource } from "./google-jwks.js";
const GOOGLE_ISSUERS = new Set(["https://accounts.google.com", "accounts.google.com"]);
const CLOCK_SKEW_SEC = 60;

function base64UrlToBytes(str) {
  const pad = "=".repeat((4 - (str.length % 4)) % 4);
  const b64 = (str + pad).replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function decodeJsonPart(part) {
  const bytes = base64UrlToBytes(part);
  return JSON.parse(new TextDecoder().decode(bytes));
}

async function importRsaKey(jwk) {
  return crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"],
  );
}

/**
 * Verifies a Google Identity Services ID token (JWT) against Google's JWKS,
 * checking signature, issuer, audience, and expiration.
 * @param {string} idToken
 * @param {string} clientId
 * @returns {Promise<{ok: true, sub: string, email: string, emailVerified: boolean, name?: string, picture?: string} | {ok: false, error: string, message: string}>}
 */
async function verifyWithSource(idToken, clientId, fetchKeys, now, importCachedKey) {
  if (typeof idToken !== "string" || !idToken.trim()) {
    return { ok: false, error: "invalid_google_token", message: "Missing Google credential." };
  }
  if (!clientId) {
    return { ok: false, error: "google_auth_disabled", message: "Google sign-in is not configured." };
  }

  const parts = idToken.split(".");
  if (parts.length !== 3) {
    return { ok: false, error: "invalid_google_token", message: "Malformed Google credential." };
  }

  let header, payload;
  try {
    header = decodeJsonPart(parts[0]);
    payload = decodeJsonPart(parts[1]);
  } catch {
    return { ok: false, error: "invalid_google_token", message: "Unreadable Google credential." };
  }

  if (header?.alg !== "RS256" || typeof header.kid !== "string" || !header.kid) {
    return { ok: false, error: "invalid_google_token", message: "Unsupported Google token algorithm." };
  }

  const nowSec = Math.floor(now() / 1000);
  if (!GOOGLE_ISSUERS.has(payload?.iss)) {
    return { ok: false, error: "invalid_google_token", message: "Invalid Google token issuer." };
  }
  if (payload.aud !== clientId) {
    return { ok: false, error: "invalid_google_token", message: "Google token audience mismatch." };
  }
  if (!Number.isFinite(payload.exp) || payload.exp + CLOCK_SKEW_SEC < nowSec) {
    return { ok: false, error: "invalid_google_token", message: "Google credential has expired." };
  }
  if (typeof payload.sub !== "string" || !payload.sub || typeof payload.email !== "string" || !payload.email) {
    return { ok: false, error: "invalid_google_token", message: "Google credential missing subject or email." };
  }

  try {
    let keys = await fetchKeys(false);
    let jwk = keys.find((k) => k.kid === header.kid && k.kty === "RSA");
    if (!jwk) {
      keys = await fetchKeys(true);
      jwk = keys.find((k) => k.kid === header.kid && k.kty === "RSA");
    }
    if (!jwk) {
      return { ok: false, error: "invalid_google_token", message: "Unknown Google signing key." };
    }

    const cryptoKey = await importCachedKey(jwk);
    const signingInput = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
    const signature = base64UrlToBytes(parts[2]);
    const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", cryptoKey, signature, signingInput);
    if (!valid) {
      return { ok: false, error: "invalid_google_token", message: "Invalid Google token signature." };
    }
  } catch {
    return { ok: false, error: "google_verify_failed", message: "Could not verify Google credential." };
  }

  return {
    ok: true,
    sub: payload.sub,
    email: payload.email,
    emailVerified: payload.email_verified === true,
    nonce: typeof payload.nonce === "string" ? payload.nonce : undefined,
    hostedDomain: typeof payload.hd === "string" ? payload.hd : undefined,
    name: typeof payload.name === "string" ? payload.name : undefined,
    picture: typeof payload.picture === "string" ? payload.picture : undefined,
  };
}


// Test callers can inject a local signing-key fixture; production uses the
// fixed Google HTTPS origin and one shared, expiring cache.
export function createGoogleTokenVerifier({fetchImpl,now=Date.now}={}) {
  const keys=createGoogleJwksSource({fetchImpl,now}), imported=new WeakMap();
  function keyFor(jwk) {
    let key=imported.get(jwk);
    if(!key){
      key=importRsaKey(jwk);
      imported.set(jwk,key);
      void key.catch(()=>{if(imported.get(jwk)===key)imported.delete(jwk);});
    }
    return key;
  }
  return (idToken,clientId)=>verifyWithSource(idToken,clientId,keys,now,keyFor);
}
export const verifyGoogleIdToken=createGoogleTokenVerifier();
