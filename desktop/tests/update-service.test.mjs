import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import {test} from 'node:test';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createUpdateService,parseVersion,compareVersions,isNewer,parseSha256Sums} from '../src/update-service.mjs';

assert.equal(compareVersions('0.20.0','0.19.1'),1);
assert.equal(compareVersions('0.20.0-alpha.1','0.20.0'),-1);
assert.equal(isNewer('0.19.1','0.20.0'),true);
assert.equal(parseSha256Sums(`${'a'.repeat(64)}  file.zip`).get('file.zip'),'a'.repeat(64));

const root=await fs.mkdtemp(path.join(os.tmpdir(),'pc-update-'));
const payload=Buffer.from('portable-bytes');
const hash=crypto.createHash('sha256').update(payload).digest('hex');
const release={tag_name:'v0.20.0',html_url:'https://github.com/Herbertofury/Project-Constellation/releases/tag/v0.20.0',assets:[
  {name:'Project-Constellation-Desktop-0.20.0-x64.zip',browser_download_url:'https://assets.example/app.zip',size:payload.length},
  {name:'SHA256SUMS-v0.20.0.txt',browser_download_url:'https://assets.example/sums.txt',size:100}
]};
const fetchImpl=async url=>{
  if(String(url).includes('/releases/latest'))return new Response(JSON.stringify(release),{status:200,headers:{'content-type':'application/json'}});
  if(String(url).endsWith('app.zip'))return new Response(payload,{status:200});
  if(String(url).endsWith('sums.txt'))return new Response(`${hash}  Project-Constellation-Desktop-0.20.0-x64.zip\n`,{status:200});
  return new Response('no',{status:404});
};
const service=createUpdateService({currentVersion:'0.19.1',stateDir:root,fetchImpl});
await service.load();
const checked=await service.check(); assert.equal(checked.phase,'available'); assert.equal(checked.availableVersion,'0.20.0');
const staged=await service.stage(); assert.equal(staged.phase,'staged'); assert.equal(staged.staged.sha256,hash);
await fs.rm(root,{recursive:true,force:true});
console.log('update-service.test.mjs: PASS');

async function stagedFixture(t,{fetch=fetchImpl}={}){
  const stateDir=await fs.mkdtemp(path.join(os.tmpdir(),'pc-update-guard-'));
  t.after(()=>fs.rm(stateDir,{recursive:true,force:true}));
  const make=()=>createUpdateService({currentVersion:'0.19.1',stateDir,fetchImpl:fetch});
  const service=make();await service.load();await service.check();
  const staged=await service.stage();return {service,staged,stateDir,make};
}
const changedPayload=Buffer.from(payload.map(byte=>byte^1));
await test('failed replacement does not overwrite last verified bytes or permit installation',async t=>{
  let replacement=false;
  const fetch=async url=>replacement&&String(url).endsWith('app.zip')?new Response(changedPayload):fetchImpl(url);
  const {service,staged}=await stagedFixture(t,{fetch});
  replacement=true;
  await assert.rejects(service.stage(),/SHA-256 mismatch/);
  assert.deepEqual(await fs.readFile(staged.staged.file),payload);
  assert.equal(service.snapshot().phase,'error');
  assert.equal(service.snapshot().staged,null);
  await assert.rejects(service.markInstalling(),/No verified staged update/);
  const folders=(await fs.readdir(service.paths().dir)).filter(name=>name.startsWith('download-'));
  assert.equal(folders.length,1,'remove only the failed owned staging directory');
});

await test('checking for another update invalidates the old install phase',async t=>{
  const {service}=await stagedFixture(t);
  await service.check();
  assert.equal(service.snapshot().phase,'available');
  await assert.rejects(service.markInstalling(),/No verified staged update/);
});

await test('same-length changed staged bytes and missing staged files fail closed',async t=>{
  for(const change of ['tamper','missing']){
    const {service,staged}=await stagedFixture(t);
    if(change==='tamper')await fs.writeFile(staged.staged.file,changedPayload);
    else await fs.unlink(staged.staged.file);
    await assert.rejects(service.markInstalling());
    assert.equal(service.snapshot().phase,'error');
    assert.equal(service.snapshot().staged,null);
  }
});

