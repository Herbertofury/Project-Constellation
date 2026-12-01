/** Explicit WSL sources only: never start a stopped distro or install guest software. */
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {execFile,fork} from 'node:child_process';
import {promisify} from 'node:util';
import {assertAllowedPath} from '../policy.mjs';

const execFileAsync=promisify(execFile);
const probe="const major=Number(process.versions.node.split('.')[0]);if(major<24)throw new Error('Node 24 or newer is required');const{DatabaseSync}=require('node:sqlite');const db=new DatabaseSync(':memory:');db.prepare('SELECT 1').get();db.close();process.stdout.write(JSON.stringify({executable:process.execPath,version:process.versions.node,sqlite:true}))";
const safeText=value=>typeof value==='string'&&value.length>0&&value.length<=4096&&!/[\0\r\n]/.test(value);
export function parseWslPath(value){
  if(typeof value!=='string')return null;
  const match=/^\/\/(?:wsl\.localhost|wsl\$)\/([^/]+)(\/.*)?$/i.exec(value.replaceAll('\\','/'));
  if(!match||!safeText(match[1])||match[1]==='.'||match[1]==='..')return null;
  return{distro:match[1],linuxPath:path.posix.normalize(match[2]||'/')};
}
/** Validate configuration/display paths without a UNC syscall that could boot WSL. */
export function validateSessionRoot(value,config,{platform=process.platform}={}){
  const target=platform==='win32'?parseWslPath(value):null;
  if(!target)return assertAllowedPath(value,config);
  if(!safeText(value))throw new Error('Invalid WSL session path');
  if(!config.allowedRoots?.includes('*')&&!config.allowedRoots?.some(root=>{
    const parsed=parseWslPath(root);
    return parsed&&parsed.distro.toLowerCase()===target.distro.toLowerCase()&&(target.linuxPath===parsed.linuxPath||target.linuxPath.startsWith(parsed.linuxPath.replace(/\/$/,'')+'/'));
  }))throw new Error('WSL session source is outside allowed roots');
  return path.win32.normalize(value);
}
export function guestAllowedRoots(allowedRoots,distro){return allowedRoots.flatMap(root=>{if(root==='*')return ['*'];const parsed=parseWslPath(root);return parsed&&parsed.distro.toLowerCase()===distro.toLowerCase()?[parsed.linuxPath]:[];});}
export function decodeWslOutput(value){const bytes=Buffer.isBuffer(value)?value:Buffer.from(value||'');return (bytes.includes(0)?bytes.toString('utf16le'):bytes.toString('utf8')).replace(/^\uFEFF/,'');}
export function wslRuntimeEnvironment(env=process.env){
  const result={WSL_UTF8:'1'};
  for(const key of ['SystemRoot','WINDIR','PATH','Path','PATHEXT','TEMP','TMP','USERPROFILE','LOCALAPPDATA','APPDATA','ComSpec'])if(typeof env[key]==='string')result[key]=env[key];
  return result;
}
export function resolveWslProgram(env=process.env){const root=env.SystemRoot||env.WINDIR;return root?path.win32.join(root,'System32','wsl.exe'):'wsl.exe';}
export function createWslResumeLaunch(distro,guestCommand,program=resolveWslProgram()){
  if(!safeText(distro)||!safeText(program)||typeof guestCommand!=='string'||guestCommand.includes('\0'))throw new Error('Invalid WSL resume target');
  return Object.freeze({exe:program,args:Object.freeze(['-d',distro,'--exec','/bin/sh','-lc',guestCommand])});
}
export function wrapWslResumeCommand(distro,guestCommand,program=resolveWslProgram()){
  const launch=createWslResumeLaunch(distro,guestCommand,program);
  const quote=value=>`'${String(value).replaceAll("'","''")}'`;
  return '& '+[launch.exe,...launch.args].map(quote).join(' ');
}
async function runWslCommand(executable,args){
  const cwd=process.env.SystemRoot||process.env.WINDIR||path.parse(process.execPath).root;
  const{stdout}=await execFileAsync(executable,args,{cwd,env:wslRuntimeEnvironment(),encoding:'buffer',timeout:15000,maxBuffer:64*1024,windowsHide:true});
  return decodeWslOutput(stdout);
}
/** Plain, content-addressed files work both in Node and from a packaged app.asar. */
export async function materializeWslReaders(directory){
  const result={},folder=path.join(directory,'readers');await fs.mkdir(folder,{recursive:true,mode:0o700});
  for(const[name,key]of[['wsl-sqlite-reader.cjs','sqlite'],['wsl-filesystem-reader.cjs','filesystem']]){
    const bytes=await fs.readFile(new URL('./upstream/'+name,import.meta.url)),hash=crypto.createHash('sha256').update(bytes).digest('hex'),destination=path.join(folder,name.replace('.cjs','-'+hash.slice(0,24)+'.cjs'));
    const current=await fs.readFile(destination).catch(()=>null);
    if(!current?.equals(bytes)){
      const temporary=destination+'.'+crypto.randomUUID()+'.tmp';
      try{await fs.writeFile(temporary,bytes,{mode:0o600,flag:'wx'});await fs.rename(temporary,destination);}finally{await fs.rm(temporary,{force:true});}
    }
    result[key]=destination;
  }
  return result;
}
/** Watch only admitted targets, with UNC syscalls isolated from the application. */
export async function startWslWatchers({targets,helper,allowedRoots,admit,onChange,onError=()=>{}}){
  let child,closed=false,nextId=0;const pending=new Map(),failures=[];
  const close=()=>{if(closed)return;closed=true;for(const item of pending.values()){clearTimeout(item.timer);item.reject(new Error('WSL watcher closed'));}pending.clear();if(child){if(child.connected)child.disconnect();child.kill();}};
  const fail=error=>{onError(error);close();};
  for(const target of targets){
    try{
      await admit(target);
      if(!child){
        child=fork(helper,[JSON.stringify(allowedRoots)],{env:{...wslRuntimeEnvironment(),ELECTRON_RUN_AS_NODE:'1'},execArgv:[],serialization:'advanced',stdio:['ignore','ignore','ignore','ipc'],windowsHide:true});
        child.on('error',fail);child.on('exit',()=>{if(!closed)fail(new Error('WSL change notification helper exited'));});
        child.on('message',message=>{
          if(message.event==='session-source-change'){onChange();return;}
          if(message.event==='session-source-watch-error'){onError(new Error(message.error||'WSL source watcher failed'));return;}
          const item=pending.get(message.id);if(!item)return;clearTimeout(item.timer);pending.delete(message.id);message.ok?item.resolve(message.value):item.reject(new Error(message.error?.message||'WSL source watcher failed'));
        });
      }
      if(closed)throw new Error('WSL watcher is unavailable');
      await new Promise((resolve,reject)=>{const id=++nextId,timer=setTimeout(()=>{fail(new Error('WSL source watcher setup timed out'));},5000);timer.unref?.();pending.set(id,{resolve,reject,timer});child.send({id,operation:'watch',path:target},error=>{if(error)fail(error);});});
    }catch(error){failures.push({root:target,reason:`Change notifications unavailable: ${error.message}`});}
  }
  return{close,failures};
}
export async function prepareWslSqliteReaders({roots,allowedRoots,directory,platform=process.platform,run=runWslCommand,program=resolveWslProgram(),readers}){
  if(platform!=='win32')return[];
  const distros=new Map();
  for(const value of Object.values(roots).flat()){
    const parsed=parseWslPath(value);if(!parsed)continue;
    validateSessionRoot(value,{allowedRoots},{platform});distros.set(parsed.distro.toLowerCase(),parsed.distro);
  }
  if(!distros.size)return[];
  let running;
  try{running=new Set(decodeWslOutput(await run(program,['--list','--running','--quiet'])).split(/\r?\n/).map(s=>s.trim().toLowerCase()).filter(Boolean));}
  catch{return [...distros.values()].map(distro=>({distro,error:'WSL running-distro discovery failed. Check that WSL is available; no distro was started.'}));}
  const files=readers||await materializeWslReaders(directory),result=[];
  async function runGuest(distro,args){
    // Probe again immediately before each --exec: a previous probe must not boot
    // a distro that the owner stopped while reader preparation was in progress.
    const now=decodeWslOutput(await run(program,['--list','--running','--quiet'])).split(/\r?\n/).map(s=>s.trim().toLowerCase());
    if(!now.includes(distro.toLowerCase()))throw new Error('WSL distro stopped');
    return run(program,['-d',distro,'--exec',...args]);
  }
  for(const[key,distro]of distros){
    if(!running.has(key)){result.push({distro,error:'WSL distro is stopped. Start it explicitly and refresh Session History; indexing will not start it.'});continue;}
    try{
      const raw=await runGuest(distro,['env','-u','NODE_OPTIONS','-u','NODE_PATH','node','-e',probe]);
      const runtime=JSON.parse(decodeWslOutput(raw).trim());
      const major=Number(String(runtime.version).split('.')[0]);
      if(runtime.sqlite!==true||!Number.isInteger(major)||major<24||!safeText(runtime.executable)||!path.posix.isAbsolute(runtime.executable))throw new Error('Unsupported guest Node');
      const readerPath=decodeWslOutput(await runGuest(distro,['wslpath','-a','-u',files.sqlite])).trim();
      if(!safeText(readerPath)||!path.posix.isAbsolute(readerPath))throw new Error('Invalid guest reader path');
      result.push({distro,executable:runtime.executable,readerPath});
    }catch{result.push({distro,error:'WSL SQLite history needs an existing Node.js 24+ with node:sqlite on the guest PATH and wslpath access to the reader. Nothing was installed. Refresh after making that runtime available, or connect a Constellation peer inside the distro.'});}
  }
  return result;
}
