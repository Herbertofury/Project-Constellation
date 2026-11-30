import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {harness,claude,codex,opencode2,claudeRecords,jsonl} from './fixtures/session-history.mjs';
import {SessionHistoryService,SESSION_AGENTS} from '../src/session-history/service.mjs';

test('index consent is durable, disabled startup touches no source/index, and metadata remains available',async t=>{
 const h=await harness(t);await claude(h.roots,{cwd:h.cwd});
 assert.equal((await h.service.status()).enabled,false);assert.equal(h.service.worker,null);
 assert.equal((await h.service.search({query:'discovery'})).reason,'disabled');
 await assert.rejects(fs.stat(path.join(h.baseDir,'session-history','session-search.sqlite')),{code:'ENOENT'});
 const list=await h.service.list();assert.equal(list.sessions.length,1);assert.equal(list.sessions[0].agent,'claude');
 await assert.rejects(fs.stat(path.join(h.baseDir,'session-history','session-search.sqlite')),{code:'ENOENT'});
 const status=await h.service.configure({enabled:true});assert.equal(h.saves,1);assert.equal(status.enabled,true);assert.ok(status.messagesIndexed>=2,JSON.stringify(status));
 const result=await h.service.search({query:'discovery'});assert.equal(result.kind,'results');assert.equal(result.hits.length,1);assert.match(result.hits[0].evidence.snippet,/\[\[discovery\]\]/);
 assert.equal(SESSION_AGENTS.length,24);await h.service.configure({enabled:false});assert.equal(h.service.worker,null);
});

test('real Codex JSONL and OpenCode 2 SQLite sessions index through bundled readers',async t=>{
 const h=await harness(t);await codex(h.roots,{cwd:h.cwd,text:'supernova codex history'});h.config.sessionHistory.roots.opencodeDbPaths=[await opencode2(h.root,h.cwd)];
 const status=await h.service.configure({enabled:true});assert.ok(status.messagesIndexed>=3,JSON.stringify(status));
 const list=await h.service.list();assert.deepEqual(new Set(list.sessions.map(s=>s.agent)),new Set(['codex','opencode2']),JSON.stringify(list.issues));
 const result=await h.service.search({query:'quasar',agents:['opencode2']});assert.equal(result.hits.length,1,JSON.stringify(result));
 const details=await h.service.details({id:result.hits[0].id});assert.equal(details.firstPrompt,'quasar sqlite search');
});

test('full prompt and preview, filters, safe resume, append, rewrite, restart, and clear preserve source',async t=>{
 const h=await harness(t);const prompt='long opening '+ 'λ'.repeat(9000)+' terminalneedle';
 const file=await claude(h.roots,{id:'alpha',cwd:h.cwd,turns:[prompt,'later conversation']});
 await claude(h.roots,{id:'beta',cwd:h.cwd,turns:['another galaxy'],timestamp:'2026-11-21T10:00:00Z'});
 await h.service.configure({enabled:true});const found=await h.service.search({query:'terminalneedle',scopePaths:[h.cwd],agents:['claude']});assert.equal(found.hits.length,1);
 const id=found.hits[0].id;assert.equal((await h.service.details({id})).firstPrompt,prompt);
 const plan=await h.service.resume({id});assert.equal(plan.canResume,true,JSON.stringify(plan));assert.match(plan.command,/claude.*--resume.*alpha/);assert.equal(plan.cwd,h.cwd);
 assert.equal((await h.service.search({query:'terminalneedle',agents:['codex']})).hits.length,0);
 await fs.appendFile(file,claudeRecords({id:'alpha',cwd:h.cwd,turns:['appendneedle'],start:4}).map(x=>JSON.stringify(x)).join('\n')+'\n');await h.service.refresh();assert.equal((await h.service.search({query:'appendneedle'})).hits.length,1);
 await jsonl(file,claudeRecords({id:'alpha',cwd:h.cwd,turns:['rewrittenneedle']}));await h.service.refresh();assert.equal((await h.service.search({query:'terminalneedle'})).hits.length,0);assert.equal((await h.service.search({query:'rewrittenneedle'})).hits.length,1);
 await h.service.close();const restarted=new SessionHistoryService({baseDir:h.baseDir,config:h.config});t.after(()=>restarted.close());assert.equal((await restarted.search({query:'rewrittenneedle'})).hits.length,1);
 await restarted.clear();await assert.rejects(fs.stat(path.join(h.baseDir,'session-history','session-search.sqlite')),{code:'ENOENT'});assert.ok((await fs.stat(file)).size>0);
});

test('source replacement and deleted logs never resume another session',async t=>{
 const h=await harness(t);const file=await claude(h.roots,{id:'original',cwd:h.cwd});const list=await h.service.list();const id=list.sessions[0].id;
 await jsonl(file,claudeRecords({id:'replacement',cwd:h.cwd}));assert.equal((await h.service.resume({id})).canResume,false);
 await fs.rm(file);assert.equal((await h.service.details({id})).session.sourcePresence,'missing');
});

test('permission boundaries, argument validation, and concurrent settings survive changes',async t=>{
 const h=await harness(t);await assert.rejects(h.service.configure({roots:{claudeProjectsDir:path.dirname(h.root)}}),/outside allowed roots/);
 await assert.rejects(h.service.search({query:42}));
 await Promise.all([h.service.configure({historyDays:30}),h.service.configure({enabled:true})]);assert.equal(h.config.sessionHistory.historyDays,30);assert.equal(h.config.sessionHistory.enabled,true);
 await assert.rejects(h.service.list({agents:['bogus']}),/Unknown session agent/);await assert.rejects(h.service.details({id:'../../etc/passwd'}),/Unknown session ID/);
});

test('close and permission revocation cancel an active real indexing settings transition',async t=>{
 for(const action of ['close','permissionsChanged'])await t.test(action,async t=>{
  const h=await harness(t);const file=await claude(h.roots,{cwd:h.cwd,turns:Array.from({length:1500},(_,i)=>`shutdown source ${i} ${'context '.repeat(20)}`)});
  let began;const indexing=new Promise(resolve=>{began=resolve;});h.service.onChange=status=>{if(status.phase==='indexing')began();};
  const configure=h.service.configure({enabled:true}),cancelled=assert.rejects(configure,/cancelled|closed|worker exited|permissions are changing/i);await indexing;
  if(action==='permissionsChanged')h.config.allowedRoots=[h.cwd];
  const start=Date.now();await h.service[action]();await cancelled;assert.ok(Date.now()-start<4000,'shutdown does not await the source scan timeout');assert.equal(h.service.worker,null);assert.equal(h.service.pending.size,0);assert.ok((await fs.stat(file)).size>0);
  if(action==='permissionsChanged')assert.equal((await h.service.search({query:'shutdown'})).hits.length,0,'revoked cached text remains hidden after restart');
 });
});
