import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readBuildProvenance } from '../../tools/computer-link/build-provenance.mjs';
const require=createRequire(import.meta.url);
const {verifyNativePayload}=require('../scripts/verify-native-resources.cjs');
const config=require('../package.json');
const execFileAsync=promisify(execFile);
const names=['computer-link-owner-proof.exe','local-client.exe','local-window-focus.exe','computer-link-mcp-session.exe','computer-link-workspace-candidate.exe','owned-worker.exe'];

async function fixture(t){
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'constellation-package-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const binaries=[];for(const name of names){const bytes=Buffer.from('MZ packaging fixture '+name);await fs.writeFile(path.join(dir,name),bytes);binaries.push({name,bytes:bytes.length,sha256:crypto.createHash('sha256').update(bytes).digest('hex')});}
  const manifest={schema:1,product:'project-constellation',version:config.version,target:'x86_64-pc-windows-msvc',binaries};
  await fs.writeFile(path.join(dir,'BUILD-MANIFEST.json'),JSON.stringify(manifest));await fs.writeFile(path.join(dir,'THIRD_PARTY_NOTICES.md'),'fixture notices');await fs.writeFile(path.join(dir,'DEPENDENCY-LICENSES.json'),'{}');await fs.mkdir(path.join(dir,'licenses'));
  return{dir,manifest};
}

test('Windows package maps all native resources outside ASAR and checks final copy',()=>{
  assert.equal(config.version,require('../../package.json').version,'Native and desktop packages must share the root release version');
  assert.ok(config.build.files.includes('THIRD_PARTY_NOTICES.md'),'The packaged desktop must retain dependency and patch attribution');
  assert.deepEqual(config.build.win.extraResources,[{from:'../build/computer-link/windows-x64',to:'computer-link',filter:['**/*']}]);
  assert.equal(config.build.beforePack,'./scripts/verify-native-resources.cjs');assert.equal(config.build.afterPack,'./scripts/verify-packaged-native.cjs');
});
test('native build version is bound to hashed package bytes and changes invalidate provenance',async t=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'constellation-native-provenance-'));t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  const git=(...args)=>execFileAsync('git',args,{cwd:dir});
  await fs.mkdir(path.join(dir,'computer-link'),{recursive:true});
  await fs.mkdir(path.join(dir,'tools/computer-link'),{recursive:true});
  await fs.writeFile(path.join(dir,'package.json'),JSON.stringify({version:config.version})+'\n');
  await fs.writeFile(path.join(dir,'computer-link/source.rs'),'fn main() {}\n');
  for(const name of ['build.mjs','build-provenance.mjs'])await fs.copyFile(new URL('../../tools/computer-link/'+name,import.meta.url),path.join(dir,'tools/computer-link',name));
  await git('init','-q');await git('add','.');
  await git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-q','-m','Native provenance fixture');
  const before=await readBuildProvenance(dir);
  assert.equal(before.version,config.version);assert.equal(before.sourceDirty,false);
  assert.ok(before.compiledSources.some(row=>row.path==='tools/computer-link/build-provenance.mjs'),'The provenance helper must be covered by its own fingerprint');
  const packageBytes=await fs.readFile(path.join(dir,'package.json'));
  assert.deepEqual(before.compiledSources.find(row=>row.path==='package.json'),{path:'package.json',bytes:packageBytes.length,sha256:crypto.createHash('sha256').update(packageBytes).digest('hex')});
  await fs.writeFile(path.join(dir,'package.json'),JSON.stringify({version:'1.2.3-test'})+'\n');
  const changed=await readBuildProvenance(dir);
  assert.equal(changed.version,'1.2.3-test');assert.equal(changed.sourceDirty,true);assert.equal(changed.constellationCommit,before.constellationCommit);
  assert.notEqual(changed.sourceFingerprint,before.sourceFingerprint,'A package-only version change must invalidate native provenance');
  await git('checkout','--','package.json');
  await fs.appendFile(path.join(dir,'tools/computer-link/build-provenance.mjs'),'\n// changed build input\n');
  const helperChanged=await readBuildProvenance(dir);
  assert.equal(helperChanged.version,config.version);assert.equal(helperChanged.sourceDirty,true);assert.notEqual(helperChanged.sourceFingerprint,before.sourceFingerprint);
});
test('native packaging verifies exact executable identities and version',async t=>{
  const {dir}=await fixture(t);assert.equal((await verifyNativePayload(dir,config.version)).binaries,6);
  await assert.rejects(verifyNativePayload(dir,'0.0.0'),/does not match/);
  await fs.appendFile(path.join(dir,names[0]),'changed');await assert.rejects(verifyNativePayload(dir,config.version),/mismatch/);
});
test('missing native components fail packaging instead of shipping unavailable controls',async t=>{
  const {dir}=await fixture(t);await fs.rm(path.join(dir,names[2]));await assert.rejects(verifyNativePayload(dir,config.version));
});
