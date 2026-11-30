import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {harness,claude} from './fixtures/session-history.mjs';
import {SessionHistoryFederation} from '../src/session-history/federation.mjs';
async function peerServer(t,service){
 const calls=[],token='synthetic-peer-secret';
 const server=http.createServer(async(req,res)=>{if(req.headers.authorization!==`Bearer ${token}`){res.writeHead(401);return res.end();}let body='';for await(const part of req)body+=part;const msg=JSON.parse(body);let result;
 try{if(msg.method==='notifications/initialized'){res.writeHead(204);return res.end();}if(msg.method==='initialize'){result={protocolVersion:'2025-06-18',capabilities:{tools:{}}};res.setHeader('Mcp-Session-Id','fixture-session');}
 else{assert.equal(req.headers['mcp-session-id'],'fixture-session');const{name,arguments:args}=msg.params;calls.push({name,args});assert.match(name,/^session_history_/);assert.ok(args.hosts?.[0]==='local'||args.hostId==='local');const method=name.replace('session_history_','');result={structuredContent:await service[method](args),content:[]};}
 res.setHeader('content-type','application/json');res.end(JSON.stringify({jsonrpc:'2.0',id:msg.id,result}));}catch(error){res.statusCode=500;res.end(JSON.stringify({error:{message:error.message}}));}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve);}));return{endpoint:`http://127.0.0.1:${server.address().port}/mcp`,token,calls};
}
test('federation merges real MCP hosts, preserves every page and fences changed generations',async t=>{
 const local=await harness(t),remote=await harness(t);remote.service.hostId='remote-fixture';
 for(let i=0;i<4;i++){await claude(local.roots,{id:`local-${i}`,cwd:local.cwd,turns:[`galaxy local ${i}`],timestamp:`2026-11-${10+i}T00:00:00Z`});await claude(remote.roots,{id:`remote-${i}`,cwd:remote.cwd,turns:[`galaxy remote ${i}`],timestamp:`2026-11-${20+i}T00:00:00Z`});}
 await Promise.all([local.service.configure({enabled:true}),remote.service.configure({enabled:true})]);const server=await peerServer(t,remote.service),federation=new SessionHistoryFederation({local:local.service,config:local.config});t.after(()=>federation.close());
 await federation.configurePeer({id:'peer-one',name:'Other computer',endpoint:server.endpoint,bearerToken:server.token});assert.equal(JSON.stringify(federation.peers()).includes(server.token),false);
 const hosts=[local.service.hostId,'peer-one'];let page=await federation.search({query:'galaxy',sort:'newest',hosts,limit:3});assert.equal(page.hits.length,3);assert.ok(page.hits.every(h=>h.hostId==='peer-one'));const rows=[...page.hits];let count=0;
 while(page.page.hasMore){assert.ok(++count<10);page=await federation.search({query:'galaxy',sort:'newest',hosts,limit:3,cursor:page.page.cursor});assert.equal(page.kind,'results');rows.push(...page.hits);}
 assert.equal(rows.length,8);assert.equal(new Set(rows.map(r=>r.hostId+':'+r.id)).size,8);assert.ok(rows.every((row,i)=>!i||Date.parse(rows[i-1].updatedAt)>=Date.parse(row.updatedAt)));
 // Independent BM25 corpora cannot be globally score-sorted. The released merge
 // starts each page in host-ID order and preserves each host's ranked sequence.
 const localRank=(await local.service.search({query:'galaxy',sort:'relevance',limit:20})).hits.map(row=>row.id);
 const remoteRank=(await remote.service.search({query:'galaxy',sort:'relevance',limit:20})).hits.map(row=>row.id);
 let relevance=await federation.search({query:'galaxy',sort:'relevance',hosts,limit:3});const ranked=[...relevance.hits];
 assert.deepEqual(relevance.hits.map(row=>row.hostId),[local.service.hostId,'peer-one',local.service.hostId]);
 while(relevance.page.hasMore){relevance=await federation.search({query:'galaxy',sort:'relevance',hosts,limit:3,cursor:relevance.page.cursor});ranked.push(...relevance.hits);}
 assert.equal(ranked.length,8);assert.equal(new Set(ranked.map(row=>row.hostId+':'+row.id)).size,8);
 assert.deepEqual(ranked.filter(row=>row.hostId===local.service.hostId).map(row=>row.id),localRank);
 assert.deepEqual(ranked.filter(row=>row.hostId==='peer-one').map(row=>row.id),remoteRank);
 const one=rows.find(r=>r.hostId==='peer-one');assert.match((await federation.details({hostId:one.hostId,id:one.id})).firstPrompt,/galaxy remote/);
 const plan=await federation.resume({hostId:one.hostId,id:one.id,dryRun:true});assert.equal(plan.remote,true);assert.equal(plan.executed,false);assert.equal(server.calls.at(-1).args.dryRun,true);
 const unconfirmed=await federation.resume({hostId:one.hostId,id:one.id,dryRun:false});assert.equal(unconfirmed.remote,true);assert.equal(unconfirmed.executed,false);assert.equal(unconfirmed.uncertain,true);assert.match(unconfirmed.reason,/no managed-session launch receipt/);
 const first=await federation.search({query:'galaxy',hosts,limit:1});await claude(remote.roots,{id:'late',cwd:remote.cwd,turns:['galaxy late']});await remote.service.refresh();assert.equal((await federation.search({query:'galaxy',hosts,limit:1,cursor:first.page.cursor})).kind,'stale-cursor');
 assert.ok(server.calls.every(call=>call.name!=='session_history_configure'));
});

