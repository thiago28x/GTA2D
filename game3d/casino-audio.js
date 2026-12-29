import {luckyTideCasinoRoom as room} from "../shared/service-room-lucky-tide.js";

// Sound recordings, not the separate music or NPC dialogue buses.
const clips={
  slots:"slot_spin.ogg",
  win:"slot_win.ogg",
  loss:"slot_loss.ogg",
  roulette:"roulette.ogg",
  cards:"cards_chips.ogg",
  craps:"dice_roll.ogg",
  cheer:"crowd_cheer.ogg",
  groan:"crowd_groan.ogg",
  lounge:"bar_loop.ogg",
};
const mix={
  slots:{gain:.39,range:8},
  win:{gain:.36,range:8.6},
  loss:{gain:.30,range:6.4},
  roulette:{gain:.32,range:9},
  cards:{gain:.31,range:6.8},
  craps:{gain:.34,range:8},
  cheer:{gain:.35,range:10},
  groan:{gain:.26,range:8},
  lounge:{gain:.29,range:10},
};
const cueFor={slots:"slots",roulette:"roulette",blackjack:"cards",poker:"cards",baccarat:"cards",craps:"craps"};
const clamp=(n,lo=0,hi=1)=>Math.max(lo,Math.min(hi,n));
const partitions=room.walls.filter(w=>w.side==="partition");
const loungeSpots=[
  {x:12.38,z:7.38,elevY:0,offset:0},
  {x:1.35,z:-.59,elevY:room.mezzanine.y,offset:.43},
];

function blocksSound(a,b,w){
  const ux=b.x-a.x,uz=b.z-a.z,vx=w.x2-w.x1,vz=w.z2-w.z1;
  const det=ux*vz-uz*vx;
  if(Math.abs(det)<1e-6)return false;
  const dx=w.x1-a.x,dz=w.z1-a.z,t=(dx*vz-dz*vx)/det,u=(dx*uz-dz*ux)/det;
  return t>.035&&t<.965&&u>=0&&u<=1;
}
function ambientOutcome(event){
  if(event.reels){
    const [a,b,c]=event.reels;
    return a===b&&b===c||a==="cherry"&&b==="cherry"?"win":a==="cherry"?"push":"lose";
  }
  if(event.dice){
    const n=event.dice[0]+event.dice[1];
    return n===7||n===11?"win":n<4||n===12?"lose":null;
  }
  // The ambient tables don't have stakes or simulated hands. Occasional
  // reactions are crowd flavor, never attached to a player result.
  const r=Math.random();
  return r<.13?"win":r<.23?"lose":null;
}

