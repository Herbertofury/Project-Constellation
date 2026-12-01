const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const DIR=path.join(__dirname,'../browser-companion');
function event(){const listeners=[];return {addListener(fn){listeners.push(fn)},emit(...args){listeners.forEach(f=>f(...args))},listeners};}
const clone=x=>JSON.parse(JSON.stringify(x));
async function boot(existing={}) {
 let clock=Date.now(), nextId=1;
 const db=existing.db||{},tabs=existing.tabs||new Map(),actions=[],alarms=new Map(),timers=new Map();
 if(existing.explicitPreference!==false&&!Object.hasOwn(db,'pcx.taskRecovery.v1.config'))db['pcx.taskRecovery.v1.config']={enabled:existing.enabled??true,allowContinuation:true};
 let snap=()=>({url:'https://chatgpt.com/schedules',recognized:true,tasks:[],explicitEmpty:true});
 let act=()=>({ok:true});
 const api={db,tabs,actions,alarms,timers,advance(ms){clock+=ms},setSnapshot(fn){snap=fn},setAction(fn){act=fn}};
 const storage={async get(keys){const out={};for(const k of Array.isArray(keys)?keys:[keys]) if(db[k]!==undefined)out[k]=clone(db[k]);return out},async set(v){Object.assign(db,clone(v));if(api.afterWrite)api.afterWrite(v)},async setAccessLevel(){}};
 const chrome={storage:{local:storage},alarms:{onAlarm:event(),async get(k){return alarms.get(k)},async create(k,v){alarms.set(k,v)},async clear(k){alarms.delete(k)}},
 runtime:{id:'fixture',onStartup:event(),onInstalled:event(),onMessage:event(),getURL:p=>'chrome-extension://fixture/'+p},
 tabs:{onUpdated:event(),async get(id){if(!tabs.has(id))throw Error('closed');return clone(tabs.get(id))},async create(v){while(tabs.has(nextId))nextId++;const tab={id:nextId++,status:'complete',...v};tabs.set(tab.id,tab);return clone(tab)},async remove(id){tabs.delete(id)},async reload(id){api.reloads=(api.reloads||0)+1},async sendMessage(id,m){
  if(m.type==='PCX_RECOVERY_INSPECT') return clone(await snap(id,m));
  if(m.type==='PCX_RECOVERY_SCAN_MORE'){api.scanCalls=(api.scanCalls||0)+1;return api.moreResult||{status:'END_OF_VISIBLE_LIST'};}
  if(m.type==='PCX_RECOVERY_ACT'){actions.push({id,action:m.action,active:m.active,db:clone(db)});return act(id,m)}
 }},scripting:{async executeScript(){}},action:{async setBadgeText(){}}};
 class ClockDate extends Date {constructor(...a){super(...(a.length?a:[clock]))}static now(){return clock}}
 const ctx=vm.createContext({chrome,console,URL,Date:ClockDate,Promise,setTimeout(fn,ms){const id=timers.size+1;timers.set(id,{fn,ms});return id},clearTimeout(id){timers.delete(id)}});
 vm.runInContext(fs.readFileSync(path.join(DIR,'core.js'),'utf8'),ctx);
 const source=fs.readFileSync(path.join(DIR,'background.js'),'utf8').replace("import './core.js';",'').replace('import.meta.url',"'chrome-extension://fixture/background.js'");
 vm.runInContext(source+'\nglobalThis.TEST={kick,load,ensureAlarm};',ctx);
 api.C=ctx.PCXTaskRecoveryCore;api.chrome=chrome;api.run=reason=>ctx.TEST.kick(reason||'test');api.state=()=>ctx.TEST.load();
 api.message=m=>new Promise(resolve=>chrome.runtime.onMessage.emit(m,{id:'fixture',url:'chrome-extension://fixture/popup.html'},resolve));
 api.contentMessage=(m,id)=>new Promise(resolve=>chrome.runtime.onMessage.emit(m,{id:'fixture',frameId:0,tab:tabs.get(id),url:tabs.get(id)?.url},resolve));
 await ctx.TEST.ensureAlarm();return api;
}
const T='Minecraft Mod Catalogue Updater';
function task(id='a',title=T){return {title,id,runId:'r1',attention:true,fingerprint:id+'f',openAction:{token:id+'open',kind:'open-followup'}};}
const base={url:'https://chatgpt.com/schedules',recognized:true,tasks:[]};
function script(api,taskValue=task()){
 api.setSnapshot((id,msg)=>msg.active?{...base,bound:true,tasks:[taskValue],fingerprint:'resume-f',action:{kind:'resume',token:'resume'}}:{...base,tasks:[taskValue]});
}
test('startup schedules only a one-shot alarm inside its finite observation lease',async()=>{const a=await boot();await a.run('startup');assert.equal(a.alarms.size,1);const alarm=[...a.alarms.values()][0];assert.equal(alarm.periodInMinutes,undefined);assert.ok(alarm.when>Date.now());});
test('Follow-up intent is persisted before the click',async()=>{const a=await boot();script(a);await a.run();assert.equal(a.actions.length,1);const sent=a.actions[0];assert.equal(sent.action.kind,'open-followup');const record=Object.values(sent.db[a.C.KEY].incidents)[0];assert.equal(Object.values(record.actions)[0].status,'INTENT_PERSISTED')});
test('simultaneous wake-ups are single-flight',async()=>{const a=await boot();script(a);await Promise.all([a.run(),a.run(),a.run()]);assert.equal(a.actions.filter(x=>x.action.kind==='open-followup').length,1)});
test('same run resumes once, does not create another task',async()=>{const a=await boot();script(a);await a.run();await a.run();await a.run();assert.equal(a.actions.filter(x=>x.action.kind==='resume').length,1);assert.equal(a.actions.filter(x=>x.action.kind==='open-followup').length,1)});
test('unknown click receipt does not cause blind replay',async()=>{const a=await boot();script(a);a.setAction(()=>{throw Error('lost receipt')});await a.run();await a.run();await a.run();assert.equal(a.actions.filter(x=>x.action.kind==='open-followup').length,1);assert.equal(a.actions.filter(x=>x.action.kind==='resume').length,1)});
test('security-blocked session is revisited after legitimate consent changes',async()=>{const a=await boot();let gated=true;
 a.setSnapshot((id,m)=>m.active?{...base,bound:true,approval:gated,tasks:[task()],fingerprint:'r',action:{kind:'resume',token:'r'}}:{...base,tasks:[task()]});
 await a.run();await a.run();assert.equal(a.actions.length,1);gated=false;await a.run();assert.equal(a.actions.filter(x=>x.action.kind==='resume').length,1);
});
test('one blocked run does not stop another independent task',async()=>{const a=await boot();const tasks=[task('a'),task('b','Minecraft Catalogue Librarian')];
 a.setSnapshot((id,m)=>m.active?{...base,bound:true,approval:m.active.id==='a',tasks,action:null}:{...base,tasks});
 await a.run();await a.run();assert.equal(a.actions.filter(x=>x.action.kind==='open-followup').length,2);assert.equal(a.actions[1].active.id,'b');
});
test('pause between write-ahead and click prevents the click',async()=>{const a=await boot();script(a);a.afterWrite=v=>{if(Object.values(v[a.C.KEY]?.incidents||{}).some(i=>Object.keys(i.actions||{}).length))a.db[a.C.KEY+'.config']={enabled:false}};
 await a.run();assert.equal(a.actions.length,0);
});
test('browser/service worker restart preserves action deduplication',async()=>{const a=await boot();script(a);await a.run();await a.run();const b=await boot({db:clone(a.db),tabs:a.tabs});script(b);await b.run();assert.equal(b.actions.length,0)});
test('a missing task selector is not certified healthy',async()=>{const a=await boot();a.setSnapshot(()=>({...base,recognized:false}));await a.run();assert.equal((await a.state()).status,'UI_UNRECOGNIZED');assert.equal(a.actions.length,0)});
test('signed-out state does not create one tab on every check',async()=>{const a=await boot();a.setSnapshot(()=>({...base,auth:true}));await a.run();await a.run();await a.run();assert.equal(a.tabs.size,1);assert.equal(a.actions.length,0)});
test('a running conversation is retained and never navigated away',async()=>{const a=await boot();script(a);await a.run();const first=[...a.tabs.values()][0];a.tabs.set(first.id,{...first,url:'https://chatgpt.com/c/run1'});
 a.setSnapshot((id,m)=>m.active?{...base,url:'https://chatgpt.com/c/run1',bound:true,running:true}:{...base,tasks:[task()]});await a.run();assert.equal(a.tabs.get(first.id).url,'https://chatgpt.com/c/run1');assert.equal((await a.state()).sessions[first.id].status,'RUNNING_OBSERVED');
});
test('user navigated conversation is not commandeered',async()=>{const a=await boot();script(a);await a.run();let s=await a.state();const id=Number(Object.keys(s.sessions)[0]);s.sessions[id].conversationUrl='https://chatgpt.com/c/run1';a.db[a.C.KEY]=clone(s);a.tabs.set(id,{id,status:'complete',url:'https://chatgpt.com/c/user-chat'});await a.run();assert.equal(a.tabs.get(id).url,'https://chatgpt.com/c/user-chat');assert.equal((await a.state()).sessions[id].status,'USER_NAVIGATED_TO_ANOTHER_RUN');assert.equal((await a.state()).sessions[id].detached,true);});
test('configuration change removes only the owned recovery alarm',async()=>{const a=await boot();a.alarms.set('other-component',{periodInMinutes:5});await a.message({type:'PCX_RECOVERY_CONFIG',config:{enabled:false}});assert.equal(a.alarms.size,1);assert.ok(a.alarms.has('other-component'))});
test('paused installation creates no tabs or alarms',async()=>{const a=await boot({enabled:false});await a.run('startup');assert.equal(a.tabs.size,0);assert.equal(a.alarms.size,0);assert.equal(a.actions.length,0);});
test('finite observation alarms never reload the task page',async()=>{const a=await boot();await a.run('startup');a.advance(10*60000);await a.run('alarm');assert.equal(a.reloads||0,0);a.advance(10*60000);await a.run('alarm');assert.equal((await a.state()).status,'INSPECTION_LEASE_EXPIRED');assert.equal(a.alarms.size,0);});
test('navigation after durable intent cancels dispatch',async()=>{const a=await boot();script(a);a.afterWrite=v=>{if(Object.values(v[a.C.KEY]?.incidents||{}).some(i=>Object.keys(i.actions||{}).length)){for(const [id,t]of a.tabs)a.tabs.set(id,{...t,url:'https://chatgpt.com/c/unrelated'});}};await a.run();assert.equal(a.actions.length,0);assert.equal(Object.values((await a.state()).incidents)[0].actions[Object.keys(Object.values((await a.state()).incidents)[0].actions)[0]].status,'CANCELLED_BEFORE_DISPATCH');});
test('an inspection failure does not starve another task',async()=>{const a=await boot();const tasks=[task('a'),task('b','Minecraft Catalogue Librarian')];a.setSnapshot((id,m)=>{if(m.active)throw Error('read failure');return{...base,tasks};});await a.run();await a.run();assert.equal(a.actions.filter(x=>x.action.kind==='open-followup').length,2);assert.equal(a.actions[1].active.id,'b');});
test('changing action kind or text cannot replay an uncertain continuation',async()=>{const a=await boot();script(a);await a.run();await a.run();a.setSnapshot((id,m)=>m.active?{...base,bound:true,fingerprint:'different',action:{kind:'continue-generating',token:'different'}}:{...base,tasks:[task()]});await a.run();assert.equal(a.actions.length,2);assert.ok(Object.values((await a.state()).sessions).some(s=>s.status==='AWAITING_PROGRESS_OR_REVIEW'));});
test('stale running controls do not reset a continuation but new assistant output does',async()=>{const a=await boot();script(a);await a.run();await a.run();a.setSnapshot((id,m)=>m.active?{...base,bound:true,running:true,progressFingerprint:''}:{...base,tasks:[task()]});await a.run();script(a);await a.run();assert.equal(a.actions.length,2);a.setSnapshot((id,m)=>m.active?{...base,bound:true,running:true,progressFingerprint:'new-real-assistant-output'}:{...base,tasks:[task()]});await a.run();script(a);await a.run();await a.run();assert.equal(a.actions.length,3);});
test('closed recovery records remain visible and unresolved',async()=>{const a=await boot();script(a);await a.run();const id=a.actions[0].id;a.tabs.delete(id);await a.run('tab-closed');const session=(await a.state()).sessions[id];assert.equal(session.status,'RECOVERY_TAB_CLOSED');assert.equal(session.detached,true);assert.equal(session.resolved,undefined);assert.equal(a.actions.length,1);});
test('unchanged loading pagination gets one bounded attempt',async()=>{const a=await boot();a.moreResult={status:'LOADING_MORE'};await a.run('startup');await a.run('list-discovery');await a.run('list-discovery');assert.equal(a.scanCalls,1);assert.equal((await a.state()).coverage,'WAITING_FOR_LIST_CHANGE');});
test('an expired discovery lease preserves observed inventory without paging forever',async()=>{const a=await boot();a.setSnapshot(()=>({...base,tasks:[{...task(),attention:false,openAction:null}],discoveryFingerprint:'first'}));await a.run('startup');a.advance(3*60000);a.setSnapshot(()=>({...base,tasks:[{...task('b'),attention:false,openAction:null}],discoveryFingerprint:'second'}));await a.run('alarm');const s=await a.state();assert.equal(a.scanCalls,1);assert.equal(s.coverage,'DISCOVERY_LEASE_EXPIRED');assert.equal(s.scannedKeys.length,2);});
test('continuation setting changes after intent prevent sending',async()=>{const a=await boot();script(a);await a.run();a.setSnapshot((id,m)=>m.active?{...base,bound:true,action:{kind:'continue-run',token:'send'}}:{...base,tasks:[task()]});a.afterWrite=v=>{if(Object.values(v[a.C.KEY]?.incidents||{}).some(i=>Object.keys(i.actions||{}).some(k=>k.includes('|continuation|'))))a.db[a.C.KEY+'.config']={enabled:true,allowContinuation:false};};await a.run();assert.equal(a.actions.length,1);});
test('content action authorization rechecks the live durable policy',async()=>{const a=await boot();script(a);let checked=false;a.setAction(async(id,m)=>{const request={type:'PCX_RECOVERY_ACTION_CHECK',token:m.action.token,kind:m.action.kind,activeKey:m.active.key};assert.equal((await a.contentMessage(request,id)).ok,true);a.db[a.C.KEY+'.config']={enabled:false};assert.equal((await a.contentMessage(request,id)).ok,false);checked=true;return{ok:false,reason:'POLICY_CHANGED'};});await a.run();assert.equal(checked,true);});
test('legacy implicit auto-enablement is paused without losing uncertain intents',async()=>{const key='pcx.taskRecovery.v1';const db={[key]:{version:'1.0.0',config:{enabled:true},sessions:{},incidents:{old:{actions:{uncertain:{status:'INTENT_PERSISTED'}}}},history:[]}};const a=await boot({db,explicitPreference:false});await a.run('startup');const s=await a.state();assert.equal(s.config.enabled,false);assert.equal(s.incidents.old.actions.uncertain.status,'INTENT_PERSISTED');assert.equal(a.actions.length,0);assert.equal(a.tabs.size,0);});
