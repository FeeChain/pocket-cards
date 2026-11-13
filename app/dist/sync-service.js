'use strict';
/* Transport only: no DOM access, no storage writes, no learning-state mutations. */
const SyncService=(()=>{
  let sequence=Date.now(),pending=new Map(),running=false;
  function nativeRequest(kind,call,timeout){return new Promise((resolve,reject)=>{
    const id=String(++sequence),timer=setTimeout(()=>{pending.delete(id);reject(Error('電腦暫未回應，仍可使用已下載的字卡。'));},timeout);
    pending.set(id,{kind,resolve,reject,timer});try{call(id);}catch(error){clearTimeout(timer);pending.delete(id);reject(error);}
  });}
  function receive(kind,result){const request=pending.get(result.requestId);if(!request||request.kind!==kind)return;clearTimeout(request.timer);pending.delete(result.requestId);result.ok?request.resolve(result):request.reject(Error(result.error||'連不上電腦。'));}
  window.pocketCardsSyncResult=result=>receive('sync',result);
  window.pocketCardsConnectionResult=result=>receive('discover',result);
  async function json(url,options={},timeout=12000){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeout);try{
    const response=await fetch(url,{cache:'no-store',...options,signal:controller.signal});const result=await response.json();if(!response.ok)throw Error(result.error||'電腦未能提供詞庫。');return result;
  }finally{clearTimeout(timer);}}
  async function discover(remembered){
    if(window.PocketCardsAndroid?.discoverComputer)return nativeRequest('discover',id=>window.PocketCardsAndroid.discoverComputer(id,remembered?.serverId||''),15000);
    if(window.PocketCardsAndroid)throw Error('請更新手機 App 後再連接。');
    return json('/api/connect',{},6000);
  }
  async function fetchCatalog(code){const config=PC.connection(code);
    if(window.PocketCardsAndroid?.syncLibraries){
      const result=await nativeRequest('sync',id=>window.PocketCardsAndroid.syncLibraries(code,id),120000);
      if(result.catalogUrl){
        if(!/^\/assets\/sync-[0-9]{1,20}\.json$/.test(result.catalogUrl))throw Error('下載檔案位置不正確，原有詞庫保留。');
        return json(result.catalogUrl,{},120000);
      }
      return result;
    }
    return json(config.server+'/api/sync',{headers:{Authorization:'Bearer '+config.token,'X-PocketCards-Version':'0.4.6'}},120000);
  }
  async function sync(remembered,report=()=>{}){
    if(running)throw Error('正在同步，請稍候。');running=true;
    try{
      let response,connection=remembered;report('正在連接電腦…');
      if(remembered?.code)try{response=await fetchCatalog(remembered.code);}catch{}
      if(!response){report('正在尋找電腦…');const found=await discover(remembered);if(found.app!=='pocket-cards')throw Error('找不到口袋字卡電腦。');PC.connection(found.connectionCode);connection={code:found.connectionCode,serverId:found.serverId||''};report('正在下載字卡…');response=await fetchCatalog(connection.code);}
      return {catalog:PC.catalog(response.catalog),connection};
    }catch(error){if(error.name==='AbortError'||error instanceof TypeError)throw Error('暫時連不上電腦，已有字卡仍可離線使用。');throw error;}
    finally{running=false;}
  }
  return {sync};
})();
