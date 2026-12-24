// Durable escrow applies only to matches created through this module.
// Each process holds a unique PostgreSQL *session* advisory lock, not a
// heartbeat-time lease. A paused live process retains the lock; a process
// that lost its DB session cannot acquire the old authority again. Recovery
// takes the same lock nonblocking before refunding unresolved stakes.
const LOCK_SEED = 741329014;
const SESSION_MARKER = "turbovice.challenge_lease";
const failure = error => ({ok:false,error});

async function ownedTransaction(store,serverId,operation) {
  const lease=store.challengeLease;
  if(!lease || lease.serverId!==serverId || lease.closing || lease.fenced)return failure("SESSION_CLOSED");
  // One reserved SQL connection cannot run overlapping transactions.
  // Queue only the rare paid-match operations, not ordinary room traffic.
  const work=lease.tail.then(()=>lease.conn.begin(async tx=>{
    const [owner]=await tx`WITH key AS (SELECT hashtextextended(${serverId}::text,${LOCK_SEED}::bigint) AS k)
      SELECT pg_backend_pid() AS pid,current_setting(${SESSION_MARKER},true) AS marker,EXISTS(
        SELECT 1 FROM pg_locks l,key WHERE l.pid=pg_backend_pid() AND l.locktype='advisory'
          AND l.granted AND l.mode='ExclusiveLock' AND l.objsubid=1
          AND l.classid::bigint=((key.k>>32)&4294967295) AND l.objid::bigint=(key.k&4294967295)
      ) AS locked`;
    if(owner.pid!==lease.pid || owner.marker!==lease.marker || !owner.locked){
      lease.fenced=true;
      return failure("SESSION_CLOSED");
    }
    return operation(tx,lease.marker);
  }));
  lease.tail=work.then(()=>{},()=>{});
  return work;
}

async function recoverOne(sql,challengeId,serverId) {
  return sql.begin(async tx=>{
    const [lock]=await tx`SELECT pg_try_advisory_xact_lock(hashtextextended(${serverId}::text,${LOCK_SEED}::bigint)) AS acquired`;
    if(!lock.acquired)return {ok:false,skipped:true};
    return settleTxn(tx,{challengeId,serverId,interrupted:true,reason:"interrupted"});
  });
}

function fenceIfRecovered(store,serverId,result) {
  // A non-skipped recovery held the ownership lock on another connection.
  // The old reserved session must never serve another paid match.
  if(result&&!result.skipped&&store.challengeLease?.serverId===serverId)store.challengeLease.fenced=true;
}

async function mutateWallet(tx,player,delta,reason,key,challengeId) {
  const money=Number(player.money)+delta;
  await tx`UPDATE players SET money=${money},updated_at=NOW(),
    stats=CASE WHEN ${delta}>0 THEN stats
      || jsonb_build_object('cashEarned', COALESCE((stats->>'cashEarned')::bigint,0)+${delta})
      || jsonb_build_object('biggestPayout', GREATEST(COALESCE((stats->>'biggestPayout')::bigint,0),${delta}))
      WHEN ${delta}<0 THEN stats
      || jsonb_build_object('cashSpent', COALESCE((stats->>'cashSpent')::bigint,0)-${delta})
      ELSE stats END WHERE id=${player.id}`;
  await tx`INSERT INTO economy_ledger (player_id,idempotency_key,delta_money,reason,meta)
    VALUES(${player.id},${key},${delta},${reason},${JSON.stringify({challengeId})}::text::jsonb)`;
  return money;
}

async function readSettlement(tx,row) {
  const wallets=await tx`SELECT id,money FROM players WHERE id IN (${row.from_id},${row.to_id})`;
  return {
    ok:true,winnerId:row.winner_id??null,reason:row.outcome,
    payouts:[[row.from_id,row.from_payout],[row.to_id,row.to_payout]].map(([playerId,payout])=>{
      const player=wallets.find(p=>p.id===playerId);
      return {playerId,payout:Number(payout),money:player?Number(player.money):undefined};
    }),
  };
}

