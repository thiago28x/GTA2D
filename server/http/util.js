const MAX_BODY = 16 * 1024;

export function corsHeaders(req, config) {
  const origin = req.headers.get("origin");
  const h = { Vary: "Origin" };
  if (origin && config.corsOrigins.includes(origin)) {
    h["Access-Control-Allow-Origin"] = origin;
    h["Access-Control-Allow-Headers"] = "Authorization, Content-Type";
    h["Access-Control-Allow-Methods"] = "GET, POST, PATCH, DELETE, OPTIONS";
    h["Access-Control-Max-Age"] = "600";
  }
  return h;
}

export function authorizationVary(headers={}) {
  const result={...headers};
  const parts=String(result.Vary??result.vary??"").split(",").map(x=>x.trim()).filter(Boolean);
  delete result.vary;
  if (!parts.includes("*") && !parts.some(x=>x.toLowerCase()==="authorization")) parts.push("Authorization");
  result.Vary=parts.join(", ");
  return result;
}

export function privateHeaders(headers={}) {
  const result=authorizationVary(headers);
  delete result["cache-control"];
  result["Cache-Control"]="private, no-store";
  return result;
}

export function json(data, status, cors) {
  return Response.json(data, { status, headers: cors });
}

export const err = (status, error, message, cors) => json({ error, message }, status, cors);

// Read only bounded bytes, including chunked requests without a declared
// Content-Length. Cancel early on overflow instead of retaining an arbitrary
// request body before applying the limit.
export async function readTextBounded(req, maxBytes=MAX_BODY) {
  const declared=Number(req.headers.get("content-length")||0);
  if(declared>maxBytes)return{bad:true};
  if(!req.body)return{text:""};
  const reader=req.body.getReader();
  const chunks=[];
  let size=0;
  try{
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      if(!(value instanceof Uint8Array)){await reader.cancel();return{bad:true};}
      size+=value.byteLength;
      if(size>maxBytes){await reader.cancel();return{bad:true};}
      chunks.push(value);
    }
    const bytes=new Uint8Array(size);
    let offset=0;
    for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
    return{text:new TextDecoder().decode(bytes)};
  }catch{return{bad:true};}
  finally{reader.releaseLock();}
}

export async function readJson(req) {
  const {text,bad}=await readTextBounded(req);
  if(bad)return{bad:true};
  if (!text) return { value: {} };
  try {
    const value = JSON.parse(text);
    return value && typeof value === "object" && !Array.isArray(value) ? { value } : { bad: true };
  } catch {
    return { bad: true };
  }
}

export function bearer(req) {
  const m = /^Bearer\s+(\S+)$/i.exec(req.headers.get("authorization") || "");
  return m ? m[1] : null;
}
