const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs'), vm=require('node:vm'), path=require('node:path');
const ctx=vm.createContext({URL});vm.runInContext(fs.readFileSync(path.join(__dirname,'../browser-companion/core.js'),'utf8'),ctx);
const C=ctx.PCXTaskRecoveryCore;
function enabledState(){const state=C.initial();state.config.enabled=true;state.config.allowContinuation=true;return state;}
function snapshot(extra={}) {return {url:'https://chatgpt.com/schedules',recognized:true,tasks:[],...extra};}
function task(extra={}) {return {title:C.TASKS[0],id:'task1',runId:'r1',attention:true,fingerprint:'f',openAction:{token:'x',kind:'open-followup'},...extra};}
function activeState() {const state=enabledState(),t=task(),k=C.key(t); state.incidents[k]={actions:{}};return {state,active:{...t,key:k}};}
test('known attention task opens exact followup',()=>assert.equal(C.plan(snapshot({tasks:[task()]}),enabledState()).action.kind,'open-followup'));
test('new explicitly attention-marked task is included',()=>assert.equal(C.plan(snapshot({tasks:[task({title:'New service'})]}),enabledState()).status,'ACTION_READY'));
test('user pause stops actions',()=>{const s=enabledState();s.config.enabled=false;assert.equal(C.plan(snapshot(),s).status,'PAUSED_BY_USER');});
for(const reason of ['auth','challenge','approval','draft','ambiguous']) test('blocks '+reason,()=>assert.notEqual(C.plan(snapshot({tasks:[task()],[reason]:true}),enabledState()).status,'ACTION_READY'));
test('wrong origin never executes',()=>assert.equal(C.plan(snapshot({url:'https://evil.test/schedules'}),enabledState()).status,'OUTSIDE_CHATGPT'));
for(const title of ['REPLACED - task','RETIRED: task','LEGACY \u2014 task']) test('honors tombstone '+title,()=>assert.equal(C.allowed(task({title}),C.config()),false));
test('paused-only task is not resurrected',()=>assert.notEqual(C.plan(snapshot({tasks:[task({attention:false,paused:true})]}),enabledState()).status,'ACTION_READY'));
test('empty selector is not healthy',()=>assert.equal(C.plan(snapshot(),enabledState()).status,'NO_TASKS_IDENTIFIED'));
test('unrecognized page remains unknown',()=>assert.equal(C.plan(snapshot({recognized:false}),enabledState()).status,'UI_UNRECOGNIZED'));
test('same unchanged incident not reopened',()=>{const s=enabledState(),t=task();s.incidents[C.key(t)]={fingerprint:'f'};assert.equal(C.plan(snapshot({tasks:[t]}),s).status,'BLOCKERS_RECORDED');});
test('new run remains eligible',()=>{const s=enabledState(),t=task();s.incidents[C.key(t)]={fingerprint:'f'};assert.equal(C.plan(snapshot({tasks:[task({runId:'r2'})]}),s).status,'ACTION_READY');});
test('active session suppresses duplicate opening',()=>{const s=enabledState(),t=task();s.sessions[4]={key:C.key(t)};assert.equal(C.plan(snapshot({tasks:[t]}),s).status,'BLOCKERS_RECORDED');});
test('running is evidence, not completion',()=>{const {state,active}=activeState();assert.equal(C.plan(snapshot({bound:true,running:true}),state,active).status,'RUNNING_OBSERVED');});
test('vanished marker is not completion',()=>{const {state,active}=activeState();assert.equal(C.plan(snapshot({bound:true}),state,active).status,'NO_SAFE_CONTINUATION');});
test('unbound conversation cannot resume',()=>{const {state,active}=activeState();assert.equal(C.plan(snapshot({bound:false,action:{kind:'resume'}}),state,active).status,'TASK_BINDING_UNVERIFIED');});
test('preexisting action intent prevents restart replay',()=>{const {state,active}=activeState(),s=snapshot({bound:true,fingerprint:'a',action:{kind:'resume'}});const p=C.plan(s,state,active);state.incidents[active.key].actions[p.actionKey]={status:'INTENT_PERSISTED'};assert.equal(C.plan(s,state,active).status,'ACTION_ALREADY_ATTEMPTED');});
test('consent change permits safe resume but never grants consent',()=>{const {state,active}=activeState();const s=snapshot({bound:true,approval:true,action:{kind:'resume'},fingerprint:'a'});assert.equal(C.plan(s,state,active).status,'SECURITY_APPROVAL_REQUIRED');s.approval=false;assert.equal(C.plan(s,state,active).status,'ACTION_READY');});
test('unsupported allow action is rejected',()=>{const {state,active}=activeState();assert.equal(C.plan(snapshot({bound:true,action:{kind:'approve'}}),state,active).status,'UNSUPPORTED_ACTION');});
test('arbitrary task count has no 100-card cap',()=>{const s=enabledState(),ts=Array.from({length:151},(_,i)=>task({id:'t'+i,runId:'r'+i}));for(const t of ts.slice(0,150))s.incidents[C.key(t)]={fingerprint:'f'};assert.equal(C.plan(snapshot({tasks:ts}),s).task.id,'t150');});
test('configuration validates interval',()=>{assert.equal(C.config({intervalMinutes:-1}).intervalMinutes,5);assert.equal(C.config({intervalMinutes:500}).intervalMinutes,60);});
test('new installation is paused and sending continuation requires its own setting',()=>{const state=C.initial();assert.equal(state.config.enabled,false);assert.equal(state.config.allowContinuation,false);assert.equal(C.plan(snapshot({tasks:[task()]}),state).status,'PAUSED_BY_USER');});
test('credentials and nondefault ports cannot impersonate ChatGPT',()=>{for(const url of ['https://user:pass@chatgpt.com/schedules','https://chatgpt.com:8443/tasks','https://chatgpt.com.evil.test/tasks'])assert.equal(C.site(url),false);});
test('paused and attention-marked tasks remain paused',()=>assert.equal(C.plan(snapshot({tasks:[task({paused:true})]}),enabledState()).status,'BLOCKERS_RECORDED'));
test('changed control wording and kind share the same unresolved action epoch',()=>{const {state,active}=activeState();const first=C.plan(snapshot({bound:true,fingerprint:'old',action:{kind:'resume'}}),state,active);state.incidents[active.key].actions[first.actionKey]={status:'NOT_EXECUTED_OR_UNCERTAIN'};assert.equal(C.plan(snapshot({bound:true,fingerprint:'new',action:{kind:'continue-generating'}}),state,active).status,'ACTION_ALREADY_ATTEMPTED');});
test('a legacy uncertain intent remains deduplicated after upgrade',()=>{const {state,active}=activeState();state.incidents[active.key].actions[active.key+'|resume|old-fingerprint']={status:'INTENT_PERSISTED'};assert.equal(C.plan(snapshot({bound:true,action:{kind:'resume'}}),state,active).status,'ACTION_ALREADY_ATTEMPTED');});
test('unbound running and completion cannot certify the selected run',()=>{for(const flag of ['running','completed']){const {state,active}=activeState();assert.equal(C.plan(snapshot({bound:false,[flag]:true}),state,active).status,'TASK_BINDING_UNVERIFIED');}});
test('closed unresolved sessions suppress automatic reopening',()=>{const state=enabledState(),t=task();state.sessions[1]={key:C.key(t),detached:true,status:'RECOVERY_TAB_CLOSED'};assert.equal(C.plan(snapshot({tasks:[t]}),state).status,'BLOCKERS_RECORDED');});
test('disabling optional continuation blocks only the send action',()=>{const {state,active}=activeState();state.config.allowContinuation=false;assert.equal(C.plan(snapshot({bound:true,action:{kind:'continue-run'}}),state,active).status,'CONTINUATION_DISABLED');assert.equal(C.plan(snapshot({bound:true,action:{kind:'resume'}}),state,active).status,'ACTION_READY');});
