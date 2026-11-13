const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const {IDBFactory}=require('fake-indexeddb');
const fixture=JSON.parse(fs.readFileSync(__dirname+'/sample-catalog.json'));
const source=__dirname+'/../app/dist/';
const clone=x=>JSON.parse(JSON.stringify(x));
let passed=0;async function test(name,fn){await fn();console.log('PASS '+name);passed++;}
function harness({db=new IDBFactory(),legacy={}}={}){
 const context={console,structuredClone,setTimeout,clearTimeout,queueMicrotask,URL,AbortController,indexedDB:db,localStorage:{getItem:key=>legacy[key]===undefined?null:JSON.stringify(legacy[key])},window:{}};
 vm.createContext(context);for(const file of ['catalog.js','learning-groups.js','device-store.js','sync-service.js'])vm.runInContext(fs.readFileSync(source+file,'utf8'),context);
 return {context,db,...vm.runInContext('({PC,LG:LearningGroups,store:DeviceStore,sync:SyncService})',context)};
}
(async()=>{
 const lib=fixture.libraries.find(l=>l.id==='zh-hant'),pn=lib.collections[0],k1=lib.collections[1];
 await test('public sample ranges remain independent (test fixture, not curriculum)',()=>{assert.equal(pn.cardIds.length,12);assert.equal(k1.cardIds.length,15);});
 await test('legacy selected range migrates; PN and K1 remain independent',async()=>{
  const t=harness({legacy:{'pocket-cards:v1:zh-hant':{plan:{ids:pn.cardIds.slice(0,2)},session:{ids:pn.cardIds.slice(0,2),index:1}}}});let s=await t.store.load(fixture);
  assert.equal(s.device.states['zh-hant'].groups.length,3);assert.equal(s.device.states['zh-hant'].groups[0].session.index,1);
  await t.store.chooseGroup('zh-hant','source-'+pn.id);await t.store.remember('zh-hant','source-'+pn.id,pn.cardIds[5]);
  await t.store.chooseGroup('zh-hant','source-'+k1.id);await t.store.remember('zh-hant','source-'+k1.id,k1.cardIds[2]);
  s=await t.store.chooseGroup('zh-hant','source-'+pn.id);assert.equal(s.device.states['zh-hant'].session.index,5);
  const reboot=harness({db:t.db});s=await reboot.store.load(fixture);assert.equal(s.device.states['zh-hant'].session.index,5);assert.equal(s.device.states['zh-hant'].groups.find(g=>g.sourceCollectionId===k1.id).session.index,2);
 });
 await test('saved selection and language survive sync; update does not select new cards',async()=>{
  const t=harness();await t.store.load(fixture);let s=await t.store.saveGroup('zh-hant',{name:'PN 選卡',ids:pn.cardIds.slice(0,3)});const g=s.device.states['zh-hant'].activeGroupId;
  await t.store.remember('zh-hant',g,pn.cardIds[1]);await t.store.chooseLibrary('english');s=await t.store.applyCatalog(fixture);
  assert.equal(s.device.activeLibraryId,'english');const group=s.device.states['zh-hant'].groups.find(x=>x.id===g);assert.equal(group.ids.length,3);assert.equal(group.session.index,1);
 });
 await test('PN then K1 imports merge by ID instead of overwriting',async()=>{
  const t=harness();await t.store.load({...clone(fixture),libraries:fixture.libraries.map(l=>({...l,cards:[],collections:[]}))});
  const subset=c=>({...clone(lib),cards:lib.cards.filter(x=>c.cardIds.includes(x.id)),collections:[c]});await t.store.importLibrary(subset(pn));let s=await t.store.importLibrary(subset(k1));
  assert.equal(s.catalog.libraries.find(x=>x.id===lib.id).cards.length,pn.cardIds.length+k1.cardIds.length);assert.equal(s.device.states[lib.id].groups.length,2);
  s=await t.store.importLibrary(subset(pn));assert.equal(s.device.states[lib.id].groups.length,2);assert.equal(s.catalog.libraries.find(x=>x.id===lib.id).cards.length,pn.cardIds.length+k1.cardIds.length);
 });
 await test('removed current card clamps position; other groups survive',async()=>{
  const t=harness();await t.store.load(fixture);await t.store.remember(lib.id,'source-'+pn.id,pn.cardIds[2]);const changed=clone(fixture);changed.libraries.find(x=>x.id===lib.id).cards=lib.cards.filter(c=>c.id!==pn.cardIds[2]);const s=await t.store.applyCatalog(changed);
  const state=s.device.states[lib.id];assert.equal(state.groups[0].ids.length,pn.cardIds.length-1);assert.equal(state.groups[1].ids.length,k1.cardIds.length);assert.equal(state.groups[0].session.index,2);
 });
 await test('aborted transaction preserves both in-memory and persisted catalog/groups',async()=>{
  const t=harness();await t.store.load(fixture);const before=clone(t.store.current());const db=await t.PC.db(),original=db.transaction.bind(db);db.transaction=(...args)=>{const tx=original(...args);if(args[1]==='readwrite')queueMicrotask(()=>tx.abort());return tx;};
  const changed=clone(fixture);changed.revision++;await assert.rejects(t.store.applyCatalog(changed));assert.deepEqual(clone(t.store.current()),before);
  db.transaction=original;const reopened=harness({db:t.db});const after=await reopened.store.load(fixture);assert.equal(after.catalog.revision,before.catalog.revision);assert.deepEqual(clone(after.device.states),before.device.states);
 });
 await test('invalid imports and empty groups make no changes',async()=>{
  const t=harness();await t.store.load(fixture);const before=clone(t.store.current());await assert.rejects(t.store.importLibrary({...lib,cards:[lib.cards[0],lib.cards[0]]}));await assert.rejects(t.store.saveGroup(lib.id,{name:'PN',ids:[]}));assert.deepEqual(clone(t.store.current()),before);
 });
 await test('backup restore retains current groups and adds conflicting saved group',async()=>{
  const t=harness();let s=await t.store.load(fixture);const backup={version:1,catalog:fixture,states:clone(s.device.states)};backup.states[lib.id].groups[0].ids=pn.cardIds.slice(0,2);s=await t.store.restore(backup);assert.equal(s.device.states[lib.id].groups.length,3);assert.equal(s.device.states[lib.id].groups[0].ids.length,pn.cardIds.length);assert.equal(s.device.states[lib.id].groups[2].ids.length,2);
 });
 await test('rapid serialized position and group changes preserve both positions',async()=>{
  const t=harness();await t.store.load(fixture);await Promise.all([t.store.remember(lib.id,'source-'+pn.id,pn.cardIds[3]),t.store.chooseGroup(lib.id,'source-'+k1.id),t.store.remember(lib.id,'source-'+k1.id,k1.cardIds[4])]);const s=t.store.current().device.states[lib.id];assert.equal(s.groups[0].session.index,3);assert.equal(s.groups[1].session.index,4);
 });
 await test('transport: first discovery, remembered connection, changed IP, offline',async()=>{
  const t=harness();let discoveries=0,requests=0,offline=false,failOld=false;const code='PC1|http://192.168.1.2:8765|'+'a'.repeat(24);
  t.context.window.PocketCardsAndroid={discoverComputer(id){discoveries++;queueMicrotask(()=>t.context.window.pocketCardsConnectionResult(offline?{requestId:id,ok:false,error:'offline'}:{requestId:id,ok:true,app:'pocket-cards',connectionCode:code,serverId:'a'.repeat(20)}));},syncLibraries(value,id){requests++;queueMicrotask(()=>t.context.window.pocketCardsSyncResult(offline||failOld&&value!==code?{requestId:id,ok:false,error:'offline'}:{requestId:id,ok:true,catalog:fixture}));}};
  const first=await t.sync.sync(null);assert.equal(discoveries,1);await t.sync.sync(first.connection);assert.equal(discoveries,1);failOld=true;await t.sync.sync({code:code.replace('1.2','1.3')});assert.equal(discoveries,2);offline=true;await assert.rejects(t.sync.sync(first.connection));assert.equal(discoveries,3);assert(requests>=4);
 });
 await test('picture setting defaults to hidden and survives sync, language changes, imports and restart',async()=>{
  const t=harness();let s=await t.store.load(fixture);assert.equal(s.device.settings.showPictures,false);
  const states=clone(s.device.states);await t.store.setShowPictures(true);await t.store.chooseLibrary('english');
  await t.store.applyCatalog(fixture);await t.store.importLibrary(lib);
  const reboot=harness({db:t.db});s=await reboot.store.load(fixture);assert.equal(s.device.settings.showPictures,true);assert.deepEqual(clone(s.device.states),states);
  const backup={version:1,catalog:fixture,states:clone(s.device.states)};
  s=await reboot.store.restore(backup);assert.equal(s.device.settings.showPictures,true);
  s=await reboot.store.restore({...backup,settings:{showPictures:false}});assert.equal(s.device.settings.showPictures,false);
 });
 await test('upgrade without picture settings retains groups; failed setting save rolls back',async()=>{
  const t=harness();let s=await t.store.load(fixture);const db=await t.PC.db(),old=clone(s.device);delete old.settings;
  await new Promise((resolve,reject)=>{const tx=db.transaction('store','readwrite');tx.objectStore('store').put(old,'device-v1');tx.oncomplete=resolve;tx.onabort=reject;});
  const upgraded=harness({db:t.db});s=await upgraded.store.load(fixture);assert.equal(s.device.settings.showPictures,false);assert.deepEqual(clone(s.device.states),old.states);
  const upgradedDB=await upgraded.PC.db(),original=upgradedDB.transaction.bind(upgradedDB);
  upgradedDB.transaction=(...args)=>{const tx=original(...args);if(args[1]==='readwrite')queueMicrotask(()=>tx.abort());return tx;};
  await assert.rejects(upgraded.store.setShowPictures(true));assert.equal(upgraded.store.current().device.settings.showPictures,false);
  upgradedDB.transaction=original;await assert.rejects(upgraded.store.setShowPictures('true'));
 });
 await test('random rounds contain every selected card exactly once and differ from previous order',()=>{
  const {LG}=harness();let seed=126;const random=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
  for(const length of [1,2,3,pn.cardIds.length]){
   const group={ids:pn.cardIds.slice(0,length),session:null},original=[...group.ids];
   for(let round=0;round<30;round++){
    const previous=group.session?.ids||group.ids;const session=LG.sessionFor(group,{restart:true,random});
    assert.deepEqual([...session.ids].sort(),[...original].sort());assert.equal(new Set(session.ids).size,length);assert.equal(session.index,0);
    if(length>1)assert.notDeepEqual([...session.ids],[...previous]);
    group.session=session;
   }
   assert.deepEqual(group.ids,original);
  }
 });
 await test('random order and current card survive switching, sync, imports and restart',async()=>{
  const t=harness();await t.store.load(fixture);const id='source-'+pn.id;
  let s=await t.store.beginLesson(lib.id,id,{random:()=>0});const order=[...s.device.states[lib.id].groups[0].session.ids];
  await t.store.remember(lib.id,id,order[5]);await t.store.chooseGroup(lib.id,'source-'+k1.id);await t.store.beginLesson(lib.id,'source-'+k1.id);
  await t.store.applyCatalog(fixture);await t.store.importLibrary(lib);
  const reboot=harness({db:t.db});await reboot.store.load(fixture);await reboot.store.chooseGroup(lib.id,id);s=await reboot.store.beginLesson(lib.id,id);
  assert.deepEqual([...s.device.states[lib.id].session.ids],order);assert.equal(s.device.states[lib.id].session.index,5);
  s=await reboot.store.beginLesson(lib.id,id,{restart:true});assert.notDeepEqual([...s.device.states[lib.id].session.ids],order);assert.equal(s.device.states[lib.id].session.index,0);
 });
 await test('edited selection starts a fresh random round; deletion prunes order without mixing groups',async()=>{
  const t=harness();await t.store.load(fixture);const id='source-'+pn.id;
  await t.store.beginLesson(lib.id,id);await t.store.saveGroup(lib.id,{id,name:'PN',ids:pn.cardIds.slice(0,3)});
  let s=await t.store.beginLesson(lib.id,id,{random:()=>0});const order=[...s.device.states[lib.id].session.ids];
  assert.equal(order.length,3);await t.store.remember(lib.id,id,order[1]);
  const changed=clone(fixture);changed.libraries[0].cards=changed.libraries[0].cards.filter(c=>c.id!==order[0]);
  await t.store.applyCatalog(changed);s=await t.store.beginLesson(lib.id,id);assert.deepEqual([...s.device.states[lib.id].session.ids],order.slice(1));assert.equal(s.device.states[lib.id].session.index,0);assert.equal(s.device.states[lib.id].groups[1].ids.length,k1.cardIds.length);
 });
 console.log(`${passed} architecture regressions passed`);
})().catch(e=>{console.error(e);process.exitCode=1;});
