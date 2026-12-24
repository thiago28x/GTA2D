import {expect,test} from "bun:test";
import {detectUiLanguage} from "../../shared/ui-locale.js";
import {syncLiveGameLanguageUrl} from "../../game3d/game-ui-locale.js";

function page(href,frameElement=null,parent=null){
  const state={resume:"saved"};
  const view={location:{href},frameElement,parent,writes:[],history:{state,replaceState(state,title,url){
    view.writes.push({state,title,url});
    view.location.href=url;
  }}};
  return view;
}

test("a live language choice updates explicit desktop and landscape languages without changing join data",()=>{
  const base="https://example.test/game.html?regionId=vice-key-1&offline=1&hint=one+two&hint=three&lang=en#door";
  const outer=page(base);
  const iframeUrl=new URL(base);
  iframeUrl.searchParams.set("landscapeFrame","1");
  const inner=page(iframeUrl.href,{id:"landscapeGame"},outer);
  syncLiveGameLanguageUrl(inner,"pt-BR");
  for(const [view,prior] of [[outer,base],[inner,iframeUrl.href]]){
    const url=new URL(view.location.href),original=new URL(prior);
    expect(detectUiLanguage({search:url.search,saved:"en"})).toBe("pt");
    expect(url.origin).toBe(original.origin);
    expect(url.pathname).toBe(original.pathname);
    expect(url.hash).toBe(original.hash);
    const withoutLocale=p=>[...p.searchParams].filter(([key])=>key!=="lang");
    expect(withoutLocale(url)).toEqual(withoutLocale(original));
    expect(view.writes).toHaveLength(1);
    expect(view.writes[0].state).toBe(view.history.state);
  }
  const desktop=page(base);
  syncLiveGameLanguageUrl(desktop,"es");
  expect(new URL(desktop.location.href).searchParams.get("lang")).toBe("es");
  expect(desktop.writes).toHaveLength(1);
});

test("a page with no explicit language and unrelated parent frames stay unchanged",()=>{
  const without=page("https://example.test/game.html?offline=1#room");
  syncLiveGameLanguageUrl(without,"it");
  expect(without.writes).toEqual([]);
  const parent=page("https://example.test/missions.html?lang=en");
  const other=page("https://example.test/game.html?lang=en",{id:"missionStudioGame"},parent);
  syncLiveGameLanguageUrl(other,"it");
  expect(new URL(other.location.href).searchParams.get("lang")).toBe("it");
  expect(parent.writes).toEqual([]);
  syncLiveGameLanguageUrl(other,"zz");
  expect(other.writes).toHaveLength(1);
});