await test('loaded receipt refuses wrong directory, version or digest',async t=>{
  for(const change of ['outside','version','digest']){
    const {service,staged,stateDir,make}=await stagedFixture(t);
    const receipt={...staged.staged};
    if(change==='outside'){
      receipt.file=path.join(stateDir,path.basename(receipt.file));
      await fs.writeFile(receipt.file,payload);
    }else if(change==='version')receipt.version='0.19.0';
    else receipt.sha256='bad-checksum';
    await fs.writeFile(service.paths().statePath,JSON.stringify({...staged,staged:receipt}));
    const restored=make();await restored.load();
    await assert.rejects(restored.markInstalling(),/Invalid staged update/);
    assert.equal(restored.snapshot().phase,'error');
    assert.equal(restored.snapshot().staged,null);
  }
});

await test('verified current and legacy direct-path receipts can hand off once',async t=>{
  const fresh=await stagedFixture(t);
  const result=await fresh.service.markInstalling();
  assert.equal(result.phase,'installing');assert.equal(result.staged.sha256,hash);
  await assert.rejects(fresh.service.stage(),/operation is in progress/);
  const legacy=await stagedFixture(t);
  const file=path.join(legacy.service.paths().dir,path.basename(legacy.staged.staged.file));
  await fs.copyFile(legacy.staged.staged.file,file);
  await fs.writeFile(legacy.service.paths().statePath,JSON.stringify({...legacy.staged,staged:{...legacy.staged.staged,file}}));
  const restored=legacy.make();await restored.load();
  assert.equal((await restored.markInstalling()).staged.file,file);
});

await test('concurrent check and install cannot replace an in-progress staging receipt',async t=>{
  let wait=false,releaseFetch,enteredFetch;
  const entered=new Promise(resolve=>{enteredFetch=resolve;});
  const pending=new Promise(resolve=>{releaseFetch=resolve;});
  const fetch=async url=>{
    if(wait&&String(url).endsWith('app.zip')){enteredFetch();await pending;}
    return fetchImpl(url);
  };
  const {service}=await stagedFixture(t,{fetch});
  wait=true;
  const staging=service.stage();
  try{
    await entered;
    await assert.rejects(service.check(),/operation is in progress/);
    await assert.rejects(service.markInstalling(),/operation is in progress/);
  }finally{releaseFetch();await staging;}
  assert.equal(service.snapshot().phase,'staged');
});

await test('native helper refuses altered bytes before any install and extracts only verified synthetic ZIP', {skip:process.platform!=='win32'},async t=>{
  const sandbox=await fs.mkdtemp(path.join(os.tmpdir(),'pc-update-native-guard-'));
  t.after(()=>fs.rm(sandbox,{recursive:true,force:true}));
  const input=path.join(sandbox,'fixture.txt'),archive=path.join(sandbox,'fixture.zip');
  const install=path.join(sandbox,'install'),stateDir=path.join(sandbox,'runtime'),marker=path.join(install,'sentinel.txt');
  await fs.mkdir(install);await fs.writeFile(marker,'previous installation fixture');await fs.writeFile(input,'plain synthetic ZIP payload');
  const zipped=spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',
    "Compress-Archive -LiteralPath $env:PC_FIXTURE_IN -DestinationPath $env:PC_FIXTURE_ZIP"],
    {encoding:'utf8',timeout:20000,env:{...process.env,PC_FIXTURE_IN:input,PC_FIXTURE_ZIP:archive}});
  assert.equal(zipped.status,0,zipped.stderr);
  const bytes=await fs.readFile(archive),sha=crypto.createHash('sha256').update(bytes).digest('hex');
  const helper=fileURLToPath(new URL('../scripts/apply-update.ps1',import.meta.url));
  const updates=path.join(stateDir,'updates'),check=async()=>assert.equal(await fs.readFile(marker,'utf8'),'previous installation fixture');
  const invoke=(expected,size)=>spawnSync('powershell.exe',['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',helper,
    '-Archive',archive,'-ExpectedSha256',expected,'-ExpectedSize',String(size),'-InstallDir',install,'-StateDir',stateDir,
    '-Version','0.20.0','-ExecutableName','no-executable-in-fixture.exe'],{encoding:'utf8',timeout:20000});
  for(const [expected,size,message] of [['f'.repeat(64),bytes.length,/Update archive SHA-256 mismatch/],[sha,bytes.length+1,/Update archive size mismatch/]]){
    const invalid=invoke(expected,size);assert.notEqual(invalid.status,0);assert.match(invalid.stderr,message);
    await check();await assert.rejects(fs.stat(updates),{code:'ENOENT'});
  }
  const verified=invoke(sha,bytes.length);
  assert.notEqual(verified.status,0);assert.match(verified.stderr,/Verified archive did not contain no-executable-in-fixture.exe/);
  await check();assert.deepEqual(await fs.readdir(updates),[],'only the owned extraction directory is cleaned; no backup or install');
  assert.deepEqual(await fs.readFile(archive),bytes);
  console.log('native updater hash/size refusal and verified-stream extraction: PASS (no installation)');
});

