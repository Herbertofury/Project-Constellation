import {EventEmitter} from 'node:events';
import {PassThrough, Writable} from 'node:stream';
import outputPatch from '../scripts/patch-node-pty-output.cjs';

let nativeModule;
function loadNativeModule(){
  return nativeModule||=Promise.resolve().then(()=>{outputPatch.patchNodePtyOutput({check:true});return import('node-pty');});
}

export function terminalSize(cols=100,rows=30){
  if(!Number.isInteger(cols)||!Number.isInteger(rows)||cols<2||cols>500||rows<2||rows>300)throw new Error('Terminal dimensions must be integers: 2–500 columns and 2–300 rows.');
  return {cols,rows};
}

// Expose the same owned-child lifecycle as pipe sessions. All terminal bytes still
// pass through the durable output queue before the managed process is complete.
export async function spawnPtyProcess(spec,{cwd,env,cols=100,rows=30,beforeSpawn}){
  const size=terminalSize(cols,rows),{spawn}=await loadNativeModule();
  // Loading the native module is asynchronous. Revalidate the caller's live
  // authorization after that boundary and immediately before creating a child.
  await beforeSpawn?.();
  const terminal=spawn(spec.exe,spec.args,{...size,cwd,env:{TERM:'xterm-256color',COLORTERM:'truecolor',...env},name:'xterm-256color',useConpty:true});
  return adaptPtyProcess(terminal);
}

export function adaptPtyProcess(terminal){
  const child=new EventEmitter();
  Object.assign(child,{pid:terminal.pid,exitCode:null,signalCode:null,pty:terminal,stdout:new PassThrough({highWaterMark:64*1024}),stderr:new PassThrough()});
  // node-pty accepts Buffer input. Preserve split UTF-8 sequences instead of
  // independently decoding every Writable chunk into replacement characters.
  child.stdin=new Writable({write(chunk,encoding,done){try{if(child.nativeExitObserved||child.cleanupError)throw new Error('The native terminal has exited; input was not sent.');terminal.write(chunk);done();}catch(error){done(error);}}});
  child.resize=(cols,rows)=>{terminalSize(cols,rows);if(child.exitCode!==null||child.signalCode!==null)throw new Error('Terminal has exited.');terminal.resize(cols,rows);};
  child.kill=signal=>terminal.kill(signal);
  let nativeExited=false,outputEnded=false,spawned=false,closed=false,outputPaused=false;
  // Each pinned backend records native exit before its output drain finishes.
  // Expose only that observation so a concurrent stop can wait for cleanup
  // without signaling a PID whose owned process already ended.
  Object.defineProperty(child,'nativeExitObserved',{get:()=>nativeExited||terminal._boundClose===true||terminal._agent?._exitCode!==undefined});
  child.outputFlow={highWaterMark:child.stdout.writableHighWaterMark,bytesReceived:0,maxChunkBytes:0,peakBufferedBytes:0,pauses:0,resumes:0};
  const emitSpawn=()=>{if(!spawned){spawned=true;child.emit('spawn');}};
  const finish=()=>{if(nativeExited&&outputEnded&&!closed){closed=true;child.emit('close',child.exitCode,child.signalCode);}};
  child.stdout.once('end',()=>{outputEnded=true;finish();});
  child.stdout.on('drain',()=>{if(outputPaused&&!nativeExited){outputPaused=false;child.outputFlow.resumes++;terminal.resume();}});
  const data=terminal.onData(value=>{
    const bytes=Buffer.byteLength(value);child.outputFlow.bytesReceived+=bytes;child.outputFlow.maxChunkBytes=Math.max(child.outputFlow.maxChunkBytes,bytes);
    const writable=child.stdout.write(value);
    child.outputFlow.peakBufferedBytes=Math.max(child.outputFlow.peakBufferedBytes,child.stdout.readableLength+child.stdout.writableLength);
    if(!writable&&!outputPaused){outputPaused=true;child.outputFlow.pauses++;terminal.pause();}
  });
  const exited=terminal.onExit(({exitCode,signal})=>{
    nativeExited=true;
    child.exitCode=exitCode;child.signalCode=signal||null;
    data.dispose();exited.dispose();terminal.removeListener('error',onError);child.stdin.destroy();child.stdout.end();child.stderr.end();
    emitSpawn();child.emit('exit',exitCode,signal||null);finish();
  });
  const onError=error=>{
    // node-pty reports the POSIX read-side EIO at ordinary terminal exit and
    // treats initial EAGAIN as transient. Preserve those upstream semantics.
    if(/EAGAIN|EIO|errno 5/.test(String(error.code||'')))return;
    const report=()=>{
      emitSpawn();
      if(error.code==='ERR_PTY_CLEANUP_UNCONFIRMED'){
        // The native output pipe has closed, but joining its exact worker or
        // input socket failed. Preserve our received bytes and report failure;
        // never invent a native exit code or kill a potentially reused PID.
        child.cleanupError=error;nativeExited=true;
        data.dispose();exited.dispose();
        // WindowsTerminal's same-event error listener counts consumers. Keep
        // ours installed until that complete emission has finished.
        queueMicrotask(()=>terminal.removeListener('error',onError));
        child.stdin.destroy();child.stdout.end();child.stderr.end();
      }
      child.emit('error',error);finish();
    };
    // Match child_process's asynchronous spawn/error observation contract.
    if(spawned)report();else setImmediate(report);
  };
  terminal.on('error',onError);
  setImmediate(emitSpawn);
  return child;
}
