// Menu choices are suggestions to a guest, not player-owned needs or rewards.
// Ask only for real authored activities in this home; a blocked route can
// still be declined independently of personality/trust.
const request=(acts,cue)=>Object.freeze({acts:Object.freeze(acts),cue});
export const HOME_REQUESTS=Object.freeze({
  relax:request(["relax"],"home_request_relax"),
  watch:request(["watch"],"home_request_watch"),
  cook:request(["cook","prep"],"home_request_cook"),
  look:request(["admire","browse","tinkering"],"home_request_look"),
  tidy:request(["wipe","dishes"],"home_request_tidy"),
  water:request(["water"],"home_water"),
  sleep:request(["sleep"],"home_nap"),
  wardrobe:request(["wardrobe"],"home_wardrobe"),
  washFace:request(["washFace"],"home_wash"),
});

export function homeGuestChoices(guest){
  return guest && !guest.leaving ? Object.keys(HOME_REQUESTS).filter(id=>
    guest.options.some(site=>HOME_REQUESTS[id].acts.includes(site.action.id))) : [];
}
