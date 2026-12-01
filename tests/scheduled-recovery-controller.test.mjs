import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source=fs.readFileSync(new URL('../extension/src/scheduled-task-recovery-controller.js',import.meta.url),'utf8').replace(/^import[^\n]*\n/,'');
const KEY='pcx.scheduleRecovery.v2', CFG=KEY+'.config';
function fixture({sessions={},incidents={},snapshot,send,configRead}={}){
  const bag={[CFG]:{enabled:true},[KEY]:{sessions,incidents,history:[],config:{enabled:true},schedulerTabId:41}};
  const tabs=new Map([[41,{id:41,status:'complete',url:'https://chatgpt.com/schedules'}],...Object.keys(sessions).map(id=>[Number(id),{id:Number(id),status:'complete',url:'https://chatgpt.com/c/exact'}])]);
  const calls=[],injections=[];const event={addListener(){}};
  const chrome={runtime:{id:'fixture',onStartup:event,onInstalled:event,onMessage:event},alarms:{onAlarm:event,get:async()=>({}),clear:async()=>{},create:async()=>{}},scripting:{executeScript:async x=>injections.push(x)},
    storage:{local:{get:async keys=>{if(keys===CFG)await configRead?.(bag);return Object.fromEntries((Array.isArray(keys)?keys:[keys]).map(k=>[k,structuredClone(bag[k])]));},set:async x=>Object.assign(bag,structuredClone(x))}},
    tabs:{get:async id=>{if(!tabs.has(id))throw Error('gone');return {...tabs.get(id)};},create:async()=>{throw Error('unexpected tab');},sendMessage:async(id,msg)=>{calls.push({id,msg});if(send)return send(id,msg,bag);if(msg.type==='PC_SCHEDULE_RECOVERY_ACT')return{ok:true};return typeof snapshot==='function'?snapshot(id,msg):snapshot||{url:tabs.get(id).url,tasks:[]};}}};
  const ctx=vm.createContext({chrome,console,Date,setTimeout:()=>0,clearTimeout(){},recoveryFallbackMinutes:()=>0,normalizedRecoverySignal:s=>s});
  vm.runInContext(source+'\nglobalThis.cycle=pcxRecCycle;',ctx);
  return{bag,tabs,calls,injections,cycle:()=>ctx.cycle('test')};
}
const session=()=>({key:'task|one|run',title:'Task',id:'one',runId:'/c/exact'});
const snap=(extra={})=>({url:'https://chatgpt.com/c/exact',bound:true,progressFingerprint:'baseline',tasks:[],...extra});
test('lost action acknowledgement is never reinjected or replayed',async()=>{
  const f=fixture({sessions:{1:session()},send:async(id,m)=>{if(m.type==='PC_SCHEDULE_RECOVERY_ACT')throw Error('receipt lost');return id===1?snap({action:{kind:'resume',token:'one'}}):{tasks:[]};}});
  await f.cycle();await f.cycle();assert.equal(f.calls.filter(x=>x.msg.type==='PC_SCHEDULE_RECOVERY_ACT').length,1);assert.equal(f.injections.length,0);assert.equal(f.bag[KEY].sessions[1].status,'AWAITING_PROGRESS_OR_REVIEW');
});
test('unbound running and completion cannot clear an incident',async()=>{
  const f=fixture({sessions:{1:session()},incidents:{[session().key]:{healthy:false}},snapshot:snap({bound:false,running:true,completed:true})});
  await f.cycle();assert.equal(f.bag[KEY].sessions[1].status,'TASK_BINDING_UNVERIFIED');assert.equal(f.bag[KEY].incidents[session().key].healthy,false);
});
test('changed wording or action kind does not create a new attempt',async()=>{
  let kind='resume';const f=fixture({sessions:{1:session()},snapshot:id=>id===1?snap({action:{kind,token:kind},fingerprint:kind}):{tasks:[]}});
  await f.cycle();kind='continue-generating';await f.cycle();assert.equal(f.calls.filter(x=>x.msg.type==='PC_SCHEDULE_RECOVERY_ACT').length,1);
});
test('only new actual output reopens a continuation epoch',async()=>{
  let mode='action',fingerprint='baseline';const f=fixture({sessions:{1:session()},snapshot:id=>id===1?snap({progressFingerprint:fingerprint,...(mode==='running'?{running:true}:{action:{kind:'resume',token:'a'}})}):{tasks:[]}});
  await f.cycle();mode='running';await f.cycle();mode='action';await f.cycle();assert.equal(f.calls.filter(x=>x.msg.type==='PC_SCHEDULE_RECOVERY_ACT').length,1);
  mode='running';fingerprint='new assistant output';await f.cycle();mode='action';await f.cycle();assert.equal(f.calls.filter(x=>x.msg.type==='PC_SCHEDULE_RECOVERY_ACT').length,2);
});
test('closed unresolved recovery remains visible',async()=>{const f=fixture({sessions:{1:session()}});f.tabs.delete(1);await f.cycle();assert.equal(f.bag[KEY].sessions[1].status,'RECOVERY_TAB_CLOSED');});
test('inspection failures do not starve other sessions',async()=>{
  const f=fixture({sessions:{1:session(),2:{...session(),key:'second'}},send:async(id,m)=>{if(id===1)throw Error('unavailable');if(id===2)return snap({running:true});return{tasks:[]};}});
  await f.cycle();assert.equal(f.bag[KEY].sessions[1].status,'INSPECTION_UNAVAILABLE');assert.equal(f.bag[KEY].sessions[2].status,'RUNNING_OBSERVED');
});
test('paused attention task remains paused',async()=>{const f=fixture({snapshot:{tasks:[{...session(),paused:true,attention:true,openAction:{kind:'open-followup'}}]}});await f.cycle();assert.equal(f.calls.filter(x=>x.msg.type==='PC_SCHEDULE_RECOVERY_ACT').length,0);});
test('policy change after persisted intent cancels dispatch',async()=>{
  const f=fixture({sessions:{1:session()},snapshot:snap({action:{kind:'resume',token:'a'}}),configRead:bag=>{if(Object.keys(bag[KEY].incidents||{}).length)bag[CFG].enabled=false;}});
  await f.cycle();assert.equal(f.calls.filter(x=>x.msg.type==='PC_SCHEDULE_RECOVERY_ACT').length,0);assert.equal(f.bag[KEY].sessions[1].status,'STATE_CHANGED_BEFORE_ACTION');
});
test('navigation after inspection cannot redirect a pending action',async()=>{
  const f=fixture({sessions:{1:session()},snapshot:id=>{if(id===1){f.tabs.set(1,{id:1,status:'complete',url:'https://chatgpt.com/c/other'});return snap({action:{kind:'resume',token:'a'}});}return{tasks:[]};}});
  await f.cycle();assert.equal(f.calls.filter(x=>x.msg.type==='PC_SCHEDULE_RECOVERY_ACT').length,0);
});
