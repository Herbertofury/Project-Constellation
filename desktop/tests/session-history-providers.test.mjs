import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {createRequire} from 'node:module';
import {harness,claude,codex,claudeRecords,jsonl,opencode2} from './fixtures/session-history.mjs';
import {SESSION_AGENTS} from '../src/session-history/service.mjs';
const require=createRequire(import.meta.url),upstream=require('./fixtures/orca-upstream.cjs');
const at='2026-11-20T10:00:00.000Z';
async function json(file,data){await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(file,JSON.stringify(data));}
async function allProviders(h){
 const r=h.roots,cwd=h.cwd;
 await claude(r,{cwd,turns:['claude beacon']});await codex(r,{cwd,text:'codex beacon'});
 await jsonl(path.join(r.qoderProjectsDir,'project','qoder.jsonl'),claudeRecords({id:'qoder',cwd,turns:['qoder beacon']}));
 await jsonl(path.join(r.codebuddyProjectsDir,'project','codebuddy.jsonl'),[{type:'message',role:'user',sessionId:'codebuddy',cwd,timestamp:at,content:'codebuddy beacon'}]);
 for(const[agent,root]of[['pi',r.piSessionsDir],['omp',r.ompSessionsDir],['prime-agent',r.primeAgentSessionsDir],['openclaw',path.join(r.openclawStateDir,'agents','main','sessions')]])await jsonl(path.join(root,agent+'.jsonl'),[{type:'session',version:3,id:agent,cwd,timestamp:at},{type:'message',timestamp:at,message:{role:'user',content:[{type:'text',text:agent+' beacon'}]}}]);
 await jsonl(path.join(r.cursorProjectsDir,'project','agent-transcripts','cursor.jsonl'),[{role:'user',timestamp:at,message:{content:'cursor beacon'}}]);
 await jsonl(path.join(r.copilotSessionsDir,'copilot','events.jsonl'),[{type:'session.start',timestamp:at,data:{sessionId:'copilot',context:{cwd},startTime:at}},{type:'user.message',timestamp:at,data:{content:'copilot beacon'}}]);
 await jsonl(path.join(r.antigravityBrainDir,'antigravity','.system_generated','logs','transcript.jsonl'),[{source:'USER_EXPLICIT',type:'USER_INPUT',created_at:at,content:'<USER_REQUEST>antigravity beacon</USER_REQUEST>'}]);
 await json(path.join(r.rovoSessionsDir,'rovo','metadata.json'),{title:'rovo',cwd,created_at:at});await json(path.join(r.rovoSessionsDir,'rovo','session_context.json'),{messages:[{role:'user',content:'rovo beacon',timestamp:at}]});
 await json(path.join(r.grokSessionsDir,'grok','summary.json'),{info:{id:'grok',cwd},num_chat_messages:1,created_at:at});await jsonl(path.join(r.grokSessionsDir,'grok','chat_history.jsonl'),[{type:'user',content:'grok beacon',timestamp:at}]);
 await json(path.join(r.devinTranscriptsDir,'devin.json'),{session_id:'devin',working_directory:cwd,steps:[{source:'user',message:'devin beacon',timestamp:at}]});
 await jsonl(path.join(r.droidSessionsDir,'droid.jsonl'),[{type:'session_start',id:'droid',cwd,timestamp:at},{type:'message',role:'user',text:'droid beacon',timestamp:at}]);
 await json(path.join(r.clineSessionsDir,'cline','cline.json'),{session_id:'cline',cwd,started_at:at});await json(path.join(r.clineSessionsDir,'cline','cline.messages.json'),{updated_at:at,messages:[{role:'user',content:'cline beacon',ts:at}]});
 const kimi=path.join(r.kimiSessionsDir,'workspace','session_kimi');await json(path.join(kimi,'state.json'),{title:'kimi',createdAt:at});await jsonl(path.join(kimi,'agents','main','wire.jsonl'),[{type:'context.append_message',message:{role:'user',origin:{kind:'user'},content:'kimi beacon'}}]);await jsonl(path.join(path.dirname(r.kimiSessionsDir),'session_index.jsonl'),[{sessionId:'session_kimi',workDir:cwd}]);
 const muse=await upstream.writeMuseScannerFixture(r.museSessionsDir);await fs.writeFile(muse,(await fs.readFile(muse,'utf8')).replaceAll('Muse vault title','muse beacon'));
 await json(path.join(r.jcodeSessionsDir,'session_jcode.json'),{id:'session_jcode',working_dir:cwd,created_at:at,messages:[{role:'user',content:[{type:'text',text:'jcode beacon'}]}]});
 const kiro='11111111-2222-4333-8444-555555555555';await json(path.join(r.kiroSessionsDir,kiro+'.json'),{cwd,created_at:at});await jsonl(path.join(r.kiroSessionsDir,kiro+'.jsonl'),[{kind:'Prompt',data:{meta:{timestamp:at},content:[{kind:'text',data:'kiro beacon'}]}}]);
 const oc1=path.join(h.root,'opencode.db');upstream.writeOpenCodeSqliteDatabase(oc1,[{id:'oc1',directory:cwd,turns:[{role:'user',parts:['opencode beacon']}]}]);const oc2=await opencode2(h.root,cwd);h.config.sessionHistory.roots.opencodeDbPaths=[oc1,oc2];
 upstream.writeOpenCodeSqliteDatabase(r.zcodeDbPath,[{id:'zcode',directory:cwd,turns:[{role:'user',parts:['zcode beacon']}]}]);
 await fs.mkdir(r.hermesHome,{recursive:true});const db=new DatabaseSync(path.join(r.hermesHome,'state.db'));db.exec('CREATE TABLE sessions(id TEXT PRIMARY KEY,parent_session_id TEXT,started_at REAL,cwd TEXT,source TEXT,title TEXT);CREATE TABLE messages(id INTEGER PRIMARY KEY,session_id TEXT,role TEXT,content TEXT,timestamp REAL)');db.prepare('INSERT INTO sessions VALUES (?,?,?,?,?,?)').run('hermes',null,Date.parse(at)/1000,cwd,'cli','Hermes');db.prepare('INSERT INTO messages VALUES (1,?,?,?,?)').run('hermes','user','hermes beacon',Date.parse(at)/1000);db.close();
}
test('every released Orca provider is discovered and its real transcript format is searchable',async t=>{
 const h=await harness(t);await allProviders(h);const status=await h.service.configure({enabled:true});const listed=await h.service.list({limit:100});
 const actual=[...new Set(listed.sessions.map(s=>s.agent))].sort();assert.deepEqual(actual,SESSION_AGENTS.map(s=>s.id).sort(),JSON.stringify({status,issues:listed.issues}));
 for(const{ id:agent}of SESSION_AGENTS){await t.test(agent,async()=>{const result=await h.service.search({query:agent==='opencode2'?'quasar':'beacon',agents:[agent]});assert.equal(result.hits.length,1,JSON.stringify(result));assert.equal(result.hits[0].agent,agent);const detail=await h.service.details({id:result.hits[0].id});assert.ok(detail.firstPrompt,agent+' has no first prompt');});}
});
