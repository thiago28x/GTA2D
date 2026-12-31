import { COMPANIONS, companionProfile } from "../../shared/companions.js";
import { WAIFU_RESERVE_MICROS, waifuReply } from "./waifu-ai.js";

const TRIAL = 10;
const HISTORY = 30;
const RESET_CHECKIN_HOURS = 18;
export const WAIFU_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const locales = new Set(["en","pt-BR","es","it"]);
export const waifuLocale = value => locales.has(value) ? value : "en";
export const waifuPaid = (row, now = Date.now()) =>
  row?.billing_status === "active" && new Date(row.paid_until).getTime() > now;
const failure = error => ({error});
const messageView = row => ({
  id:String(row.id), kind:row.kind, text:row.body, at:row.created_at,
});

export const validNpc = id => typeof id==="string" && id.length<=240 ? companionProfile(id) : null;
export async function earnedWaifu(db, player, npc) {
  const profile = validNpc(npc);
  if (!profile) return null;
  const [row] = await db`SELECT 1 FROM npc_relationships WHERE player_id=${player} AND npc_id=${npc}
    AND npc_relationship_state_object(state)->'flags'->'companionRide' = 'true'::jsonb`;
  return row ? profile : null;
}

async function account(db, player, lock = false) {
  if (lock) {
    await db`INSERT INTO waifu_accounts(player_id) VALUES(${player}) ON CONFLICT DO NOTHING`;
    const [row] = await db`SELECT * FROM waifu_accounts WHERE player_id=${player} FOR UPDATE`;
    return row;
  }
  const [row] = await db`SELECT * FROM waifu_accounts WHERE player_id=${player}`;
  return row;
}

