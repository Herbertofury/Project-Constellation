import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';
import {test} from 'node:test';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createUpdateService,compareVersions,isNewer,parseSha256Sums} from '../src/update-service.mjs';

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
