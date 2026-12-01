import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {zstdCompressSync} from 'node:zlib';
import {harness,claude,codex,claudeRecords,jsonl} from './fixtures/session-history.mjs';
const ids=result=>result.hits.map(s=>s.sessionId);

test('FTS phrase, identifier, typo, operators, Unicode, excluded tools and explicit empty agent selection',async t=>{
 const h=await harness(t);await claude(h.roots,{id:'one',cwd:h.cwd,turns:['Find telescope celestial catalog; renderWidgetPanel src/cloud/nebula.ts café 한국어']});
 await claude(h.roots,{id:'two',cwd:h.cwd,turns:['Another telescope discovery is ready']});
 const file=await claude(h.roots,{id:'tools',cwd:h.cwd,turns:['unrelated request']});await fs.appendFile(file,JSON.stringify({type:'user',sessionId:'tools',cwd:h.cwd,message:{role:'user',content:[{type:'tool_result',content:'forbiddentooltext'}]}})+'\n');
 await h.service.configure({enabled:true});
 assert.deepEqual(ids(await h.service.search({query:'"celestial catalog"'})),['one']);
 assert.deepEqual(ids(await h.service.search({query:'Widget',scope:'all'})),['one']);
 assert.deepEqual(ids(await h.service.search({query:'src/cloud/nebula.ts'})),['one']);
 assert.equal((await h.service.search({query:'teleskope'})).hits.length,2);
 assert.deepEqual(ids(await h.service.search({query:'한국어'})),['one']);
 assert.equal((await h.service.search({query:'forbiddentooltext',scope:'all'})).hits.length,0);
 assert.equal((await h.service.search({query:'telescope',agents:[]})).hits.length,0);
 assert.equal((await h.service.search({query:'telescope repo:"workspace" path:"'+h.cwd+'"'})).hits.length,2);
 assert.equal((await h.service.search({query:'telescope path:"impossible-source-location"'})).hits.length,0);
 assert.equal((await h.service.search({query:'telescope '.repeat(100)})).truncated.query,true);
});

test('native pagination rejects query changes, malformed cursors, updates and rebuilds',async t=>{
 const h=await harness(t);for(let i=0;i<5;i++)await claude(h.roots,{id:'page-'+i,cwd:h.cwd,turns:['sharedtoken independent '+i],timestamp:`2026-11-${10+i}T00:00:00Z`});await h.service.configure({enabled:true});
 const first=await h.service.search({query:'sharedtoken',limit:2,sort:'newest'});assert.equal(first.hits.length,2);assert.equal(first.page.hasMore,true);
 const second=await h.service.search({query:'sharedtoken',limit:2,sort:'newest',cursor:first.page.cursor});assert.equal(second.hits.length,2);assert.equal(new Set([...first.hits,...second.hits].map(s=>s.id)).size,4);
 assert.equal((await h.service.search({query:'changed',cursor:first.page.cursor})).kind,'malformed-cursor');assert.equal((await h.service.search({query:'sharedtoken',cursor:'{}'})).kind,'malformed-cursor');
 await claude(h.roots,{id:'new',cwd:h.cwd,turns:['sharedtoken new']});await h.service.refresh();assert.equal((await h.service.search({query:'sharedtoken',cursor:first.page.cursor,sort:'newest'})).kind,'stale-cursor');
 const before=await h.service.search({query:'sharedtoken',limit:1});await h.service.clear();await h.service.refresh();assert.equal((await h.service.search({query:'sharedtoken',cursor:before.page.cursor})).kind,'stale-cursor');
});

test('native change notifications index appends and closed JSONL tails without an idle poll',async t=>{
 const h=await harness(t);const file=await claude(h.roots,{cwd:h.cwd,turns:['initial text']});await h.service.configure({enabled:true});
 const notified=new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('Filesystem update did not reach index')),7000);h.service.onChange=status=>{if(status.phase==='current'&&status.messagesIndexed>2){clearTimeout(timer);resolve(status);}};});
 await fs.appendFile(file,claudeRecords({cwd:h.cwd,turns:['notificationneedle'],start:2}).map(r=>JSON.stringify(r)).join('\n')+'\n');await notified;assert.equal((await h.service.search({query:'notificationneedle'})).hits.length,1);
 const tail=JSON.stringify(claudeRecords({cwd:h.cwd,turns:['partialtailneedle'],start:4})[0]);await fs.appendFile(file,tail.slice(0,-1));await h.service.refresh();assert.equal((await h.service.search({query:'partialtailneedle'})).hits.length,0);await fs.appendFile(file,'}\n');await h.service.refresh();assert.equal((await h.service.search({query:'partialtailneedle'})).hits.length,1);
});

