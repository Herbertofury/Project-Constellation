import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {once} from 'node:events';
import {harness,opencode2} from './fixtures/session-history.mjs';
import {parseWslPath,validateSessionRoot,guestAllowedRoots,prepareWslSqliteReaders,materializeWslReaders,startWslWatchers,wslRuntimeEnvironment,createWslResumeLaunch,wrapWslResumeCommand} from '../src/session-history/wsl-runtime.mjs';

const home='\\\\wsl.localhost\\Ubuntu\\home\\tester';
test('WSL roots are scoped lexically without touching UNC and preserve guest case boundaries',()=>{
  const config={allowedRoots:[home]};
  assert.equal(parseWslPath(home).linuxPath,'/home/tester');
  assert.equal(validateSessionRoot(home+'\\.codex',config,{platform:'win32'}),home+'\\.codex');
  assert.equal(validateSessionRoot(home.replace('wsl.localhost','wsl$')+'\\.claude',config,{platform:'win32'}).includes('wsl$'),true);
  assert.throws(()=>validateSessionRoot(home+'\\..\\outsider',config,{platform:'win32'}),/outside/);
  assert.throws(()=>validateSessionRoot(home.replace('tester','Tester'),config,{platform:'win32'}),/outside/);
  assert.deepEqual(guestAllowedRoots([home,'C:\\Windows','\\\\wsl$\\Other\\home\\else'],'ubuntu'),['/home/tester']);
  assert.deepEqual(wslRuntimeEnvironment({SystemRoot:'C:\\Windows',NODE_OPTIONS:'--require=evil',WSLENV:'SECRET/u',SECRET:'hidden'}),{WSL_UTF8:'1',SystemRoot:'C:\\Windows'});
  const command=wrapWslResumeCommand("Distro 'quoted'", "cd '/home/user with spaces' && claude --resume '$(touch never)'",'C:\\Windows\\System32\\wsl.exe');
  assert.match(command,/^& 'C:\\Windows\\System32\\wsl\.exe'/);assert.match(command,/'Distro ''quoted'''/);assert.match(command,/'--exec' '\/bin\/sh' '-lc'/);
  const guestCommand="cd '/home/user with  two spaces' && claude --resume 'literal $(never) \\\"quote\\\"'";
  const launch=createWslResumeLaunch("Distro 'quoted'",guestCommand,'C:\\Windows\\System32\\wsl.exe');
  assert.deepEqual(launch,{exe:'C:\\Windows\\System32\\wsl.exe',args:['-d',"Distro 'quoted'",'--exec','/bin/sh','-lc',guestCommand]});assert.ok(Object.isFrozen(launch)&&Object.isFrozen(launch.args));
  assert.throws(()=>createWslResumeLaunch('Ubuntu','bad\0command'),/Invalid/);
});

test('WSL preparation uses an existing Node 24 reader and refuses stopped, missing, or old runtimes',async t=>{
  const h=await harness(t),readers=await materializeWslReaders(path.join(h.root,'state'));
  const calls=[];const run=async(program,args)=>{calls.push({program,args});if(args[0]==='--list')return Buffer.from('Ubuntu\r\n','utf16le');if(args[3]==='env')return JSON.stringify({executable:'/usr/bin/node',version:'24.22.3',sqlite:true});if(args[3]==='wslpath')return '/mnt/c/Constellation/reader.cjs';throw new Error('unexpected command');};
  const options={roots:{wslHomeDirs:[home]},allowedRoots:[home],directory:h.root,platform:'win32',readers,run,program:'C:\\Windows\\System32\\wsl.exe'};
  assert.deepEqual(await prepareWslSqliteReaders(options),[{distro:'Ubuntu',executable:'/usr/bin/node',readerPath:'/mnt/c/Constellation/reader.cjs'}]);
  assert.equal(calls.filter(call=>call.args[0]==='--list').length,3,'every guest exec is preceded by a running-distro read');
  assert.ok(calls.every(call=>!call.args.includes('sh')&&!call.args.includes('curl')));
  calls.length=0;const stopped=await prepareWslSqliteReaders({...options,run:async(program,args)=>{calls.push(args);return '';}});
  assert.match(stopped[0].error,/stopped/);assert.equal(calls.length,1);
  const old=await prepareWslSqliteReaders({...options,run:async(_p,args)=>args[0]==='--list'?'Ubuntu\n':JSON.stringify({executable:'/usr/bin/node',version:'22.13.0',sqlite:true})});assert.match(old[0].error,/Node.js 24\+/);
  const missing=await prepareWslSqliteReaders({...options,run:async(_p,args)=>{if(args[0]==='--list')return 'Ubuntu\n';throw new Error('not found');}});assert.match(missing[0].error,/Nothing was installed/);
  let reads=0,execs=0;const stoppedDuringProbe=await prepareWslSqliteReaders({...options,run:async(_p,args)=>{if(args[0]==='--list')return ++reads<3?'Ubuntu\n':'';execs++;return JSON.stringify({executable:'/usr/bin/node',version:'24.22.3',sqlite:true});}});assert.ok(stoppedDuringProbe[0].error);assert.equal(execs,1,'wslpath must not restart a newly stopped distro');
});

