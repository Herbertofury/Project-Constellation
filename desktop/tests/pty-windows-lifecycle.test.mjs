// Execute the pinned Windows JavaScript lifecycle with real Workers and sockets.
// These portable ownership tests complement actual ConPTY execution on Windows.
import test, {after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import crypto from 'node:crypto';
import {once} from 'node:events';
import {PassThrough} from 'node:stream';
import {createRequire} from 'node:module';
import {Worker} from 'node:worker_threads';
import outputPatch from '../scripts/patch-node-pty-output.cjs';
import {adaptPtyProcess} from '../src/pty-process.mjs';
import {stopManagedProcess} from '../src/process-manager.mjs';

outputPatch.patchNodePtyOutput({check:true});
const require=createRequire(import.meta.url);
const {ConoutConnection}=require('node-pty/lib/windowsConoutConnection.js');
const agentModule=require('node-pty/lib/windowsPtyAgent.js');
const {WindowsPtyAgent}=agentModule;
const {WindowsTerminal}=require('node-pty/lib/windowsTerminal.js');
const conoutNames=require('node-pty/lib/shared/conout.js');
const originalWorkerPipe=conoutNames.getWorkerPipeName,workerEndpoints=new Map();
conoutNames.getWorkerPipeName=name=>workerEndpoints.get(name)||originalWorkerPipe(name);
after(()=>{conoutNames.getWorkerPipeName=originalWorkerPipe;});
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function bounded(promise,message,ms=5000){
 let timer;
 try{return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(message)),ms);})]);}
 finally{clearTimeout(timer);}
}

async function fixture(t,{dll=false}={}){
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'pc-conout-lifecycle-'));
 const pipe=`\\\\.\\pipe\\pc-conout-${crypto.randomUUID()}`;
 const sockets=new Set(),errors=[];
 let source,connection,worker;
 const output=new net.Socket(),input=new PassThrough();
 output.setEncoding('utf8');output.on('error',error=>errors.push(error));
 const server=net.createServer(socket=>{source=socket;sockets.add(socket);socket.on('error',error=>errors.push(error));});
 t.after(async()=>{
  output.destroy();input.destroy();for(const socket of sockets)socket.destroy();
  if(connection)await bounded(Promise.resolve(connection.dispose()),'fixture disposal did not finish',3500).catch(()=>{});
  // Failure-path cleanup owns only this fixture's exact Worker. Assertions
  // below must establish product disposal before this fallback can execute.
  if(worker&&worker.threadId!==-1)await bounded(worker.terminate(),'fixture worker did not terminate');
  await new Promise(resolve=>server.close(()=>resolve()));
  workerEndpoints.delete(pipe);
  await fs.rm(dir,{recursive:true,force:true,maxRetries:3,retryDelay:20});
 });
 if(process.platform==='win32'){
  await bounded(new Promise((resolve,reject)=>{server.once('error',reject);server.listen(pipe,resolve);}), 'fixture pipe did not listen');
  connection=new ConoutConnection(pipe,dll);worker=connection._worker;
  worker.on('error',error=>errors.push(error));
  await bounded(new Promise(resolve=>{const listener=connection.onReady(()=>{listener.dispose();resolve();});}), 'actual conout Worker did not become ready');
 }else{
  // This executor forbids Unix-domain sockets. Use real TCP sockets and a real
  // forwarding Worker to test the unchanged Windows lifecycle prototypes.
  // Hosted Windows above retains the actual named-pipe constructor/worker.
  await bounded(new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);}), 'fixture TCP source did not listen');
  worker=new Worker(`const net=require('node:net');const {parentPort,workerData}=require('node:worker_threads');const source=net.connect({host:'127.0.0.1',port:workerData.port},()=>{const server=net.createServer(socket=>source.pipe(socket));server.listen(0,'127.0.0.1',()=>parentPort.postMessage({port:server.address().port}));});`,{eval:true,workerData:{port:server.address().port}});
  worker.on('error',error=>errors.push(error));
  const [ready]=await bounded(once(worker,'message'),'actual forwarding Worker did not become ready');
  workerEndpoints.set(pipe,{host:'127.0.0.1',port:ready.port});
  connection=Object.assign(Object.create(ConoutConnection.prototype),{_useConptyDll:dll,_isDisposed:false,_worker:worker,_conoutPipeName:pipe});
 }
 assert.ok(source,'the actual Worker connected to the real upstream socket');
 const agent=Object.assign(Object.create(WindowsPtyAgent.prototype),{
  _useConpty:true,_useConptyDll:dll,_innerPid:123,_pty:1,_exitCode:0,
  _outSocket:output,_inSocket:input,_conoutSocketWorker:connection,
 });
 output.on('connect',()=>output.emit('ready_datapipe'));
 return {connection,worker,output,input,source,agent,errors,async connect(){
  const connected=once(output,'connect');connection.connectSocket(output);await bounded(connected,'forwarded output socket did not connect');
 }};
}

