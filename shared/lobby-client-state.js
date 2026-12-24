// UI dispatch identity, separate from the server's authoritative queue and
// admission ticket. One player can have only one unresolved join/cancel.
export function isLobbyAdmission(value) {
  return Boolean(value && typeof value.ticket==="string" && value.ticket &&
    typeof value.roomId==="string" && value.roomId &&
    typeof value.regionId==="string" && value.regionId &&
    !(Number.isFinite(value.expiresInMs)&&value.expiresInMs<=0));
}

export function createLobbyDispatch() {
  let phase="idle",queue=null,revision=0,intent=0,ignoreAdmission=false;
  const terminal=()=>phase==="navigating"||phase==="superseded";
  function move(next, nextQueue=queue){phase=next;queue=nextQueue;revision++;}
  return {
    get phase(){return phase;},get queue(){return queue;},get revision(){return revision;},get intent(){return intent;},
    get canJoin(){return phase==="idle";},
    get canCancel(){return phase==="queued";},
    get busy(){return phase==="joining"||phase==="cancelling";},
    beginJoin(){
      if(phase!=="idle")return false;
      intent++;ignoreAdmission=false;move("joining",null);return true;
    },
    failJoin(){if(phase==="joining")move("idle",null);},
    queueUpdate(value){
      if(terminal()||!value||typeof value.regionId!=="string"||!value.regionId)return false;
      if(ignoreAdmission&&phase==="idle")return false;
      move(phase==="cancelling"?"cancelling":"queued",value);return true;
    },
    beginCancel(){
      if(phase!=="queued")return false;
      intent++;ignoreAdmission=true;move("cancelling");return true;
    },
    cancelFailed(){
      // Keep the queue (and explicit user's intention not to auto-dispatch)
      // visible so Cancel can retry safely after an ambiguous network failure.
      if(phase==="cancelling")move("queued");
    },
    queueLeft(){
      if(phase!=="queued"&&phase!=="cancelling")return false;
      ignoreAdmission=true;move("idle",null);return true;
    },
    admit(value){
      if(terminal()||ignoreAdmission||!isLobbyAdmission(value))return false;
      move("navigating",null);return true;
    },
    supersede(){intent++;ignoreAdmission=true;move("superseded",null);},
    reconcile({queue:serverQueue,activeTicket},{recover=false}={}){
      if(terminal())return "ignored";
      if(isLobbyAdmission(activeTicket)){
        if(ignoreAdmission)return "cancellation-pending";
        return "admission";
      }
      if(serverQueue){
        if(!this.queueUpdate(serverQueue))return "ignored";
        return "queue";
      }
      // Do not treat a legacy status payload without its additive queue
      // property as confirmation that an in-flight queue was removed.
      if(serverQueue===null&&(phase==="queued"||phase==="cancelling")){this.queueLeft();return "left";}
      if(recover&&phase==="joining"){this.failJoin();return "not-joined";}
      return "idle";
    },
  };
}

export function regionUnlocked(region,playerLevel){
  if(!region)return false;
  return typeof region.unlocked==="boolean"?region.unlocked:Number(playerLevel)>=Number(region.minLevel);
}

// Ignore fields that don't affect island UI (e.g. every room's tick/world
// time); periodic status packets should not destroy keyboard focus.
export function islandCardKey({language,regions,selectedRegionId,lastPlayedRegionId,phase,queueRegionId,playerLevel}){
  return JSON.stringify([language,selectedRegionId,lastPlayedRegionId,phase,queueRegionId,
    (regions||[]).map(r=>[r.id,r.index,r.name,r.minLevel,regionUnlocked(r,playerLevel),Boolean(r.storyGate),Number(r.playerCount??0)])]);
}

export function friendCardKey({language,data,phase,busyIds=[]}){
  const incoming=(data?.incoming||[]).map(p=>[p.userId,p.username]);
  const friends=(data?.friends||[]).map(p=>[p.userId,p.username,p.level,Boolean(p.online),Boolean(p.joinable),p.regionName]);
  return JSON.stringify([language,phase,[...busyIds].sort(),incoming,friends]);
}
