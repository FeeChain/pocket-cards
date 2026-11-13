const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=__dirname+'/../app/dist/';
const fixture=JSON.parse(fs.readFileSync(__dirname+'/sample-catalog.json'));
function nodes(){const map=new Map();return {querySelector(key){if(!map.has(key))map.set(key,{textContent:'',value:'',innerHTML:'',classList:{add(){},remove(){}},addEventListener(){},close(){}});return map.get(key);},addEventListener(){}};}
(async()=>{
 // Exercise the actual editor save function with a failed / successful illustration.
 const admin=fs.readFileSync(root+'admin.js','utf8');const save=admin.slice(admin.indexOf('async function saveCard('),admin.indexOf("area.addEventListener('input'"));
 for(const failure of [true,false]){
  const lib=structuredClone(fixture.libraries[0]),id=lib.cards[0].id,events=[],document=nodes();document.querySelector('#word').value=lib.cards[0].word;
  const ctx={document,busy:false,currentId:id,picture:'',aiInfo:{available:true},structuredClone,convertWord:x=>x,inferKind:()=> 'word',library:()=>lib,setBusy:x=>ctx.busy=x,render(){ctx.picture=lib.cards.find(c=>c.id===id).image;},toast(){},persist:async next=>{events.push('persist');Object.assign(lib,next);},makePicture:async()=>{events.push('draw');if(failure)throw Error('offline');return fixture.libraries[0].cards[0].image;}};
  ctx.generatedCredits=new Map([[fixture.libraries[0].cards[0].image,'Z-Image Turbo · local test provenance']]);
  ctx.textOnlyWords=new Set();
  vm.createContext(ctx);vm.runInContext(save,ctx);await ctx.saveCard({preventDefault(){}});assert.equal(events[0],'persist');assert.equal(lib.cards[0].word,fixture.libraries[0].cards[0].word);assert.equal(ctx.busy,false);
  if(failure){assert.equal(lib.cards[0].image,'');assert(document.querySelector('#form-error').textContent.includes('字詞已保存'));assert.deepEqual(events,['persist','draw']);}else{assert.deepEqual(events,['persist','draw','persist']);assert(lib.cards[0].image);assert.equal(lib.cards[0].imageCredit,'Z-Image Turbo · local test provenance');}
 }
 console.log('PASS editor persists text before AI; failure preserves text; success saves picture');
 const source=fs.readFileSync(root+'app.js','utf8').split('(async()=>{try{const response=')[0];
 for(const view of ['edit','study']){
  const document=nodes(),events=[];let release;const ctx={document,console,setTimeout,clearTimeout,queueMicrotask,window:{scrollTo(){}},location:{hostname:'localhost'},LearningGroups:{active:()=>null},DeviceStore:{applyCatalog:async()=>{events.push('applied');return ctx.initial;}},SyncService:{sync:()=>new Promise(r=>release=r)}};
  ctx.initial={catalog:fixture,device:{activeLibraryId:'zh-hant',states:{'zh-hant':{groups:[]}}}};
  vm.createContext(ctx);vm.runInContext(source,ctx);vm.runInContext(`snapshot=initial;screen='${view}';draft={name:'PN',ids:['${fixture.libraries[0].cards[0].id}']};`,ctx);
  const run=ctx.synchronize({automatic:true});release({catalog:fixture,connection:null});await run;assert.equal(events.length,0);assert.equal(vm.runInContext('draft.name',ctx),'PN');assert(vm.runInContext('pendingSync!==null',ctx));await ctx.goHome();assert.deepEqual(events,['applied']);
 }
 console.log('PASS downloaded sync waits until editing/study ends; draft survives');
 for(const showPictures of [false,true]){
  const document=nodes(),lib=fixture.libraries[0],group={id:'pn-test',name:'PN',ids:lib.cards.slice(0,2).map(c=>c.id),session:null};
  const ctx={document,console,setTimeout,clearTimeout,queueMicrotask,window:{scrollTo(){}},location:{hostname:'localhost'},DeviceStore:{
   beginLesson:async(libId,groupId,options={})=>{group.session=ctx.LG.sessionFor(group,{...options,random:()=>0});return ctx.initial;},
   remember:async(libId,groupId,cardId)=>{group.session.index=group.session.ids.indexOf(cardId);return ctx.initial;}
  }};
  ctx.initial={catalog:fixture,device:{activeLibraryId:lib.id,settings:{showPictures},states:{[lib.id]:{groups:[group],activeGroupId:group.id}}}};
  vm.createContext(ctx);vm.runInContext(fs.readFileSync(root+'learning-groups.js','utf8'),ctx);ctx.LG=vm.runInContext('LearningGroups',ctx);vm.runInContext(source,ctx);vm.runInContext('snapshot=initial',ctx);
  await ctx.startLesson();assert.equal(vm.runInContext('lesson.hidden',ctx),!showPictures);
  vm.runInContext('lesson.hidden=!lesson.hidden',ctx);await ctx.turn(1);assert.equal(vm.runInContext('lesson.hidden',ctx),!showPictures);
  vm.runInContext('lesson.hidden=!lesson.hidden',ctx);await ctx.turn(-1);assert.equal(vm.runInContext('lesson.hidden',ctx),!showPictures);
  await ctx.goHome();await ctx.startLesson();assert.equal(vm.runInContext('lesson.hidden',ctx),!showPictures);
  const firstOrder=[...group.session.ids];await ctx.turn(1);await ctx.turn(1);
  assert.notDeepEqual([...group.session.ids],firstOrder);assert.equal(vm.runInContext('lesson.index',ctx),0);assert.equal(vm.runInContext('lesson.hidden',ctx),!showPictures);
 }
 console.log('PASS picture default applies on entry, next/previous card, reopening and new random round; reveal is temporary');
})().catch(e=>{console.error(e);process.exitCode=1;});
