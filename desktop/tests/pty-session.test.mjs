import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {startManagedProcess,readManagedOutput,interactManagedProcess,stopManagedProcess} from '../src/process-manager.mjs';
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const command=code=>process.platform==='win32'?`& '${process.execPath.replaceAll("'","''")}' -e '${code.replaceAll("'","''")}'`:`'${process.execPath}' -e '${code.replaceAll("'","'\\''")}'`;
async function fixture(t){
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'constellation-pty-'));
  const config={allowedRoots:[dir],enableShell:true,blockedCommands:[],defaultShell:process.platform==='win32'?'powershell':'/bin/bash'},state={baseDir:dir,processes:new Map()};
  t.after(async()=>{for(const session of state.processes.values())await stopManagedProcess(session);await fs.rm(dir,{recursive:true,force:true});});
  return {dir,config,state};
}
async function untilOutput(session,pattern){for(let n=0;n<200;n++){const result=await readManagedOutput(session,{byte_offset:0,length:0});if(pattern.test(result.output))return result.output;await delay(25);}assert.fail(`Terminal did not produce ${pattern}: ${(await readManagedOutput(session,{byte_offset:0,length:0})).output}`);}
test('real PTY preserves TTY detection, raw input, Unicode, resize, durable output and exit',async t=>{
  const{dir,config,state}=await fixture(t);
  const code='process.stdin.setRawMode(true);console.log(JSON.stringify({in:process.stdin.isTTY,out:process.stdout.isTTY,cols:process.stdout.columns,rows:process.stdout.rows}));process.stdout.on("resize",()=>console.log("SIZE:"+process.stdout.columns+"x"+process.stdout.rows));process.stdin.on("data",d=>{console.log("INPUT:"+d.toString());if(d.includes(4)){console.log("END:✓星");process.exit(0)}})';
  const started=await startManagedProcess({command:command(code),cwd:dir},config,state,null,{pty:true,cols:91,rows:27});
  assert.equal(started.terminal,true);const session=state.processes.get(started.session_id);
  assert.match(await untilOutput(session,/"rows":27/),/"in":true,"out":true,"cols":91/);
  await interactManagedProcess(session,{input:'',raw:true,read:false,cols:103,rows:35});await untilOutput(session,/SIZE:103x35/);
  await interactManagedProcess(session,{input:'héllo星',raw:true,read:false});await untilOutput(session,/INPUT:héllo星/);
  await interactManagedProcess(session,{input:'\x04',raw:true,read:false});await session.closed;
  assert.equal(session.status,'finished');assert.equal(session.exitCode,0);
  assert.match(await fs.readFile(session.logPath,'utf8'),/END:✓星/);assert.equal(JSON.parse(await fs.readFile(session.metaPath,'utf8')).terminal,true);
});
test('PTY stop waits for owned exit, concurrent stop is idempotent, another terminal stays alive',async t=>{
  const{dir,config,state}=await fixture(t),args={command:command('console.log("READY");setInterval(()=>{},1000)'),cwd:dir};
  const a=await startManagedProcess(args,config,state,null,{pty:true}),b=await startManagedProcess(args,config,state,null,{pty:true});
  const first=state.processes.get(a.session_id),second=state.processes.get(b.session_id);await untilOutput(first,/READY/);await untilOutput(second,/READY/);
  const results=await Promise.all([stopManagedProcess(first),stopManagedProcess(first)]);assert.ok(results.every(s=>s.status==='terminated'));assert.equal(second.child.exitCode,null);
  await stopManagedProcess(second);assert.equal(second.status,'terminated');
});
test('PTY launch respects shell denial, shutdown and invalid dimensions',async t=>{
  const{dir,config,state}=await fixture(t),args={command:command('process.exit(0)'),cwd:dir};
  await assert.rejects(startManagedProcess(args,{...config,enableShell:false},state,null,{pty:true}),/disabled/i);
  await assert.rejects(startManagedProcess(args,config,state,null,{pty:true,cols:0}),/dimensions/i);
  await assert.rejects(startManagedProcess(args,config,state,()=>{state.shuttingDown=true;},{pty:true}),/stopped/i);assert.equal(state.processes.size,0);
});
