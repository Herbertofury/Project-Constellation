import {watch} from 'node:fs';
import {stat} from 'node:fs/promises';
import path from 'node:path';
import {checkSessionPath} from './path-policy';

const groups=new Map<string,{targets:Set<string>;close:()=>void}>();
/** Called only by the running-distro-admitted, killable UNC filesystem child. */
export async function watchSessionPath(target:string):Promise<boolean>{
  checkSessionPath(target);let current=path.resolve(target);
  for(;;){
    checkSessionPath(current);
    try{if(!(await stat(current)).isDirectory())current=path.dirname(current);break;}
    catch(error:any){if(!['ENOENT','ENOTDIR'].includes(error.code))throw error;const parent=path.dirname(current);if(parent===current)throw error;current=parent;}
  }
  checkSessionPath(current);
  const existing=groups.get(current);if(existing){existing.targets.add(path.resolve(target));return true;}
  const targets=new Set([path.resolve(target)]),send=(value:unknown)=>{try{process.send?.(value,()=>{})}catch{}};
  const watcher=watch(current,{recursive:true},(_event,filename)=>{
    const changed=filename?path.resolve(current,String(filename)):null;
    if(!changed||[...targets].some(value=>changed===value||changed===value+'-wal'||changed===value+'-shm'||changed.startsWith(value+path.sep)||value.startsWith(changed+path.sep)))send({event:'session-source-change'});
  });
  watcher.on('error',error=>send({event:'session-source-watch-error',error:String(error.message||error)}));
  groups.set(current,{targets,close:()=>watcher.close()});return true;
}
