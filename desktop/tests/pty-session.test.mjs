import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import syncFs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import outputPatch from '../scripts/patch-node-pty-output.cjs';
import {startManagedProcess,readManagedOutput,interactManagedProcess,stopManagedProcess,validateTrustedWslLaunch} from '../src/process-manager.mjs';
import {wrapWslResumeCommand} from '../src/session-history/wsl-runtime.mjs';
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

test('PTY rechecks live caller authorization after native-module loading',async t=>{
  const{dir,config,state}=await fixture(t);let checks=0;
  await assert.rejects(startManagedProcess({command:command('require("node:fs").writeFileSync("unexpected-launch","started")'),cwd:dir},config,state,async()=>{
    if(++checks===2){await Promise.resolve();throw new Error('Caller authorization revoked during native loading');}
  },{pty:true}),/Caller authorization revoked/);
  assert.equal(checks,2);assert.equal(state.processes.size,0);
  await assert.rejects(fs.stat(path.join(dir,'unexpected-launch')),{code:'ENOENT'});
  assert.equal((await fs.readdir(path.join(dir,'processes'))).some(name=>name.endsWith('.ps1')),false);
});

test('private WSL launch reuses literal parsing and freezes exactly matching structured arguments',()=>{
  const distro="Distro 'quoted'",guestCommand="cd '/home/path with spaces' && claude --resume '$(touch never); 星'",exe='C:\\Windows\\System32\\wsl.exe';
  const launch={exe,args:['-d',distro,'--exec','/bin/sh','-lc',guestCommand]},copy=wrapWslResumeCommand(distro,guestCommand,exe);
  const parsed=validateTrustedWslLaunch(launch,copy,'win32');assert.deepEqual(parsed,{exe,args:launch.args,direct:true});assert.ok(Object.isFrozen(parsed)&&Object.isFrozen(parsed.args));
  launch.args[5]='changed after validation';assert.equal(parsed.args[5],guestCommand);
  assert.throws(()=>validateTrustedWslLaunch(launch,copy,'win32'),/does not match/);
  for(const value of[{exe:'wsl.exe',args:parsed.args},{exe,args:['-d',distro,'--exec','/bin/sh','-c',guestCommand]},{exe,args:parsed.args,arbitrary:true}])assert.throws(()=>validateTrustedWslLaunch(value,copy,'win32'),/Invalid trusted WSL/);
  assert.throws(()=>validateTrustedWslLaunch({exe,args:parsed.args},copy,'linux'),/Invalid trusted WSL/);
});

test('PTY input retains UTF-8 characters split between Writable chunks',async t=>{
  const{dir,config,state}=await fixture(t);
  const code='process.stdin.setRawMode(true);process.stdin.setEncoding("utf8");let text="";console.log("READY");process.stdin.on("data",part=>{text+=part;if(text.endsWith("!")){console.log("RECEIVED:"+text);process.exit(0)}})';
  const started=await startManagedProcess({command:command(code),cwd:dir},config,state,null,{pty:true}),session=state.processes.get(started.session_id);
  await untilOutput(session,/READY/);
  const input=Buffer.from('hé星!');
  for(const byte of input)await new Promise((resolve,reject)=>session.child.stdin.write(Buffer.from([byte]),error=>error?reject(error):resolve()));
  await session.closed;
  assert.equal(session.exitCode,0);assert.match(await fs.readFile(session.logPath,'utf8'),/RECEIVED:hé星!/);
});

test('PTY backpressure bounds a paused large-output consumer and preserves every received byte',{timeout:30000},async t=>{
  const{dir,config,state}=await fixture(t),line='constellation:héllo星:0123456789\n',repeats=256*1024;
  const code=`process.stdin.setRawMode(true);console.log("READY");process.stdin.once("data",()=>{const line=${JSON.stringify(line)};for(let n=0;n<${repeats};n++)process.stdout.write(line);process.stdout.write("END:✓星\\n",()=>process.exit(0));});`;
  const started=await startManagedProcess({command:command(code),cwd:dir},config,state,null,{pty:true,cols:120}),session=state.processes.get(started.session_id);
  await untilOutput(session,/READY/);
  session.child.stdout.pause();
  await interactManagedProcess(session,{input:'\x02',raw:true,read:false});
  for(let n=0;n<200&&session.child.outputFlow.pauses===0;n++)await delay(10);
  assert.ok(session.child.outputFlow.pauses>0,'the actual native terminal must pause when its consumer stops reading');
  const pausedBytes=session.child.outputFlow.bytesReceived;await delay(300);
  assert.equal(session.child.outputFlow.bytesReceived,pausedBytes,'native output must stop accumulating while downstream is paused');
  session.child.stdout.resume();await session.closed;
  const output=await fs.readFile(session.logPath),native=session.child.outputFlow,log=session.outputFlow;
  assert.equal(session.status,'finished');assert.equal(session.exitCode,0);assert.equal(output.length,native.bytesReceived);
  assert.ok(native.peakBufferedBytes<=2*native.highWaterMark+2*native.maxChunkBytes,JSON.stringify(native));
  assert.ok(log.peakBufferedBytes<=log.highWaterMark+log.maxChunkBytes,JSON.stringify(log));
  assert.ok(native.resumes>0);assert.match(output.toString('utf8'),/END:✓星/);
  if(process.platform!=='win32'){
    const expected=Buffer.from('READY\r\n'+line.replaceAll('\n','\r\n').repeat(repeats)+'END:✓星\r\n');
    assert.equal(output.length,expected.length);
    assert.equal(crypto.createHash('sha256').update(output).digest('hex'),crypto.createHash('sha256').update(expected).digest('hex'),'all complete Unicode output must reach the durable log in order');
  }
});