async function settleTxn(tx,{challengeId,serverId,ownerToken,winnerId=null,reason="cancelled",interrupted=false}) {
  const [row]=await tx`SELECT * FROM challenge_escrows WHERE id=${challengeId} FOR UPDATE`;
  if(!row || row.server_id!==serverId)return failure("CHALLENGE_NOT_FOUND");
  if(row.settled_at)return {...await readSettlement(tx,row),replay:true};
  if(!interrupted&&row.owner_token!==ownerToken)return failure("SESSION_CLOSED");
  // The advisory ownership guard is already held by this transaction.
  // Stable player lock order avoids conflicting with other wallet writes.
  const players=await tx`SELECT id,money FROM players WHERE id IN (${row.from_id},${row.to_id}) ORDER BY id FOR UPDATE`;
  const eligibleWinner=!interrupted&&row.from_funded&&row.to_funded&&
    (winnerId===row.from_id||winnerId===row.to_id)&&players.some(p=>p.id===winnerId)?winnerId:null;
  const outcome=interrupted?"interrupted":reason;
  const stake=Number(row.stake);
  let fromPayout=0,toPayout=0;
  const payouts=[];
  for(const [id,funded] of [[row.from_id,row.from_funded],[row.to_id,row.to_funded]]){
    const player=players.find(p=>p.id===id);
    if(!player){payouts.push({playerId:id,payout:0});continue;}
    const payout=eligibleWinner?(eligibleWinner===id?2*stake:0):funded?stake:0;
    const beforeMoney=Number(player.money);
    const money=payout?await mutateWallet(tx,player,payout,eligibleWinner===id?"challenge_win":"challenge_refund",
      `interact:${row.id}:pay:${id}`,row.id):beforeMoney;
    if(id===row.from_id)fromPayout=payout;else toPayout=payout;
    payouts.push({playerId:id,payout,beforeMoney,money});
  }
  await tx`UPDATE challenge_escrows SET settled_at=NOW(),winner_id=${eligibleWinner},outcome=${outcome},
    from_payout=${fromPayout},to_payout=${toPayout} WHERE id=${row.id}`;
  return {ok:true,winnerId:eligibleWinner,reason:outcome,payouts,replay:false};
}

