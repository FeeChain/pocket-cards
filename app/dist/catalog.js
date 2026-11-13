'use strict';
/* Shared data contract. Library contents never depend on a particular UI. */
const PC = (() => {
  const validId = value => typeof value==='string' && /^[a-zA-Z0-9_-]{1,64}$/.test(value) && !['__proto__','prototype','constructor'].includes(value);
  function library(raw) {
    if(!raw || raw.version!==1 || !validId(raw.id))throw Error('字庫 ID 或版本格式不正確。');
    if(typeof raw.title!=='string'||!raw.title.trim()||raw.title.length>80)throw Error('字庫需要名稱（最多 80 字）。');
    if(!Array.isArray(raw.cards)||raw.cards.length>12000)throw Error('每套字庫最多 12,000 張字卡。');
    const seen=new Set();
    const cards=raw.cards.map((card,index)=>{
      if(!card||!validId(card.id)||seen.has(card.id))throw Error(`第 ${index+1} 張字卡 ID 無效或重複。`);
      if(typeof card.word!=='string'||!card.word.trim()||[...card.word.trim()].length>120)throw Error(`第 ${index+1} 張字卡須有 1–120 字。`);
      seen.add(card.id);
      const picture=typeof card.image==='string'?card.image:'';
      if(picture.length>1200000)throw Error('圖片過大，請縮小後再匯入。');
      if(picture&&!/^(images\/[a-zA-Z0-9_-]+\.(svg|png|jpg|jpeg|webp)|data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+)$/.test(picture))throw Error('圖片格式不支援。');
      return {id:card.id,word:card.word.trim(),kind:card.kind==='sentence'?'sentence':'word',theme:typeof card.theme==='string'?card.theme.trim().slice(0,40)||'其他':'其他',image:picture,source:typeof card.source==='string'?card.source.slice(0,300):'',...(card.imageStatus==='text-only'?{imageStatus:'text-only'}:{}),...(typeof card.imageCredit==='string'?{imageCredit:card.imageCredit.slice(0,600)}:{})};
    });
    const collectionIds=new Set(),cardIds=new Set(cards.map(c=>c.id));
    const collections=(Array.isArray(raw.collections)?raw.collections:[]).map(group=>{
      if(!group||!validId(group.id)||collectionIds.has(group.id)||typeof group.title!=='string'||!group.title.trim()||group.title.length>40||!Array.isArray(group.cardIds))throw Error('來源組格式不正確。');
      collectionIds.add(group.id);return {id:group.id,title:group.title.trim(),...(group.type==='level'?{type:'level'}:{}),cardIds:[...new Set(group.cardIds.filter(id=>cardIds.has(id)))]};
    });
    if(collections.length>100)throw Error('來源組過多。');
    return {version:1,id:raw.id,title:raw.title.trim(),language:['zh-Hant','zh-Hans','en'].includes(raw.language)?raw.language:'zh-Hant',collections,description:typeof raw.description==='string'?raw.description.slice(0,1000):'',revision:Number.isInteger(raw.revision)?raw.revision:1,updatedAt:typeof raw.updatedAt==='string'?raw.updatedAt:'',cards};
  }
  function catalog(raw) {
    if(!raw||raw.version!==2||!Array.isArray(raw.libraries)||!raw.libraries.length||raw.libraries.length>20)throw Error('同步資料不完整，原有詞庫沒有改動。');
    const libraries=raw.libraries.map(library);
    if(new Set(libraries.map(item=>item.id)).size!==libraries.length)throw Error('詞庫 ID 重複。');
    return {version:2,revision:Number.isInteger(raw.revision)?raw.revision:1,updatedAt:raw.updatedAt||'',libraries};
  }
  let database;
  async function db(){if(database)return database;database=await new Promise((resolve,reject)=>{const request=indexedDB.open('pocket-cards-libraries',1);request.onupgradeneeded=()=>request.result.createObjectStore('store');request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(Error('裝置未能開啟詞庫儲存空間。'));});return database;}
  async function read(){const database=await db();return new Promise((resolve,reject)=>{const request=database.transaction('store').objectStore('store').get('catalog');request.onsuccess=()=>resolve(request.result||null);request.onerror=()=>reject(request.error);});}
  async function write(value){const database=await db();return new Promise((resolve,reject)=>{const transaction=database.transaction('store','readwrite');transaction.objectStore('store').put(value,'catalog');transaction.oncomplete=resolve;transaction.onerror=transaction.onabort=()=>reject(Error('裝置空間不足，舊詞庫仍然保留。'));});}
  function connection(code){const parts=code.trim().split('|');if(parts.length!==3||parts[0]!=='PC1'||!/^https?:\/\//.test(parts[1])||!/^[A-Za-z0-9_-]{20,100}$/.test(parts[2]))throw Error('請貼上電腦管理頁的完整連接碼。');const url=new URL(parts[1]);if(url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw Error('連接碼中的網址不正確。');return {server:url.origin,token:parts[2]};}
  return {library,catalog,read,write,connection,db};
})();
