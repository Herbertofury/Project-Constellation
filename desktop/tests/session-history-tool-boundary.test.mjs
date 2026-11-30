import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {createCommanderServer} from '../src/server.mjs';
import {createToolHandler} from '../src/tools.mjs';
import {createRuntimeState} from '../src/state.mjs';
import {isolatedRoots,claude} from './fixtures/session-history.mjs';

async function serverFixture(t,{enabled=false,peers=[]}={}){
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'constellation-history-boundary-'));
  const roots=isolatedRoots(root),config={host:'127.0.0.1',port:0,endpointToken:'synthetic-history-endpoint',bearerToken:'synthetic-history-token',requireBearer:true,deviceId:'local-fixture',allowedRoots:[root],enableShell:false,enableGuiAutomation:false,sessionHistory:{enabled,historyDays:null,roots},sessionHistoryPeers:peers};
  const previous=process.env.CONSTELLATION_COMMANDER_HOME;let runtime;
  process.env.CONSTELLATION_COMMANDER_HOME=root;
  try{runtime=await createCommanderServer({config});}finally{if(previous===undefined)delete process.env.CONSTELLATION_COMMANDER_HOME;else process.env.CONSTELLATION_COMMANDER_HOME=previous;}
  t.after(async()=>{await runtime.close();await fs.rm(root,{recursive:true,force:true,maxRetries:5,retryDelay:50});});
  const address=await runtime.listen(),url=`http://127.0.0.1:${address.port}${runtime.mcpPath}`;
  async function call(name,args={}){
    const response=await fetch(url,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer synthetic-history-token'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}}),signal:AbortSignal.timeout(10000)});
    assert.equal(response.status,200);return (await response.json()).result;
  }
  return{root,roots,runtime,call};
}

test('actual MCP cannot enable indexing, configure peers, clear an index, or impersonate the host UI',async t=>{
  const{root,runtime,call}=await serverFixture(t),index=path.join(root,'session-history','session-search.sqlite');
  await fs.mkdir(path.dirname(index));await fs.writeFile(index,'owned derived index sentinel');
  const before=await fs.readFile(path.join(root,'config.json'));
  const actions=[
    ['session_history_configure',{enabled:true,owner:'shell',context:{owner:'shell'}}],
    ['session_history_clear',{owner:'shell'}],
    ['session_history_peer_configure',{id:'unexpected',name:'Unexpected',endpoint:'https://example.invalid/mcp',bearerToken:'must-not-be-saved',owner:'shell'}],
    ['session_history_peers',{}],
  ];
  for(const[name,args]of actions){const result=await call(name,args);assert.equal(result.isError,true,name);assert.match(result.content[0].text,/host computer|on the host|settings/);}
  for(const key of['sessionHistory','sessionHistoryPeers']){
    const result=await call('set_config_value',{key,value:key==='sessionHistory'?{enabled:true}:[]});assert.equal(result.isError,true);assert.match(result.content[0].text,/Unsupported configuration key/);
  }
  for(const[name,args]of actions){const result=await call('run_task',{steps:[{tool:name,args}]});assert.equal(result.isError,true);assert.match(result.content[0].text,/administrative/);}
  assert.equal(runtime.config.sessionHistory.enabled,false);assert.deepEqual(runtime.config.sessionHistoryPeers,[]);
  assert.equal(runtime.state.sessionHistory,undefined);assert.equal(runtime.state.sessionHistoryReady,undefined);
  assert.deepEqual(await fs.readFile(path.join(root,'config.json')),before);assert.equal(await fs.readFile(index,'utf8'),'owned derived index sentinel');
});

