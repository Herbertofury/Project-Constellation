import test from 'node:test';
import assert from 'node:assert/strict';
import {createRemoteDeviceAgent} from '../src/remote-device.mjs';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {createRuntimeState} from '../src/state.mjs';
import {stopManagedProcess} from '../src/process-manager.mjs';
import {SessionHistoryService} from '../src/session-history/service.mjs';
import {SearchEngine} from '../src/search-engine.mjs';
import {harness,claude} from './fixtures/session-history.mjs';
function runtime(extra={}) { return {dir:'/unused',configPath:'/unused/config.json',state:{},config:{deviceName:'Test PC',remoteRelayUrl:'https://relay.example',remoteDeviceId:'id',remoteDeviceToken:'token',...extra}}; }
const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json'}});
const persistRemote=async()=>{};
test('remote URL rejects plaintext public origins and embedded secrets',async()=>{
 for(const url of ['http://relay.example','https://u:p@relay.example','https://relay.example/?key=private','https://relay.example/#fragment','file:///tmp/file'])await assert.rejects(createRemoteDeviceAgent({runtime:runtime(),relayUrl:url,persistRemote}));
});
test('switching relay cannot send the old relay credential to the new one',async()=>{
 const r=runtime();const agent=await createRemoteDeviceAgent({runtime:r,relayUrl:'https://new.example',persistRemote});
 assert.equal(r.config.remoteDeviceToken,undefined);assert.equal(r.config.remoteDeviceId,undefined);agent.stop();
});
test('failed delivery does not repeat a successful action or mark it failed',async()=>{
 const old=globalThis.fetch;let calls=0,delivery=0;const sent=[];
 globalThis.fetch=async(url,init)=>{if(url.endsWith('/poll'))return response({job:{id:'one',tool:'write_file',args:{path:'approved.txt'}}});sent.push(JSON.parse(init.body));return response({},++delivery===1?503:200);};
 try {const agent=await createRemoteDeviceAgent({runtime:runtime(),persistRemote,callTool:async()=>{calls++;return {written:true};}});
  await assert.rejects(agent.pollOnce(),/503/);await agent.pollOnce();assert.equal(calls,1);assert.equal(sent.length,2);assert.equal(sent[0].ok,true);assert.deepEqual(sent[0],sent[1]);agent.stop();
 }finally{globalThis.fetch=old;}
});
test('remote reused ID with changed arguments and permission escalation are rejected',async()=>{
 const old=globalThis.fetch;let args={path:'a'},tool='read_file',id='one',calls=0;const sent=[];
 globalThis.fetch=async(url,init)=>url.endsWith('/poll')?response({job:{id,tool,args}}):(sent.push(JSON.parse(init.body)),response({}));
 try {const agent=await createRemoteDeviceAgent({runtime:runtime(),persistRemote,callTool:async()=>{calls++;return {content:'a'};}});
  await agent.pollOnce();args={path:'b'};await agent.pollOnce();assert.equal(calls,1);assert.equal(sent[1].ok,false);assert.match(sent[1].error,/different arguments/);
  id='two';tool='set_config_value';await agent.pollOnce();assert.equal(calls,1);assert.equal(sent[2].ok,false);agent.stop();
 }finally{globalThis.fetch=old;}
});
test('Disconnect aborts an in-flight remote poll',async()=>{
 const old=globalThis.fetch;globalThis.fetch=async(url,{signal})=>new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}));
 try {const agent=await createRemoteDeviceAgent({runtime:runtime(),persistRemote});const poll=agent.pollOnce();agent.stop();await assert.rejects(poll);assert.equal(agent.stopped,true);}finally{globalThis.fetch=old;}
});
test('pairing must not open an unrelated approval origin',async()=>{
 const old=globalThis.fetch;let opened=false;globalThis.fetch=async()=>response({user_code:'ABCD',verification_uri:'https://unrelated.example/approve'});
 try {const agent=await createRemoteDeviceAgent({runtime:runtime({remoteDeviceId:undefined,remoteDeviceToken:undefined}),persistRemote,openVerification:async()=>{opened=true;}});await assert.rejects(agent.pair(),/belong to the relay/);assert.equal(opened,false);agent.stop();}finally{globalThis.fetch=old;}
});