async function downloadFolders(service){
  return (await fs.readdir(service.paths().dir)).filter(name=>name.startsWith('download-')).sort();
}

await test('two successful stages retire only prior owned files after committing the new receipt',async t=>{
  const {service,staged}=await stagedFixture(t);
  const oldDir=path.dirname(staged.staged.file),originalUnlink=fs.unlink;
  let observedCommit=false;
  fs.unlink=async file=>{
    if(path.dirname(file)===oldDir){
      const committed=JSON.parse(await fs.readFile(service.paths().statePath,'utf8'));
      assert.equal(committed.phase,'staged');
      assert.notEqual(committed.staged.file,staged.staged.file);
      assert.deepEqual(await fs.readFile(committed.staged.file),payload);
      observedCommit=true;
    }
    return originalUnlink(file);
  };
  let second;
  try{second=await service.stage();}finally{fs.unlink=originalUnlink;}
  assert.equal(observedCommit,true);
  assert.notEqual(second.staged.file,staged.staged.file);
  await assert.rejects(fs.stat(oldDir),{code:'ENOENT'});
  assert.deepEqual(await downloadFolders(service),[path.basename(path.dirname(second.staged.file))]);
  assert.equal(second.cleanupWarning,'');
  assert.deepEqual(second.retiredOwnedDownloads,[]);
});

await test('repeated replacement failures preserve the verified prior bytes; restart and success retire them',async t=>{
  let replacement=false;
  const fetch=async url=>replacement&&String(url).endsWith('app.zip')?new Response(changedPayload):fetchImpl(url);
  const {service,staged,make}=await stagedFixture(t,{fetch});
  const oldDir=path.dirname(staged.staged.file);
  replacement=true;
  for(let i=0;i<2;i++){
    await assert.rejects(service.stage(),/SHA-256 mismatch/);
    assert.equal(service.snapshot().staged,null);
    assert.deepEqual(service.snapshot().ownedDownload,staged.ownedDownload);
    assert.deepEqual(await fs.readFile(staged.staged.file),payload);
    assert.deepEqual(await downloadFolders(service),[path.basename(oldDir)]);
  }
  replacement=false;
  const restored=make();await restored.load();await restored.check();
  const second=await restored.stage();
  await assert.rejects(fs.stat(oldDir),{code:'ENOENT'});
  assert.deepEqual(await downloadFolders(restored),[path.basename(path.dirname(second.staged.file))]);
  assert.deepEqual(await fs.readFile(second.staged.file),payload);
  assert.equal(second.cleanupWarning,'');
});

