import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { startManagedProcess, stopManagedProcess, readManagedOutput } from '../src/process-manager.mjs';
import {createToolHandler} from '../src/tools.mjs';
import {createRuntimeState} from '../src/state.mjs';

const nodeCommand=code=>process.platform==='win32'?`& '${process.execPath.replaceAll("'","''")}' -e '${code.replaceAll("'","''")}'`:`'${process.execPath}' -e '${code.replaceAll("'","'\\''")}'`;
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function fixture(t){const dir=await fs.mkdtemp(path.join(os.tmpdir(),'constellation-owned-process-'));const state=createRuntimeState(dir),config={allowedRoots:[dir],enableShell:true,blockedCommands:[],defaultShell:process.platform==='win32'?'powershell':'/bin/bash'};t.after(async()=>{for(const child of state.processes.values())try{await stopManagedProcess(child);}catch{}await fs.rm(dir,{recursive:true,force:true});});return{dir,state,config};}

test('Stop observes OS exit and durable output before reporting terminated',async t=>{
  const {dir,state,config}=await fixture(t);
  const started=await startManagedProcess({command:nodeCommand('process.stdout.write("ready\\n");process.on("SIGTERM",()=>{});setInterval(()=>{},1000)'),cwd:dir},config,state);
  const owned=state.processes.get(started.session_id);
  for(let n=0;n<100;n++){if((await readManagedOutput(owned,{byte_offset:0,length:0})).output.includes('ready'))break;await delay(10);}
  const result=await stopManagedProcess(owned);
  assert.equal(result.status,'terminated');
  assert.ok(owned.child.exitCode!==null||owned.child.signalCode!==null,'OS exit must be observed');
  const meta=JSON.parse(await fs.readFile(owned.metaPath,'utf8'));assert.equal(meta.status,'terminated');assert.ok(meta.finishedAt);
  assert.match((await readManagedOutput(owned,{byte_offset:0,length:0})).output,/ready/);
});

test('concurrent stop requests share actual cleanup and do not signal unrelated processes',async t=>{
  const {dir,state,config}=await fixture(t);
  const command=nodeCommand('setInterval(()=>{},1000)');
  const a=await startManagedProcess({command,cwd:dir},config,state),b=await startManagedProcess({command,cwd:dir},config,state);
  const owned=state.processes.get(a.session_id),unrelated=state.processes.get(b.session_id);
  const results=await Promise.all(Array.from({length:8},()=>stopManagedProcess(owned)));
  assert.ok(results.every(value=>value.status==='terminated'));
  assert.equal(unrelated.child.exitCode,null);assert.equal(unrelated.child.signalCode,null);
  await stopManagedProcess(unrelated);
});

test('late shutdown after preparation prevents process spawn',async t=>{
  const {dir,state,config}=await fixture(t);
  await assert.rejects(startManagedProcess({command:nodeCommand('process.exit(0)'),cwd:dir},config,state,()=>{state.shuttingDown=true;}),/stopped before process launch/);
  assert.equal(state.processes.size,0);
});

test('an unowned or restored process record is never labelled freshly terminated',async()=>{
  const record={id:'unknown',status:'running',pid:12345};
  await assert.rejects(stopManagedProcess(record),/no owned process handle/);
  assert.equal(record.status,'running');assert.equal(record.finishedAt,undefined);
});

test('a durable task drains every output page after its real child has exited',async t=>{
  const{dir,config,state}=await fixture(t),call=createToolHandler({config,state,configPath:path.join(dir,'config.json')});
  const payload='hé星: complete task output\n'.repeat(50000),code=`process.stdout.write(${JSON.stringify('hé星: complete task output\n')}.repeat(50000),()=>process.exit(0))`;
  const started=await call('run_task',{steps:[{tool:'start_process',args:{command:nodeCommand(code),cwd:dir,timeout_ms:10000},wait_for_exit:true}]});
  const task=state.tasks.jobs.get(started.id);await task._run;assert.equal(task.status,'completed');assert.equal(task.steps[0].result.output,payload);
  const owned=state.processes.get(task.steps[0].result.session_id);assert.equal(owned.readBytes,0,'the task uses an independent reader');
  const firstUiPage=await readManagedOutput(owned,{length:0});assert.ok(Buffer.byteLength(firstUiPage.output)<=262144);assert.equal(firstUiPage.has_more,true);assert.ok(payload.startsWith(firstUiPage.output));
});