test('remote disconnect closes an owned index and process while preserving a borrowed desktop runtime',async t=>{
 for(const shared of [false,true])await t.test(shared?'shared desktop runtime':'standalone owned runtime',async t=>{
  const h=await harness(t,{enabled:true});await claude(h.roots,{cwd:h.cwd});
  const responses=[];let poll=0,observed;
  const command=process.platform==='win32'?`& '${process.execPath.replaceAll("'","''")}' -e 'setInterval(()=>{},1000)'`:`'${process.execPath.replaceAll("'","'\\''")}' -e 'setInterval(()=>{},1000)'`;
  const jobs=[{id:'history',tool:'session_history_status',args:{}},{id:'child',tool:'start_process',args:{command,cwd:h.cwd}}];
  const server=http.createServer(async(req,res)=>{let body='';for await(const part of req)body+=part;res.setHeader('content-type','application/json');
   if(req.url.endsWith('/poll'))res.end(JSON.stringify({job:jobs[poll++]}));
   else{responses.push(JSON.parse(body));res.end('{}');}
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const endpoint=`http://127.0.0.1:${server.address().port}`,state=shared?createRuntimeState(h.baseDir):undefined;
  Object.assign(h.config,{deviceName:'Lifecycle fixture',remoteRelayUrl:endpoint,remoteDeviceId:'fixture',remoteDeviceToken:'synthetic-token'});
  const original=SessionHistoryService.prototype.status;
  SessionHistoryService.prototype.status=function(...args){observed=this;return original.apply(this,args);};
  let agent;
  try{
   agent=await createRemoteDeviceAgent({runtime:{dir:h.baseDir,configPath:path.join(h.baseDir,'config.json'),config:h.config,...(shared?{state}:{})},persistRemote});
   await agent.pollOnce();assert.equal(responses[0].ok,true);assert.ok(observed.worker,'the real SQLite worker is active');
   await agent.pollOnce();assert.equal(responses[1].ok,true,responses[1].error);const pid=responses[1].result.pid;assert.ok(pid>0);
   const stopped=await agent.stop();assert.equal(stopped.runtimeOwned,!shared);assert.deepEqual(await agent.stop(),stopped);
   if(shared){assert.equal(observed.closed,false);assert.ok(observed.worker);assert.notEqual(state.shuttingDown,true);assert.doesNotThrow(()=>process.kill(pid,0));}
   else{assert.equal(observed.closed,true);assert.equal(observed.worker,null);assert.throws(()=>process.kill(pid,0),{code:'ESRCH'});}
  }finally{
   await agent?.stop();
   for(const session of state?.processes.values()||[])await stopManagedProcess(session);
   await observed?.close();state?.sessionHistoryFederation?.close();
   SessionHistoryService.prototype.status=original;
   server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
  }
 });
});

test('standalone stop joins an initializing search before confirming owned cleanup',{timeout:20000},async t=>{
 const h=await harness(t);await fs.writeFile(path.join(h.cwd,'pending-search.txt'),'needle fixture\n');
 let entered,release,engine;
 const started=new Promise(resolve=>{entered=resolve;}),gate=new Promise(resolve=>{release=resolve;});
 const original=SearchEngine.prototype.load;
 SearchEngine.prototype.load=async function(...args){engine=this;entered();await gate;return original.apply(this,args);};
 const server=http.createServer(async(req,res)=>{
  for await(const part of req){}res.setHeader('content-type','application/json');
  res.end(JSON.stringify(req.url.endsWith('/poll')?{job:{id:'delayed-search',tool:'start_search',args:{path:h.cwd,query:'needle',mode:'content'}}}:{}));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 Object.assign(h.config,{deviceName:'Delayed search fixture',remoteRelayUrl:`http://127.0.0.1:${server.address().port}`,remoteDeviceId:'fixture',remoteDeviceToken:'synthetic-token'});
 let agent,poll,closing;
 try{
  agent=await createRemoteDeviceAgent({runtime:{dir:h.baseDir,configPath:path.join(h.baseDir,'config.json'),config:h.config},persistRemote});
  poll=agent.pollOnce().catch(error=>error);
  await started;assert.equal(engine.state.searches.size,0,'initialization is suspended before registration');
  let stopSettled=false;closing=agent.stop();closing.then(()=>{stopSettled=true;},()=>{stopSettled=true;});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(stopSettled,false,'stop must join the already-dispatched initializer before confirming cleanup');
  release();
  assert.deepEqual(await closing,{stopped:true,runtimeOwned:true});await poll;
  const searches=[...engine.state.searches.values()];
  assert.equal(searches.length,1,'the released initializer used the real search engine and filesystem');
  for(const search of searches){
   assert.equal(search.cancelled,true,'the final resource snapshot cancels work registered during shutdown');
   assert.ok(['cancelled','complete','partial','error'].includes(search.status),search.status);
  }
  assert.equal(engine.state.shuttingDown,true);
 }finally{
  release();await poll;await closing?.catch(()=>{});await agent?.stop().catch(()=>{});
  for(const search of engine?.state.searches.values()||[]){search.cancelled=true;await search.promise;}
  SearchEngine.prototype.load=original;
  server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
 }
});
