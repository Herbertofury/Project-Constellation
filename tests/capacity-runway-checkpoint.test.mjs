import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

const background=fs.readFileSync(new URL('../extension/background.js',import.meta.url),'utf8');
const content=fs.readFileSync(new URL('../extension/src/content.js',import.meta.url),'utf8');
function section(source,start,end) {
  const a=source.indexOf(start),b=source.indexOf(end,a);
  assert.ok(a>=0&&b>a,'exercise the production checkpoint implementation');
  return source.slice(a,b);
}
const workerSource=section(background,'const capacityRunwayCheckpointInFlight =','function branchContinuationPrompt(');
const contentSource=section(content,'  function maybeCheckpointCapacity(snapshot)','  function scheduleLiveHealthPulse(');
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function deferred() {
  let resolve,reject;
  const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});
  return {promise,resolve,reject};
}
function worker(options={}) {
  const stores={chats:new Map(),checkpoints:new Map()};
  const calls=[],events=[];
  let sequence=0,active=0,maxActive=0;
  const context={
    getOne:async(store,id)=>stores[store].get(id),
    upsert:async(store,row)=>{
      await options.beforeWrite?.(store,row);
      stores[store].set(row.id,{...stores[store].get(row.id),...row});
    },
    addEvent:async(...args)=>events.push(args),
    prepareChatHandoff:async(id,input)=>{
      const index=sequence++;
      calls.push({id,input});active++;maxActive=Math.max(maxActive,active);
      try {
        await options.beforePrepare?.(id,input,index);
        const checkpointId=`handoff:${id}:${index}`;
        const capacity={...input.capacity,...options.enrichedCapacity};
        stores.checkpoints.set(checkpointId,{id:checkpointId,kind:'safe-chat-handoff',markdown:'durable handoff',capacity});
        return {ok:true,checkpointId,markdown:'durable handoff',capacity};
      } finally {active--;}
    }
  };
  vm.runInNewContext(`${workerSource}\nthis.checkpoint=checkpointChatRunway;`,context);
  return {checkpoint:context.checkpoint,stores,calls,events,get maxActive(){return maxActive;}};
}
const capacity=(state,turnCount=120,capturedChars=160000)=>({state,turnCount,capturedChars});

test('a pending escalation reaches durable storage before shared callers receive success',async()=>{
  const gate=deferred();
  const w=worker({beforePrepare:async(_id,_input,index)=>{if(index===0)await gate.promise;}});
  const first=w.checkpoint('chat-a',{capacity:capacity('watch')});
  await flush();
  const second=w.checkpoint('chat-a',{capacity:capacity('handoff',160,240000)});
  const third=w.checkpoint('chat-a',{capacity:capacity('reached',182,281000)});
  const stale=w.checkpoint('chat-a',{capacity:capacity('watch',130,170000)});
  let settled=false;second.then(()=>{settled=true;});
  await flush();assert.equal(settled,false);
  gate.resolve();
  const results=await Promise.all([first,second,third,stale]);
  assert.equal(w.calls.length,2,'one active write plus one coalesced follow-up');
  assert.equal(w.maxActive,1,'never overlap writes for one chat');
  assert.ok(w.calls.every(row=>row.input.localOnly===true));
  assert.ok(results.every(result=>result.ok&&result.state==='reached'));
  const saved=w.stores.checkpoints.get(results[0].checkpointId);
  assert.equal(saved.capacity.turnCount,182);
  assert.equal(saved.capacity.capturedChars,281000);
  assert.equal(w.stores.chats.get('chat-a').runwayCheckpointState,'reached');
});

test('duplicate evidence skips a write; the strongest measured counter controls growth',async()=>{
  const w=worker();
  await w.checkpoint('chat-a',{capacity:capacity('watch')});
  const duplicate=await w.checkpoint('chat-a',{capacity:capacity('watch')});
  assert.equal(duplicate.skipped,true);assert.equal(w.calls.length,1);
  await w.checkpoint('chat-a',{capacity:{...capacity('watch',2,100),transcriptTurns:140,transcriptChars:190000}});
  assert.equal(w.calls.length,2);
  const chat=w.stores.chats.get('chat-a');
  const saved=w.stores.checkpoints.get(chat.runwayCheckpointId);
  assert.equal(saved.capacity.turnCount,140);assert.equal(saved.capacity.capturedChars,190000);
});