export const pgChallengeEscrowMethods = {
  canFundChallengeEscrow(serverId) {
    const lease=this.challengeLease;
    return Boolean(lease && lease.serverId===serverId && !lease.closing && !lease.fenced);
  },

  async openChallengeLease(serverId) {
    if(this.challengeLease)throw Error("Challenge lease already opened");
    const conn=await this.sql.reserve();
    const marker=crypto.randomUUID();
    let acquired=false;
    try{
      const [lock]=await conn`SELECT pg_try_advisory_lock(hashtextextended(${serverId}::text,${LOCK_SEED}::bigint)) AS acquired,
        pg_backend_pid() AS pid`;
      acquired=lock.acquired;
      if(!acquired)throw Error("Challenge lease unavailable");
      await conn`SELECT set_config(${SESSION_MARKER},${marker},false)`;
      this.challengeLease={serverId,conn,marker,pid:lock.pid,tail:Promise.resolve(),closing:false};
    }catch(error){
      try{if(acquired)await conn`SELECT pg_advisory_unlock(hashtextextended(${serverId}::text,${LOCK_SEED}::bigint))`;}
      finally{conn.release();}
      throw error;
    }
  },

  async closeChallengeLease() {
    const lease=this.challengeLease;
    if(!lease)return;
    lease.closing=true;
    await lease.tail;
    try{
      const [owner]=await lease.conn`SELECT pg_backend_pid() AS pid,current_setting(${SESSION_MARKER},true) AS marker`;
      if(owner.pid===lease.pid&&owner.marker===lease.marker)
        await lease.conn`SELECT pg_advisory_unlock(hashtextextended(${lease.serverId}::text,${LOCK_SEED}::bigint))`;
    }catch{/* If this session died, PostgreSQL already released its lock. */}
    finally{
      try{lease.conn.release();}catch{}
      this.challengeLease=null;
    }
  },

  async fundChallengeEscrow({challengeId,serverId,fromId,toId,playerId,stake}) {
    if(typeof challengeId!=="string" || !challengeId || !serverId || fromId===toId ||
        ![fromId,toId].includes(playerId) || !Number.isSafeInteger(stake) || stake<1 || stake>5000)
      return failure("INVALID_STAKE");
    let result;
    try{
      result=await ownedTransaction(this,serverId,async (tx,ownerToken)=>{
        // Only the inviter creates a new escrow; accepting cannot pay into a
        // missing invitation. The row lock serializes retries and recovery.
        if(playerId===fromId)await tx`INSERT INTO challenge_escrows(id,server_id,owner_token,from_id,to_id,stake)
          VALUES(${challengeId},${serverId},${ownerToken},${fromId},${toId},${stake}) ON CONFLICT DO NOTHING`;
        const [row]=await tx`SELECT * FROM challenge_escrows WHERE id=${challengeId} FOR UPDATE`;
        if(!row || row.server_id!==serverId || row.from_id!==fromId || row.to_id!==toId || Number(row.stake)!==stake)
          return failure("CHALLENGE_NOT_FOUND");
        const [player]=await tx`SELECT id,money FROM players WHERE id=${playerId} FOR UPDATE`;
        if(!player)return failure("PLAYER_NOT_FOUND");
        if(row.settled_at)return {ok:false,error:"CHALLENGE_CLOSED",money:Number(player.money)};
        if(row.owner_token!==ownerToken)return failure("SESSION_CLOSED");
        if(playerId===toId && !row.from_funded)return failure("CHALLENGE_NOT_FOUND");
        const already=playerId===fromId?row.from_funded:row.to_funded;
        if(already)return {ok:true,idempotentReplay:true,money:Number(player.money)};
        if(Number(player.money)<stake){
          // A declined first deposit cannot leave an empty orphan escrow.
          if(!row.from_funded&&!row.to_funded)await tx`DELETE FROM challenge_escrows WHERE id=${challengeId}`;
          return failure("INSUFFICIENT_FUNDS");
        }
        const money=await mutateWallet(tx,player,-stake,"challenge_stake",`interact:${challengeId}:stake:${playerId}`,challengeId);
        await tx`UPDATE challenge_escrows SET
          from_funded=from_funded OR from_id=${playerId},to_funded=to_funded OR to_id=${playerId}
          WHERE id=${challengeId}`;
        return {ok:true,money,idempotentReplay:false};
      });
    }catch(error){
      const recovered=await recoverOne(this.sql,challengeId,serverId).catch(()=>null);
      fenceIfRecovered(this,serverId,recovered);
      if(recovered?.ok)return {ok:false,error:"CHALLENGE_CLOSED",money:recovered.payouts.find(p=>p.playerId===playerId)?.money};
      if(recovered&&!recovered.skipped)return failure("SESSION_CLOSED");
      throw error;
    }
    if(result.error==="SESSION_CLOSED"){
      // A prior ambiguous deposit may exist. Recover only if the actual
      // ownership lock has been released; otherwise deny, never re-fund.
      const recovered=await recoverOne(this.sql,challengeId,serverId);
      fenceIfRecovered(this,serverId,recovered);
      if(recovered.ok)return {ok:false,error:"CHALLENGE_CLOSED",money:recovered.payouts.find(p=>p.playerId===playerId)?.money};
    }
    return result;
  },

  async settleChallengeEscrow({challengeId,serverId,winnerId,reason}) {
    let result;
    try{
      result=await ownedTransaction(this,serverId,(tx,ownerToken)=>settleTxn(tx,{challengeId,serverId,ownerToken,winnerId,reason}));
    }catch(error){
      const recovered=await recoverOne(this.sql,challengeId,serverId).catch(()=>null);
      fenceIfRecovered(this,serverId,recovered);
      if(recovered?.ok)return recovered;
      throw error;
    }
    if(result.error==="SESSION_CLOSED"){
      // Lost session cannot award a winner. If its lock is truly gone the
      // same transaction-scoped recovery path refunds actual deposits.
      const recovered=await recoverOne(this.sql,challengeId,serverId);
      fenceIfRecovered(this,serverId,recovered);
      return recovered.skipped?result:recovered;
    }
    return result;
  },

  async recoverInterruptedChallenges(limit=50) {
    const cap=Math.min(200,Math.max(1,Math.floor(Number(limit)||50)));
    const cursor=this.challengeRecoveryCursor??"";
    const rows=await this.sql`SELECT id,server_id FROM challenge_escrows
      WHERE settled_at IS NULL AND id>${cursor} ORDER BY id LIMIT ${cap}`;
    // Bounded keyset sweep prevents a long-lived active peer at the front
    // of the list from starving interrupted matches further down.
    this.challengeRecoveryCursor=rows.length===cap?rows.at(-1).id:"";
    const results=[];
    for(const row of rows){
      try{
        const result=await recoverOne(this.sql,row.id,row.server_id);
        if(result.ok&&!result.replay)results.push(result);
      }catch(error){console.warn("[challenge escrow] recovery deferred:",error.code??"database error");}
    }
    return results;
  },

  async refreshRecoveredChallengeWallets(playerIds,publish) {
    const ids=[...new Set(playerIds)].filter(id=>typeof id==="string").sort();
    for(let i=0;i<ids.length;i+=100){
      const batch=ids.slice(i,i+100);
      const slots=batch.map((_,index)=>"$"+(index+1)).join(",");
      await this.sql.begin(async tx=>{
        const rows=await tx.unsafe(`SELECT p.id,p.money FROM players p
          WHERE p.id IN (${slots}) AND EXISTS (
            SELECT 1 FROM challenge_escrows c WHERE c.outcome='interrupted'
              AND c.settled_at >= now()-INTERVAL '2 minutes'
              AND ((c.from_id=p.id AND c.from_payout>0) OR (c.to_id=p.id AND c.to_payout>0))
          ) ORDER BY p.id FOR SHARE OF p`,batch);
        // Publish with the wallet rows locked; another process cannot
        // commit a new debit between this read and the local update.
        for(const row of rows)publish(row.id,Number(row.money));
      });
    }
  },

  async refundOwnedChallengeEscrows(serverId) {
    const rows=await this.sql`SELECT id FROM challenge_escrows WHERE server_id=${serverId} AND settled_at IS NULL ORDER BY id`;
    const results=[];
    for(const row of rows){
      try{
        let result=await ownedTransaction(this,serverId,tx=>settleTxn(tx,{
          challengeId:row.id,serverId,interrupted:true,reason:"interrupted",
        }));
        if(result.error==="SESSION_CLOSED")result=await recoverOne(this.sql,row.id,serverId);
        if(result.ok&&!result.replay)results.push(result);
      }catch(error){console.warn("[challenge escrow] shutdown refund deferred:",error.code??"database error");}
    }
    return results;
  },
};