await test('restart preserves unrelated and unmarked loaded paths and legacy direct-path files',async t=>{
  const {service,staged,make}=await stagedFixture(t);
  const oldDir=path.dirname(staged.staged.file),updates=service.paths().dir;
  const unknown=path.join(updates,'download-AbCdEf'),unrelated=path.join(updates,'download-XyZaBc');
  await fs.mkdir(unknown);await fs.mkdir(unrelated);
  const unknownAsset=path.join(unknown,path.basename(staged.staged.file)),sentinel=path.join(unrelated,'user.txt');
  await fs.writeFile(unknownAsset,payload);await fs.writeFile(sentinel,'not our stage');
  const legacy=path.join(updates,path.basename(staged.staged.file));await fs.writeFile(legacy,payload);
  // Even if a loaded receipt points at a plausible directory with the exact
  // archive bytes, absence of our independent marker forbids its retirement.
  await fs.writeFile(service.paths().statePath,JSON.stringify({...staged,
    retiredOwnedDownloads:[{...staged.ownedDownload,directory:path.basename(unknown)}]}));
  const restored=make();await restored.load();await restored.check();const second=await restored.stage();
  await assert.rejects(fs.stat(oldDir),{code:'ENOENT'});
  assert.deepEqual(await fs.readFile(unknownAsset),payload);
  assert.equal(await fs.readFile(sentinel,'utf8'),'not our stage');
  assert.deepEqual(await fs.readFile(legacy),payload);
  assert.match(second.cleanupWarning,/preserved/);
  assert.equal(await fs.readFile(second.staged.file).then(bytes=>bytes.equals(payload)),true);
});

await test('an owned directory with unexpected or modified bytes is preserved rather than swept',async t=>{
  const {service,staged}=await stagedFixture(t);
  const oldDir=path.dirname(staged.staged.file),extra=path.join(oldDir,'user-added.txt');
  await fs.writeFile(extra,'keep this file');
  const second=await service.stage();
  assert.equal(await fs.readFile(extra,'utf8'),'keep this file');
  assert.deepEqual(await fs.readFile(staged.staged.file),payload);
  assert.match(second.cleanupWarning,/unexpected entries/);
  const secondDir=path.dirname(second.staged.file);
  await fs.writeFile(second.staged.file,changedPayload);
  const third=await service.stage();
  assert.deepEqual(await fs.readFile(second.staged.file),changedPayload);
  assert.match(third.cleanupWarning,/bytes changed/);
  assert.notEqual(path.dirname(third.staged.file),secondDir);
});

await test('interrupted retirement with an intact marker retries only known remaining files after restart',async t=>{
  const {service,staged,make}=await stagedFixture(t);
  const oldDir=path.dirname(staged.staged.file),oldSums=path.join(oldDir,release.assets[1].name);
  const originalUnlink=fs.unlink;
  fs.unlink=async file=>{
    if(file===oldSums)throw new Error('synthetic transient lock');
    return originalUnlink(file);
  };
  let second;
  try{second=await service.stage();}finally{fs.unlink=originalUnlink;}
  await assert.rejects(fs.stat(staged.staged.file),{code:'ENOENT'});
  assert.ok((await fs.stat(oldSums)).isFile());
  assert.equal(second.phase,'staged');
  assert.equal(second.retiredOwnedDownloads.length,1);
  assert.match(second.cleanupWarning,/remaining files preserved/);
  const restored=make();await restored.load();const third=await restored.stage();
  await assert.rejects(fs.stat(oldDir),{code:'ENOENT'});
  await assert.rejects(fs.stat(path.dirname(second.staged.file)),{code:'ENOENT'});
  assert.deepEqual(await downloadFolders(restored),[path.basename(path.dirname(third.staged.file))]);
  assert.equal(third.cleanupWarning,'');
});