test('a late weaker observation cannot downgrade the active save while adding new content',async()=>{
  const gate=deferred();
  const w=worker({beforePrepare:async(_id,_input,index)=>{if(index===0)await gate.promise;}});
  const first=w.checkpoint('chat-a',{capacity:capacity('reached',180,280000)});
  await flush();
  const later=w.checkpoint('chat-a',{capacity:capacity('watch',190,300000)});
  gate.resolve();
  const results=await Promise.all([first,later]);
  assert.ok(results.every(result=>result.state==='reached'));
  assert.equal(w.stores.chats.get('chat-a').runwayCheckpointState,'reached');
  assert.equal(w.stores.checkpoints.get(results[0].checkpointId).capacity.capturedChars,300000);
});

test('checkpoint enrichment and finite counters survive the final marker write',async()=>{
  const w=worker({enrichedCapacity:{turnCount:145,storedTurns:145}});
  const result=await w.checkpoint('chat-a',{capacity:{...capacity('watch',NaN,Infinity),transcriptTurns:120,transcriptChars:170000}});
  const saved=w.stores.checkpoints.get(result.checkpointId);
  assert.equal(saved.capacity.turnCount,145);
  assert.equal(saved.capacity.storedTurns,145);
  assert.equal(saved.capacity.capturedChars,170000);
});

test('unrelated conversations save independently without sharing identity or URL',async()=>{
  const gate=deferred();
  const w=worker({beforePrepare:()=>gate.promise});
  const a=w.checkpoint('a',{url:'https://chatgpt.com/c/a',capacity:capacity('watch')});
  const b=w.checkpoint('b',{url:'https://chatgpt.com/c/b',capacity:capacity('reached')});
  await flush();assert.equal(w.maxActive,2);gate.resolve();
  await Promise.all([a,b]);
  assert.equal(w.stores.chats.get('a').runwayCheckpointState,'watch');
  assert.equal(w.stores.chats.get('b').runwayCheckpointState,'reached');
  assert.ok(w.calls.every(row=>row.input.url.endsWith(`/${row.id}`)));
});

test('a failed durable marker rejects every waiter and releases the queue for retry',async()=>{
  const gate=deferred();let fail=true;
  const w=worker({beforePrepare:()=>gate.promise,beforeWrite:(store)=>{
    if(store==='chats'&&fail){fail=false;throw new Error('disk unavailable');}
  }});
  const a=w.checkpoint('chat-a',{capacity:capacity('watch')});
  const b=w.checkpoint('chat-a',{capacity:capacity('reached')});
  const results=Promise.allSettled([a,b]);gate.resolve();
  assert.ok((await results).every(result=>result.status==='rejected'));
  const retry=await w.checkpoint('chat-a',{capacity:capacity('reached')});
  assert.equal(retry.ok,true);assert.equal(retry.state,'reached');
  assert.equal(w.stores.chats.get('chat-a').runwayCheckpointId,retry.checkpointId);
});

function sensor() {
  let chatId='chat-a',now=100000;
  const healthEvidence={},requests=[];
  const location={href:'https://chatgpt.com/c/chat-a'};
  const context={healthEvidence,location,currentChatId:()=>chatId,
    Date:class extends Date {static now(){return now;}},console:{warn(){}},
    chrome:{runtime:{sendMessage(message){const reply=deferred();requests.push({message,...reply});return reply.promise;}}}};
  vm.runInNewContext(`${contentSource}\nthis.checkpoint=maybeCheckpointCapacity;`,context);
  return {requests,healthEvidence,checkpoint:context.checkpoint,
    move(id){chatId=id;location.href=`https://chatgpt.com/c/${id}`;},advance(ms){now+=ms;}};
}
const snapshot=(state,safetyPercent)=>({capacity:{state,safetyPercent}});

