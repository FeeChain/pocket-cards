'use strict';
/* Device-local learning groups. Catalog updates and UI rendering are separate. */
const LearningGroups=(()=>{
  const clone=value=>JSON.parse(JSON.stringify(value));
  const validId=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,80}$/.test(id)&&!['__proto__','constructor','prototype'].includes(id);
  const cleanIds=(values,allowed)=>Array.isArray(values)?[...new Set(values.filter(id=>allowed.has(id)))]:[];
  const fresh=()=>({selected:[],plan:null,groups:[],activeGroupId:null,progress:{},session:null,hidePictures:false});
  function cleanSession(raw,allowed){
    if(!raw||!Array.isArray(raw.ids))return null;
    const ids=cleanIds(raw.ids,allowed);if(!ids.length)return null;
    const answers={};for(const [id,status] of Object.entries(raw.answers||{}))if(ids.includes(id)&&['known','review'].includes(status))answers[id]=status;
    const current=raw.ids[raw.index],index=ids.includes(current)?ids.indexOf(current):Math.min(Math.max(Number.isInteger(raw.index)?raw.index:0,0),ids.length-1);
    return {ids,index,answers,done:raw.done===true,randomized:raw.randomized===true};
  }
  function sessionFor(group,{restart=false,random=Math.random}={}){
    const allowed=new Set(group.ids),saved=cleanSession(group.session,allowed);
    if(!restart&&saved?.randomized&&saved.ids.length===allowed.size)return saved;
    const ids=[...allowed];
    if(!ids.length)throw Error('這組沒有可看的字卡。');
    // Fisher–Yates: every selected card appears exactly once in a round.
    for(let i=ids.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[ids[i],ids[j]]=[ids[j],ids[i]];}
    // A new round must not accidentally repeat the entire previous order.
    const previous=saved?.ids||group.ids;
    if(ids.length>1&&ids.every((id,i)=>id===previous[i]))ids.push(ids.shift());
    return {ids,index:0,answers:{},done:false,randomized:true};
  }
  function active(s){return s.groups.find(g=>g.id===s.activeGroupId)||null;}
  function project(s){const g=active(s);s.plan=g?{ids:[...g.ids],savedAt:g.savedAt}:null;s.selected=g?[...g.ids]:[];s.session=g?.session?clone(g.session):null;return s;}
  function capture(s){const g=active(s);if(g)g.session=cleanSession(s.session,new Set(g.ids));return s;}
  function normalize(input,cards,collections=[]){
    const s=fresh(),raw=input&&typeof input==='object'?input:{},allowed=new Set(cards.map(c=>c.id));
    s.hidePictures=raw.hidePictures===true;
    for(const [id,item] of Object.entries(raw.progress||{}))if(allowed.has(id)&&item&&['known','review'].includes(item.status))s.progress[id]={status:item.status,updatedAt:typeof item.updatedAt==='string'?item.updatedAt:''};
    const seen=new Set();
    if(Array.isArray(raw.groups))for(const g of raw.groups.slice(0,100)){
      if(!g||!validId(g.id)||seen.has(g.id))continue;seen.add(g.id);
      const ids=cleanIds(g.ids,allowed);
      s.groups.push({id:g.id,name:typeof g.name==='string'?g.name.trim().slice(0,40)||'學習組':'學習組',ids,savedAt:typeof g.savedAt==='string'?g.savedAt:'',sourceCollectionId:typeof g.sourceCollectionId==='string'?g.sourceCollectionId:'',session:cleanSession(g.session,new Set(ids))});
    }
    if(!Array.isArray(raw.groups)){
      const oldIds=cleanIds(raw.plan?.ids||raw.selected,allowed);
      if(oldIds.length)s.groups.push({id:'legacy-plan',name:'原有學習組',ids:oldIds,savedAt:raw.plan?.savedAt||'',sourceCollectionId:'',session:cleanSession(raw.session,new Set(oldIds))});
    }
    // Parent-provided source groups seed once; no grade names in application rules.
    for(const collection of collections){
      if(collection.type==='level')continue;
      if(s.groups.some(g=>g.sourceCollectionId===collection.id)||s.groups.length>=100)continue;
      const base='source-'+collection.id;let id=base,n=2;while(s.groups.some(g=>g.id===id))id=base+'-'+n++;
      let name=collection.title,naming=2;while(s.groups.some(g=>g.name===name))name=collection.title+' '+naming++;
      s.groups.push({id,name,ids:cleanIds(collection.cardIds,allowed),savedAt:'',sourceCollectionId:collection.id,session:null});
    }
    s.activeGroupId=s.groups.some(g=>g.id===raw.activeGroupId)?raw.activeGroupId:s.groups[0]?.id||null;
    return project(s);
  }
  function activate(state,id){const s=capture(clone(state));if(!s.groups.some(g=>g.id===id))throw Error('找不到這個學習組。');s.activeGroupId=id;return project(s);}
  function upsert(state,{id,name,ids,sourceCollectionId=''}){
    const s=capture(clone(state));name=String(name||'').trim();
    if(!name||name.length>40)throw Error('請為學習組填寫 1–40 字的名稱。');
    if(!Array.isArray(ids)||!ids.length)throw Error('請至少選一張字卡。');
    if(s.groups.some(g=>g.id!==id&&g.name.toLowerCase()===name.toLowerCase()))throw Error('已有同名學習組，請換一個名稱。');
    let g=s.groups.find(g=>g.id===id);
    if(!g){if(s.groups.length>=100)throw Error('最多保留 100 個學習組。');g={id:'group-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,9),session:null};s.groups.push(g);}
    if(JSON.stringify(g.ids)!==JSON.stringify(ids))g.session=null;
    Object.assign(g,{name,ids:[...new Set(ids)],savedAt:new Date().toISOString(),sourceCollectionId:g.sourceCollectionId||sourceCollectionId});s.activeGroupId=g.id;
    return project(s);
  }
  function levelSelection(state,source){
    const expected=new Set(source.cardIds);
    const existing=state.groups.find(g=>g.sourceCollectionId===source.id&&g.ids.length===expected.size&&g.ids.every(id=>expected.has(id)));
    if(existing)return {existingId:existing.id};
    let name=source.title,n=2;
    while(state.groups.some(g=>g.name.toLowerCase()===name.toLowerCase()))name=source.title+' · '+n++;
    return {name,ids:source.cardIds,sourceCollectionId:source.id};
  }
  function mergeLibrary(previous,incoming){
    if(previous.id!==incoming.id||previous.language!==incoming.language)throw Error('詞庫語言或 ID 不一致，沒有更改原有內容。');
    const result=clone(previous),index=new Map(result.cards.map((card,i)=>[card.id,i]));
    for(const card of incoming.cards){if(index.has(card.id))result.cards[index.get(card.id)]=clone(card);else{index.set(card.id,result.cards.length);result.cards.push(clone(card));}}
    if(result.cards.length>12000)throw Error('合併後超過 12,000 張，沒有更改原有內容。');
    const collections=new Map((result.collections||[]).map(g=>[g.id,g]));
    for(const g of incoming.collections||[]){
      const old=collections.get(g.id);
      // A level is a suggested range, not an accumulating source group. Saved
      // device groups still retain the exact cards and progress the parent chose.
      if(g.type==='level'){
        if(!old||(incoming.revision||1)>=(previous.revision||1))collections.set(g.id,clone(g));
      }else collections.set(g.id,{...clone(g),cardIds:[...new Set([...(old?.cardIds||[]),...g.cardIds])]});
    }
    result.collections=[...collections.values()];
    result.revision=Math.max(previous.revision||1,incoming.revision||1);return result;
  }
  return {fresh,active,normalize,capture,activate,upsert,mergeLibrary,sessionFor,levelSelection};
})();
