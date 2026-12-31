import {DATE_SOCIAL_ACTIONS,DATE_SOCIAL_GROUPS} from "../shared/date-social.js";

// Rendering-agnostic branch navigation. A node is either a branch with
// children or a leaf with an action + optional value. IDs are sibling-unique.
export function createInteractionTree() {
  let root=[], path=[];
  function children() {
    let nodes=root, depth=0;
    for (const id of path) {
      const branch=nodes.find(node=>node.id===id && node.children?.length);
      if (!branch) break;
      nodes=branch.children;
      depth++;
    }
    path.length=depth;
    return nodes;
  }
  return {
    set(nodes){root=nodes;children();},
    reset(){path=[];},
    choices:children,
    get depth(){children();return path.length;},
    back(){if(!path.length)return false;path.pop();return true;},
    select(id){
      const node=children().find(choice=>choice.id===id);
      if(!node)return null;
      if(node.children?.length){path.push(id);return {branch:true};}
      return node.action ? {action:node.action,value:node.value} : null;
    },
  };
}

// One registration for both the world menu and the party portrait. Branches
// disappear if the server did not advertise any of their actions.
const PARTY_TREE=[
  {id:"party_talk", action:"party_talk", category:"chat"},
  {id:"party_home",action:"party_home",choices:true,choicePrefix:"home_ask_", category:"chat"},
  {id:"party_discover",action:"party_discover",choices:true,choicePrefix:"discover_", category:"chat"},
  {id:"party_activity_here",action:"party_activity_here", category:"chat"},
  {id:"party_activity", action:"party_activity", choices:true, category:"chat"},
  ...DATE_SOCIAL_GROUPS.map(group=>({id:"party_"+group,socialGroup:group,
    category:group==="romantic"?"romance":group==="funny"?"joke":"silly"})),
  {id:"party_wait", action:"party_wait"},
  {id:"party_follow", action:"party_follow"},
  {id:"drop", action:"drop"},
  {id:"party_end_date",action:"party_end_date"},
  {id:"party_leave", action:"party_leave"},
];

export function partyInteractionTree(actions,label,choiceLabel) {
  const available=new Map((actions??[]).map(action=>[action.id,action]));
  const registered=nodes=>nodes.flatMap(def=>{
    if(def.socialGroup){
      const group=def.socialGroup;
      const choices=(available.get("party_social")?.choices??[]).filter(value=>
        DATE_SOCIAL_ACTIONS[value]?.group===group).map(value=>
        ({id:value,label:label("social_"+value),action:"party_social",value,category:def.category}));
      // Compatibility with older servers while a game tab is refreshed.
      const legacy=group==="funny"?"party_joke":group==="romantic"?"party_flirt":null;
      if(choices.length===0 && legacy && available.has(legacy))
        choices.push({id:legacy,label:label(legacy),action:legacy,category:def.category});
      return choices.length ? [{id:def.id,label:label(def.id),category:def.category,children:choices}] : [];
    }
    if(def.children){
      const children=registered(def.children);
      return children.length ? [{id:def.id,label:label(def.id),category:def.category,children}] : [];
    }
    const action=available.get(def.action);
    if(!action)return [];
    const text=label(def.action==="party_leave" && action.homeGuest?"send_her_home":def.id);
    if(def.choices){
      const children=(action.choices??[]).map(value=>({id:value,
        label:def.choicePrefix?label(def.choicePrefix+value):choiceLabel(value),action:action.id,value,category:def.category}));
      return children.length ? [{id:def.id,label:text,category:def.category,children}] : [];
    }
    return [{id:def.id,label:text,action:action.id,category:def.category}];
  });
  return registered(PARTY_TREE);
}