test('SPA navigation resets checkpoint suppression and ignores the old chat failure',async()=>{
  const s=sensor();s.checkpoint(snapshot('reached',110));await flush();
  s.move('chat-b');s.checkpoint(snapshot('clear',10));
  s.checkpoint(snapshot('watch',70));await flush();
  assert.equal(s.requests.length,2);
  assert.equal(s.requests[1].message.chatId,'chat-b');
  assert.equal(s.requests[1].message.url,'https://chatgpt.com/c/chat-b');
  s.requests[1].resolve({ok:true});s.requests[0].reject(new Error('old worker failure'));
  await flush();
  assert.equal(s.healthEvidence.lastCapacityCheckpointState,'watch');
  assert.equal(s.healthEvidence.lastCapacityCheckpointPercent,70);
});

test('stronger capacity bypasses ordinary cooldown; late failures cannot undo newer evidence',async()=>{
  const s=sensor();s.checkpoint(snapshot('watch',70));await flush();
  s.advance(100);s.checkpoint(snapshot('handoff',100));await flush();
  assert.equal(s.requests.length,2);
  s.requests[1].resolve({ok:true});s.requests[0].reject(new Error('late failure'));await flush();
  assert.equal(s.healthEvidence.lastCapacityCheckpointState,'handoff');
  s.checkpoint(snapshot('handoff',110));await flush();assert.equal(s.requests.length,2);
});

test('failed saves retain the bounded retry cooldown',async()=>{
  const s=sensor();s.checkpoint(snapshot('watch',70));await flush();
  s.requests[0].reject(new Error('temporary failure'));await flush();
  s.advance(4999);s.checkpoint(snapshot('watch',70));await flush();assert.equal(s.requests.length,1);
  s.advance(1);s.checkpoint(snapshot('watch',70));await flush();assert.equal(s.requests.length,2);
  s.requests[1].resolve({ok:true});await flush();
});

test('two overlapping failures cannot promote an uncommitted provisional watermark',async()=>{
  const s=sensor();s.checkpoint(snapshot('watch',70));await flush();
  s.advance(100);s.checkpoint(snapshot('handoff',100));await flush();
  s.requests[0].reject(new Error('first save failed'));
  s.requests[1].reject(new Error('follow-up save failed'));await flush();
  assert.equal(s.healthEvidence.lastCapacityCheckpointState,'');
  assert.equal(s.healthEvidence.lastCapacityCheckpointPercent,0);
  s.advance(5000);s.checkpoint(snapshot('watch',70));await flush();
  assert.equal(s.requests.length,3,'even weaker evidence must retry when nothing was saved');
  s.requests[2].resolve({ok:true});await flush();
});

test('navigation before dispatch cannot send an old conversation under the new URL',async()=>{
  const s=sensor();s.checkpoint(snapshot('watch',70));s.move('chat-b');await flush();
  assert.equal(s.requests.length,0);
  s.checkpoint(snapshot('watch',70));await flush();
  assert.equal(s.requests[0].message.chatId,'chat-b');
  s.requests[0].resolve({ok:true});await flush();
});

test('an unobserved round-trip navigation cannot strand an unsaved checkpoint',async()=>{
  const s=sensor();s.checkpoint(snapshot('watch',70));await flush();
  s.move('chat-b');s.requests[0].reject(new Error('old chat failed'));await flush();
  s.move('chat-a');s.advance(30000);s.checkpoint(snapshot('watch',70));await flush();
  assert.equal(s.requests.length,2);
  assert.equal(s.healthEvidence.lastCapacityCheckpointState,'','pending saves remain unconfirmed');
  s.requests[1].resolve({ok:true});await flush();
  assert.equal(s.healthEvidence.lastCapacityCheckpointState,'watch');
});

test('a cancelled dispatch never confirms persistence after a microtask return to the same chat',async()=>{
  const s=sensor();s.checkpoint(snapshot('watch',70));s.move('chat-b');
  queueMicrotask(()=>s.move('chat-a'));
  await flush();
  assert.equal(s.requests.length,0);
  assert.equal(s.healthEvidence.lastCapacityCheckpointState,'');
  s.advance(30000);s.checkpoint(snapshot('watch',70));await flush();
  assert.equal(s.requests.length,1);
  s.requests[0].resolve({ok:true});await flush();
});
