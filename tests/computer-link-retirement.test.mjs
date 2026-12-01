import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import test from 'node:test';

const exec = promisify(execFile);
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const sourceUrl = 'https://github.com/Herbertofury/Computer-Link.git';
const wikiUrl = 'https://github.com/Herbertofury/Computer-Link.wiki.git';

test('private retirement backup restores every ref and verifies with no upstream', async () => {
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'constellation-retirement-'));
  try {
    const source = path.join(temp, 'source'), wiki = path.join(temp, 'wiki'), checkout = path.join(temp, 'checkout');
    const provenance = path.join(checkout, 'recovery/computer-link'), tool = path.join(checkout, 'tools/computer-link/archive-retired-source.mjs');
    const git = async (cwd, ...args) => (await exec('git', args, { cwd, timeout:15000 })).stdout.trim();
    const init = async (dir, branch) => {
      await fs.mkdir(dir);
      await git(dir,'init','--quiet','--initial-branch='+branch);
      await git(dir,'config','user.name','Fixture'); await git(dir,'config','user.email','fixture@example.invalid');
      await git(dir,'config','core.autocrlf','false'); await git(dir,'config','commit.gpgsign','false');
    };
    const commit = async (dir, file, bytes, name) => {
      await fs.writeFile(path.join(dir,file),bytes); await git(dir,'add','-A'); await git(dir,'commit','--quiet','-m',name);
      return {commit:await git(dir,'rev-parse','HEAD'),tree:await git(dir,'rev-parse','HEAD^{tree}'),blob:await git(dir,'rev-parse','HEAD:'+file)};
    };
    await init(source,'main'); const original=Buffer.from('original\n');
    const old=await commit(source,'tool.txt',original,'Original');
    await git(source,'checkout','--quiet','-b','feature/history');
    const feature=await commit(source,'feature.txt','branch\n','Branch');
    await git(source,'checkout','--quiet','main');
    const latest=await commit(source,'tool.txt','updated\n','Reviewed main change');
    await git(source,'tag','retained-tag');
    await init(wiki,'master'); const page=Buffer.from('# Original wiki\n');
    const guide=await commit(wiki,'Home.md',page,'Wiki');
    await fs.mkdir(provenance,{recursive:true}); await fs.mkdir(path.dirname(tool),{recursive:true});
    await fs.copyFile(new URL('../tools/computer-link/archive-retired-source.mjs',import.meta.url),tool);
    const entry=(ref,file,blob,bytes)=>({sourceRef:ref,sourcePath:file,sourceBlob:blob,bytes:bytes.length,sha256:sha256(bytes)});
    const manifest={repository:sourceUrl.slice(0,-4),refs:[{ref:'refs/remotes/origin/main',...old},{ref:'refs/remotes/origin/feature/history',...feature}],importedFiles:[entry(old.commit,'tool.txt',old.blob,original)],wiki:{repository:wikiUrl,ref:'refs/heads/master',...guide,files:[entry(guide.commit,'Home.md',guide.blob,page)]}};
    await fs.writeFile(path.join(provenance,'SOURCE-MANIFEST.json'),JSON.stringify(manifest));
    await fs.writeFile(path.join(provenance,'RETIREMENT-CHECKPOINT.json'),JSON.stringify({reviewedMain:latest.commit}));
    for(const name of ['GITHUB-METADATA.json','INTEGRATION-RECEIPT.json','INTEGRATION-DELTAS.json']) await fs.writeFile(path.join(provenance,name),'{}\n');
    const env={...process.env,GIT_TERMINAL_PROMPT:'0',GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:process.platform==='win32'?'NUL':'/dev/null',GIT_CONFIG_COUNT:'3',GIT_CONFIG_KEY_0:'url.'+pathToFileURL(source).href+'.insteadOf',GIT_CONFIG_VALUE_0:sourceUrl,GIT_CONFIG_KEY_1:'url.'+pathToFileURL(wiki).href+'.insteadOf',GIT_CONFIG_VALUE_1:wikiUrl,GIT_CONFIG_KEY_2:'protocol.file.allow',GIT_CONFIG_VALUE_2:'always'};
    const dest=path.join(temp,'private');
    const run=(mode,directory=dest)=>exec(process.execPath,[tool,mode,directory],{cwd:checkout,env,timeout:60000});
    const result=JSON.parse((await run('--destination')).stdout);
    assert.equal(result.ok,true); assert.equal(result.sourceCommits,3); assert.equal(result.wikiCommits,1); assert.equal(result.originalFilesVerified,2);
    const receipt=JSON.parse(await fs.readFile(path.join(dest,'RETIREMENT-RECEIPT.json'),'utf8'));
    assert.equal(receipt.repositories[0].refs['refs/heads/main'],latest.commit); assert.equal(receipt.repositories[0].refs['refs/tags/retained-tag'],latest.commit);
    await assert.rejects(run('--destination'),/EEXIST/);
    await commit(source,'extra.txt','unreviewed\n','Unreviewed source advancement');
    const rejected=path.join(temp,'rejected');
    await assert.rejects(run('--destination',rejected),/branch heads differ/);
    await assert.rejects(fs.access(path.join(rejected,'RETIREMENT-RECEIPT.json')));
    await fs.rename(source,source+'-offline'); await fs.rename(wiki,wiki+'-offline');
    assert.equal(JSON.parse((await run('--verify')).stdout).mode,'offline-restore-verification');
    await fs.appendFile(path.join(dest,'Computer-Link-final-history.bundle'),'tamper');
    await assert.rejects(run('--verify'),/Bundle digest mismatch/);
  } finally { await fs.rm(temp,{recursive:true,force:true}); }
});