test('the pinned dependency patch rejects unknown sources and verifies its exact output',async t=>{
  const{dir}=await fixture(t),root=path.join(dir,'node-pty'),file=path.join(root,'lib','unixTerminal.js');
  await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(path.join(root,'package.json'),JSON.stringify({name:'node-pty',version:outputPatch.VERSION}));
  const installedRoot=path.dirname(createRequire(import.meta.url).resolve('node-pty/package.json'));
  for(const patch of outputPatch.PATCHES){
    let original=await fs.readFile(path.join(installedRoot,patch.file),'utf8');
    for(const{before,after}of [...patch.replacements].reverse())original=original.replace(after,before);
    const target=path.join(root,patch.file);await fs.mkdir(path.dirname(target),{recursive:true});await fs.writeFile(target,original);
  }
  assert.throws(()=>outputPatch.patchNodePtyOutput({packageRoot:root,check:true}),/patch is missing/);
  const applied=outputPatch.patchNodePtyOutput({packageRoot:root});assert.equal(applied.changed,true);assert.equal(applied.sha256,outputPatch.PATCHED_SHA256);
  assert.equal(outputPatch.patchNodePtyOutput({packageRoot:root,check:true}).changed,false);
  await fs.appendFile(file,'\n// unexpected source change\n');const modified=await fs.readFile(file);
  assert.throws(()=>outputPatch.patchNodePtyOutput({packageRoot:root}),/does not match/);assert.deepEqual(await fs.readFile(file),modified);
  await fs.writeFile(path.join(root,'package.json'),JSON.stringify({name:'node-pty',version:'unreviewed'}));
  assert.throws(()=>outputPatch.patchNodePtyOutput({packageRoot:root}),/before changing node-pty/);
});

test('slow real log writes beyond the native exit timeout retain the entire final PTY tail',{timeout:45000},async t=>{
  const{dir,config,state}=await fixture(t),write=syncFs.write,writev=syncFs.writev;let delayed=0;
  // Delay real filesystem writes, not output events or the terminal itself.
  // Exceed the POSIX 200ms and Windows 1000ms idle-close timers. ConPTY emits
  // terminal control sequences, so Windows proves native-byte delivery plus
  // the final marker; POSIX additionally proves exact synthetic-source SHA.
  const windows=process.platform==='win32',writeDelay=windows?1250:500;
  syncFs.write=(...args)=>{delayed++;setTimeout(()=>write(...args),writeDelay);};
  syncFs.writev=(...args)=>{delayed++;setTimeout(()=>writev(...args),writeDelay);};
  try{
    for(const bytes of[405000,410000,416000]){
      const suffix=windows?'\nEND:✓星\n':'';
      const started=await startManagedProcess({command:command(`process.stdout.write("x".repeat(${bytes})+${JSON.stringify(suffix)},()=>process.exit(0))`),cwd:dir},config,state,null,{pty:true});
      const session=state.processes.get(started.session_id);await session.closed;
      const actual=await fs.readFile(session.logPath);assert.equal(session.status,'finished');assert.equal(session.exitCode,0);
      assert.equal(actual.length,session.child.outputFlow.bytesReceived,'every byte delivered by the native terminal must be persisted');
      if(windows)assert.match(actual.toString('utf8'),/END:✓星/);
      else{
        assert.equal(actual.length,bytes);
        assert.equal(crypto.createHash('sha256').update(actual).digest('hex'),crypto.createHash('sha256').update('x'.repeat(bytes)).digest('hex'));
        assert.equal(session.child.outputFlow.bytesReceived,bytes);
      }
      assert.ok(session.outputFlow.pauses>0);
      assert.ok(session.outputFlow.peakBufferedBytes<=session.outputFlow.highWaterMark+session.outputFlow.maxChunkBytes);
    }
  }finally{syncFs.write=write;syncFs.writev=writev;}
  assert.ok(delayed>=3);
});
