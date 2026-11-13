'use strict';
let catalog, info, libraryId, currentId=null, picture='', dirty=false, search='', kindFilter='all', saving=false, listPage=0, levelFilter='';
const area=document.querySelector('#admin-app');
const escapeHtml=value=>String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const library=()=>catalog.libraries.find(item=>item.id===libraryId);
const newId=()=> 'card-'+(crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8));
let toastTimer, busy=false, batchRunning=false, stopBatch=false;
let aiInfo={available:false,models:[]};
const generatedCredits=new Map();
const textOnlyWords=new Set();
const toTraditional=OpenCC.Converter({from:'cn',to:'hk'});
const convertWord=value=>library().language==='zh-Hant'?toTraditional(value.trim()):value.trim();
const inferKind=word=>/[。！？.!?]$/.test(word.trim())?'sentence':'word';
function toast(message){const el=document.querySelector('#toast');el.textContent=message;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),3500);}
function mayLeave(){if(busy)return false;return !dirty||confirm('這張字卡還未儲存。確定放棄這次修改？');}
function render(){
  area.innerHTML=`<nav class="library-switch" aria-label="獨立詞庫">${catalog.libraries.map(item=>`<button class="library-option ${item.id===libraryId?'active':''}" data-library="${escapeHtml(item.id)}"><strong>${escapeHtml(item.title)}</strong><small>${item.cards.length} 張字卡</small></button>`).join('')}</nav><div class="admin-layout"><section class="admin-list-panel"><div class="admin-list-tools"><label class="search"><input id="admin-search" placeholder="搜尋詞句" aria-label="搜尋詞句" value="${escapeHtml(search)}"></label><button class="primary" id="add-card">＋ 新增字卡</button><button class="secondary" id="open-batch">批量加入</button></div><div class="admin-subhead"><select hidden class="small-select" id="kind-filter" aria-label="字卡類型"><option value="all">全部類型</option><option value="word">字詞</option><option value="sentence">句子</option></select><select id="level-filter" aria-label="按難度級別查看"><option value="">全部 · 由易到難</option>${library().collections.filter(g=>g.type==='level').map(g=>`<option value="${escapeHtml(g.id)}" ${levelFilter===g.id?'selected':''}>${escapeHtml(g.title)}</option>`).join('')}</select><span id="list-total"></span><button class="text-button" id="export-library">匯出這套詞庫</button></div><div class="admin-cards" id="admin-cards"></div><p class="admin-summary">每次儲存都會寫入電腦，並留下修改前的備份。<br><span class="save-status">目前版本 ${library().revision}</span> · 手機與電腦在同一 Wi-Fi，打開 App 就會同步。</p></section><section class="editor-panel" id="editor"></section></div>`;
  document.querySelector('#kind-filter').value=kindFilter;
  renderRows();renderEditor();
}
function renderRows(){
  const selectedLevel=library().collections?.find(g=>g.id===levelFilter),levelIds=selectedLevel?new Set(selectedLevel.cardIds):null;
  const list=library().cards.filter(card=>(!levelIds||levelIds.has(card.id))&&(kindFilter==='all'||card.kind===kindFilter)&&(!search||card.word.toLowerCase().includes(search.toLowerCase())));
  const size=80;listPage=Math.max(0,Math.min(listPage,Math.ceil(list.length/size)-1));
  const start=listPage*size,visible=list.slice(start,start+size);
  document.querySelector('#list-total').textContent=`找到 ${list.length} / ${library().cards.length} 張`;
  document.querySelector('#admin-cards').innerHTML=(list.length?visible.map((card,i)=>`<button class="admin-row ${card.id===currentId?'active':''}" data-edit="${escapeHtml(card.id)}"><img loading="lazy" src="${escapeHtml(card.image||'images/missing.svg')}" alt=""><span class="admin-row-content"><strong lang="${library().language}">${escapeHtml(card.word)}</strong><small>${!card.image?(card.imageStatus==='text-only'?'文字卡':'待配圖'):''}</small></span><span class="row-number">${start+i+1}</span></button>`).join(''):'<div class="empty">這裏沒有字卡。可以新增一張，或換個搜尋條件。</div>')+(list.length>size?`<nav class="list-pages" aria-label="字卡列表分頁"><button class="secondary" id="list-previous" ${listPage===0?'disabled':''}>上一頁</button><span>${start+1}–${start+visible.length} / ${list.length}</span><button class="secondary" id="list-next" ${start+size>=list.length?'disabled':''}>下一頁</button></nav>`:'');
}
function renderEditor(){
  const card=currentId?library().cards.find(item=>item.id===currentId):null;
  if(!card&&currentId!==null)currentId=null;
  picture=card?.image||'';
  document.querySelector('#editor').innerHTML=`<h2>${card?'編輯字卡':'只要輸入詞句'}</h2><form id="card-form"><label>字詞或句子<textarea id="word" maxlength="120" required lang="${library().language}" placeholder="例如：${library().language==='en'?'I see a bird.':'书包、小鸟，或一句短句'}">${escapeHtml(card?.word||'')}</textarea></label><div id="word-preview" class="conversion-preview" aria-live="polite"></div><div class="field-row" hidden><label>類型<select id="card-kind"><option value="auto">自動判斷</option><option value="word">字詞</option><option value="sentence">句子</option></select></label><label>分類（選填）<input id="theme" maxlength="40" value="${escapeHtml(card?.theme||'')}" placeholder="我的字卡" list="themes"></label></div><datalist id="themes">${[...new Set(library().cards.map(item=>item.theme))].map(theme=>`<option value="${escapeHtml(theme)}"></option>`).join('')}</datalist><label>簡筆圖</label><div class="image-editor"><img id="picture-preview" src="${escapeHtml(picture||'images/missing.svg')}" alt="字卡圖片預覽"><div><button type="button" class="secondary" id="generate-picture">${picture?'AI 重新畫一張':'AI 畫一張'}</button><p class="save-note">${picture?'先預覽，滿意後儲存。':'沒有圖片時，儲存會自動配圖。'}</p></div></div><p id="art-progress" class="art-progress" role="status" aria-live="polite"></p><details class="manual-picture"><summary class="text-button">已有圖片／選擇內置插圖</summary><label class="secondary file-label">上傳圖片<input type="file" id="upload-picture" accept="image/png,image/jpeg,image/webp,image/gif"></label><button type="button" class="text-button" id="clear-picture">移除圖片</button><div class="image-options">${info.images.map(image=>`<button type="button" class="image-option ${image===picture?'active':''}" data-image="${escapeHtml(image)}" aria-label="選擇${escapeHtml(image.split('/').pop().split('.')[0])}插圖"><img src="${escapeHtml(image)}" alt=""></button>`).join('')}</div></details><label hidden>備註／來源（選填）<input id="source" maxlength="300" value="${escapeHtml(card?.source||'')}" placeholder="例如：學校字卡、自己整理"></label><p id="form-error" class="form-error" role="alert"></p><div class="editor-actions"><button class="primary" type="submit" id="save-card">儲存字卡</button>${card?'<button class="danger" type="button" id="delete-card">移除</button>':''}</div><p class="save-note">詞句和圖片儲存在電腦，手機同步後可離線學習。修改同一張卡會保留學習進度。</p></form>`;
  document.querySelector('#card-kind').value=card?.kind||'auto';
  document.querySelector('#card-form').addEventListener('submit',saveCard);updateWordPreview();
}
function updateWordPreview(){
  const value=document.querySelector('#word').value,converted=convertWord(value);
  document.querySelector('#word-preview').textContent=library().language==='zh-Hant'?(converted?'繁體入庫：'+converted:'可直接輸入簡體，儲存時自動轉為香港繁體。'):'將儲存在「'+library().title+'」。';
}
function setBusy(value){
  busy=value;
  document.querySelectorAll('#admin-app button,#admin-app input,#admin-app select,#admin-app textarea,#ai-model,#refresh-ai').forEach(el=>el.disabled=value);
  document.querySelectorAll('#batch-dialog input,#batch-dialog select,#batch-dialog textarea,#save-batch,#batch-dialog [data-close]').forEach(el=>el.disabled=value);
}
async function refreshAI(){
  const el=document.querySelector('#ai-status');el.textContent='正在檢查本機 AI…';
  try{
    const response=await fetch('/api/ai-status',{cache:'no-store'});if(!response.ok)throw Error('請重新啟動字卡服務以啟用 AI。');aiInfo=await response.json();
    const select=document.querySelector('#ai-model'),previous=select.value||localStorage.getItem('pocket-cards:art-model');
    select.innerHTML=aiInfo.models.map(model=>`<option value="${escapeHtml(model)}">${escapeHtml(model==='local-z-image-turbo'?'Z-Image Turbo · 本機繪圖（推薦）':model)}</option>`).join('');
    if(aiInfo.defaultModel==='local-z-image-turbo')select.value=aiInfo.defaultModel;else if(aiInfo.models.includes(previous))select.value=previous;else if(aiInfo.defaultModel)select.value=aiInfo.defaultModel;
    el.textContent=aiInfo.available?'本機 AI 已準備好 · 圖片在這部電腦生成':aiInfo.error;
    el.dataset.ready=String(aiInfo.available);
  }catch(error){aiInfo={available:false,models:[]};el.textContent=error.message||'暫時連不上本地 AI。';el.dataset.ready='false';}
}
function rasterize(svg){return new Promise((resolve,reject)=>{
  const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'})),image=new Image();
  image.onload=()=>{try{const canvas=document.createElement('canvas');canvas.width=512;canvas.height=512;const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0,512,512);const pixels=ctx.getImageData(0,0,512,512).data;let visible=0;for(let i=3;i<pixels.length;i+=4)if(pixels[i]>10)visible++;if(visible<150)throw Error('AI 畫出的圖是空白的，請重新畫一張。');resolve(canvas.toDataURL('image/png'));}catch(error){reject(error);}finally{URL.revokeObjectURL(url);}};
  image.onerror=()=>{URL.revokeObjectURL(url);reject(Error('AI 圖片無法顯示，請重新畫一張。'));};image.src=url;
});}
async function makePicture(word){
  if(!aiInfo.available)throw Error('請先準備本機繪圖模型，或打開 Ollama，再點「重新檢查」。');
  const model=document.querySelector('#ai-model').value;if(!model)throw Error('請選擇一個本地模型。');
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),285000);
  const progress=document.querySelector(batchRunning?'#batch-error':'#art-progress'),message=progress.textContent,start=Date.now();
  const elapsed=setInterval(()=>{if(!stopBatch||!batchRunning)progress.textContent=message+'（'+Math.floor((Date.now()-start)/1000)+' 秒）';},1000);
  try{
    const response=await fetch('/api/illustrate',{method:'POST',headers:{'Content-Type':'application/json','X-Admin-Token':info.adminToken},body:JSON.stringify({word,model}),signal:controller.signal});
    const result=await response.json();if(!response.ok)throw Error(result.error||'這次未能畫出圖片。');
    if(result.textOnly){textOnlyWords.add(word);return '';}
    const drawn=result.image||await rasterize(result.svg);
    if(!/^data:image\/(png|webp);base64,[A-Za-z0-9+/=]+$/.test(drawn))throw Error('AI 圖片格式不正確。');
    generatedCredits.set(drawn,result.credit||('Locally generated with '+model));
    return drawn;
  }catch(error){if(error.name==='AbortError')throw Error('本地 AI 等待太久，可稍後重試配圖。');throw error;}
  finally{clearTimeout(timer);clearInterval(elapsed);}
}
async function drawPreview(){
  if(busy)return;const word=convertWord(document.querySelector('#word').value);if(!word){document.querySelector('#form-error').textContent='請先填寫詞句。';return;}
  setBusy(true);document.querySelector('#form-error').textContent='';document.querySelector('#art-progress').textContent='正在為「'+word+'」畫圖…首次載入模型會較慢。';
  try{picture=await makePicture(word);dirty=true;document.querySelector('#picture-preview').src=picture||'images/missing.svg';document.querySelector('#art-progress').textContent=picture?'圖已畫好。滿意後儲存，或再畫一張。':'這個詞保留文字卡，避免圖片誤導。';document.querySelector('#save-card').textContent='儲存字卡';document.querySelector('#generate-picture').textContent='AI 重新畫一張';}
  catch(error){document.querySelector('#form-error').textContent=error.message;document.querySelector('#art-progress').textContent='';}
  finally{setBusy(false);}
}
async function persist(next){
  if(saving)throw Error('正在儲存，請稍候。');saving=true;
  try{
    const response=await fetch('/api/libraries/'+encodeURIComponent(libraryId),{method:'PUT',headers:{'Content-Type':'application/json','X-Admin-Token':info.adminToken},body:JSON.stringify({baseRevision:library().revision,library:next})});
    const result=await response.json();if(!response.ok)throw Error(result.error||'儲存失敗，原有資料仍保留。');
    catalog.libraries[catalog.libraries.findIndex(item=>item.id===libraryId)]=PC.library(result.library);catalog.revision=result.revision;dirty=false;
  }finally{saving=false;}
}
async function saveCard(event){
  event.preventDefault();if(busy)return;setBusy(true);document.querySelector('#form-error').textContent='';
  try{
    const word=convertWord(document.querySelector('#word').value);if(!word)throw Error('請先填寫字詞或句子。');
    if(!currentId&&library().cards.some(card=>card.word===word))throw Error('這個詞句已在詞庫，請選取已有字卡。');
    const old=currentId?library().cards.find(c=>c.id===currentId):null;
    const card={id:currentId||newId(),word,kind:old?.kind||inferKind(word),theme:old?.theme||'其他',image:picture,source:old?.source||'',...(!picture&&old?.imageStatus==='text-only'?{imageStatus:'text-only'}:{}),...(old?.imageCredit&&picture===old.image?{imageCredit:old.imageCredit}:{})};
    if(generatedCredits.has(picture))card.imageCredit=generatedCredits.get(picture);
    if(!picture&&textOnlyWords.has(word))card.imageStatus='text-only';
    const next=structuredClone(library()),index=next.cards.findIndex(c=>c.id===card.id);if(index<0)next.cards.push(card);else next.cards[index]=card;
    await persist(next);currentId=card.id;render();setBusy(true);
    if(!picture&&aiInfo.available&&card.imageStatus!=='text-only'){
      document.querySelector('#art-progress').textContent='字詞已保存，正在配圖…';
      try{const drawn=await makePicture(word),withImage=structuredClone(library()),target=withImage.cards.find(c=>c.id===card.id);target.image=drawn;target.imageCredit=generatedCredits.get(drawn);if(!drawn&&textOnlyWords.has(word))target.imageStatus='text-only';await persist(withImage);picture=drawn;render();toast(drawn?'字詞和圖片已保存，請查看圖片是否合適。':'已保存為文字卡。');}
      catch(error){document.querySelector('#form-error').textContent='字詞已保存。配圖未完成，可稍後點「AI 畫一張」重試。';}
    }else toast(picture?'字卡已保存。':'字詞已保存，配圖可稍後補上。');
  }catch(error){document.querySelector('#form-error').textContent=error.message;}
  finally{setBusy(false);}
}
area.addEventListener('input',event=>{if(event.target.id==='admin-search'){search=event.target.value;listPage=0;renderRows();}else if(event.target.closest('#card-form')){dirty=true;if(event.target.id==='word')updateWordPreview();}});
area.addEventListener('change',event=>{if(event.target.id==='level-filter'){levelFilter=event.target.value;listPage=0;renderRows();}else if(event.target.id==='kind-filter'){kindFilter=event.target.value;listPage=0;renderRows();}else if(event.target.id==='upload-picture')uploadPicture(event.target);else if(event.target.closest('#card-form'))dirty=true;});
area.addEventListener('click',event=>{
  if(saving||busy)return;
  const button=event.target.closest('button');if(!button)return;
  if(button.dataset.library){if(!mayLeave())return;libraryId=button.dataset.library;currentId=null;dirty=false;search='';kindFilter='all';levelFilter='';listPage=0;render();}
  if(button.id==='list-next'||button.id==='list-previous'){listPage+=button.id==='list-next'?1:-1;renderRows();document.querySelector('#admin-search').scrollIntoView({block:'start'});}
  if(button.dataset.edit){if(!mayLeave())return;currentId=button.dataset.edit;dirty=false;renderRows();renderEditor();}
  if(button.dataset.image){picture=button.dataset.image;dirty=true;document.querySelector('#picture-preview').src=picture;document.querySelectorAll('[data-image]').forEach(item=>item.classList.toggle('active',item.dataset.image===picture));}
  if(button.id==='generate-picture')drawPreview();
  if(button.id==='add-card'){if(!mayLeave())return;currentId=null;dirty=false;renderRows();renderEditor();document.querySelector('#word').focus();}
  if(button.id==='clear-picture'){picture='';dirty=true;document.querySelector('#picture-preview').src='images/missing.svg';}
  if(button.id==='delete-card')document.querySelector('#confirm-dialog').showModal();
  if(button.id==='open-batch'){if(!mayLeave())return;dirty=false;renderEditor();document.querySelector('#batch-error').textContent='';document.querySelector('#batch-results').innerHTML='';updateBatchPreview();document.querySelector('#batch-dialog').showModal();}
  if(button.id==='export-library'){const blob=new Blob([JSON.stringify(library(),null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=libraryId+'-cards.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
});
async function uploadPicture(input){
  const file=input.files[0];if(!file)return;
  try{
    if(!['image/png','image/jpeg','image/webp','image/gif'].includes(file.type)||file.size>10000000)throw Error('請選擇 10 MB 以內的 PNG、JPEG、WebP 或 GIF。');
    const bitmap=await createImageBitmap(file),scale=Math.min(1,640/Math.max(bitmap.width,bitmap.height));
    const canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
    const encoded=canvas.toDataURL('image/webp',.84);if(encoded.length>1200000)throw Error('圖片仍然太大，請選較小的圖片。');
    picture=encoded;dirty=true;document.querySelector('#picture-preview').src=picture;toast('圖片已準備好，記得儲存字卡。');
  }catch(error){document.querySelector('#form-error').textContent=error.message;}finally{input.value='';}
}
document.querySelector('#confirm-delete').addEventListener('click',async()=>{try{const next=structuredClone(library());next.cards=next.cards.filter(card=>card.id!==currentId);await persist(next);currentId=null;document.querySelector('#confirm-dialog').close();render();toast('字卡已移除，修改前的詞庫已備份。');}catch(error){document.querySelector('#confirm-dialog').close();toast(error.message);}});
function batchWords(){return [...new Set(document.querySelector('#batch-words').value.split(/\r?\n/).map(convertWord).filter(Boolean))];}
function updateBatchPreview(){
  const words=batchWords();document.querySelector('#batch-preview').textContent=words.length?`將加入 ${words.length} 個詞句：`+words.slice(0,8).join('、')+(words.length>8?'…':''):library().language==='zh-Hant'?'簡體會先轉繁體，再檢查重複詞。':'每行輸入一個詞句。';
  document.querySelector('#save-batch').textContent=document.querySelector('#batch-ai').checked?'配圖並加入詞庫':'只加入詞句';
}
document.querySelector('#batch-words').addEventListener('input',updateBatchPreview);
document.querySelector('#batch-ai').addEventListener('change',updateBatchPreview);
document.querySelector('#stop-batch').addEventListener('click',()=>{stopBatch=true;document.querySelector('#stop-batch').disabled=true;document.querySelector('#batch-error').textContent='畫完並儲存目前這張後停止，已完成的字卡會保留。';});
document.querySelector('#save-batch').addEventListener('click',async()=>{
  if(busy)return;const error=document.querySelector('#batch-error'),results=document.querySelector('#batch-results');let count=0,failed=[],saveFailed=[];
  try{
    const words=batchWords();if(!words.length)throw Error('請輸入至少一行詞句。');if(words.length>30)throw Error('每批先加入 30 個詞句以內。');if(words.some(word=>[...word].length>120))throw Error('每行最多 120 字。');
    const existing=new Set(library().cards.map(card=>card.word)),pending=words.filter(word=>!existing.has(word));if(!pending.length)throw Error('這些詞句已在詞庫裏，沒有重複加入。');
    const useAI=document.querySelector('#batch-ai').checked,kind=document.querySelector('#batch-kind').value,theme=convertWord(document.querySelector('#batch-theme').value)||'我的字卡';

    batchRunning=true;stopBatch=false;setBusy(true);results.innerHTML='';document.querySelector('#stop-batch').hidden=false;document.querySelector('#stop-batch').disabled=false;
    for(let i=0;i<pending.length;i++){
      if(stopBatch)break;const word=pending[i];error.textContent=`${useAI?'正在畫圖':'正在儲存'} ${i+1} / ${pending.length}：「${word}」`;let drawn='';
      try{
        const next=structuredClone(library()),id=newId();next.cards.push({id,word,kind:kind==='auto'?inferKind(word):kind,theme,image:'',source:''});await persist(next);count++;
        if(useAI&&aiInfo.available){try{drawn=await makePicture(word);const illustrated=structuredClone(library()),target=illustrated.cards.find(c=>c.id===id);target.image=drawn;target.imageCredit=generatedCredits.get(drawn);if(!drawn&&textOnlyWords.has(word))target.imageStatus='text-only';await persist(illustrated);}catch(problem){failed.push(word);}}
        results.insertAdjacentHTML('beforeend',`<div class="batch-result"><img src="${escapeHtml(drawn||'images/missing.svg')}" alt="${escapeHtml(word)}配圖"><span>${escapeHtml(word)}</span><small>已儲存</small></div>`);
      }catch(problem){saveFailed.push(word);results.insertAdjacentHTML('beforeend',`<div class="batch-result failed"><strong>${escapeHtml(word)}</strong><small>${escapeHtml(problem.message)}</small></div>`);if(/另一個頁面|重新載入|正在畫另一/.test(problem.message)){stopBatch=true;break;}}
    }
    error.textContent=`已儲存 ${count} 張。`+(failed.length?`${failed.length} 張圖片未完成，字詞已保存。`:'')+(saveFailed.length?`${saveFailed.length} 張未能保存，已留在輸入框。`:'')+(useAI&&!aiInfo.available?'本地 AI 未連接，可稍後補圖。':'')+(stopBatch?'已停止。':'到手機同步即可使用。');
    const saved=new Set(library().cards.map(card=>card.word));document.querySelector('#batch-words').value=words.filter(word=>!saved.has(word)).join('\n');currentId=null;dirty=false;render();updateBatchPreview();
  }catch(problem){error.textContent=problem.message;}
  finally{batchRunning=false;setBusy(false);document.querySelector('#stop-batch').hidden=true;}
});
document.querySelector('#batch-dialog').addEventListener('cancel',event=>{if(batchRunning)event.preventDefault();});
document.querySelectorAll('[data-close]').forEach(button=>button.addEventListener('click',()=>{if(!busy)button.closest('dialog').close();}));
async function preparePairing(){
  const status=document.querySelector('#pair-status'),image=document.querySelector('#pair-qr'),button=document.querySelector('#refresh-pair');button.disabled=true;image.hidden=true;status.textContent='正在準備連接…';
  try{
    const response=await fetch('/api/pairing',{method:'POST',headers:{'Content-Type':'application/json','X-Admin-Token':info.adminToken},body:'{}'});const result=await response.json();if(!response.ok)throw Error(result.error||'未能準備二維碼。');
    const refreshed=await fetch('/api/admin-info',{cache:'no-store'});if(refreshed.ok)info=await refreshed.json();
    image.src=result.qrImage;image.hidden=false;status.textContent='電腦已準備好。打開同一 Wi-Fi 上的手機 App 即可自動同步。';
    const link=document.querySelector('#phone-download');link.href=result.serverUrl+'/install.html';link.textContent=link.href;
  }catch(error){status.textContent=error.message||'連接準備失敗，請重新開啟口袋字卡。';}finally{button.disabled=false;}
}
function openPairing(){if(!info){toast('請先啟動本機詞庫服務。');return;}document.querySelector('#pair-dialog').showModal();preparePairing();}
document.querySelector('#pair-phone').addEventListener('click',openPairing);
document.querySelector('#refresh-pair').addEventListener('click',preparePairing);
window.addEventListener('beforeunload',event=>{if(dirty||busy){event.preventDefault();event.returnValue='';}});
(async()=>{try{const [a,b]=await Promise.all([fetch('/api/admin-info',{cache:'no-store'}),fetch('/api/catalog',{cache:'no-store'})]);if(!a.ok||!b.ok)throw Error('請在這部電腦使用 http://localhost:8765/admin.html，並用新的 start.command 啟動服務。');info=await a.json();catalog=PC.catalog(await b.json());libraryId=catalog.libraries[0].id;render();refreshAI();if(location.hash==='#phone')openPairing();}catch(error){area.innerHTML=`<div class="empty"><strong>詞庫管理暫時打不開</strong>${escapeHtml(error.message)}</div>`;}})();

document.querySelector('#refresh-ai').addEventListener('click',refreshAI);
document.querySelector('#ai-model').addEventListener('change',event=>localStorage.setItem('pocket-cards:art-model',event.target.value));