export class CasinoAudio{
  constructor({context,master,enabled}){
    this.context=context;this.master=master;this.enabled=enabled;
    this.buffers=new Map();this.voices=new Set();this.loops=new Map();this.queue=[];
    this.scope=null;this.started=false;this.epoch=0;this.nextMix=0;this.nextCrowd=0;this.playerRoundUntil=0;
  }
  sample(ctx,key){
    let sample=this.buffers.get(key);
    if(sample)return sample;
    const file=clips[key];
    if(!file)return null;
    sample={buffer:null,ready:null};
    this.buffers.set(key,sample);
    sample.ready=fetch(new URL("../assets/audio/casino/"+file,import.meta.url))
      .then(r=>r.ok?r.arrayBuffer():null)
      .then(bytes=>bytes?ctx.decodeAudioData(bytes):null)
      .then(buffer=>sample.buffer=buffer)
      .catch(()=>null);
    return sample;
  }
  location(point,key,scale=1){
    const p=this.listener,dx=point.x-p.x,dz=point.z-p.z,dist=Math.hypot(dx,dz);
    const profile=mix[key],height=Math.abs((p.elevY??0)-point.elevY);
    const fade=clamp(1-(dist-1.1)/(profile.range-1.1));
    const floor=clamp(1-(height-.32)/.92);
    if(!fade||!floor)return {gain:0,pan:0};
    const upstairs=point.elevY>1;
    const obstructed=partitions.some(w=>(w.level==="mezzanine")===upstairs&&blocksSound(p,point,w));
    return {
      gain:profile.gain*fade**1.65*floor*(obstructed?.29:1)*scale,
      pan:clamp((dx*this.cos-dz*this.sin)/Math.max(2.3,dist),-.82,.82),
    };
  }
  stopVoice(v,fade=false){
    this.voices.delete(v);
    if(v.loop)this.loops.delete(v.point);
    if(fade&&v.ctx.state==="running"){
      const time=v.ctx.currentTime;
      v.gain.gain.setTargetAtTime(0,time,.023);
      v.source.stop(time+.11);
    }else{
      v.source.stop();v.disconnect();
    }
  }
  silence(fade=false){
    this.epoch++;this.queue.length=0;
    for(const v of this.voices)this.stopVoice(v,fade);
    this.started=false;this.nextMix=0;this.nextCrowd=0;this.playerRoundUntil=0;
  }
  startVoice(ctx,buffer,key,point,{ambient=false,loop=false,scale=1,ms=0}={}){
    const out=this.master();
    if(!out||!this.started||ctx.state!=="running")return;
    const loc=this.location(point,key,scale);
    if(loc.gain<(loop?.004:.012))return;
    if(!loop){
      const playing=[...this.voices].filter(v=>!v.loop);
      if(ambient&&playing.filter(v=>v.ambient).length>=3)return;
      if(playing.length>=6){
        const weakest=playing.filter(v=>v.ambient).sort((a,b)=>a.level-b.level)[0];
        if(!weakest||ambient&&weakest.level>=loc.gain*.85)return;
        this.stopVoice(weakest,true);
      }
    }
    const source=ctx.createBufferSource(),gain=ctx.createGain(),pan=ctx.createStereoPanner?.();
    source.buffer=buffer;source.loop=loop;
    source.playbackRate.value=loop?(point.offset?.98:1):
      ms?clamp(buffer.duration*1000/ms,.82,1.22):ambient?.95+Math.random()*.10:1;
    source.connect(gain);
    if(pan){gain.connect(pan);pan.pan.value=loc.pan;pan.connect(out);}
    else gain.connect(out);
    gain.gain.value=0;
    gain.gain.setTargetAtTime(loc.gain,ctx.currentTime,loop?.085:.008);
    const v={ctx,source,gain,pan,key,point,scale,loop,ambient,level:loc.gain,
      disconnect(){source.disconnect();gain.disconnect();pan?.disconnect();}};
    source.onended=()=>{
      this.voices.delete(v);
      if(this.loops.get(point)===v)this.loops.delete(point);
      v.disconnect();
    };
    this.voices.add(v);
    if(loop)this.loops.set(point,v);
    source.start(0,loop?buffer.duration*point.offset:0);
  }
  play(key,point,options={}){
    if(!this.started||!this.enabled())return;
    const ctx=this.context();
    if(ctx?.state!=="running"||this.location(point,key,options.scale??1).gain<.012)return;
    const sample=this.sample(ctx,key);
    if(!sample)return;
    if(sample.buffer){this.startVoice(ctx,sample.buffer,key,point,options);return;}
    const epoch=this.epoch,queued=performance.now();
    sample.ready.then(buffer=>{
      if(buffer&&epoch===this.epoch&&this.enabled()&&performance.now()-queued<300)
        this.startVoice(ctx,buffer,key,point,options);
    });
  }
  onRound=(point,event,ambient)=>{
    if(!this.started||!this.enabled())return;
    const key=cueFor[event.kind],now=event.start;
    if(!key||!this.location(point,key).gain)return;
    const scale=ambient?(now<this.playerRoundUntil?.34:.61):1;
    if(!ambient)this.playerRoundUntil=now+event.ms+450;
    if(event.action!=="stand"||event.outcome)
      this.play(key,point,{ambient,scale,ms:event.kind==="slots"?event.ms:0});
    const outcome=event.outcome??(ambient?ambientOutcome(event):null);
    if(outcome!=="win"&&outcome!=="lose")return;
    // Reactions go off at the visible result, not at the start of a spin.
    if(this.queue.length<16)this.queue.push({point,key,outcome,ambient,event,due:now+event.ms});
  };
  react({point,key,outcome,ambient,event},now){
    if(event.cancelled)return;
    const win=outcome==="win",jackpot=event.tier==="jackpot",big=event.tier==="big";
    if(key==="slots")this.play(win?"win":"loss",point,{ambient,scale:jackpot?1.12:ambient?(big?.83:win?.58:.45):1});
    if(now<this.nextCrowd||ambient&&(now<this.playerRoundUntil||!jackpot&&Math.random()>(big?.82:win?.26:.075)))return;
    const nearby=this.actors?.filter(({actor:a})=>a.casinoGuest&&!a.casinoStaff&&
      Math.abs((a.elevY??0)-point.elevY)<.45&&Math.hypot(a.x-point.x,a.z-point.z)<(jackpot?5.2:3.5)).length??0;
    if(nearby<2)return;
    const reaction=win?"cheer":"groan";
    if(this.location(point,reaction).gain<.025)return;
    this.nextCrowd=now+(ambient?8500:1650);
    this.play(reaction,point,{ambient,scale:jackpot?1.12:ambient?.66:.92});
  }
  tick(now,scope,listener,azimuth,actors){
    if(scope!==this.scope){
      this.scope?.setSound(null);this.silence(true);this.scope=scope;
      scope?.setSound(this.onRound);
    }
    if(!scope)return;
    this.listener=listener;this.actors=actors;
    this.cos=Math.cos(azimuth);this.sin=Math.sin(azimuth);
    const ctx=this.context();
    if(ctx?.state!=="running"||!this.enabled()){
      if(this.started)this.silence();
      return;
    }
    if(!this.started){
      this.started=true;
      for(const key of Object.keys(clips))this.sample(ctx,key);
    }
    if(now<this.nextMix)return;
    this.nextMix=now+48;
    for(let i=this.queue.length-1;i>=0;i--){
      const event=this.queue[i];
      if(now<event.due)continue;
      this.queue.splice(i,1);
      if(now-event.due<450)this.react(event,now);
    }
    for(const point of loungeSpots){
      if(this.loops.has(point))continue;
      const buffer=this.buffers.get("lounge")?.buffer;
      if(buffer)this.startVoice(ctx,buffer,"lounge",point,{loop:true});
    }
    for(const v of this.voices){
      const {gain,pan}=this.location(v.point,v.key,v.scale);
      v.level=gain;
      if(v.loop&&gain<.001){
        this.stopVoice(v,true);continue;
      }
      v.gain.gain.setTargetAtTime(gain,ctx.currentTime,.045);
      v.pan?.pan.setTargetAtTime(pan,ctx.currentTime,.045);
    }
  }
}