function terminalFor(agent){
 // Replace only native process creation. The actual exported WindowsTerminal
 // constructor, WindowsPtyAgent prototype and ConoutConnection remain in use.
 const original=agentModule.WindowsPtyAgent;
 agentModule.WindowsPtyAgent=function(){return agent;};
 try{return new WindowsTerminal('fixture.exe',[],{cols:80,rows:24,env:{},cwd:process.cwd()});}
 finally{agentModule.WindowsPtyAgent=original;}
}

test('Conout disposal joins the exact real Worker and preserves all drained bytes',{timeout:15000},async t=>{
 const h=await fixture(t);let text='';h.output.on('data',chunk=>{text+=chunk;});
 await h.connect();const closed=once(h.output,'close'),expected='tail:hé星\n'.repeat(8192);
 h.source.end(expected);await bounded(closed,'output did not drain');
 assert.equal(text,expected);assert.ok(h.worker.threadId>0,'upstream listener keeps the worker alive until disposal');
 const disposal=h.connection.dispose();assert.ok(disposal instanceof Promise);assert.equal(h.connection.dispose(),disposal);
 await bounded(disposal,'disposal did not join the real Worker');
 assert.equal(h.worker.threadId,-1);assert.deepEqual(h.errors,[]);
});

test('paused Windows output cannot trigger the idle close and resume rearms cleanup',{timeout:15000},async t=>{
 const h=await fixture(t);await h.connect();h.output.resume();h.output.pause();
 h.agent._$onProcessExit(0);
 assert.equal(h.agent._closeTimeout,undefined);
 await delay(1150);
 assert.equal(h.output.destroyed,false);assert.ok(h.worker.threadId>0);
 // A consumer can pause reentrantly in an earlier data listener. The later
 // agent listener must observe that pause instead of arming the idle timer.
 h.output.resume();h.output.prependOnceListener('data',()=>h.output.pause());
 const arrived=once(h.output,'data');h.source.write('still draining');await bounded(arrived,'fixture data did not arrive');
 assert.equal(h.output.isPaused(),true);assert.equal(h.agent._closeTimeout,undefined);
 const closed=once(h.output,'close');h.output.resume();await bounded(closed,'resumed idle output was not closed');
 await bounded(h.agent.dispose(),'resumed cleanup did not join owned resources');
 assert.equal(h.input.closed,true);assert.equal(h.worker.threadId,-1);
 assert.equal(h.agent._constellationFlow,undefined);assert.equal(h.agent._closeTimeout,undefined);assert.deepEqual(h.errors,[]);
});