test('peer resume and open results never enter this host process manager or opener',async t=>{
  const calls=[];let revokeOnStatus=false,runtimeTarget;
  const peer=http.createServer(async(req,res)=>{
    assert.equal(req.headers.authorization,'Bearer peer-fixture-secret');let body='';for await(const part of req)body+=part;const message=JSON.parse(body);let result;
    if(message.method==='notifications/initialized'){res.writeHead(204);res.end();return;}
    if(message.method==='initialize'){res.setHeader('Mcp-Session-Id','peer-fixture');result={protocolVersion:'2025-06-18',capabilities:{tools:{}}};}
    else{
      const{name,arguments:args}=message.params;calls.push({name,args});assert.ok(args.hosts?.[0]==='local'||args.hostId==='local');
      if(name==='session_history_status'&&revokeOnStatus)runtimeTarget.config.emergencyLock=true;
      const value=name==='session_history_status'?{enabled:true,phase:'ready',generation:1}
        :name==='session_history_resume'?{canResume:true,command:'a-command-that-must-never-run-locally',cwd:'/remote-only/workspace',remote:false,hostId:'local',...(args.dryRun===false?{session_id:'proc_aaaaaaaaaaaaaaaa',status:'running',terminal:true}: {})}
        :{canOpen:true,path:'/remote-only/session.jsonl',remote:false,hostId:'local'};
      result={structuredContent:value,content:[],isError:false};
    }
    res.setHeader('content-type','application/json');res.end(JSON.stringify({jsonrpc:'2.0',id:message.id,result}));
  });
  await new Promise(resolve=>peer.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>{peer.closeAllConnections();peer.close(resolve);}));
  const{root,runtime,call}=await serverFixture(t,{peers:[{id:'peer',name:'Other computer',endpoint:`http://127.0.0.1:${peer.address().port}/mcp`,bearerToken:'peer-fixture-secret'}]});
  runtimeTarget=runtime;
  const id='session_'+'a'.repeat(40);
  for(const dryRun of[true,false]){
    const result=await call('session_history_resume',{id,hostId:'peer',dryRun});assert.equal(result.isError,false,JSON.stringify(result));
    assert.equal(result.structuredContent.remote,true);assert.equal(result.structuredContent.hostId,'peer');assert.equal(result.structuredContent.executed,!dryRun);
  }
  for(const target of['file','folder','project']){
    const result=await call('session_history_open',{id,hostId:'peer',target});assert.equal(result.isError,false,JSON.stringify(result));assert.equal(result.structuredContent.remote,true);assert.equal(result.structuredContent.hostId,'peer');
  }
  assert.deepEqual(calls.filter(row=>row.name==='session_history_resume').map(row=>row.args.dryRun),[true,false]);
  assert.deepEqual(calls.filter(row=>row.name==='session_history_open').map(row=>row.args.target),['file','folder','project']);
  revokeOnStatus=true;
  for(const[name,args]of[['session_history_resume',{id,hostId:'peer',dryRun:false}],['session_history_open',{id,hostId:'peer',target:'file'}]]){
    runtime.config.emergencyLock=false;const before=calls.filter(row=>row.name===name).length;
    const result=await call(name,args);assert.equal(result.isError,true);assert.match(result.content[0].text,/Emergency Lock/);
    assert.equal(calls.filter(row=>row.name===name).length,before,'revocation during status lookup must prevent the actual peer action');
  }
  assert.equal(runtime.state.processes.size,0);assert.deepEqual(await fs.readdir(path.join(root,'processes')),[]);
  const audit=(await fs.readFile(runtime.state.callsPath,'utf8')).trim().split('\n').map(line=>JSON.parse(line));
  assert.ok(audit.every(row=>row.tool!=='open_path'&&row.tool!=='start_process'));
  const config=await call('get_config');assert.equal(JSON.stringify(config).includes('peer-fixture-secret'),false);
});

test('CLI shutdown joins and terminates an actual lazily created history worker',async t=>{
  const{root,roots,runtime,call}=await serverFixture(t,{enabled:true});await claude(roots,{cwd:root,turns:['shutdown worker boundary']});
  const result=await call('session_history_status');assert.equal(result.isError,false,JSON.stringify(result));
  const service=runtime.state.sessionHistory,worker=service.worker;assert.ok(worker&&worker.threadId>0);
  const closed=await runtime.close();assert.equal(closed.stopped,true);assert.equal(service.closed,true);assert.equal(service.worker,null);assert.equal(worker.threadId,-1);
  assert.equal(runtime.state.sessionHistoryFederation.closed,true);assert.equal(service.pending.size,0);
});

test('shutdown during lazy imports stays joinable and cannot start replacement workers',async t=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'constellation-history-import-close-'));
  const config={allowedRoots:[root],enableShell:false,sessionHistory:{enabled:true,historyDays:null,roots:isolatedRoots(root)}},state=createRuntimeState(root);
  const call=createToolHandler({config,configPath:path.join(root,'config.json'),state});
  t.after(async()=>{await (await state.sessionHistoryReady)?.close();await (await state.sessionHistoryFederationReady)?.close();await fs.rm(root,{recursive:true,force:true});});
  const pending=call('session_history_status',{}, {owner:'mcp'});state.shuttingDown=true;
  const settled=await Promise.allSettled([pending,state.sessionHistoryReady?.then(service=>service.close()),state.sessionHistoryFederationReady?.then(service=>service.close())]);
  assert.equal(settled[1].status,'fulfilled');assert.equal(settled[2].status,'fulfilled');
  assert.equal(state.sessionHistory.closed,true);assert.equal(state.sessionHistory.worker,null);assert.equal(state.sessionHistoryFederation.closed,true);
  for(const[name,args]of[['session_history_status',{}],['session_history_list',{}],['session_history_search',{query:'private history'}],['session_history_refresh',{}]])await assert.rejects(call(name,args,{owner:'mcp'}),/stopping/);
  await assert.rejects(fs.stat(path.join(root,'session-history','session-search.sqlite')),{code:'ENOENT'});
});