test('peer consent, transport failure, validation, and secret redaction are explicit',async t=>{
 const local=await harness(t),remote=await harness(t);const server=await peerServer(t,remote.service);const federation=new SessionHistoryFederation({local:local.service,config:local.config,requestTimeoutMs:2000});t.after(()=>federation.close());
 await assert.rejects(federation.configurePeer({id:'x',name:'unsafe',endpoint:'http://example.com/mcp',bearerToken:'secret'}),/HTTPS/);
 await assert.rejects(federation.configurePeer({id:'x',name:'unsafe',endpoint:'https://user:password@example.com/mcp',bearerToken:'secret'}),/credentials/);
 await federation.configurePeer({id:'peer',name:'Disabled peer',endpoint:server.endpoint,bearerToken:server.token});const result=await federation.search({hosts:['peer'],query:'anything'});assert.equal(result.hits.length,0);assert.equal(result.incomplete,true);assert.equal(result.hosts[0].enabled,false);assert.equal(server.calls.filter(c=>c.name==='session_history_search').length,0);
 await federation.configurePeer({id:'peer',bearerToken:'wrong-secret'});const failed=await federation.search({hosts:['peer'],query:'anything'});assert.equal(failed.incomplete,true);assert.match(failed.hosts[0].error,/401/);assert.equal(JSON.stringify(failed).includes('wrong-secret'),false);assert.equal(JSON.stringify(await federation.status()).includes('synthetic-peer-secret'),false);
 await federation.configurePeer({id:'peer',remove:true});assert.deepEqual(federation.peers(),[]);
});