test('filesystem scope revocation hides cached text and refuses fresh reads',async t=>{
 const h=await harness(t);await claude(h.roots,{cwd:h.cwd,turns:['privatebeacon']});await h.service.configure({enabled:true});assert.equal((await h.service.search({query:'privatebeacon'})).hits.length,1);
 h.config.allowedRoots=[h.cwd];await h.service.permissionsChanged();const revoked=await h.service.search({query:'privatebeacon'});assert.equal(revoked.hits.length,0);assert.equal((await h.service.status()).phase,'degraded');
});

test('Codex compressed archives are indexed using native Zstandard',async t=>{
 const h=await harness(t),file=await codex(h.roots,{cwd:h.cwd,text:'compressedarchivebeacon'});await fs.writeFile(file+'.zst',zstdCompressSync(await fs.readFile(file)));await fs.rm(file);await h.service.configure({enabled:true});assert.equal((await h.service.search({query:'compressedarchivebeacon'})).hits.length,1);
});

test('fork folding, five-turn previews, child sessions, and source open plans preserve identity',async t=>{
 const h=await harness(t),turns=['forkbeacon start','second step','third step','fourth step','last step'];
 const file=await claude(h.roots,{id:'parent',cwd:h.cwd,turns});await claude(h.roots,{id:'copy',cwd:h.cwd,turns,timestamp:'2026-11-21T00:00:00Z'});
 await jsonl(path.join(h.roots.claudeProjectsDir,'project','parent','subagents','agent-child.jsonl'),claudeRecords({id:'child',cwd:h.cwd,turns:['childtaskbeacon']}));
 await h.service.configure({enabled:true});const folded=await h.service.search({query:'forkbeacon'});assert.equal(folded.hits.length,1);assert.ok(folded.hits[0].duplicateCount>=1);
 const list=await h.service.list({hideEmpty:true});assert.equal(list.total,2);const parent=list.sessions.find(s=>s.sessionId==='parent');const details=await h.service.details({id:parent.id});assert.equal(details.subagents.length,1);assert.equal(details.subagents[0].sessionId,'child');assert.ok(details.session.previewMessages.length<=5);assert.equal(details.logPath,file);
 assert.equal((await h.service.open({id:parent.id,target:'file'})).path,file);assert.equal((await h.service.open({id:parent.id,target:'folder'})).path,path.dirname(file));assert.equal((await h.service.open({id:parent.id,target:'project'})).path,h.cwd);
 assert.equal((await h.service.list({since:'2026-11-21T00:00:00Z'})).total,1);
});

test('corrupted derived index rebuilds from untouched source transcripts',async t=>{
 const h=await harness(t),file=await claude(h.roots,{cwd:h.cwd,turns:['recoverablebeacon']});const original=await fs.readFile(file);const index=path.join(h.baseDir,'session-history','session-search.sqlite');await fs.mkdir(path.dirname(index),{recursive:true});await fs.writeFile(index,'broken SQLite cache');await h.service.configure({enabled:true});assert.equal((await h.service.search({query:'recoverablebeacon'})).hits.length,1);assert.deepEqual(await fs.readFile(file),original);
});

test('full browse inventory survives query candidate bounds with explicit truncation',async t=>{
 const h=await harness(t);await Promise.all(Array.from({length:625},(_,i)=>claude(h.roots,{id:'large-'+i,cwd:h.cwd,turns:['commonbeacon separate opening '+i]})));const started=performance.now();await h.service.configure({enabled:true});const list=await h.service.list({limit:25});assert.equal(list.total,625);assert.equal(list.hasMore,true);assert.equal((await h.service.list({offset:600,limit:25})).sessions.length,25);
 const search=await h.service.search({query:'commonbeacon',limit:25});assert.equal(search.hits.length,25);assert.equal(search.truncated.candidates,true);t.diagnostic(`625 real JSONL sources indexed and searched in ${Math.round(performance.now()-started)} ms on this runner`);
});
