import {gameText as t} from "./game-ui-locale.js";
import {COMPANION_DRESSES} from "../shared/companion-wardrobe.js";

const node=(tag,css,text)=>{
  const el=document.createElement(tag);
  if(css)el.className=css;
  if(text)el.textContent=text;
  return el;
};
const outfits=[{id:null,name:"Original outfit"},...COMPANION_DRESSES];
const errors={
  TOO_FAR:"Move closer to the wardrobe.",STALE_VISIT:"Re-enter the home.",
  PROPERTY_TOUR_READ_ONLY:"Wardrobe available to the homeowner.",
  WARDROBE_LOCKED:"Locked",WARDROBE_STALE:"Outfit changed elsewhere. Refresh to continue.",
  WARDROBE_CONTACT:"Choose a trusted companion.",RATE_LIMITED:"One moment, please.",
};

export class CompanionWardrobeMenu {
  constructor(host,send,active){
    this.host=host;
    this.send=send;
    this.active=active;
    this.close();
  }
  close(){
    clearTimeout(this.timer);
    this.pending=null;
    this.preview?.dispose();
    this.preview=null;
    this.host.replaceChildren();
    this.host.inert=false;
    this.host.hidden=true;
  }
  show(){
    this.host.hidden=false;
    this.selected=this.active?.();
    this.request({op:"list"});
  }
  request(data){
    if(this.pending || this.host.hidden)return;
    const txId=crypto.randomUUID();
    this.pending=txId;
    const failed=()=>this.receive({txId,ok:false,code:"TX_FAILED"});
    this.timer=setTimeout(failed,8000);
    if(data.op==="list")this.host.replaceChildren(node("p","wardrobe-message",t("Loading…")));
    else this.host.inert=true;
    try{if(!this.send(txId,data))failed();}catch{failed();}
  }
  receive(result){
    if(!this.pending || result.txId!==this.pending || this.host.hidden)return;
    clearTimeout(this.timer);
    this.pending=null;
    this.host.inert=false;
    this.preview?.dispose();this.preview=null;
    this.host.replaceChildren();
    if(!result.ok || !result.contacts?.length){
      const label=result.ok?"Choose a trusted companion.":errors[result.code]??"Could not change outfit. Try again.";
      const message=node("div","wardrobe-message",t(label));
      if(!result.ok){
        const retry=node("button","",t("Refresh"));
        retry.onclick=()=>this.request({op:"list"});
        message.append(retry);
      }
      this.host.append(message);return;
    }
    this.data=result;
    const choice=node("select","wardrobe-contact");
    choice.setAttribute("aria-label",t("Waifus"));
    for(const contact of result.contacts)choice.add(new Option(contact.name,contact.id));
    choice.value=result.contacts.find(c=>c.id===this.selected)?.id??result.contacts[0].id;
    this.list=node("div","wardrobe-outfits");
    this.stage=node("div","wardrobe-stage");
    this.apply=node("button","wardrobe-apply",t("Wear outfit"));
    this.apply.onclick=()=>this.confirm();
    const options=node("div","wardrobe-options");
    options.append(choice,this.list,this.apply);
    if(result.readOnly)options.append(node("small","",t("Preview only")));
    this.host.append(this.stage,options);
    choice.onchange=()=>{
      this.selected=choice.value;
      this.contact=this.data.contacts.find(c=>c.id===choice.value);
      this.choose(this.contact.outfitId);
    };
    choice.onchange();
  }
  confirm(){
    if(this.pending || !this.apply?.isConnected || this.apply.disabled)return false;
    this.request({op:"equip",contactId:this.contact.id,outfitId:this.draft,revision:this.contact.revision});
    return true;
  }
  choose(id){
    this.draft=id;
    this.list.replaceChildren();
    for(const option of outfits){
      const locked=option.id!==null && !this.data.owned.includes(option.id);
      const button=node("button","wardrobe-outfit");
      const label=option.id?option.name:t(option.name);
      const state=locked?"Locked":option.id===this.contact.outfitId?"Wearing":"Owned";
      button.disabled=locked;
      button.setAttribute("aria-pressed",String(option.id===id));
      button.dataset.outfit=option.id??"default";
      button.append(node("span","",label),node("small","",t(state)));
      button.onclick=()=>this.choose(option.id);
      this.list.append(button);
    }
    this.apply.disabled=this.data.readOnly || id===this.contact.outfitId;
    this.preview?.dispose();this.preview=null;
    const canvas=node("canvas");
    canvas.setAttribute("aria-label",this.contact.name);
    this.stage.replaceChildren(canvas);
    this.renderPreview(canvas,id,this.contact.presetId);
  }
  async renderPreview(canvas,id,presetId){
    try{
      const {createHolidayPreview}=await import("./holiday-showroom-preview.js");
      if(!canvas.isConnected)return;
      const preview=await createHolidayPreview(canvas,{kind:"dress",id},{wearer:presetId});
      if(!canvas.isConnected)preview.dispose();
      else this.preview=preview;
    }catch{
      if(canvas.isConnected)this.stage.replaceChildren(node("small","",t("Preview unavailable")));
    }
  }
}