test('shutdown aborts a real hanging peer response and refuses queued or later operations',async t=>{
 const local=await harness(t);let reached;const hanging=new Promise(resolve=>{reached=resolve;});
 const server=http.createServer(async(req,res)=>{let body='';for await(const part of req)body+=part;const message=JSON.parse(body);
  if(message.method==='notifications/initialized'){res.writeHead(204);res.end();return;}
  if(message.params?.name==='session_history_search'){reached();return;}
  const result=message.method==='initialize'?{protocolVersion:'2025-06-18',capabilities:{tools:{}}}:{structuredContent:{enabled:true,phase:'current',generation:1},content:[]};
  res.setHeader('content-type','application/json');res.end(JSON.stringify({jsonrpc:'2.0',id:message.id,result}));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve);}));
 const federation=new SessionHistoryFederation({local:local.service,config:local.config,requestTimeoutMs:150000});t.after(()=>federation.close());
 await federation.configurePeer({id:'hanging',name:'Hanging source',endpoint:`http://127.0.0.1:${server.address().port}/mcp`,bearerToken:'synthetic-secret'});
 const query=federation.search({hosts:['hanging'],query:'galaxy'}),rejected=assert.rejects(query,/closed/);await hanging;
 const start=Date.now();federation.close();await rejected;assert.ok(Date.now()-start<2000,'close aborts the 150-second transport wait');assert.equal(federation.requests.size,0);assert.equal(federation.connections.size,0);
 await assert.rejects(federation.status(),/closed/);await assert.rejects(federation.details({id:'irrelevant'}),/closed/);await assert.rejects(federation.resume({id:'irrelevant'}),/closed/);await assert.rejects(federation.open({id:'irrelevant'}),/closed/);await assert.rejects(federation.configurePeer({id:'later',name:'later'}),/closed/);
 let saved,finishSave,saves=0;const saving=new Promise(resolve=>{saved=resolve;});const config={...local.config,sessionHistoryPeers:[]};
 const queued=new SessionHistoryFederation({local:local.service,config,saveConfig:async()=>{saves++;saved();await new Promise(resolve=>{finishSave=resolve;});}});
 const first=queued.configurePeer({id:'first',name:'First',endpoint:'http://localhost/mcp',bearerToken:'synthetic'}),firstRejected=assert.rejects(first,/closed/);await saving;
 const second=queued.configurePeer({id:'second',name:'Second',endpoint:'http://localhost/mcp',bearerToken:'synthetic'}),secondRejected=assert.rejects(second,/closed/);queued.close();finishSave();await Promise.all([firstRejected,secondRejected]);assert.equal(saves,1);assert.deepEqual(config.sessionHistoryPeers.map(peer=>peer.id),['first']);
});

test('remote resume and open recheck caller permission after delayed peer status',async t=>{
 const local=await harness(t),actions=[];let statusSeen,releaseStatus;
 const server=http.createServer(async(req,res)=>{let body='';for await(const chunk of req)body+=chunk;const message=JSON.parse(body);
  if(message.method==='notifications/initialized'){res.writeHead(204);res.end();return;}
  let result={protocolVersion:'2025-06-18',capabilities:{tools:{}}};
  if(message.method==='tools/call'){
   if(message.params.name==='session_history_status'){statusSeen();await new Promise(resolve=>{releaseStatus=resolve;});result={structuredContent:{enabled:true,phase:'current',generation:1},content:[]};}
   else{actions.push(message.params.name);result={structuredContent:{canResume:true,canOpen:true},content:[]};}
  }
  res.setHeader('content-type','application/json');res.end(JSON.stringify({jsonrpc:'2.0',id:message.id,result}));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve);}));
 const federation=new SessionHistoryFederation({local:local.service,config:local.config});t.after(()=>federation.close());await federation.configurePeer({id:'delayed',name:'Delayed peer',endpoint:`http://127.0.0.1:${server.address().port}/mcp`,bearerToken:'synthetic'});
 for(const method of ['resume','open']){
  let permitted=true;const waiting=new Promise(resolve=>{statusSeen=resolve;});
  const result=federation[method]({hostId:'delayed',id:'opaque-test-id',dryRun:false,target:'folder'},{canContinue:async()=>{if(!permitted)throw new Error('Caller permission revoked');}}),rejected=assert.rejects(result,/permission revoked/);
  await waiting;permitted=false;releaseStatus();await rejected;
 }
 assert.deepEqual(actions,[],'neither remote effect was dispatched after revocation');
});