test('materialized guest reader parses a real SQLite transcript, enforces policy, and exits on EOF',async t=>{
  const h=await harness(t),db=await opencode2(h.root,h.cwd),approved=path.join(h.root,'approved');await fs.mkdir(approved);const permitted=path.join(approved,'history.db');await fs.copyFile(db,permitted);
  const readers=await materializeWslReaders(path.join(h.root,'readers-state'));assert.deepEqual(await materializeWslReaders(path.join(h.root,'readers-state')),readers);
  const child=spawn(process.execPath,[readers.sqlite,JSON.stringify([approved])],{stdio:['pipe','pipe','pipe']});t.after(()=>child.kill());
  const lines=createInterface({input:child.stdout}),responses=[];let notify;lines.on('line',line=>{responses.push(JSON.parse(line));notify?.();});
  async function call(message){child.stdin.write(JSON.stringify(message)+'\n');for(let n=0;n<50&&!responses.length;n++)await new Promise(resolve=>{notify=resolve;const timer=setTimeout(resolve,100);timer.unref();});assert.ok(responses.length,'guest reader replied');return responses.shift();}
  const result=await call({id:1,kind:'capture',agent:'opencode2',dbPath:permitted,sessionId:'oc2',platform:'linux'});assert.equal(result.ok,true,JSON.stringify(result));assert.equal(result.value.session.sessionId,'oc2');assert.ok(result.value.messages.some(message=>JSON.stringify(message).includes('quasar sqlite search')));
  const forbidden=await call({id:2,kind:'capture',agent:'opencode2',dbPath:db,sessionId:'oc2',platform:'linux'});assert.equal(forbidden.ok,false,JSON.stringify(forbidden));assert.match(forbidden.error,/outside/);
  if(process.platform!=='win32'){
    const link=path.join(approved,'escape.db');await fs.symlink(db,link);const escaped=await call({id:3,kind:'capture',agent:'opencode2',dbPath:link,sessionId:'oc2',platform:'linux'});assert.equal(escaped.ok,false);assert.match(escaped.error,/outside/);
  }
  const ended=once(child,'exit');child.stdin.end();assert.equal((await ended)[0],0);
});

test('killable filesystem helper provides real event-driven changes and reports admission failures',async t=>{
  const h=await harness(t),folder=path.join(h.root,'watch');await fs.mkdir(folder);const readers=await materializeWslReaders(path.join(h.root,'watch-state'));
  let changes=0,admissions=0;const errors=[];const watcher=await startWslWatchers({targets:[folder],helper:readers.filesystem,allowedRoots:[folder],admit:async()=>{admissions++;},onChange:()=>{changes++;},onError:error=>errors.push(error.message)});t.after(()=>watcher.close());
  assert.deepEqual(watcher.failures,[]);assert.equal(admissions,1);await fs.writeFile(path.join(folder,'session.jsonl'),'synthetic\n');
  const deadline=Date.now()+3000;while(!changes&&Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,20));assert.ok(changes>0,'real fs.watch notification crossed the helper IPC');assert.deepEqual(errors,[]);watcher.close();
  const denied=await startWslWatchers({targets:[folder],helper:readers.filesystem,allowedRoots:[folder],admit:async()=>{throw new Error('distro is stopped');},onChange:()=>{throw new Error('must not watch')}});assert.match(denied.failures[0].reason,/stopped/);denied.close();
});