await test('SemVer 2.0 precedence ignores builds and compares identifiers exactly',()=>{
  const ascending=['1.0.0-alpha','1.0.0-alpha.1','1.0.0-alpha.beta','1.0.0-beta','1.0.0-beta.2','1.0.0-beta.11','1.0.0-rc.1','1.0.0'];
  for(let i=0;i<ascending.length;i++)for(let j=0;j<ascending.length;j++){
    assert.equal(compareVersions(ascending[i],ascending[j]),Math.sign(i-j));
  }
  for(const [less,greater] of [
    ['1.0.0-9','1.0.0-0a'],['1.0.0-Z','1.0.0-a'],['1.0.0-a10','1.0.0-a2'],
    ['1.0.0-1.2','1.0.0-1.2.0'],['1.0.0-9007199254740992','1.0.0-9007199254740993'],
    ['9007199254740992.0.0','9007199254740993.0.0'],['1.0.0-rc.1+build.1','1.0.0+build.2'],
  ]){
    assert.equal(compareVersions(less,greater),-1,less+' < '+greater);
    assert.equal(compareVersions(greater,less),1,greater+' > '+less);
  }
  for(const [a,b] of [['1.0.0+build.1','1.0.0+build.2'],['1.0.0+build','1.0.0'],['1.0.0-rc.1+001','1.0.0-rc.1+002'],[' V0.27.18 ','0.27.18']]){
    assert.equal(compareVersions(a,b),0);
    assert.equal(isNewer(a,b),false);
  }
  assert.deepEqual(parseVersion(' V0.27.18 '),{major:0,minor:27,patch:18,pre:''});
  assert.deepEqual(parseVersion('1.0.0-rc.1+001'),{major:1,minor:0,patch:0,pre:'rc.1'});
  for(const invalid of ['01.0.0','1.00.0','1.0.00','1.0.1-01','1.0.1-a..b','1.0.1-a.','1.0.1+','1.0.1+build..2','1.0.1-','1.0.1-réc']){
    assert.equal(parseVersion(invalid),null,invalid);
    assert.equal(isNewer('1.0.0',invalid),false,invalid);
  }
});
await test('existing released numeric tags retain chronological precedence',()=>{
  const tags=['v0.14.11','v0.14.12','v0.15.0','v0.16.0','v0.16.1','v0.20.0','v0.22.0','v0.23.0','v0.24.0','v0.25.0','v0.26.0',...Array.from({length:19},(_,i)=>'v0.27.'+i)];
  for(let i=1;i<tags.length;i++)assert.equal(compareVersions(tags[i],tags[i-1]),1,tags[i]);
});
await test('synthetic latest release check never offers older or equal precedence',async t=>{
  for(const [current,tag,expected] of [
    ['1.0.0+ci.1','v1.0.0','current'],
    ['1.0.0-rc.1+old','v1.0.0-rc.1+new','current'],
    ['1.0.0-a2','v1.0.0-a10','current'],
    ['1.0.0-9','v1.0.0-0a','available'],
    ['1.0.0-rc.1','v1.0.0-rc.2+ci.1','available'],
    ['1.0.0','v1.0.1-01','current'],
    ['0.27.17','v0.27.18','available'],
  ]){
    const stateDir=await fs.mkdtemp(path.join(os.tmpdir(),'pc-update-version-'));
    t.after(()=>fs.rm(stateDir,{recursive:true,force:true}));
    const service=createUpdateService({currentVersion:current,stateDir,fetchImpl:async()=>new Response(JSON.stringify({...release,tag_name:tag}),{status:200})});
    await service.load();
    const checked=await service.check();
    assert.equal(checked.phase,expected,current+' -> '+tag);
    assert.equal(checked.availableVersion,expected==='available'?tag.slice(1):'');
    assert.equal(Boolean(checked.portable),expected==='available');
  }
});

