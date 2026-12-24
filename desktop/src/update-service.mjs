import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {Readable,Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';

export const UPDATE_SCHEMA = 'project-constellation-update-v1';
export const DEFAULT_REPO = 'Herbertofury/Project-Constellation';
const DOWNLOAD_OWNER_SCHEMA='project-constellation-owned-download-v1';
const DOWNLOAD_OWNER_FILE='.constellation-download-owner.json';
const MAX_RETIRED_DOWNLOADS=8;
// GitHub release assets are required to be smaller than 2 GiB.
const MAX_GITHUB_ASSET_BYTES=2*1024*1024*1024;

function parseVersionParts(input=''){
  const match=String(input).trim().replace(/^v/i,'').match(/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/);
  if(!match)return null;
  const pre=match[4]||'';
  if(pre.split('.').some(id=>/^0\d+$/.test(id)))return null;
  return {major:match[1],minor:match[2],patch:match[3],pre};
}
export function parseVersion(input=''){
  const parts=parseVersionParts(input);
  return parts?{major:Number(parts.major),minor:Number(parts.minor),patch:Number(parts.patch),pre:parts.pre}:null;
}
function compareNumericIdentifiers(a,b){
  if(a.length!==b.length)return a.length>b.length?1:-1;
  return a===b?0:a>b?1:-1;
}
export function compareVersions(a,b){
  const av=parseVersionParts(a),bv=parseVersionParts(b); if(!av||!bv)return 0;
  for(const key of ['major','minor','patch']){
    const order=compareNumericIdentifiers(av[key],bv[key]);if(order)return order;
  }
  if(av.pre===bv.pre)return 0; if(!av.pre)return 1; if(!bv.pre)return -1;
  const ai=av.pre.split('.'),bi=bv.pre.split('.');
  for(let i=0;i<Math.min(ai.length,bi.length);i++){
    if(ai[i]===bi[i])continue;
    const an=/^\d+$/.test(ai[i]),bn=/^\d+$/.test(bi[i]);
    if(an!==bn)return an?-1:1;
    return an?compareNumericIdentifiers(ai[i],bi[i]):ai[i]>bi[i]?1:-1;
  }
  return ai.length>bi.length?1:-1;
}
export function isNewer(current,candidate){return compareVersions(candidate,current)>0;}
export function parseSha256Sums(text=''){
  const out=new Map(),seen=new Set();
  for(const line of String(text).split(/\r?\n/)){
    const match=line.trimStart().match(/^([a-fA-F0-9]{64})[ \t]+\*?(.+)$/);
    if(!match)continue;
    const name=match[2],key=name.toLowerCase();
    // Both release generators emit a flat, unique name for each asset.
    // A path alias or duplicate (including Windows case aliases) must not
    // overwrite an earlier entry and turn ambiguous evidence into a receipt.
    try{safeAssetName(name);}catch{throw new Error('SHA256SUMS contains an invalid or non-flat asset name.');}
    if(seen.has(key))throw new Error('SHA256SUMS contains duplicate asset names.');
    seen.add(key);out.set(name,match[1].toLowerCase());
  }
  return out;
}
export async function sha256File(file){
  return await new Promise((resolve,reject)=>{const h=crypto.createHash('sha256');const stream=fs.createReadStream(file);stream.on('data',d=>h.update(d));stream.on('end',()=>resolve(h.digest('hex')));stream.on('error',reject);});
}
async function writeBoundedArchive(response,file,expectedSize){
  if(!response.body)throw new Error('Update archive response has no body.');
  let size=0;
  const measure=new Transform({transform(chunk,encoding,done){
    if(size+chunk.byteLength>expectedSize){
      done(new Error('Update archive exceeds declared release size.'));return;
    }
    size+=chunk.byteLength;done(null,chunk);
  }});
  // Backpressure bounds buffering to stream chunks, not the full archive.
  // pipeline destroys/cancels the source and closes the writer on error.
  await pipeline(Readable.fromWeb(response.body),measure,fs.createWriteStream(file,{flags:'wx',mode:0o600}));
  if(size!==expectedSize)throw new Error('Update archive does not match declared release size.');
}
async function writeJsonAtomic(file,value){await fsp.mkdir(path.dirname(file),{recursive:true});const tmp=`${file}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;await fsp.writeFile(tmp,JSON.stringify(value,null,2));await fsp.rename(tmp,file);}
async function fetchChecked(fetchImpl,url,options={}){const r=await fetchImpl(url,options);if(!r?.ok)throw new Error(`Update request failed (${r?.status||'network'}): ${url}`);return r;}
function safeAssetName(name){
  if(typeof name!=='string'||!name||name!==path.basename(name)||/[\\/:<>"|?*\x00-\x1f]/.test(name)||/[. ]$/.test(name))throw new Error('Invalid update asset filename.');
  return name;
}
function chooseAssets(release={}){
  const assets=Array.isArray(release.assets)?release.assets:[];
  const portable=assets.find(a=>/Project-Constellation-(?:Desktop|Windows-Portable).*x64.*\.zip$/i.test(a.name||''))
    || assets.find(a=>/Project-Constellation.*\.zip$/i.test(a.name||'')&&!/source|extension|migration/i.test(a.name||''));
  const sums=assets.find(a=>/SHA256SUMS/i.test(a.name||''));
  return {portable,sums};
}
export function createUpdateService({currentVersion,stateDir,repo=DEFAULT_REPO,fetchImpl=globalThis.fetch}={}){
  if(!currentVersion||!stateDir)throw new Error('Update service requires currentVersion and stateDir.');
  if(typeof fetchImpl!=='function')throw new Error('Update service requires fetch.');
  const dir=path.join(stateDir,'updates'); const statePath=path.join(dir,'state.json');
  let activeOperation='',installRequested=false;
  async function exclusive(name,operation){
    if(activeOperation||installRequested)throw new Error('Another update operation is in progress.');
    activeOperation=name;
    try{return await operation();}finally{activeOperation='';}
  }
  let state={schema:UPDATE_SCHEMA,currentVersion,phase:'idle',checkedAt:0,availableVersion:'',releaseUrl:'',portable:null,error:'',rollbackAvailable:false};
  async function load(){try{state={...state,...JSON.parse(await fsp.readFile(statePath,'utf8'))};}catch{};state.currentVersion=currentVersion;state.rollbackAvailable=await hasRollback();return {...state};}
  async function save(patch={}){state={...state,...patch,currentVersion};state.rollbackAvailable=await hasRollback();await writeJsonAtomic(statePath,state);return {...state};}
  async function hasRollback(){try{const names=await fsp.readdir(dir);return names.some(n=>n.startsWith('backup-'));}catch{return false;}}
  async function check(){return exclusive('check',async()=>{
    await fsp.mkdir(dir,{recursive:true}); await save({phase:'checking',error:''});
    try{
      const response=await fetchChecked(fetchImpl,`https://api.github.com/repos/${repo}/releases/latest`,{headers:{accept:'application/vnd.github+json','user-agent':'Project-Constellation-Updater'}});
      const release=await response.json(); const version=String(release?.tag_name||'').replace(/^v/,''); const assets=chooseAssets(release);
      const updateAvailable=Boolean(parseVersion(version)&&isNewer(currentVersion,version));
      return await save({phase:updateAvailable?'available':'current',checkedAt:Date.now(),availableVersion:updateAvailable?version:'',releaseUrl:String(release?.html_url||''),portable:updateAvailable&&assets.portable?{name:assets.portable.name,url:assets.portable.browser_download_url,size:Number(assets.portable.size||0)}:null,sums:updateAvailable&&assets.sums?{name:assets.sums.name,url:assets.sums.browser_download_url,size:Number(assets.sums.size||0)}:null,error:updateAvailable&&!assets.portable?'Release exists but has no portable Windows asset.':''});
    }catch(error){return save({phase:'error',checkedAt:Date.now(),error:String(error?.message||error)});}
  });}
  function ownedReceipt(directory,name,sumName,size,sha256,sumsText){
    return {schema:DOWNLOAD_OWNER_SCHEMA,token:crypto.randomBytes(16).toString('hex'),directory:path.basename(directory),
      archive:{name,size,sha256},sums:{name:sumName,size:Buffer.byteLength(sumsText),sha256:crypto.createHash('sha256').update(sumsText).digest('hex')}};
  }
  function validOwner(owner){
    if(owner?.schema!==DOWNLOAD_OWNER_SCHEMA||typeof owner.token!=='string'||!/^[a-f0-9]{32}$/.test(owner.token)||
       typeof owner.directory!=='string'||!/^download-[a-zA-Z0-9]{6}$/.test(owner.directory))return false;
    try{
      for(const item of [owner.archive,owner.sums]){
        if(!item||safeAssetName(item.name)===DOWNLOAD_OWNER_FILE||!Number.isSafeInteger(item.size)||item.size<0||
           typeof item.sha256!=='string'||!/^[a-f0-9]{64}$/.test(item.sha256))return false;
      }
      return owner.archive.name!==owner.sums.name;
    }catch{return false;}
  }
  async function retireOwned(owner){
    // Only our exact receipt+marker and named files can authorize retirement;
    // never recurse into a loaded path or sweep arbitrary download-* folders.
    if(!validOwner(owner))return {warning:'Unrecognized prior download ownership; preserved.',retry:false};
    const directory=path.join(dir,owner.directory);let verified=false;
    try{
      let info;
      try{info=await fsp.lstat(directory);}catch(error){if(error.code==='ENOENT')return {warning:'',retry:false};throw error;}
      if(!info.isDirectory()||info.isSymbolicLink()||path.dirname(await fsp.realpath(directory))!==await fsp.realpath(dir))return {warning:'Prior download directory is not an owned direct directory; preserved.',retry:false};
      const wanted=[DOWNLOAD_OWNER_FILE,owner.archive.name,owner.sums.name].sort(),names=[];
      const listing=await fsp.opendir(directory);
      for await(const entry of listing){names.push(entry.name);if(names.length>wanted.length)return {warning:'Prior download contains unexpected entries; preserved.',retry:false};}
      if(!names.includes(DOWNLOAD_OWNER_FILE)||names.some(name=>!wanted.includes(name)))return {warning:'Prior download files do not match ownership receipt; preserved.',retry:false};
      const marker=path.join(directory,DOWNLOAD_OWNER_FILE),markerInfo=await fsp.lstat(marker);
      if(!markerInfo.isFile()||markerInfo.isSymbolicLink()||markerInfo.size>4096)return {warning:'Prior download ownership marker unavailable; preserved.',retry:false};
      const markerText=await fsp.readFile(marker,'utf8');
      if(Buffer.byteLength(markerText)>4096||JSON.stringify(JSON.parse(markerText))!==JSON.stringify(owner))return {warning:'Prior download ownership marker does not match; preserved.',retry:false};
      // Verify every remaining receipt-owned file before removing any. A
      // valid marker may retain only a subset after interrupted retirement.
      // Legacy direct-path receipts and unmarked files are never retired.
      const files=[];
      for(const item of [owner.archive,owner.sums].filter(item=>names.includes(item.name))){
        const file=path.join(directory,item.name),fileInfo=await fsp.lstat(file);
        if(!fileInfo.isFile()||fileInfo.isSymbolicLink()||fileInfo.size!==item.size||await sha256File(file)!==item.sha256)return {warning:'Prior download bytes changed; preserved.',retry:false};
        files.push({file,info:fileInfo});
      }
      files.push({file:marker,info:markerInfo});verified=true;
      const sameIdentity=(a,b)=>a.dev===b.dev&&a.ino===b.ino;
      // No recursive remove, even for a valid loaded ownership marker.
      // Recheck observed identities immediately before each named unlink.
      for(const entry of files){
        const currentDir=await fsp.lstat(directory),current=await fsp.lstat(entry.file);
        if(!currentDir.isDirectory()||currentDir.isSymbolicLink()||!sameIdentity(currentDir,info)||
           !current.isFile()||current.isSymbolicLink()||!sameIdentity(current,entry.info)||
           current.size!==entry.info.size||current.mtimeMs!==entry.info.mtimeMs||current.ctimeMs!==entry.info.ctimeMs)return {warning:'Prior download changed during retirement; remaining files preserved.',retry:false};
        await fsp.unlink(entry.file);
      }
      const lastDir=await fsp.lstat(directory);
      if(!lastDir.isDirectory()||lastDir.isSymbolicLink()||!sameIdentity(lastDir,info))return {warning:'Prior download directory changed during retirement; preserved.',retry:false};
      await fsp.rmdir(directory);
      return {warning:'',retry:false};
    }catch{return {warning:'Prior download could not be safely retired; remaining files preserved.',retry:verified};}
  }
  async function stage(){return exclusive('stage',async()=>{
    if(!state.availableVersion||!state.portable?.url)throw new Error('No portable update is available to stage.');
    if(!state.sums?.url)throw new Error('The release is missing SHA256SUMS; refusing an unverifiable update.');
    const {availableVersion,portable,sums}=state;
    const pending=state.retiredOwnedDownloads??[];
    if(!Array.isArray(pending)||pending.length>=MAX_RETIRED_DOWNLOADS)throw new Error('Prior update retirement receipts require review before another download.');
    const previousOwner=state.ownedDownload??null;
    const prior=[...pending,...(previousOwner?[previousOwner]:[])];
    await save({phase:'downloading',staged:null,error:''});
    let downloadDir,committed,assetResp;
    const controller=new AbortController();
    try{
      const name=safeAssetName(portable.name),sumName=safeAssetName(sums.name);
      if(!Number.isSafeInteger(portable.size)||portable.size<=0||portable.size>=MAX_GITHUB_ASSET_BYTES)
        throw new Error('Update archive has invalid declared release size.');
      let sumsResp;
      [assetResp,sumsResp]=await Promise.all([fetchChecked(fetchImpl,portable.url,{signal:controller.signal}),fetchChecked(fetchImpl,sums.url,{signal:controller.signal})]);
      let sumsText,expected;
      try{
        sumsText=await sumsResp.text();expected=parseSha256Sums(sumsText).get(name);
        if(!expected)throw new Error(`SHA256SUMS does not contain ${name}.`);
      }catch(error){
        // An invalid manifest must not materialize the archive in storage.
        // Preserve parallel HTTP requests for valid stages; release an unused
        // response body on refusal without hiding the manifest error.
        try{await assetResp.body?.cancel();}catch{}
        throw error;
      }
      downloadDir=await fsp.mkdtemp(path.join(dir,'download-'));
      const target=path.join(downloadDir,name),sumsPath=path.join(downloadDir,sumName);
      await writeBoundedArchive(assetResp,target,portable.size);
      await fsp.writeFile(sumsPath,sumsText,{flag:'wx',mode:0o600});
      const size=(await fsp.stat(target)).size;
      if(size!==portable.size)throw new Error('Update archive does not match declared release size.');
      // Retain the prior on-disk SHA-256 readback, not just network-byte hash.
      const actual=await sha256File(target);if(actual!==expected)throw new Error(`Update SHA-256 mismatch: expected ${expected}, got ${actual}.`);
      if((await fsp.stat(target)).size!==size)throw new Error('Update archive size changed during verification.');
      const owner=ownedReceipt(downloadDir,name,sumName,size,actual,sumsText);
      await fsp.writeFile(path.join(downloadDir,DOWNLOAD_OWNER_FILE),JSON.stringify(owner),{flag:'wx',mode:0o600});
      // Persist the new verified receipt and the bounded pending retirement
      // together before removing previous bytes. The owner survives a failed
      // replacement (including after restart) independently of staged phase.
      committed=await save({phase:'staged',staged:{version:availableVersion,file:target,sha256:actual,size,verifiedAt:Date.now()},
        ownedDownload:owner,retiredOwnedDownloads:prior,cleanupWarning:'',error:''});
    }catch(error){
      controller.abort();
      try{await assetResp?.body?.cancel();}catch{}
      let cleanupWarning='';
      if(downloadDir)try{await fsp.rm(downloadDir,{recursive:true,force:true});}catch{cleanupWarning='; failed to remove interrupted staging directory.';}
      await save({phase:'error',staged:null,ownedDownload:previousOwner,retiredOwnedDownloads:pending,error:String(error?.message||error)+cleanupWarning});throw error;
    }
    // The new receipt is already committed. A cleanup or subsequent receipt
    // write failure must not invalidate or remove that verified replacement.
    const warnings=[],retry=[];
    for(const owner of prior){
      if(owner?.directory===committed.ownedDownload.directory){warnings.push('Prior download matches the current directory; preserved.');continue;}
      const receipt=await retireOwned(owner);if(receipt.warning)warnings.push(receipt.warning);if(receipt.retry)retry.push(owner);
    }
    try{return await save({retiredOwnedDownloads:retry,cleanupWarning:[...new Set(warnings)].join(' ')});}
    catch{return {...committed,cleanupWarning:'Verified stage committed; retirement receipt could not be saved.'};}
  });}
  async function markInstalling(){return exclusive('install',async()=>{
    if(state.phase!=='staged'||!state.staged?.file)throw new Error('No verified staged update.');
    try{
      const staged=state.staged,name=safeAssetName(state.portable?.name);
      if(staged.version!==state.availableVersion||!isNewer(currentVersion,staged.version)||!Number.isSafeInteger(staged.size)||staged.size<0||!/^[a-f0-9]{64}$/.test(staged.sha256))throw new Error('Invalid staged update receipt.');
      const target=path.resolve(staged.file),parent=path.dirname(target),base=path.resolve(dir);
      // Accept old direct-in-updates receipts and our new unique download dirs,
      // but never a path outside the configured update folder or an alias.
      if(path.basename(target)!==name||(parent!==base&&(path.dirname(parent)!==base||!/^download-[a-zA-Z0-9]+$/.test(path.basename(parent)))))throw new Error('Invalid staged update path.');
      const parentInfo=await fsp.lstat(parent),realBase=await fsp.realpath(base),realParent=await fsp.realpath(parent);
      if(!parentInfo.isDirectory()||parentInfo.isSymbolicLink()|| (parent===base?realParent!==realBase:path.dirname(realParent)!==realBase))throw new Error('Invalid staged update directory.');
      const info=await fsp.lstat(target);
      if(!info.isFile()||info.isSymbolicLink()||info.size!==staged.size||await sha256File(target)!==staged.sha256)throw new Error('Staged update changed after verification.');
      const result=await save({phase:'installing',staged:{...staged,file:target},installRequestedAt:Date.now()});
      installRequested=true;return result;
    }catch(error){await save({phase:'error',staged:null,error:String(error?.message||error)});throw error;}
  });}
  async function markRollback(){return exclusive('rollback',async()=>save({phase:'rollback-requested',rollbackRequestedAt:Date.now()}));}
  function snapshot(){return {...state};}
  function paths(){return {dir,statePath};}
  return Object.freeze({load,check,stage,markInstalling,markRollback,snapshot,paths,hasRollback});
}
