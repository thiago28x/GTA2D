import { expect, test } from "bun:test";
import { createStore } from "../db/store.js";
import { createFeatureRequestRoutes } from "../http/feature-request-routes.js";
import { startDisposablePostgres } from "./helpers/disposable-postgres.js";

const idFor = n => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const userId = "feature-fixture";
const base = Date.UTC(2026,0,1);
const rowFor = n => ({
  id:idFor(n),category:["bug","feature","QoL"][n%3],status:n%2?"Request":"Finished",
  title:"Fixture "+n,textContent:"Details "+n,createdBy:userId,
  upvotedBy:new Set(n%7===0?[userId]:[]),comments:[],
  createdDate:new Date(base+Math.floor(n/5)*1000).toISOString(),
  modifiedDate:new Date(base+Math.floor(n/5)*1000).toISOString(),
});
const auth={authenticate:async token=>({
  member:{id:userId,role:"player"},
  moderator:{id:userId,role:"admin"},
  banned:{id:userId,role:"admin",banned:true},
  impersonator:{id:userId,role:"admin",isImpersonation:true},
})[token]??null};
const request = async (route,path,token=null,context={},method="GET",body=null) => {
  const url=new URL("http://localhost"+path);
  const req=new Request(url,{method,headers:{
    ...(token?{Authorization:"Bearer "+token}:{}),
    ...(body?{"Content-Type":"application/json"}:{}),
  },...(body?{body:JSON.stringify(body)}:{})});
  return route(req,url,{Vary:"Origin"},context);
};

for (const postgres of [false,true]) test(
  `feature paging exposes records beyond legacy cap with stable filters, vote state and verified moderation (${postgres?"PG":"Memory"})`,
  async () => {
    const pg=postgres?await startDisposablePostgres():null;
    const store=createStore({databaseUrl:pg?.databaseUrl??""});
    try{
      await store.init();
      expect((await store.createAccount({
        id:userId,username:"FeatureFixture",email:"featurefixture@test.dev",emailNorm:"featurefixture@test.dev",
        passwordHash:"dummy",playerMesh:"beach_surfer"
      })).ok).toBe(true);
      const rows=Array.from({length:215},(_,i)=>rowFor(i+1));
      if(postgres) {
        for (const f of rows) {
          await store.sql`INSERT INTO feature_requests(id,category,status,title,text_content,created_by,created_at,updated_at)
            VALUES (${f.id}::uuid,${f.category},${f.status},${f.title},${f.textContent},${userId},${f.createdDate},${f.modifiedDate})`;
          if(f.upvotedBy.size)await store.sql`INSERT INTO feature_request_upvotes(feature_id,player_id)
            VALUES (${f.id}::uuid,${userId})`;
        }
      }else{
        for(const f of rows.slice().reverse())store.featureRequests.set(f.id,f);
      }
      const comment=await store.addFeatureComment(idFor(215),{text:"Fixture comment",createdBy:userId});
      const commentId=comment.comments[0].id;
      await store.toggleFeatureCommentUpvote(idFor(215),commentId,userId);
      const route=createFeatureRequestRoutes({
        auth,store,verifyModerator:async(_req,user,context)=>!user.isImpersonation&&Boolean(context.verified)
      });
      const legacy=await (await request(route,"/features")).json();
      expect(Array.isArray(legacy)).toBe(true);
      expect(legacy.length).toBe(200);
      // Entire board, stable tied dates/id order, no duplicate or omitted row.
      const expected=rows.slice().sort((a,b)=>b.createdDate.localeCompare(a.createdDate)||b.id.localeCompare(a.id)).map(f=>f.id);
      const got=[];
      for(let offset=0;offset<expected.length;offset+=60){
        const response=await request(route,`/features?limit=60&offset=${offset}`,"member");
        expect(response.status).toBe(200);
        expect(response.headers.get("cache-control")).toBe("private, no-store");
        expect(response.headers.get("vary")).toBe("Origin, Authorization");
        const page=await response.json();
        expect(page.canModerate).toBe(false);
        expect(page.hasMore).toBe(offset+60<expected.length);
        got.push(...page.items.map(f=>f.id));
        for(const f of page.items)expect(f.upvotedByMe).toBe(Number(f.id.slice(-12))%7===0);
        if(offset===0) expect(page.items.find(f=>f.id===idFor(215)).comments).toMatchObject([{id:commentId,upvotes:1,upvotedByMe:true}]);
      }
      expect(got).toEqual(expected);
      const filtered=rows.filter(f=>f.category==="bug"&&f.status==="Finished")
        .sort((a,b)=>b.upvotedBy.size-a.upvotedBy.size||b.createdDate.localeCompare(a.createdDate)||b.id.localeCompare(a.id));
      const page=await (await request(route,"/features?limit=8&offset=8&category=bug&status=Finished&sort=popular")).json();
      expect(page.items.map(f=>f.id)).toEqual(filtered.slice(8,16).map(f=>f.id));
      expect(page.items.every(f=>!f.upvotedByMe)).toBe(true);
      expect(page.hasMore).toBe(filtered.length>16);
      for(const path of ["/features?limit=0","/features?limit=61","/features?limit=2.5","/features?limit=x","/features?offset=-1","/features?offset=10001","/features?offset=1e2"]){
        expect((await request(route,path)).status).toBe(400);
      }
      expect(await (await request(route,"/features?limit=60&offset=10000")).json()).toEqual({items:[],hasMore:false,canModerate:false});
      expect((await (await request(route,"/features?offset=0")).json()).items.length).toBe(30);
      for (const [token,context,allowed] of [
        [null,{verified:true},false],["member",{verified:true},false],["moderator",{},false],
        ["moderator",{verified:true},true],["banned",{verified:true},false],["impersonator",{verified:true},false],
      ]){
        const p=await (await request(route,"/features?limit=1",token,context)).json();
        expect(p.canModerate).toBe(allowed);
        const patched=await request(route,`/features/${idFor(1)}/status`,token,context,"PATCH",{status:"Finished"});
        expect(patched.status===200).toBe(allowed);
      }
    }finally{await store.close();await pg?.stop();}
  },30000
);
