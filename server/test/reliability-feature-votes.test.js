import { expect, test } from "bun:test";
import { createStore } from "../db/store.js";
import { startDisposablePostgres } from "./helpers/disposable-postgres.js";

async function user(store,id) {
  expect((await store.createAccount({
    id,username:id,email:id+"@fixture.test",emailNorm:id+"@fixture.test",passwordHash:"dummy",playerMesh:"beach_surfer"
  })).ok).toBe(true);
}
const fixture = (store,createdBy,title) => store.createFeatureRequest({title,textContent:"Fixture",category:"QoL",createdBy});

for(const postgres of [false,true])test(
 `same and mixed-user concurrent feature/comment votes preserve toggles and parent scope (${postgres?"PG":"Memory"})`,
 async()=>{
  const pg=postgres?await startDisposablePostgres():null,first=createStore({databaseUrl:pg?.databaseUrl??""});
  let second;
  try{
    await first.init();
    second=postgres?createStore({databaseUrl:pg.databaseUrl}):first;
    if(second!==first)await second.init();
    await user(first,"fixtureAlpha");await user(first,"fixtureBravo");
    const a="fixtureAlpha",b="fixtureBravo";
    const f=await fixture(first,a,"Feature A"),g=await fixture(first,b,"Feature B");
    const c=(await first.addFeatureComment(f.id,{text:"A comment",createdBy:a})).comments[0];
    const d=(await first.addFeatureComment(g.id,{text:"B comment",createdBy:b})).comments[0];
    // Repeated concurrent pairs with both initial states and separate
    // connection pools, not a process-local mutex.
    for(let i=0;i<12;i++){
      const featureVotes=await Promise.all([first.toggleFeatureUpvote(f.id,a),second.toggleFeatureUpvote(f.id,a)]);
      expect(featureVotes.map(r=>r.amountOfUpvotes).sort()).toEqual([0,1]);
      const commentVotes=await Promise.all([
        first.toggleFeatureCommentUpvote(f.id,c.id,a),second.toggleFeatureCommentUpvote(f.id,c.id,a)
      ]);
      expect(commentVotes.map(r=>r.comments[0].upvotes).sort()).toEqual([0,1]);
    }
    // Starting with a prior vote must also preserve two toggles.
    expect((await first.toggleFeatureUpvote(f.id,a)).amountOfUpvotes).toBe(1);
    expect((await Promise.all([first.toggleFeatureUpvote(f.id,a),second.toggleFeatureUpvote(f.id,a)]))
      .map(r=>r.amountOfUpvotes).sort()).toEqual([0,1]);
    expect((await first.toggleFeatureUpvote(f.id,a)).amountOfUpvotes).toBe(0);
    expect((await first.toggleFeatureCommentUpvote(f.id,c.id,a)).comments[0].upvotes).toBe(1);
    expect((await Promise.all([first.toggleFeatureCommentUpvote(f.id,c.id,a),second.toggleFeatureCommentUpvote(f.id,c.id,a)]))
      .map(r=>r.comments[0].upvotes).sort()).toEqual([0,1]);
    expect((await first.toggleFeatureCommentUpvote(f.id,c.id,a)).comments[0].upvotes).toBe(0);
    // Wrong parent ID must never remove a prior legitimate vote.
    expect((await first.toggleFeatureCommentUpvote(f.id,c.id,a)).comments[0].upvotes).toBe(1);
    expect(await second.toggleFeatureCommentUpvote(g.id,c.id,a)).toBeNull();
    expect((await first.listFeatureRequests({viewerId:a})).find(r=>r.id===f.id).comments[0]).toMatchObject({upvotes:1,upvotedByMe:true});
    expect((await first.toggleFeatureCommentUpvote(f.id,c.id,a)).comments[0].upvotes).toBe(0);

    // Different users on one feature and different features do not share
    // a global lock or lose votes. Comment and feature transactions coexist.
    await Promise.all([
      first.toggleFeatureUpvote(f.id,a),second.toggleFeatureUpvote(f.id,b),
      second.toggleFeatureUpvote(g.id,a),first.toggleFeatureCommentUpvote(f.id,c.id,b),
      second.toggleFeatureCommentUpvote(g.id,d.id,b),
    ]);
    const final=await first.listFeatureRequests({viewerId:a});
    expect(final.find(r=>r.id===f.id)).toMatchObject({amountOfUpvotes:2,upvotedByMe:true,comments:[{upvotes:1,upvotedByMe:false}]});
    expect(final.find(r=>r.id===g.id)).toMatchObject({amountOfUpvotes:1,upvotedByMe:true,comments:[{upvotes:1,upvotedByMe:false}]});
    await Promise.all([
      first.addFeatureComment(f.id,{text:"Concurrent comment",createdBy:a}),
      second.setFeatureStatus(f.id,"Finished",b),
      second.toggleFeatureUpvote(g.id,b),
    ]);
    const updated=(await first.listFeatureRequests()).find(r=>r.id===f.id);
    expect(updated.status).toBe("Finished");
    expect(updated.comments.length).toBe(2);
    // Deletion concurrent with vote must serialize and not leave FKs/orphans
    // or throw. Both outcomes (vote before delete, or not found) are valid.
    const doomed=await fixture(first,a,"Delete race");
    await Promise.all([first.deleteFeatureRequest(doomed.id),second.toggleFeatureUpvote(doomed.id,a)]);
    expect((await first.listFeatureRequests()).some(r=>r.id===doomed.id)).toBe(false);
  }finally{if(second&&second!==first)await second.close();await first.close();await pg?.stop();}
 },30000);
