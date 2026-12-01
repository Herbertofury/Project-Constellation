// Constellation's existing filesystem scope also applies inside imported parsers.
import fs from 'node:fs';
import path from 'node:path';
import {getEnvironmentData, setEnvironmentData} from 'node:worker_threads';
function canonical(value:string):string{let current=path.resolve(value);const missing:string[]=[];for(;;){try{return path.join(fs.realpathSync.native(current),...missing.reverse())}catch(error:any){if(!['ENOENT','ENOTDIR'].includes(error.code))throw error;const parent=path.dirname(current);if(parent===current)throw error;missing.push(path.basename(current));current=parent;}}}
function contains(root:string,value:string):boolean{if(process.platform==='win32'){const a=wslPath(root),b=wslPath(value);if(a||b)return !!(a&&b&&a.distro.toLowerCase()===b.distro.toLowerCase()&&(b.linuxPath===a.linuxPath||b.linuxPath.startsWith(a.linuxPath.replace(/\/$/,'')+'/')));root=root.toLowerCase();value=value.toLowerCase()}const relative=path.relative(root,value);return relative===''||(!relative.startsWith('..'+path.sep)&&relative!=='..'&&!path.isAbsolute(relative))}
function policyRoots():string[]{
  const roots=getEnvironmentData('constellation-session-allowed-roots');
  if(!Array.isArray(roots))throw new Error('Session filesystem policy was not initialized');
  return roots;
}
function denied():never{const error:any=new Error('Session source is outside the configured allowed folders');error.code='EACCES';throw error;}
function wslPath(value:string):{distro:string;linuxPath:string}|null{const match=/^\/\/(?:wsl\.localhost|wsl\$)\/([^/]+)(\/.*)?$/i.exec(value.replaceAll('\\','/'));return match?{distro:match[1],linuxPath:path.posix.normalize(match[2]||'/')}:null;}
export function checkSessionPathBeforeAdmission(value:string):void{
  if(process.platform!=='win32'||!wslPath(value)){checkSessionPath(value);return;}
  const roots=policyRoots();
  if(typeof value!=='string'||!value||value.includes('\0'))throw new Error('Invalid session path');
  if(roots.includes('*'))return;
  const target=wslPath(value)!;
  if(!roots.some(root=>{const parsed=wslPath(root);return parsed&&parsed.distro.toLowerCase()===target.distro.toLowerCase()&&(target.linuxPath===parsed.linuxPath||target.linuxPath.startsWith(parsed.linuxPath.replace(/\/$/,'')+'/'))}))denied();
}
export function checkSessionPath(value:string):void{
  const roots=policyRoots();
  if(typeof value!=='string'||!value||value.includes('\0'))throw new Error('Invalid session path');
  // UNC realpath/stat can start a stopped distro. Only the separately admitted,
  // killable filesystem child may canonicalize WSL paths; direct metadata reads
  // fail closed and report a source issue instead of bypassing that admission.
  if(process.platform==='win32'&&wslPath(value)&&!getEnvironmentData('constellation-session-wsl-admitted')){
    const error:any=new Error('WSL transcript reads require running-distro admission');error.code='EACCES';throw error;
  }
  if(roots.includes('*'))return;
  const lexical=path.resolve(value),actual=canonical(lexical);
  if(!roots.some(root=>{try{return contains(path.resolve(root),lexical)&&contains(canonical(root),actual)}catch{return false}})){
    denied();
  }
}
export function sessionWslAllowedRoots(distro:string):string[]{return policyRoots().flatMap(root=>{if(root==='*')return ['*'];const parsed=wslPath(root);return parsed&&parsed.distro.toLowerCase()===distro.toLowerCase()?[parsed.linuxPath]:[];});}
export function initializeReaderPolicy(wslAdmitted=false):void{
  const roots=JSON.parse(process.argv[2]||'null');
  if(!Array.isArray(roots)||roots.length>64||roots.some(root=>typeof root!=='string'||!root||root.length>4096||root.includes('\0')||(root!=='*'&&!path.isAbsolute(root))))throw new Error('Invalid session reader filesystem policy');
  setEnvironmentData('constellation-session-allowed-roots',roots);
  if(wslAdmitted)setEnvironmentData('constellation-session-wsl-admitted',true);
}
