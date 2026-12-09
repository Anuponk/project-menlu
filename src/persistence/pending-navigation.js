// An ephemeral navigation view, never a save payload or reward projection.
// It permits the next known quest after a durably captured offline win while
// the normal availability policy still checks Adventure rights and catalogue.
// #1266: with nothing pending for this player the profile itself is the view (nothing is
// copied), and the view of the same pending wins over the same store is built once: the
// screens ask for it for every quest they draw.
const views=new WeakMap();
const indexes=new WeakMap();
function questIndex(quests){
 let index=indexes.get(quests);
 if(!index){index=new Map(quests.map(q=>[q.id,q]));indexes.set(quests,index)}
 return index;
}
export function pendingNavigationProfile(profile,entries,userId,quests){
 const mine=[];
 for(const entry of entries)if(entry.userId===userId)mine.push(entry.questId);
 if(!mine.length)return profile;
 const store=profile.canonicalQuestState,key=String(userId)+'|'+mine.join(',');
 const known=store&&typeof store==='object'?views.get(store):null;
 let canonicalQuestState=known?.key===key?known.state:null;
 const byId=questIndex(quests);
 const solved={...profile.solved};
 const fresh=!canonicalQuestState;
 if(fresh)canonicalQuestState={...store};
 for(const id of mine){
  const quest=byId.get(id);if(!quest)continue;
  if(quest.legacyIndex!==null)solved[quest.legacyIndex]=1;
  else if(fresh)canonicalQuestState[quest.id]={...canonicalQuestState[quest.id],solved:true,pending:true};
 }
 if(fresh&&store&&typeof store==='object')views.set(store,{key,state:canonicalQuestState});
 return {...profile,solved,canonicalQuestState};
}