await test('publisher checksum manifest accepts unique flat GNU lines and refuses aliases',async t=>{
  const a='a'.repeat(64),b='B'.repeat(64);
  assert.deepEqual([...parseSha256Sums(a+'  file.zip\r\n'+b+' *other file.txt\r\n')],
    [['file.zip',a],['other file.txt',b.toLowerCase()]]);
  for(const [name,text,expected] of [
    ['exact duplicate',a+'  file.zip\n'+a+'  file.zip',/duplicate asset names/],
    ['conflicting duplicate',a+'  file.zip\n'+b+'  file.zip',/duplicate asset names/],
    ['case alias',a+'  File.ZIP\n'+b+'  file.zip',/duplicate asset names/],
    ['slash-qualified',a+'  dir/file.zip',/invalid or non-flat asset name/],
    ['backslash-qualified',a+'  dir\\file.zip',/invalid or non-flat asset name/],
    ['trailing space alias',a+'  file.zip ',/invalid or non-flat asset name/]
  ]){
    await t.test(name,()=>assert.throws(()=>parseSha256Sums(text),expected));
  }
});
await test('ambiguous replacement manifest refuses before archive reads and preserves verified owner',async t=>{
  let replacement=null,assetReads=0;
  const name=release.assets[0].name;
  const fake=async url=>{
    if(replacement!==null&&String(url).endsWith('sums.txt'))return new Response(replacement);
    if(String(url).endsWith('app.zip')){
      // Count actual source pulls (rather than arrayBuffer calls), so a
      // manifest-refusal proof remains meaningful for a streaming updater.
      return new Response(new ReadableStream({
        pull(controller){assetReads++;controller.enqueue(payload);controller.close();}
      },{highWaterMark:0}));
    }
    return fetchImpl(url);
  };
  const {service,staged}=await stagedFixture(t,{fetch:fake});
  const initialReads=assetReads,oldDir=path.dirname(staged.staged.file);
  assert.ok(initialReads>0,'the positive stage must consume the source');
  for(const [description,manifest,expected] of [
    ['conflicting repeated same leaf','f'.repeat(64)+'  '+name+'\n'+hash+'  '+name+'\n',/duplicate asset names/],
    ['other case leaf','f'.repeat(64)+'  '+name.toUpperCase()+'\n'+hash+'  '+name+'\n',/duplicate asset names/],
    ['path-qualified leaf',hash+'  nested/'+name+'\n',/invalid or non-flat asset name/],
  ]){
    await t.test(description,async()=>{
      replacement=manifest;
      await service.check();
      await assert.rejects(service.stage(),expected);
      assert.equal(assetReads,initialReads,'no archive bytes materialized for invalid manifest');
      assert.equal(service.snapshot().phase,'error');
      assert.equal(service.snapshot().staged,null);
      assert.deepEqual(service.snapshot().ownedDownload,staged.ownedDownload);
      assert.deepEqual(await fs.readFile(staged.staged.file),payload);
      assert.deepEqual(await downloadFolders(service),[path.basename(oldDir)]);
      await assert.rejects(service.markInstalling(),/No verified staged update/);
    });
  }
  // All malformed attempts must leave the last verified bytes available to
  // the normal replacement/retirement transaction.
  replacement=null;
  await service.check();
  const corrected=await service.stage();
  assert.equal(corrected.phase,'staged');
  assert.deepEqual(await fs.readFile(corrected.staged.file),payload);
  assert.deepEqual(await downloadFolders(service),[path.basename(path.dirname(corrected.staged.file))]);
  await assert.rejects(fs.stat(oldDir),{code:'ENOENT'});
});

await test('archive stage streams exact chunks without materializing the response body',async t=>{
  let pulls=0;
  const fetch=async url=>{
    if(!String(url).endsWith('app.zip'))return fetchImpl(url);
    const parts=[payload.subarray(0,3),payload.subarray(3,7),payload.subarray(7)];
    const response=new Response(new ReadableStream({
      pull(controller){
        pulls++;
        if(parts.length)controller.enqueue(parts.shift());else controller.close();
      }
    },{highWaterMark:0}));
    response.arrayBuffer=()=>{throw new Error('Whole archive allocation is forbidden in this fixture');};
    return response;
  };
  const {service,staged}=await stagedFixture(t,{fetch});
  assert.ok(pulls>=3);
  assert.equal(staged.staged.size,payload.length);
  assert.equal(staged.staged.sha256,hash);
  assert.deepEqual(await fs.readFile(staged.staged.file),payload);
  assert.equal(service.snapshot().phase,'staged');
});

