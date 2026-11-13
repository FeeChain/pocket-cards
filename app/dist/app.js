'use strict';
const app=document.querySelector('#app');
const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let snapshot,screen='home',draft=null,lesson=null,pendingSync=null,networkBusy=false,writing=0,lastAttempt=0,notice='離線也可以看字卡',toastTimer;
const library=()=>snapshot.catalog.libraries.find(l=>l.id===snapshot.device.activeLibraryId);
const libraryState=()=>snapshot.device.states[library().id];
const activeGroup=()=>LearningGroups.active(libraryState());
const sessionCards=(lib,group)=>{const byId=new Map(lib.cards.map(c=>[c.id,c]));return group.session.ids.map(id=>byId.get(id)).filter(Boolean);};
const isComputer=()=>!window.PocketCardsAndroid&&['localhost','127.0.0.1','[::1]'].includes(location.hostname);
const orientationButton=()=>'<button class="quiet orientation-toggle" data-action="orientation" aria-label="切換橫直屏"><span class="to-landscape">橫屏</span><span class="to-portrait">直屏</span></button>';
const defaultPictureHidden=()=>snapshot.device.settings?.showPictures!==true;
function openSettings(){
 document.querySelector('#show-pictures').checked=!defaultPictureHidden();
 document.querySelector('#tools-dialog').showModal();
}
const image=card=>card.image?`<img src="${esc(card.image)}" alt="${esc(card.word)}的圖片" draggable="false">`:`<span class="no-picture">${card.imageStatus==='text-only'?'文字卡':'待配圖'}</span>`;
function toast(text){const el=document.querySelector('#toast');el.textContent=text;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),3200);}
function setNotice(text){notice=text;const el=document.querySelector('#connection-status');if(el)el.textContent=text;}
async function action(operation){writing++;try{snapshot=await operation();return true;}catch(e){toast(e.message||'未能保存，原有資料仍保留。');return false;}finally{writing--;if(!writing&&screen==='home'&&pendingSync)queueMicrotask(()=>goHome());}}
function render(){if(!snapshot)return;if(screen==='study')return renderStudy();if(screen==='edit')return renderEditor();renderHome();}
function levelChoices(){
 const levels=(library().collections||[]).filter(g=>g.type==='level');
 return levels.length?`<label class="level-choice">由易到難 · 每級約 100 張<select id="level-choice" aria-label="選擇難度級別"><option value="">選一級開始</option>${levels.map(g=>`<option value="${esc(g.id)}">${esc(g.title)} · ${g.cardIds.length} 張</option>`).join('')}</select></label>`:'';
}
async function selectLevel(id){
 const source=library().collections.find(g=>g.type==='level'&&g.id===id);if(!source)return;
 const choice=LearningGroups.levelSelection(libraryState(),source);
 if(await action(()=>choice.existingId?DeviceStore.chooseGroup(library().id,choice.existingId):DeviceStore.saveGroup(library().id,choice))){render();document.querySelector('.group-actions')?.scrollIntoView({block:'center'});}
}
function renderHome(){
 const lib=library(),state=libraryState(),group=activeGroup();
 app.innerHTML=`<main class="phone-shell"><header class="phone-header"><a class="phone-brand" href="#" aria-label="口袋字卡"><img src="icon.svg" alt="">口袋字卡</a><div class="header-actions">${orientationButton()}<button class="quiet" data-action="sync" ${networkBusy?'disabled':''}>${networkBusy?'同步中…':'同步'}</button><button class="quiet" data-action="tools" aria-label="設定">設定</button></div></header><div class="home-intro"><h1>今天看哪一組？</h1><select id="language" aria-label="詞庫語言">${snapshot.catalog.libraries.map(l=>`<option value="${esc(l.id)}" ${lib.id===l.id?'selected':''}>${esc(l.title)}</option>`).join('')}</select></div><p class="connection-note" id="connection-status" role="status">${esc(notice)}</p>${levelChoices()}<section class="saved-groups" aria-label="已保存的學習組">${state.groups.map(g=>`<button class="group-card ${g.id===state.activeGroupId?'active':''}" data-group="${esc(g.id)}" aria-pressed="${g.id===state.activeGroupId}" aria-label="學習組 ${esc(g.name)}，${g.ids.length} 張"><span><strong>${esc(g.name)}</strong><small>${g.ids.length} 張${g.session?` · 上次看到第 ${g.session.index+1} 張`:''}</small></span><span class="group-check" aria-hidden="true">${g.id===state.activeGroupId?'✓':'›'}</span></button>`).join('')||'<div class="empty-state">先選幾張字卡，保存成一組。<br>之後打開就能接着看。</div>'}</section><button class="new-group" data-action="new-group">＋ 新建學習組</button>${group?`<div class="group-actions"><button class="primary" data-action="start" ${group.ids.length?'':'disabled'}>${group.session?'繼續看卡':'開始看卡'}</button><button class="secondary" data-action="edit-group">編輯這組</button></div>`:''}<p class="home-footer">每輪隨機排序，中途退出可接着看。<br><span>口袋字卡 0.4.6</span>${isComputer()?'<br><a href="admin.html">電腦詞庫管理 ↗</a>':''}</p></main>`;
}
function filteredDraft(){const q=draft.query.trim().toLowerCase();return library().cards.filter(c=>!q||c.word.toLowerCase().includes(q));}
function renderEditor(){
 app.innerHTML=`<main class="phone-shell editor-shell"><header class="editor-header"><button class="quiet" data-action="cancel-edit">取消</button><h1>${draft.id?'編輯學習組':'新建學習組'}</h1><div class="header-actions">${orientationButton()}<button class="quiet strong" data-action="save-group">保存</button></div></header><label class="field-label">組名<input id="group-name" aria-label="學習組名稱" maxlength="40" placeholder="例如：PN、睡前字卡" value="${esc(draft.name)}"></label><label class="field-label">選字卡<input id="word-search" aria-label="搜尋字卡" placeholder="搜尋字詞" value="${esc(draft.query)}"></label><div class="selection-tools"><span id="selected-count"></span><button class="quiet" data-action="select-results">全選目前結果</button><button class="quiet" data-action="clear-draft">清空</button></div><div class="pick-grid" id="pick-grid"></div></main>`;renderPicker();
}
function renderPicker(){const cards=filteredDraft(),selected=new Set(draft.ids),size=80;
 draft.page=Math.max(0,Math.min(draft.page||0,Math.ceil(cards.length/size)-1));
 const start=draft.page*size,visible=cards.slice(start,start+size);
 document.querySelector('#selected-count').textContent=`已選 ${draft.ids.length} 張 · 找到 ${cards.length} 張`;
 document.querySelector('#pick-grid').innerHTML=(visible.map(c=>`<button class="pick-card ${selected.has(c.id)?'picked':''}" data-card="${esc(c.id)}" aria-pressed="${selected.has(c.id)}" aria-label="${selected.has(c.id)?'取消選取':'選取'}${esc(c.word)}"><span lang="${library().language}">${esc(c.word)}</span>${image(c)}<b aria-hidden="true">${selected.has(c.id)?'✓':''}</b></button>`).join('')||'<p class="empty-state">沒有找到這個字詞。</p>')+(cards.length>size?`<nav class="picker-pages" aria-label="字卡列表分頁"><button class="secondary" data-action="pick-previous" ${draft.page===0?'disabled':''}>上一頁</button><span>${start+1}–${start+visible.length} / ${cards.length}</span><button class="secondary" data-action="pick-next" ${start+size>=cards.length?'disabled':''}>下一頁</button></nav>`:'');
}
function renderStudy(){
 const card=lesson.cards[lesson.index];if(!card){goHome();return;}
 const long=[...card.word].length>3,english=lesson.language==='en';
 app.innerHTML=`<main class="reader"><header class="reader-header"><button class="quiet" data-action="back">← 返回</button><strong>${esc(lesson.name)}</strong>${orientationButton()}</header><section class="reader-card" aria-label="字卡 ${esc(card.word)}"><div lang="${lesson.language}" class="reader-word ${long?'long':''} ${english?'english':''}">${esc(card.word)}</div><button class="reader-picture" data-action="picture" aria-label="${lesson.hidden?'顯示圖片':'隱藏圖片'}">${lesson.hidden?'<span>點一下看圖</span>':image(card)}</button></section><nav class="reader-nav" aria-label="翻頁"><button class="secondary" data-action="previous" ${lesson.index===0?'disabled':''}>← 上一張</button><span aria-live="polite">${lesson.index+1} / ${lesson.cards.length}</span><button class="primary" data-action="next">${lesson.index===lesson.cards.length-1?'新一輪 →':'下一張 →'}</button></nav></main>`;
 let start=null;const panel=document.querySelector('.reader-card');panel.addEventListener('pointerdown',e=>start={x:e.clientX,y:e.clientY});panel.addEventListener('pointercancel',()=>start=null);panel.addEventListener('pointerup',e=>{if(!start)return;const dx=e.clientX-start.x,dy=e.clientY-start.y;start=null;if(Math.abs(dx)>55&&Math.abs(dy)<65){lesson.suppressClick=Date.now()+400;turn(dx<0?1:-1);}});
}
async function startLesson(){
 const group=activeGroup(),lib=library();if(writing||!group?.ids.length)return;
 screen='starting';
 if(!await action(()=>DeviceStore.beginLesson(lib.id,group.id))){if(screen==='starting')screen='home';render();return;}
 if(screen!=='starting')return;
 const saved=snapshot.device.states[lib.id].groups.find(g=>g.id===group.id);
 const cards=sessionCards(lib,saved);
 lesson={libraryId:lib.id,groupId:group.id,name:saved.name,language:lib.language,cards,index:saved.session.index,hidden:defaultPictureHidden(),suppressClick:0};
 screen='study';render();window.scrollTo(0,0);
}
async function turn(delta){
 if(writing||!lesson)return;const current=lesson;
 if(delta>0&&current.index===current.cards.length-1){
   if(await action(()=>DeviceStore.beginLesson(current.libraryId,current.groupId,{restart:true}))){
     if(lesson!==current||screen!=='study')return;
     const lib=snapshot.catalog.libraries.find(l=>l.id===current.libraryId),group=snapshot.device.states[lib.id].groups.find(g=>g.id===current.groupId);
     lesson.cards=sessionCards(lib,group);lesson.index=0;lesson.hidden=defaultPictureHidden();renderStudy();
   }
   return;
 }
 const index=Math.max(0,current.index+delta);if(index===current.index)return;
 if(await action(()=>DeviceStore.remember(current.libraryId,current.groupId,current.cards[index].id))){
   if(lesson!==current||screen!=='study')return;
   lesson.index=index;lesson.hidden=defaultPictureHidden();renderStudy();
 }
}
async function goHome(){screen='home';lesson=null;draft=null;if(pendingSync){const update=pendingSync;pendingSync=null;if(await action(()=>DeviceStore.applyCatalog(update.catalog,update.connection)))setNotice('字卡已同步');}render();window.scrollTo(0,0);}
async function synchronize({automatic=false}={}){
 if(networkBusy||!snapshot)return;networkBusy=true;lastAttempt=Date.now();if(screen==='home')render();
 try{const update=await SyncService.sync(snapshot.device.connection,setNotice);if(screen!=='home'||writing){pendingSync=update;setNotice('已下載更新，返回後套用');}else if(await action(()=>DeviceStore.applyCatalog(update.catalog,update.connection)))setNotice('字卡已同步 · 各組選卡保持不變');}
 catch(e){setNotice('離線可用 · 連上家中 Wi-Fi 後可同步');if(!automatic)toast(e.message);}
 finally{networkBusy=false;if(screen==='home')render();}
}
function editGroup(existing){draft=existing?{id:existing.id,name:existing.name,ids:[...existing.ids],query:'',page:0}:{id:null,name:'',ids:[],query:'',page:0};screen='edit';render();window.scrollTo(0,0);}
app.addEventListener('input',e=>{if(e.target.id==='group-name')draft.name=e.target.value;if(e.target.id==='word-search'){draft.query=e.target.value;draft.page=0;renderPicker();}});
app.addEventListener('change',async e=>{if(e.target.id==='level-choice')await selectLevel(e.target.value);if(e.target.id==='language'&&await action(()=>DeviceStore.chooseLibrary(e.target.value)))render();});
app.addEventListener('click',async e=>{
 if(writing)return;
 const group=e.target.closest('[data-group]');if(group){if(await action(()=>DeviceStore.chooseGroup(library().id,group.dataset.group)))render();return;}
 const card=e.target.closest('[data-card]');if(card&&draft){draft.ids=draft.ids.includes(card.dataset.card)?draft.ids.filter(id=>id!==card.dataset.card):[...draft.ids,card.dataset.card];renderPicker();return;}
 const name=e.target.closest('[data-action]')?.dataset.action;
 if(name==='new-group')editGroup(null);
 if(name==='edit-group')editGroup(activeGroup());
 if(name==='cancel-edit'||name==='back')await goHome();
 if(name==='save-group'){const selected=new Set(draft.ids),ids=library().cards.filter(c=>selected.has(c.id)).map(c=>c.id);if(await action(()=>DeviceStore.saveGroup(library().id,{id:draft.id,name:draft.name,ids})))await goHome();}
 if(name==='pick-previous'||name==='pick-next'){draft.page+=name==='pick-next'?1:-1;renderPicker();document.querySelector('#word-search').scrollIntoView({block:'start'});}
 if(name==='select-results'){draft.ids=[...new Set([...draft.ids,...filteredDraft().map(c=>c.id)])];renderPicker();}
 if(name==='clear-draft'){draft.ids=[];renderPicker();}
 if(name==='start')await startLesson();
 if(name==='next')await turn(1);if(name==='previous')await turn(-1);
 if(name==='picture'&&lesson&&Date.now()>=lesson.suppressClick){lesson.hidden=!lesson.hidden;renderStudy();}
 if(name==='sync')await synchronize();
 if(name==='orientation'){
   if(window.PocketCardsAndroid?.toggleOrientation)window.PocketCardsAndroid.toggleOrientation();
   else try{if(!document.fullscreenElement)await document.documentElement.requestFullscreen();await window.screen.orientation.lock(matchMedia('(orientation:landscape)').matches?'portrait':'landscape');}catch{toast('把手機橫放即可橫屏觀看。');}
 }
 if(name==='tools')openSettings();
 if(name==='reload')location.reload();
});
window.pocketCardsBack=()=>{const dialog=document.querySelector('dialog[open]');if(dialog){dialog.close();return true;}if(screen!=='home'){goHome();return true;}return false;};
window.pocketCardsResume=()=>{if(snapshot&&screen==='home'&&Date.now()-lastAttempt>30000)synchronize({automatic:true});};
document.querySelector('#show-pictures').addEventListener('change',async e=>{
 const checkbox=e.target;checkbox.disabled=true;
 try{
   if(await action(()=>DeviceStore.setShowPictures(checkbox.checked)))toast('圖片設定已保存。');
   checkbox.checked=!defaultPictureHidden();
 }finally{checkbox.disabled=false;}
});
document.querySelector('#close-tools').addEventListener('click',()=>document.querySelector('#tools-dialog').close());
function download(name,value){const text=JSON.stringify(value,null,2);if(window.PocketCardsAndroid?.saveJson){window.PocketCardsAndroid.saveJson(name,text);return;}const url=URL.createObjectURL(new Blob([text],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
document.querySelector('#export-groups').addEventListener('click',()=>download('pocket-cards-backup.json',{type:'pocket-cards-device-backup',version:1,catalog:snapshot.catalog,states:snapshot.device.states,settings:snapshot.device.settings}));
document.querySelector('#import-file').addEventListener('change',async e=>{try{
 const file=e.target.files[0];if(!file)return;if(file.size>67108864)throw Error('檔案太大。');const raw=JSON.parse(await file.text());
 if(raw.type==='pocket-cards-device-backup'){if(await action(()=>DeviceStore.restore(raw)))await goHome();}
 else{if(raw.id==='everyday-demo')raw.id='zh-hant';if(await action(()=>DeviceStore.importLibrary(raw)))await goHome();}
 document.querySelector('#tools-dialog').close();
}catch(error){toast(error.message||'檔案未能匯入，原有資料仍保留。');}finally{e.target.value='';}});
app.addEventListener('error',e=>{if(e.target.tagName==='IMG'&&!e.target.dataset.failed){e.target.dataset.failed='1';e.target.src='images/missing.svg';}},true);
document.addEventListener('keydown',e=>{if(screen==='study'&&!document.querySelector('dialog[open]')){if(e.key==='ArrowRight'){e.preventDefault();turn(1);}if(e.key==='ArrowLeft'){e.preventDefault();turn(-1);}if(e.key==='Escape')goHome();}});
(async()=>{try{const response=await fetch('libraries.json');if(!response.ok)throw Error('內置詞庫未能讀取。');snapshot=await DeviceStore.load(await response.json());render();window.PocketCardsAndroid?.ready?.();synchronize({automatic:true});if(!window.PocketCardsAndroid&&'serviceWorker'in navigator&&window.isSecureContext)navigator.serviceWorker.register('sw.js').catch(()=>{});}catch(e){app.innerHTML=`<main class="phone-shell"><h1>暫時未能打開字卡</h1><p>${esc(e.message)}</p><button class="primary" data-action="reload">再試一次</button></main>`;}})();
