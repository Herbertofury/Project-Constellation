// Constellation's existing filesystem scope also applies inside imported parsers.
import fs from 'node:fs';
import path from 'node:path';
import {getEnvironmentData} from 'node:worker_threads';
function canonical(value:string):string{let current=path.resolve(value);const missing:string[]=[];for(;;){try{return path.join(fs.realpathSync.native(current),...missing.reverse())}catch(error:any){if(!['ENOENT','ENOTDIR'].includes(error.code))throw error;const parent=path.dirname(current);if(parent===current)throw error;missing.push(path.basename(current));current=parent;}}}
function contains(root:string,value:string):boolean{if(process.platform==='win32'){root=root.toLowerCase();value=value.toLowerCase()}const relative=path.relative(root,value);return relative===''||(!relative.startsWith('..'+path.sep)&&relative!=='..'&&!path.isAbsolute(relative))}
export function checkSessionPath(value:string):void{
  const roots=getEnvironmentData('constellation-session-allowed-roots');
  if(!Array.isArray(roots))throw new Error('Session filesystem policy was not initialized');
  if(typeof value!=='string'||!value||value.includes('\0'))throw new Error('Invalid session path');
  if(roots.includes('*'))return;
  const lexical=path.resolve(value),actual=canonical(lexical);
  if(!roots.some(root=>{try{return contains(path.resolve(root),lexical)&&contains(canonical(root),actual)}catch{return false}})){
    const error:any=new Error('Session source is outside the configured allowed folders');error.code='EACCES';throw error;
  }
}