test('public terminal exit follows complete output, input close and actual worker termination',{timeout:15000},async t=>{
 const h=await fixture(t),terminal=terminalFor(h.agent),child=adaptPtyProcess(terminal),expected='complete:hé星\n'.repeat(8192);let text='',exited=false;
 child.stdout.resume();child.stderr.resume();child.on('error',error=>assert.fail(error));
 const childClosed=new Promise(resolve=>child.once('close',(code,signal)=>resolve({code,signal})));
 terminal.onData(chunk=>{text+=chunk;});terminal.on('error',error=>assert.fail(error));
 let release,entered;const gate=new Promise(resolve=>{release=resolve;}),terminationEntered=new Promise(resolve=>{entered=resolve;});
 t.after(()=>release());
 const terminate=h.connection._destroySocket.bind(h.connection);
 h.connection._destroySocket=async()=>{entered();await gate;return terminate();};
 const exit=new Promise(resolve=>terminal.onExit(event=>{exited=true;resolve(event);}));
 await h.connect();h.source.end(expected);
 await bounded(terminationEntered,'worker termination did not begin');
 assert.equal(exited,false);assert.equal(terminal._writable,false);assert.equal(h.input.closed,true);assert.ok(h.worker.threadId>0);assert.equal(text,expected);
 assert.equal(child.nativeExitObserved,true,'stop can observe native exit while the worker-drain barrier remains pending');
 assert.equal(child.exitCode,null,'public completion still waits for the worker');
 child.stdin.on('error',()=>{});
 await assert.rejects(new Promise((resolve,reject)=>child.stdin.write('must not be silently discarded',error=>error?reject(error):resolve())),/exited|cleanup|drain/i);
 release();assert.equal((await bounded(exit,'public exit did not follow worker termination')).exitCode,0);
 assert.deepEqual(await bounded(childClosed,'managed close did not follow native cleanup'),{code:0,signal:null});
 assert.equal(h.worker.threadId,-1);assert.deepEqual(h.errors,[]);
});

test('early close cannot reconnect after disposal and cleanup rejection never becomes a successful exit',{timeout:15000},async t=>{
 const h=await fixture(t),terminal=terminalFor(h.agent),child=adaptPtyProcess(terminal);let exits=0;
 child.stdout.resume();child.stderr.resume();
 const childError=new Promise(resolve=>child.once('error',resolve));
 const childClosed=new Promise(resolve=>child.once('close',(code,signal)=>resolve({code,signal})));
 terminal.onExit(()=>{exits++;});const error=new Promise(resolve=>terminal.on('error',resolve));
 let attempted;const terminationAttempted=new Promise(resolve=>{attempted=resolve;});
 h.connection._destroySocket=async()=>{attempted();throw new Error('owned worker termination rejected');};
 // Existing upstream kill callers ignore dispose's return. Its internal
 // observer must prevent an unhandled rejection while preserving that same
 // rejected result for the later managed close path and explicit awaiters.
 void h.connection.dispose();
 await bounded(terminationAttempted,'ignored disposal did not attempt termination');
 await new Promise(resolve=>setImmediate(resolve));
 const closed=once(h.output,'close');h.output.destroy();await bounded(closed,'early output close did not occur');
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(h.connection._isDisposed,true);h.connection.connectSocket(h.output);
 assert.equal(h.output.destroyed,true);assert.equal(h.output.connecting,false);
 const failure=await bounded(error,'cleanup error was not propagated');
 assert.equal(failure.code,'ERR_PTY_CLEANUP_UNCONFIRMED');assert.match(failure.message,/owned worker termination rejected/);
 assert.match(failure.cause.message,/owned worker termination rejected/);
 assert.equal(exits,0);assert.equal(terminal._writable,false);assert.equal(h.input.closed,true);
 assert.equal((await bounded(childError,'adapter did not receive cleanup failure')).code,'ERR_PTY_CLEANUP_UNCONFIRMED');
 assert.deepEqual(await bounded(childClosed,'adapter did not finish failed stream delivery'),{code:null,signal:null});
 assert.equal(child.cleanupError.code,'ERR_PTY_CLEANUP_UNCONFIRMED');assert.match(child.cleanupError.message,/unconfirmed/);
 await assert.rejects(stopManagedProcess({id:'failed-fixture',pid:child.pid,status:'failed',child,closed:Promise.resolve()}),/unconfirmed/);
 await assert.rejects(h.agent.dispose(),/owned worker termination rejected/);
});

test('DLL drain resets retain one disposal promise until actual termination begins',{timeout:15000},async t=>{
 const h=await fixture(t,{dll:true});const disposal=h.connection.dispose();let settled=false;
 disposal.then(()=>{settled=true;});
 await delay(600);const firstTimer=h.connection._drainTimeout;
 assert.equal(h.connection.dispose(),disposal);assert.notEqual(h.connection._drainTimeout,firstTimer);
 await delay(600);assert.equal(settled,false);assert.ok(h.worker.threadId>0);
 await bounded(disposal,'DLL drain did not join its worker');
 assert.equal(h.worker.threadId,-1);assert.equal(h.connection.dispose(),disposal);assert.deepEqual(h.errors,[]);
});