await test('wrong declared sizes fail despite matching publisher hashes and retain prior stage',async t=>{
  let replacement=null;
  const name=release.assets[0].name;
  const fake=async url=>{
    if(replacement!==null&&String(url).endsWith('app.zip'))return new Response(replacement);
    if(replacement!==null&&String(url).endsWith('sums.txt')){
      return new Response(crypto.createHash('sha256').update(replacement).digest('hex')+'  '+name+'\n');
    }
    return fetchImpl(url);
  };
  const {service,staged}=await stagedFixture(t,{fetch:fake});
  const oldDir=path.dirname(staged.staged.file);
  for(const [label,bytes,expected] of [
    ['short but hash-matching',payload.subarray(0,payload.length-1),/does not match declared release size/],
    ['over but hash-matching',Buffer.concat([payload,Buffer.from([7])]),/exceeds declared release size/],
  ]){
    await t.test(label,async()=>{
      replacement=bytes;await service.check();await assert.rejects(service.stage(),expected);
      assert.equal(service.snapshot().phase,'error');assert.equal(service.snapshot().staged,null);
      assert.deepEqual(service.snapshot().ownedDownload,staged.ownedDownload);
      assert.deepEqual(await fs.readFile(staged.staged.file),payload);
      assert.deepEqual(await downloadFolders(service),[path.basename(oldDir)]);
      await assert.rejects(service.markInstalling(),/No verified staged update/);
    });
  }
  replacement=null;await service.check();const corrected=await service.stage();
  assert.equal(corrected.staged.size,payload.length);
  assert.deepEqual(await fs.readFile(corrected.staged.file),payload);
  await assert.rejects(fs.stat(oldDir),{code:'ENOENT'});
});

await test('oversized response cancels an open source and never writes an excess chunk',{timeout:5000},async t=>{
  let replacement=false,cancelled=false,releasePull;
  const fake=async url=>{
    if(!replacement||!String(url).endsWith('app.zip'))return fetchImpl(url);
    let sent=false;
    const response=new Response(new ReadableStream({
      pull(controller){
        if(sent)return new Promise(resolve=>{releasePull=resolve;});
        sent=true;controller.enqueue(Buffer.concat([payload,Buffer.from([1])]));
      },
      cancel(){cancelled=true;releasePull?.();}
    },{highWaterMark:0}));
    // The baseline whole-body read must fail immediately, not hang on the
    // intentionally open synthetic source. Streaming must cancel it instead.
    response.arrayBuffer=()=>{throw new Error('Whole archive allocation is forbidden in this fixture');};
    return response;
  };
  const {service,staged}=await stagedFixture(t,{fetch:fake});
  replacement=true;await assert.rejects(service.stage(),/exceeds declared release size/);
  assert.equal(cancelled,true);assert.deepEqual(await fs.readFile(staged.staged.file),payload);
  assert.deepEqual(await downloadFolders(service),[path.basename(path.dirname(staged.staged.file))]);
  assert.equal(service.snapshot().staged,null);
});

await test('invalid or impossible release sizes are refused before archive requests',async t=>{
  for(const size of [0,-1,1.5,2*1024*1024*1024]){
    const stateDir=await fs.mkdtemp(path.join(os.tmpdir(),'pc-update-size-'));
    t.after(()=>fs.rm(stateDir,{recursive:true,force:true}));
    let assetRequests=0;
    const fake=async url=>{
      if(String(url).includes('/releases/latest')){
        return new Response(JSON.stringify({...release,assets:[{...release.assets[0],size},release.assets[1]]}));
      }
      if(String(url).endsWith('app.zip'))assetRequests++;
      return fetchImpl(url);
    };
    const service=createUpdateService({currentVersion:'0.19.1',stateDir,fetchImpl:fake});
    await service.load();await service.check();
    await t.test(String(size),async()=>{
      await assert.rejects(service.stage(),/invalid declared release size/);
      assert.equal(assetRequests,0);
      assert.deepEqual(await downloadFolders(service),[]);
    });
  }
});
