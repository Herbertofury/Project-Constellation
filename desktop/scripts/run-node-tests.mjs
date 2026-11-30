// A completed test can still retain a handle indefinitely. Node's per-test
// timeout does not bound that file process, so supervise each actual test file.
// A deadline is always a failed gate; this never turns leaked work into a pass.
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {spawn,execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
const execute=promisify(execFile);

async function waitUntil(promise,ms){let timer;try{return await Promise.race([promise,new Promise(resolve=>{timer=setTimeout(()=>resolve(null),ms);})]);}finally{clearTimeout(timer);}}
async function stopOwnedRunner(child,closed){
  let error;
  try{
    if(child.exitCode===null&&child.signalCode===null&&Number.isInteger(child.pid)){
      if(process.platform==='win32')await execute('taskkill.exe',['/PID',String(child.pid),'/T','/F'],{windowsHide:true,timeout:5000,killSignal:'SIGKILL',maxBuffer:65536});
      else try{process.kill(-child.pid,'SIGKILL');}catch(cause){if(cause.code!=='ESRCH')throw cause;}
    }
  }catch(cause){error=String(cause.message);if(child.exitCode===null&&child.signalCode===null)child.kill('SIGKILL');}
  const exit=await waitUntil(closed,3000);
  if(!exit){child.stdout.destroy();child.stderr.destroy();child.unref();}
  return{exitObserved:!!exit,error,exit};
}

export async function runNodeTestFiles(files,{timeoutMs=60000,concurrency=Math.min(4,os.availableParallelism()),output=process.stdout}={}){
  if(!Number.isSafeInteger(timeoutMs)||timeoutMs<100||timeoutMs>600000)throw new Error('Test file timeout must be 100–600000 ms');
  if(!Number.isInteger(concurrency)||concurrency<1||concurrency>32)throw new Error('Test concurrency must be 1–32');
  const results=new Array(files.length);let next=0;
  async function worker(){
    for(;;){
      const index=next++;if(index>=files.length)return;
      const file=path.resolve(files[index]),label=path.relative(process.cwd(),file)||file,started=Date.now();
      output.write(`[node-test] START ${label}\n`);
      const env={...process.env};delete env.NODE_TEST_CONTEXT;
      const child=spawn(process.execPath,['--test',`--test-timeout=${Math.floor(timeoutMs*0.8)}`,file],{env,stdio:['ignore','pipe','pipe'],windowsHide:true,detached:process.platform!=='win32'});
      child.stdout.pipe(output,{end:false});child.stderr.pipe(output,{end:false});let spawnError;
      child.once('error',error=>{spawnError=String(error.message);});
      const closed=new Promise(resolve=>child.once('close',(code,signal)=>resolve({code,signal})));
      let exit=await waitUntil(closed,timeoutMs),cleanup;
      const timedOut=!exit;
      if(timedOut){
        output.write(`[node-test] FAIL ${label}: file process exceeded ${timeoutMs}ms; a passing assertion does not excuse retained handles. Stopping only this owned test tree.\n`);
        cleanup=await stopOwnedRunner(child,closed);exit=cleanup.exit;
      }
      const ok=!timedOut&&!spawnError&&exit?.code===0;
      results[index]={file,ok,timedOut,durationMs:Date.now()-started,code:exit?.code??null,signal:exit?.signal??null,...(spawnError?{error:spawnError}:{}),...(cleanup?{cleanup}: {})};
      output.write(`[node-test] ${ok?'PASS':'FAIL'} ${label} (${results[index].durationMs}ms)${timedOut?`; deadline exceeded, supervisor exit ${cleanup.exitObserved?'observed':'UNCONFIRMED'}`:''}${spawnError?`; ${spawnError}`:''}\n`);
    }
  }
  await Promise.all(Array.from({length:Math.min(concurrency,files.length)},worker));
  return{ok:results.every(result=>result.ok),results};
}

async function main(){
  const patterns=[];let timeoutMs=60000,concurrency=Math.min(4,os.availableParallelism());
  for(const arg of process.argv.slice(2)){
    if(arg.startsWith('--timeout-ms='))timeoutMs=Number(arg.slice('--timeout-ms='.length));
    else if(arg.startsWith('--concurrency='))concurrency=Number(arg.slice('--concurrency='.length));
    else if(arg.startsWith('--'))throw new Error(`Unknown test runner option: ${arg}`);
    else patterns.push(arg);
  }
  if(!patterns.length)throw new Error('Provide at least one test file or pattern');
  const files=[];
  for(const pattern of patterns){
    // Literal Windows drive/UNC paths are not glob expressions. Inspect an
    // existing direct file first so backslashes cannot change glob semantics.
    const direct=await fs.stat(pattern).catch(error=>{if(['ENOENT','ENOTDIR','EINVAL'].includes(error.code))return null;throw error;});
    if(direct?.isFile()){files.push(path.resolve(pattern));continue;}
    const matches=[];for await(const file of fs.glob(pattern))if((await fs.stat(file)).isFile())matches.push(path.resolve(file));
    if(!matches.length)throw new Error(`No test files match: ${pattern}`);files.push(...matches.sort());
  }
  const result=await runNodeTestFiles([...new Set(files)],{timeoutMs,concurrency});if(!result.ok)process.exitCode=1;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(error=>{console.error(error.message);process.exitCode=1;});
