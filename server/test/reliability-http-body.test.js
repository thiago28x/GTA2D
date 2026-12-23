import { expect,test } from "bun:test";
import { readJson,readTextBounded } from "../http/util.js";

test("JSON reader cancels oversized chunked request before full retention and limits actual bytes",async()=>{
  const chunks=Array.from({length:100},()=>new Uint8Array(1024).fill(32));
  let pulled=0,canceled=false;
  const stream=new ReadableStream({
    pull(controller){if(pulled===chunks.length){controller.close();return;}controller.enqueue(chunks[pulled++]);},
    cancel(){canceled=true;},
  });
  const req=new Request("http://fixture.test/json",{method:"POST",body:stream,duplex:"half"});
  expect(await readJson(req)).toEqual({bad:true});
  expect(canceled).toBe(true);
  expect(pulled).toBeLessThan(25);
  const many=JSON.stringify({text:"é".repeat(9000)});
  expect(many.length).toBeLessThan(16*1024);
  expect(await readJson(new Request("http://fixture.test/json",{method:"POST",body:many}))).toEqual({bad:true});
});
test("bounded raw-body parser retains exact valid UTF-8 and JSON object shape",async()=>{
  const body='{"msg":"Olá! ☀️"}\n';
  expect(await readTextBounded(new Request("http://fixture.test/raw",{method:"POST",body}),100)).toEqual({text:body});
  expect(await readJson(new Request("http://fixture.test/json",{method:"POST",body}))).toEqual({value:{msg:"Olá! ☀️"}});
  expect(await readJson(new Request("http://fixture.test/json",{method:"POST",body:"null"}))).toEqual({bad:true});
  expect(await readJson(new Request("http://fixture.test/json",{method:"POST",body:"[]"}))).toEqual({bad:true});
});
