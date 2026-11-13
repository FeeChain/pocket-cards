'use strict';
/* One owner for persistence. Catalog + groups update in the same IDB transaction. */
const DeviceStore=(()=>{
  let catalog,device,queue=Promise.resolve();
  const clone=x=>JSON.parse(JSON.stringify(x));
  const legacy=key=>{try{return JSON.parse(localStorage.getItem(key));}catch{return null;}};
  const current=()=>({catalog,device:clone(device)});
  async function readKey(key){const db=await PC.db();return new Promise((resolve,reject)=>{const r=db.transaction('store').objectStore('store').get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});}
  async function write(nextDevice,nextCatalog){
    const db=await PC.db();return new Promise((resolve,reject)=>{
      const tx=db.transaction('store','readwrite'),store=tx.objectStore('store');
      store.put(nextDevice,'device-v1');
      if(nextCatalog)store.put({catalog:nextCatalog,lastSynced:nextDevice.lastSynced},'catalog');
      tx.oncomplete=resolve;tx.onerror=tx.onabort=()=>reject(Error('手機未能保存，原有字卡和學習組沒有更改。請檢查剩餘空間。'));
    });
  }
  function normalize(raw,nextCatalog){
    const result={schema:1,states:{},settings:{showPictures:raw.settings?.showPictures===true},activeLibraryId:raw.activeLibraryId||nextCatalog.libraries[0].id,lastSynced:raw.lastSynced||'',connection:raw.connection||null};
    for(const lib of nextCatalog.libraries)result.states[lib.id]=LearningGroups.normalize(raw.states?.[lib.id],lib.cards,lib.collections);
    if(!nextCatalog.libraries.some(l=>l.id===result.activeLibraryId))result.activeLibraryId=nextCatalog.libraries[0].id;
    return result;
  }
  function serialized(operation){const next=queue.then(operation);queue=next.catch(()=>{});return next;}
  async function load(fallback){
    const stored=await readKey('catalog'),saved=await readKey('device-v1');catalog=PC.catalog(stored?.catalog||fallback);
    let raw=saved;
    if(!raw){
      const states={};for(const lib of catalog.libraries)states[lib.id]=legacy('pocket-cards:v1:'+lib.id)||(lib.id==='zh-hant'?legacy('pocket-cards:v1:everyday-demo'):null);
      const code=legacy('pocket-cards:connection');raw={states,activeLibraryId:legacy('pocket-cards:active-library'),lastSynced:stored?.lastSynced||'',connection:code?{code,serverId:legacy('pocket-cards:server-id')||''}:null};
    }
    const next=normalize(raw,catalog);await write(next,catalog);device=next;return current();
  }
  function mutate(fn){return serialized(async()=>{const next=clone(device);fn(next);await write(next);device=next;return current();});}
  function applyCatalog(raw,connection){return serialized(async()=>{
    const nextCatalog=PC.catalog(raw),next=normalize(device,nextCatalog);next.lastSynced=new Date().toISOString();if(connection)next.connection=connection;
    await write(next,nextCatalog);catalog=nextCatalog;device=next;return current();
  });}
  function importLibrary(raw){return serialized(async()=>{
    const incoming=PC.library(raw),nextCatalog=clone(catalog),index=nextCatalog.libraries.findIndex(l=>l.id===incoming.id);
    if(index<0)nextCatalog.libraries.push(incoming);else nextCatalog.libraries[index]=LearningGroups.mergeLibrary(nextCatalog.libraries[index],incoming);
    const validated=PC.catalog(nextCatalog),next=normalize(device,validated);next.activeLibraryId=incoming.id;
    await write(next,validated);catalog=validated;device=next;return current();
  });}
  function restore(backup){return serialized(async()=>{
    if(backup.version!==1||!backup.states||typeof backup.states!=='object')throw Error('備份格式不正確。');
    const incoming=PC.catalog(backup.catalog),merged=clone(catalog);
    for(const lib of incoming.libraries){const i=merged.libraries.findIndex(l=>l.id===lib.id);if(i<0)merged.libraries.push(lib);else merged.libraries[i]=LearningGroups.mergeLibrary(merged.libraries[i],lib);}
    const validated=PC.catalog(merged),next=normalize(device,validated);
    if(typeof backup.settings?.showPictures==='boolean')next.settings.showPictures=backup.settings.showPictures;
    for(const lib of incoming.libraries){
      const restored=LearningGroups.normalize(backup.states[lib.id],lib.cards,lib.collections),target=next.states[lib.id];
      for(const group of restored.groups){
        const same=target.groups.find(g=>g.id===group.id);
        if(same&&same.name===group.name&&JSON.stringify(same.ids)===JSON.stringify(group.ids))continue;
        const addition=clone(group),base=addition.id;let n=2;while(target.groups.some(g=>g.id===addition.id))addition.id=base+'-'+n++;
        const title=addition.name;n=2;while(target.groups.some(g=>g.name===addition.name))addition.name=title+' '+n++;
        if(target.groups.length>=100)throw Error('還原後學習組超過 100 組，沒有更改原有資料。');target.groups.push(addition);
      }
      for(const [id,value] of Object.entries(restored.progress))if(!target.progress[id])target.progress[id]=value;
    }
    await write(next,validated);catalog=validated;device=next;return current();
  });}
  const chooseLibrary=id=>mutate(next=>{if(!catalog.libraries.some(l=>l.id===id))throw Error('找不到詞庫。');next.activeLibraryId=id;});
  const setShowPictures=value=>mutate(next=>{
    if(typeof value!=='boolean')throw Error('圖片設定格式不正確。');
    next.settings.showPictures=value;
  });
  const chooseGroup=(libId,id)=>mutate(next=>{next.states[libId]=LearningGroups.activate(next.states[libId],id);});
  const saveGroup=(libId,group)=>mutate(next=>{
    const allowed=new Set(catalog.libraries.find(l=>l.id===libId).cards.map(c=>c.id));
    next.states[libId]=LearningGroups.upsert(next.states[libId],{...group,ids:group.ids.filter(id=>allowed.has(id))});
  });
  const beginLesson=(libId,groupId,options={})=>mutate(next=>{
    const state=next.states[libId],group=state?.groups.find(g=>g.id===groupId);
    if(!group)throw Error('找不到這個學習組。');
    group.session=LearningGroups.sessionFor(group,options);
    if(state.activeGroupId===groupId)state.session=clone(group.session);
  });
  const remember=(libId,groupId,cardId)=>mutate(next=>{
    const state=next.states[libId],group=state.groups.find(g=>g.id===groupId);if(!group||!group.ids.includes(cardId))return;
    const selected=new Set(group.ids);
    const complete=group.session?.ids.length===group.ids.length&&group.session.ids.every(id=>selected.has(id));
    const ids=complete?[...group.session.ids]:[...group.ids];
    group.session={ids,index:ids.indexOf(cardId),answers:{},done:false,randomized:complete&&group.session.randomized===true};
    if(state.activeGroupId===groupId)state.session=clone(group.session);
  });
  return {load,current,applyCatalog,importLibrary,chooseLibrary,chooseGroup,saveGroup,remember,restore,setShowPictures,beginLesson};
})();