export function createWaifuChat({sql,ai,notify,generate=waifuReply,unlocked=false}) {
  const allowedWaifu = (db, player, npc) => unlocked ? Promise.resolve(validNpc(npc)) : earnedWaifu(db, player, npc);
  async function inbox(player) {
    const state = await account(sql,player);
    const contacts = await sql`SELECT n.npc_id, COALESCE(t.muted,false) muted,
      last_message.id, last_message.kind, last_message.created_at,
      (last_message.kind <> 'player' AND last_message.id > COALESCE(t.last_read,0)) AS unread
      FROM npc_relationships n
      LEFT JOIN waifu_threads t ON t.player_id=n.player_id AND t.npc_id=n.npc_id
      LEFT JOIN LATERAL (SELECT id,kind,created_at FROM waifu_messages m
        WHERE m.player_id=t.player_id AND m.npc_id=t.npc_id ORDER BY id DESC LIMIT 1) last_message ON true
      WHERE n.player_id=${player} AND npc_relationship_state_object(n.state)->'flags'->'companionRide' = 'true'::jsonb
      ORDER BY last_message.id DESC NULLS LAST, n.updated_at DESC`;
    let threads = contacts.flatMap(row=>{
      const profile=validNpc(row.npc_id);
      return profile ? [{id:profile.id,name:profile.name,presetId:profile.presetId,
        muted:row.muted, unread:Boolean(row.unread), lastId:row.id==null?null:String(row.id),
        lastKind:row.kind,lastAt:row.created_at}] : [];
    });
    if (unlocked) {
      const savedThreads = await sql`SELECT t.npc_id, COALESCE(t.muted,false) muted,
        last_message.id, last_message.kind, last_message.created_at,
        (last_message.kind <> 'player' AND last_message.id > COALESCE(t.last_read,0)) AS unread
        FROM waifu_threads t
        LEFT JOIN LATERAL (SELECT id,kind,created_at FROM waifu_messages m
          WHERE m.player_id=t.player_id AND m.npc_id=t.npc_id ORDER BY id DESC LIMIT 1) last_message ON true
        WHERE t.player_id=${player}
        ORDER BY last_message.id DESC NULLS LAST`;
      const byId = new Map(threads.map(t => [t.id, t]));
      for (const row of savedThreads) {
        const profile = validNpc(row.npc_id);
        if (profile && !byId.has(profile.id)) {
          byId.set(profile.id, {
            id: profile.id, name: profile.name, presetId: profile.presetId,
            muted: row.muted, unread: Boolean(row.unread), lastId: row.id == null ? null : String(row.id),
            lastKind: row.kind, lastAt: row.created_at,
          });
        }
      }
      for (const profile of Object.values(COMPANIONS)) {
        if (!byId.has(profile.id)) {
          byId.set(profile.id, {
            id: profile.id, name: profile.name, presetId: profile.presetId,
            muted: false, unread: false, lastId: null, lastKind: null, lastAt: null,
          });
        }
      }
      threads = [...byId.values()];
    }
    const [devices] = await sql`SELECT
      (SELECT count(*)::int FROM waifu_push_devices WHERE player_id=${player}) +
      (SELECT count(*)::int FROM waifu_push_fcm_devices WHERE player_id=${player}) AS count`;
    return {
      consent:unlocked ? true : Boolean(state?.consent_at),
      paid:unlocked ? true : waifuPaid(state),
      billingStatus:state?.billing_status ?? null,
      paidUntil:state?.paid_until ?? null, checkoutCustomer:Boolean(state?.stripe_customer),
      remaining:unlocked ? 999 : TRIAL-(state?.trial_used ?? 0), aiReady:Boolean(ai),
      proactive:Boolean(state?.proactive), mutedAlerts:Boolean(state?.muted_alerts),
      deviceCount:devices.count, threads,
    };
  }

  async function history(player,npc,before=null) {
    if (!await allowedWaifu(sql,player,npc)) return failure("WAIFU_CONTACT_LOCKED");
    if (before !== null && !/^[1-9][0-9]{0,17}$/.test(before)) return failure("WAIFU_BAD_REQUEST");
    const rows = await sql`SELECT id,kind,body,created_at FROM waifu_messages
      WHERE player_id=${player} AND npc_id=${npc} AND (${before}::bigint IS NULL OR id < ${before}::bigint)
      ORDER BY id DESC LIMIT ${HISTORY+1}`;
    const more=rows.length>HISTORY;
    return {messages:rows.slice(0,HISTORY).reverse().map(messageView),more};
  }

  async function preferences(player, body) {
    const locale=waifuLocale(body.locale);
    let zone = null;
    if (typeof body.timeZone === "string" && body.timeZone.length <= 100) try {
      zone=new Intl.DateTimeFormat("en",{timeZone:body.timeZone}).resolvedOptions().timeZone;
    } catch {}
    return sql.begin(async tx=>{
      const row=await account(tx,player,true);
      const consent=typeof body.consent==="boolean" ? body.consent : Boolean(row.consent_at);
      const proactive=body.proactive===true
        ? consent && waifuPaid(row)
        : consent && body.proactive!==false && row.proactive;
      const muted=typeof body.mutedAlerts==="boolean" ? body.mutedAlerts : row.muted_alerts;
      if (body.proactive===true && !proactive) return failure("WAIFU_PAID_REQUIRED");
      await tx`UPDATE waifu_accounts SET locale=${locale},time_zone=COALESCE(${zone},time_zone),
        consent_at=CASE WHEN ${consent} THEN COALESCE(consent_at,now()) ELSE NULL END,
        proactive=${proactive},muted_alerts=${muted},next_checkin=CASE WHEN ${proactive} THEN
          COALESCE(next_checkin, now()+INTERVAL '8 hours') ELSE NULL END WHERE player_id=${player}`;
      if (!consent) {
        await tx`DELETE FROM waifu_push_devices WHERE player_id=${player}`;
        await tx`DELETE FROM waifu_push_fcm_devices WHERE player_id=${player}`;
        // Turning consent back on cannot resurrect a previously canceled AI job.
        // The attempt remains counted against the service budget, not the demo.
        await tx`UPDATE waifu_requests SET status='failed'
          WHERE player_id=${player} AND status='pending'`;
      } else if (!proactive) {
        await tx`UPDATE waifu_requests SET status='failed'
          WHERE player_id=${player} AND proactive AND status='pending'`;
      }
      return {ok:true};
    });
  }

  async function heartbeat(player) {
    await sql`UPDATE waifu_accounts SET active_until=now()+INTERVAL '65 seconds'
      WHERE player_id=${player} AND consent_at IS NOT NULL AND
      (active_until IS NULL OR active_until < now()+INTERVAL '40 seconds')`;
    return {ok:true};
  }

  async function threadAction(player,npc,body) {
    if (!["read","mute","delete"].includes(body.op)) return failure("WAIFU_BAD_REQUEST");
    return sql.begin(async tx=>{
      if (!await allowedWaifu(tx,player,npc)) return failure("WAIFU_CONTACT_LOCKED");
      await account(tx,player,true);
      if (body.op==="read") {
        if (typeof body.readThrough!=="string" || !/^[1-9][0-9]{0,17}$/.test(body.readThrough))
          return failure("WAIFU_BAD_REQUEST");
        await tx`UPDATE waifu_threads SET last_read=GREATEST(last_read,COALESCE(
          (SELECT max(id) FROM waifu_messages WHERE player_id=${player} AND npc_id=${npc}
            AND id<=${body.readThrough}::bigint),0)) WHERE player_id=${player} AND npc_id=${npc}`;
      } else if (body.op==="mute") {
        if (typeof body.muted!=="boolean") return failure("WAIFU_BAD_REQUEST");
        await tx`INSERT INTO waifu_threads(player_id,npc_id,muted) VALUES(${player},${npc},${body.muted})
          ON CONFLICT(player_id,npc_id) DO UPDATE SET muted=EXCLUDED.muted`;
        if (body.muted) await tx`UPDATE waifu_requests SET status='failed'
          WHERE player_id=${player} AND npc_id=${npc} AND proactive AND status='pending'`;
      } else {
        await tx`DELETE FROM waifu_threads WHERE player_id=${player} AND npc_id=${npc}`;
        await tx`UPDATE waifu_requests SET status='failed',reply_id=NULL WHERE player_id=${player} AND npc_id=${npc} AND status IN ('pending','done')`;
      }
      return {ok:true};
    });
  }

  async function reserve(player,npc,requestId,proactive) {
    return sql.begin(async tx=>{
      const [eligible]=await tx`SELECT id FROM players WHERE id=${player} AND NOT banned FOR SHARE`;
      if(!eligible)return failure("WAIFU_UNAVAILABLE");
      const row=await account(tx,player,true);
      const [existing]=await tx`SELECT npc_id,status,expires_at FROM waifu_requests
        WHERE player_id=${player} AND id=${requestId}::uuid`;
      if (existing) {
        if (existing.npc_id!==npc) return failure("WAIFU_BAD_REQUEST");
        if (existing.status==="done") return {ok:true,replay:true};
        return failure(existing.status==="pending" && new Date(existing.expires_at).getTime()>Date.now()
          ? "WAIFU_PENDING" : "WAIFU_RETRY");
      }
      if (!unlocked && !row.consent_at) return failure("WAIFU_CONSENT_REQUIRED");
      const profile=await allowedWaifu(tx,player,npc);
      if (!profile) return failure("WAIFU_CONTACT_LOCKED");
      const paid=unlocked || waifuPaid(row);
      if (proactive && (!paid || !row.proactive || !canCheckIn(row))) return failure("WAIFU_CHECKIN_DISABLED");
      const [usage]=await tx`SELECT
        count(*) FILTER (WHERE status='pending' AND expires_at>now())::int AS active,
        count(*) FILTER (WHERE status='pending' AND expires_at>now() AND trial)::int AS trial,
        count(*) FILTER (WHERE status='pending' AND expires_at>now() AND npc_id=${npc})::int AS this_thread,
        count(*) FILTER (WHERE NOT proactive AND created_at>now()-INTERVAL '1 minute')::int AS rate,
        count(*) FILTER (WHERE proactive AND created_at >= (date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'))::int AS checkins
        FROM waifu_requests WHERE player_id=${player} AND created_at>now()-INTERVAL '25 hours'`;
      if (usage.this_thread || usage.active>=2) return failure("WAIFU_PENDING");
      if (!paid && row.trial_used+usage.trial >= TRIAL) return failure("WAIFU_DEMO_USED");
      if ((!unlocked && usage.rate>=8) || (proactive && usage.checkins>=2)) return failure("WAIFU_RATE_LIMIT");
      if (proactive && !await checkinThread(tx,player,npc)) return failure("WAIFU_CHECKIN_DISABLED");
      if (!unlocked) {
        const [budget]=await tx`INSERT INTO waifu_spend_days(day,reserved_micros)
          VALUES((now() AT TIME ZONE 'UTC')::date,${WAIFU_RESERVE_MICROS})
          ON CONFLICT(day) DO UPDATE SET reserved_micros=waifu_spend_days.reserved_micros+EXCLUDED.reserved_micros
          WHERE waifu_spend_days.reserved_micros+EXCLUDED.reserved_micros <= ${ai.budgetMicros}
          RETURNING day`;
        if (!budget) return failure("WAIFU_UNAVAILABLE");
      }
      // Pending requests from a crashed process expire without using a demo reply.
      // Global allowance counts attempts conservatively, including failures.
      await tx`INSERT INTO waifu_threads(player_id,npc_id) VALUES(${player},${npc}) ON CONFLICT DO NOTHING`;
      await tx`INSERT INTO waifu_requests(player_id,id,npc_id,trial,proactive,status)
        VALUES(${player},${requestId}::uuid,${npc},${!paid},${proactive},'pending')`;
      if (proactive) await tx`UPDATE waifu_accounts SET next_checkin=now()+${RESET_CHECKIN_HOURS}*INTERVAL '1 hour'
        WHERE player_id=${player}`;
      const recent=await tx`SELECT kind,body FROM waifu_messages WHERE player_id=${player} AND npc_id=${npc}
        ORDER BY id DESC LIMIT 8`;
      return {profile,history:recent.reverse(),locale:row.locale};
    });
  }

  async function settle(player,npc,requestId,proactive,message,reply,locale) {
    return sql.begin(async tx=>{
      const [eligible]=await tx`SELECT id FROM players WHERE id=${player} AND NOT banned FOR SHARE`;
      if(!eligible)return failure("WAIFU_RETRY");
      const row=await account(tx,player,true);
      if(!await allowedWaifu(tx,player,npc))return failure("WAIFU_RETRY");
      const [job]=await tx`SELECT trial FROM waifu_requests WHERE player_id=${player}
        AND id=${requestId}::uuid AND status='pending' AND expires_at>now()`;
      if (!job) return failure("WAIFU_RETRY");
      if (!unlocked && (!row.consent_at || (!job.trial&&!waifuPaid(row)) ||
          (proactive && (!row.proactive || !await checkinThread(tx,player,npc))))) return failure("WAIFU_RETRY");
      if (!proactive) await tx`INSERT INTO waifu_messages(player_id,npc_id,kind,body)
        VALUES(${player},${npc},'player',${message})`;
      const [answer]=await tx`INSERT INTO waifu_messages(player_id,npc_id,kind,body)
        VALUES(${player},${npc},${proactive?"checkin":"reply"},${reply}) RETURNING *`;
      await tx`UPDATE waifu_requests SET status='done',reply_id=${answer.id}
        WHERE player_id=${player} AND id=${requestId}::uuid`;
      await tx`UPDATE waifu_accounts SET trial_used=trial_used+${job.trial?1:0},locale=${locale}
        WHERE player_id=${player}`;
      return {ok:true,message:messageView(answer),notify:proactive && !row.muted_alerts &&
        (!row.active_until || new Date(row.active_until).getTime()<=Date.now()) && !inQuietHours(row.time_zone)};
    });
  }

  async function send(player,npc,requestId,text,requestedLocale,isProactive=false) {
    if (!ai || !Number.isSafeInteger(ai.budgetMicros) || ai.budgetMicros < WAIFU_RESERVE_MICROS) return failure("WAIFU_UNAVAILABLE");
    const message=typeof text==="string" ? text.trim() : "";
    if (!validNpc(npc) || typeof requestId !== "string" || !WAIFU_ID.test(requestId) ||
        (!isProactive && (!message || message.length>500 ||
          /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(message)))) return failure("WAIFU_BAD_REQUEST");
    const reservation=await reserve(player,npc,requestId,isProactive);
    if (reservation.error || reservation.replay) return reservation;
    const locale=isProactive ? reservation.locale : waifuLocale(requestedLocale);
    let result;
    try {
      const reply=await generate(ai,{...reservation,locale,message,proactive:isProactive});
      result=await settle(player,npc,requestId,isProactive,message,reply,locale);
    } catch {
      // Do not log prompt, reply, authorization header or provider errors.
      result=failure("WAIFU_UNAVAILABLE");
    }
    if (!result.ok) await sql`UPDATE waifu_requests SET status='failed'
      WHERE player_id=${player} AND id=${requestId}::uuid AND status='pending'`;
    if (result.notify) void Promise.resolve(notify?.(player,npc,locale)).catch(()=>{});
    return result.ok ? {ok:true,message:result.message} : result;
  }

  async function checkins() {
    // Narrow bounded sweep; hourly backoff for quiet, muted and unanswered
    // accounts. The locked reservation below protects multi-instance deploys.
    if (!ai) return;
    const due=await sql`SELECT a.* FROM waifu_accounts a JOIN players p ON p.id=a.player_id AND NOT p.banned
      WHERE a.proactive AND a.consent_at IS NOT NULL
      AND next_checkin<=now() AND billing_status='active' AND paid_until>now()
      ORDER BY next_checkin LIMIT 8`;
    await Promise.all(due.map(async row=>{
      const player=row.player_id;
      try {
        const [candidate]=canCheckIn(row) ? await sql`SELECT t.npc_id FROM waifu_threads t
          JOIN npc_relationships n ON n.player_id=t.player_id AND n.npc_id=t.npc_id
          WHERE t.player_id=${player} AND NOT t.muted AND npc_relationship_state_object(n.state)->'flags'->'companionRide' = 'true'::jsonb
          AND EXISTS(SELECT 1 FROM waifu_messages m WHERE m.player_id=t.player_id AND m.npc_id=t.npc_id AND m.kind='player')
          AND (SELECT kind FROM waifu_messages m WHERE m.player_id=t.player_id AND m.npc_id=t.npc_id
            ORDER BY id DESC LIMIT 1)<>'checkin' ORDER BY random() LIMIT 1` : [];
        const result=candidate && await send(player,candidate.npc_id,crypto.randomUUID(),null,row.locale,true);
        if (!result?.ok) await sql`UPDATE waifu_accounts SET next_checkin=now()+INTERVAL '1 hour'
          WHERE player_id=${player} AND next_checkin<=now()`;
      } catch {
        // The next sweep can recover. Never print private message content.
      }
    }));
  }
  return {inbox,history,preferences,threadAction,send,heartbeat,checkins};
}

function canCheckIn(row) {
  return row.next_checkin && new Date(row.next_checkin).getTime()<=Date.now() && !inQuietHours(row.time_zone);
}

function inQuietHours(timeZone) {
  try {
    const hour=Number(new Intl.DateTimeFormat("en",{hour:"numeric",hourCycle:"h23",timeZone}).format());
    return hour<9 || hour>=21;
  } catch { return true; }
}

async function checkinThread(tx,player,npc) {
  const [row]=await tx`SELECT t.muted,(SELECT kind FROM waifu_messages
      WHERE player_id=${player} AND npc_id=${npc} ORDER BY id DESC LIMIT 1) last_kind,
    EXISTS(SELECT 1 FROM waifu_messages WHERE player_id=${player} AND npc_id=${npc} AND kind='player') talked
    FROM waifu_threads t WHERE t.player_id=${player} AND t.npc_id=${npc}`;
  return Boolean(row?.talked && !row.muted && row.last_kind!=="checkin");
}
