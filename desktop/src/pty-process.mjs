import {EventEmitter} from 'node:events';
import {PassThrough, Writable} from 'node:stream';

export function terminalSize(cols=100,rows=30){
  if(!Number.isInteger(cols)||!Number.isInteger(rows)||cols<2||cols>500||rows<2||rows>300)throw new Error('Terminal dimensions must be integers: 2–500 columns and 2–300 rows.');
  return {cols,rows};
}

// Expose the same owned-child lifecycle as pipe sessions. All terminal bytes still
// pass through the durable output queue before the managed process is complete.
export async function spawnPtyProcess(spec,{cwd,env,cols=100,rows=30}){
  const size=terminalSize(cols,rows),{spawn}=await import('node-pty');
  const terminal=spawn(spec.exe,spec.args,{...size,cwd,env:{TERM:'xterm-256color',COLORTERM:'truecolor',...env},name:'xterm-256color',useConpty:true});
  const child=new EventEmitter();
  Object.assign(child,{pid:terminal.pid,exitCode:null,signalCode:null,pty:terminal,stdout:new PassThrough(),stderr:new PassThrough()});
  child.stdin=new Writable({write(chunk,encoding,done){try{terminal.write(chunk.toString('utf8'));done();}catch(error){done(error);}}});
  child.resize=(cols,rows)=>{terminalSize(cols,rows);if(child.exitCode!==null||child.signalCode!==null)throw new Error('Terminal has exited.');terminal.resize(cols,rows);};
  child.kill=signal=>terminal.kill(signal);
  const data=terminal.onData(value=>child.stdout.write(value));
  const exited=terminal.onExit(({exitCode,signal})=>{
    child.exitCode=exitCode;child.signalCode=signal||null;
    data.dispose();exited.dispose();child.stdin.destroy();child.stdout.end();child.stderr.end();
    child.emit('exit',exitCode,signal||null);child.emit('close',exitCode,signal||null);
  });
  setImmediate(()=>child.emit('spawn'));
  return child;
}
