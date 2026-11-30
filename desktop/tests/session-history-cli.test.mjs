import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {harness,claude} from './fixtures/session-history.mjs';
const entry=fileURLToPath(new URL('../bin/constellation-commander.mjs',import.meta.url));
function run(h,args,extra={}){return new Promise((resolve,reject)=>{const child=spawn(process.execPath,[entry,...args],{env:{...process.env,CONSTELLATION_COMMANDER_HOME:h.baseDir,CONSTELLATION_ALLOWED_ROOTS:h.root,...extra},stdio:['ignore','pipe','pipe']});let stdout='',stderr='';child.stdout.on('data',chunk=>stdout+=chunk);child.stderr.on('data',chunk=>stderr+=chunk);const timer=setTimeout(()=>{child.kill();reject(new Error('Session CLI did not close its workers'));},15000);child.on('error',reject);child.on('exit',code=>{clearTimeout(timer);resolve({code,stdout,stderr});});});}
async function persisted(t){const h=await harness(t);await fs.mkdir(h.baseDir,{recursive:true});await fs.writeFile(path.join(h.baseDir,'config.json'),JSON.stringify(h.config));return h;}
test('sessions/search CLI uses real index, prints parseable JSON and exits without a server',async t=>{
 const h=await persisted(t);await claude(h.roots,{cwd:h.cwd,turns:['clibeacon original history']});
 const disabled=await run(h,['search','clibeacon','--json']);assert.equal(disabled.code,2,disabled.stderr);assert.equal(JSON.parse(disabled.stdout).reason,'disabled');assert.doesNotMatch(disabled.stdout,/Local MCP:|Health:|bearerToken/);
 const enabled=await run(h,['sessions','enable','--json']);assert.equal(enabled.code,0,enabled.stderr);assert.equal(JSON.parse(enabled.stdout).enabled,true);
 const result=await run(h,['search','clibeacon','--agent','claude','--path',h.cwd,'--json']);assert.equal(result.code,0,result.stderr);const parsed=JSON.parse(result.stdout);assert.equal(parsed.hits.length,1);
 const alias=await run(h,['search','--query','clibeacon','--agent','claude','--debug','--json']);assert.equal(alias.code,0,alias.stderr);assert.equal(JSON.parse(alias.stdout).hits[0].id,parsed.hits[0].id);assert.equal(typeof JSON.parse(alias.stdout).debug.route,'string');
 const debug=await run(h,['search','--query=clibeacon','--debug']);assert.equal(debug.code,0,debug.stderr);assert.match(debug.stdout,/Planner debug:[\s\S]*"route"/);
 const status=await run(h,['search','--index-status','--json']);assert.equal(status.code,0,status.stderr);assert.equal(JSON.parse(status.stdout).enabled,true);
 const ambiguous=await run(h,['search','clibeacon','--query','another']);assert.equal(ambiguous.code,1);assert.match(ambiguous.stderr,/not both/);
 const conflict=await run(h,['search','--index-status','--fresh']);assert.equal(conflict.code,1);assert.match(conflict.stderr,/cannot be combined/);
 const detail=await run(h,['sessions','details',parsed.hits[0].id,'--json']);assert.equal(detail.code,0,detail.stderr);assert.equal(JSON.parse(detail.stdout).firstPrompt,'clibeacon original history');
 const resume=await run(h,['sessions','resume',parsed.hits[0].id,'--json']);assert.equal(resume.code,0,resume.stderr);assert.equal(JSON.parse(resume.stdout).canResume,true);assert.doesNotMatch(resume.stdout,/session_id/);
 const list=await run(h,['sessions','list','--json']);assert.equal(JSON.parse(list.stdout).total,1);
 const clear=await run(h,['sessions','clear','--json']);assert.equal(clear.code,0,clear.stderr);const source=await fs.readdir(path.join(h.roots.claudeProjectsDir,'project'));assert.equal(source.length,1);
});
test('CLI peer credentials come from environment and are absent from command output',async t=>{
 const h=await persisted(t);const token='test-secret-never-output';const configured=await run(h,['sessions','peer','--id','office','--name','Office','--endpoint','https://example.com/mcp','--token-env','CONSTELLATION_TEST_PEER_TOKEN','--json'],{CONSTELLATION_TEST_PEER_TOKEN:token});assert.equal(configured.code,0,configured.stderr);assert.equal(configured.stdout.includes(token),false);assert.equal(JSON.parse(configured.stdout).peers[0].tokenConfigured,true);
 const peers=await run(h,['sessions','peers','--json']);assert.equal(peers.stdout.includes(token),false);
 const invalid=await run(h,['search','anything','--nonsense']);assert.equal(invalid.code,1);assert.match(invalid.stderr,/Unknown option/);
 const help=await run(h,['sessions','--help']);assert.equal(help.code,0);assert.match(help.stdout,/Indexing is disabled/);
});