test('public process tool arguments cannot inject a private executable or launch plan',async t=>{
  const{dir,config,state}=await fixture(t),call=createToolHandler({config,state,configPath:path.join(dir,'config.json')});
  const launch={exe:process.execPath,args:['-e','require("node:fs").writeFileSync("wrong-program","bad")']};
  const started=await call('start_process',{command:nodeCommand('require("node:fs").writeFileSync("authorized-command","ok")'),cwd:dir,launch,exe:launch.exe,argv:launch.args},{owner:'mcp'});
  await state.processes.get(started.session_id).closed;
  assert.equal(await fs.readFile(path.join(dir,'authorized-command'),'utf8'),'ok');await assert.rejects(fs.stat(path.join(dir,'wrong-program')),{code:'ENOENT'});
});

test('stop never signals an exited PTY across asynchronous cleanup boundaries',async t=>{
  const childProcess=(await import('node:child_process')).default;
  const {syncBuiltinESMExports}=await import('node:module');
  const original={writeFile:fs.writeFile,rename:fs.rename,kill:process.kill,execFile:childProcess.execFile};
  const signals=[];
  // Intercept both platform branches before this isolated module captures
  // execFile. Use a plain replacement: execFile's original promisify.custom
  // callback would otherwise retain the real Windows process launcher.
  fs.writeFile=async()=>{};fs.rename=async()=>{};
  process.kill=(pid,signal)=>{signals.push({pid,signal});return true;};
  childProcess.execFile=(...args)=>{signals.push({file:args[0],args:args[1]});args.at(-1)(null,'','');};
  try{
    syncBuiltinESMExports();
    const {stopManagedProcess:stop}=await import('../src/process-manager.mjs?cleanup-persistence-race');
    await t.test('cleanup failure received while persistence is pending',async()=>{
      let release;
      const persisted=new Promise(resolve=>{release=resolve;});
      const child={exitCode:null,signalCode:null};
      const session={id:'cleanup-race',pid:process.pid+1,child,terminal:true,status:'running',metaPath:'unused-intercepted-metadata',persistQueue:persisted,closed:Promise.resolve()};
      const stopping=stop(session);
      const failure=Object.assign(new Error('owned worker termination failed during persistence'),{code:'ERR_PTY_CLEANUP_UNCONFIRMED'});
      child.cleanupError=failure;session.status='failed';release();
      await assert.rejects(stopping,error=>{
        assert.equal(error.cause,failure);
        assert.match(error.message,/Owned terminal cleanup is unconfirmed/);
        return true;
      });
      assert.deepEqual(signals,[],'an in-flight stop must recheck cleanup before either platform can signal');
      assert.equal(session.status,'failed');assert.equal(child.exitCode,null);assert.equal(child.signalCode,null);
    });
    await t.test('observed native exit still waits for complete output cleanup',async()=>{
      let releaseClose;
      const closed=new Promise(resolve=>{releaseClose=resolve;});
      const child={exitCode:null,signalCode:null,nativeExitObserved:true};
      const session={id:'native-drain',pid:process.pid+1,child,terminal:true,status:'running',metaPath:'unused-intercepted-metadata',closed};
      let settled=false;
      const stopping=stop(session);
      stopping.then(()=>{settled=true;},()=>{settled=true;});
      try{
        await new Promise(resolve=>setImmediate(resolve));
        assert.deepEqual(signals,[],'native exit must prevent either platform from signalling a reused PID');
        assert.equal(settled,false,'native exit alone must not bypass the output cleanup barrier');
        assert.equal(child.exitCode,null);assert.equal(child.signalCode,null);
        child.exitCode=0;session.exitCode=0;session.status='finished';releaseClose();
        const result=await stopping;assert.equal(result.exitCode,0);assert.equal(result.status,'finished');
        assert.deepEqual(signals,[]);
      }finally{releaseClose();await stopping.catch(()=>{});}
    });
  }finally{
    fs.writeFile=original.writeFile;fs.rename=original.rename;process.kill=original.kill;childProcess.execFile=original.execFile;
    syncBuiltinESMExports();
  }
});
