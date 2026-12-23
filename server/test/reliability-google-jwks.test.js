import {test,expect} from "bun:test";
import {createGoogleTokenVerifier} from "../auth/providers/google-oidc.js";

async function signingKey(kid) {
  const pair=await crypto.subtle.generateKey({name:"RSASSA-PKCS1-v1_5",modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:"SHA-256"},true,["sign","verify"]);
  return {jwk:{...await crypto.subtle.exportKey("jwk",pair.publicKey),kid},privateKey:pair.privateKey};
}
async function jwt(key,payload,kid=key.jwk.kid) {
  const part=value=>Buffer.from(JSON.stringify(value)).toString("base64url");
  const input=part({alg:"RS256",kid})+"."+part(payload);
  const signature=await crypto.subtle.sign("RSASSA-PKCS1-v1_5",key.privateKey,new TextEncoder().encode(input));
  return input+"."+Buffer.from(signature).toString("base64url");
}

test("Google signing-key reads coalesce, unknown kids do not stampede, rotation recovers and expired keys fail closed",async()=>{
  const [a,b]=await Promise.all([signingKey("old-fixture"),signingKey("rotated-fixture")]);
  let now=Date.parse("2026-12-23T00:00:00Z"),calls=0,keys=[a.jwk],ttl=60,fail=false;
  const claims={iss:"https://accounts.google.com",aud:"fixture-client",exp:Math.floor(now/1000)+3600,sub:"fixture-sub",email:"fixture@example.test",email_verified:true};
  const first=await jwt(a,claims),rotated=await jwt(b,claims),forged=await jwt(b,claims,a.jwk.kid);
  const verify=createGoogleTokenVerifier({now:()=>now,fetchImpl:async(url,options)=>{
    expect(url).toBe("https://www.googleapis.com/oauth2/v3/certs");
    expect(options.signal).toBeInstanceOf(AbortSignal);
    calls++;await new Promise(r=>setTimeout(r,15));
    if(fail)throw Error("fixture outage");
    return new Response(JSON.stringify({keys}),{headers:{"cache-control":"public,max-age="+ttl}});
  }});
  const cold=await Promise.all(Array.from({length:24},()=>verify(first,"fixture-client")));
  expect(cold.every(r=>r.ok&&r.sub==="fixture-sub")).toBe(true);expect(calls).toBe(1);
  expect((await verify(forged,"fixture-client")).error).toBe("invalid_google_token");
  expect((await verify(first,"wrong-audience")).error).toBe("invalid_google_token");
  expect(calls).toBe(1);
  const immediate=await Promise.all(Array.from({length:12},()=>verify(rotated,"fixture-client")));
  expect(immediate.every(r=>r.error==="invalid_google_token")).toBe(true);expect(calls).toBe(1);
  now+=6000;
  const unknown=await Promise.all(Array.from({length:24},()=>verify(rotated,"fixture-client")));
  expect(unknown.every(r=>r.error==="invalid_google_token")).toBe(true);expect(calls).toBe(2);
  now+=6000;keys=[b.jwk];ttl=1;
  const rotation=await Promise.all(Array.from({length:12},()=>verify(rotated,"fixture-client")));
  expect(rotation.every(r=>r.ok)).toBe(true);expect(calls).toBe(3);
  expect((await verify(first,"fixture-client")).error).toBe("invalid_google_token");
  now+=2000;fail=true;
  const unavailable=await Promise.all(Array.from({length:12},()=>verify(rotated,"fixture-client")));
  expect(unavailable.every(r=>r.error==="google_verify_failed")).toBe(true);
  expect(calls).toBe(4);
  expect((await verify(rotated,"fixture-client")).error).toBe("google_verify_failed");
  expect(calls).toBe(4);
  now+=1001;fail=false;
  expect((await verify(rotated,"fixture-client")).ok).toBe(true);expect(calls).toBe(5);
  // Signature, issuer and expiry checks remain authoritative.
  const expired=await jwt(b,{...claims,exp:Math.floor(now/1000)-120});
  const issuer=await jwt(b,{...claims,iss:"https://untrusted.example"});
  expect((await verify(expired,"fixture-client")).error).toBe("invalid_google_token");
  expect((await verify(issuer,"fixture-client")).error).toBe("invalid_google_token");
  expect(calls).toBe(5);
},12000);
