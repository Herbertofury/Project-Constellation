import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import test from 'node:test';

const exec = promisify(execFile);
const sha256 = value => createHash('sha256').update(value).digest('hex');
const publicSource = 'https://github.com/Herbertofury/Computer-Link.git';
const publicWiki = 'https://github.com/Herbertofury/Computer-Link.wiki.git';

test('Computer Tools source verification preserves immutable import provenance', async t => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'constellation-source-regression-'));
  try {
    const upstream = path.join(directory, 'source');
    const upstreamWiki = path.join(directory, 'wiki');
    const candidate = path.join(directory, 'candidate');
    const provenance = path.join(candidate, 'recovery/computer-link');
    const verifier = path.join(candidate, 'tools/computer-link/verify-import.mjs');
    const git = async (cwd, ...args) => (await exec('git', args, {cwd, timeout:15000, env:{...process.env, GIT_TERMINAL_PROMPT:'0'}})).stdout.trim();
    const initialize = async (cwd, branch) => {
      await fs.mkdir(cwd, {recursive:true});
      await git(cwd, 'init', '--quiet', `--initial-branch=${branch}`);
      await git(cwd, 'config', 'user.name', 'Constellation provenance fixture');
      await git(cwd, 'config', 'user.email', 'fixture@example.invalid');
      await git(cwd, 'config', 'core.autocrlf', 'false');
      await git(cwd, 'config', 'commit.gpgsign', 'false');
    };
    const commit = async (cwd, name) => {
      await git(cwd, 'add', '-A');
      await git(cwd, 'commit', '--quiet', '-m', name);
      return {commit:await git(cwd, 'rev-parse', 'HEAD'), tree:await git(cwd, 'rev-parse', 'HEAD^{tree}')};
    };
    await initialize(upstream, 'main');
    const originalBytes = Buffer.from('export const capability = "original";\n');
    await fs.writeFile(path.join(upstream, 'capability.mjs'), originalBytes);
    const pinned = await commit(upstream, 'Original imported capability');
    const originalBlob = await git(upstream, 'rev-parse', 'HEAD:capability.mjs');
    await git(upstream, 'checkout', '--quiet', '-b', 'feature/history');
    await fs.writeFile(path.join(upstream, 'feature.txt'), 'Preserved second branch.\n');
    const feature = await commit(upstream, 'Separate retained branch');
    await git(upstream, 'checkout', '--quiet', 'main');
    await fs.writeFile(path.join(upstream, 'capability.mjs'), 'export const capability = "later upstream change";\n');
    const advanced = await commit(upstream, 'Upstream moves after import');
    assert.notEqual(advanced.commit, pinned.commit);

    await initialize(upstreamWiki, 'master');
    const originalWikiBytes = Buffer.from('# Original imported guide\n');
    await fs.writeFile(path.join(upstreamWiki, 'Home.md'), originalWikiBytes);
    const pinnedWiki = await commit(upstreamWiki, 'Original guide');
    const originalWikiBlob = await git(upstreamWiki, 'rev-parse', 'HEAD:Home.md');
    await fs.writeFile(path.join(upstreamWiki, 'Home.md'), '# Later upstream guide\n');
    const advancedWiki = await commit(upstreamWiki, 'Wiki moves after import');
    assert.notEqual(advancedWiki.commit, pinnedWiki.commit);

    await fs.mkdir(path.dirname(verifier), {recursive:true});
    await fs.copyFile(new URL('../tools/computer-link/verify-import.mjs', import.meta.url), verifier);
    await fs.mkdir(path.join(candidate, 'computer-link'), {recursive:true});
    await fs.mkdir(path.join(provenance, 'wiki'), {recursive:true});
    await fs.writeFile(path.join(candidate, 'computer-link/capability.mjs'), originalBytes);
    await fs.writeFile(path.join(provenance, 'wiki/Home.md'), originalWikiBytes);
    await fs.writeFile(path.join(provenance, 'INTEGRATION-DELTAS.json'), JSON.stringify({files:[]}));
    const manifest = {
      repository:publicSource.slice(0, -4),
      refs:[{ref:'refs/remotes/origin/main', ...pinned, files:[{path:'capability.mjs',blob:originalBlob,bytes:originalBytes.length}]}, {ref:'refs/remotes/origin/feature/history', ...feature, files:[]}],
      historyCommitCount:2,
      bundles:['Computer-Link-all-history.bundle','Computer-Link-wiki-history.bundle'].map(name => ({path:`recovery/computer-link/${name}`, bytes:1, sha256:'0'.repeat(64)})),
      importedFiles:[{sourceRef:pinned.commit, sourcePath:'capability.mjs', sourceBlob:originalBlob, targetPath:'computer-link/capability.mjs', bytes:originalBytes.length, sha256:sha256(originalBytes)}],
      wikiCommit:pinnedWiki.commit,
      wiki:{repository:publicWiki, ref:'refs/heads/master', ...pinnedWiki, historyCommitCount:1,
        files:[{sourceRef:pinnedWiki.commit, sourcePath:'Home.md', sourceBlob:originalWikiBlob, targetPath:'recovery/computer-link/wiki/Home.md', bytes:originalWikiBytes.length, sha256:sha256(originalWikiBytes)}]},
    };
    await fs.writeFile(path.join(provenance, 'INTEGRATION-RECEIPT.json'),
      JSON.stringify({sourceRecovery:{importedFiles:1,restoredBranchTrees:2,reachableCommits:2}}));
    // Redirect only the two canonical public URLs in this child process. This
    // exercises the production allowlist/fetch route without network access,
    // changing the historical manifest, or adding an alternate product endpoint.
    const env = {...process.env, GIT_TERMINAL_PROMPT:'0', GIT_CONFIG_NOSYSTEM:'1',
      GIT_CONFIG_GLOBAL:process.platform==='win32'?'NUL':'/dev/null', GIT_CONFIG_COUNT:'3',
      GIT_CONFIG_KEY_0:`url.${pathToFileURL(upstream).href}.insteadOf`, GIT_CONFIG_VALUE_0:publicSource,
      GIT_CONFIG_KEY_1:`url.${pathToFileURL(upstreamWiki).href}.insteadOf`, GIT_CONFIG_VALUE_1:publicWiki,
      GIT_CONFIG_KEY_2:'protocol.file.allow', GIT_CONFIG_VALUE_2:'always'};
    const run = async (change = () => {}) => {
      const value = structuredClone(manifest);
      change(value);
      await fs.writeFile(path.join(provenance, 'SOURCE-MANIFEST.json'), JSON.stringify(value));
      return exec(process.execPath, [verifier, '--source', 'upstream'], {cwd:candidate, env, timeout:30000, maxBuffer:1024*1024});
    };
    const rejects = async (change, message) => assert.rejects(run(change), error => {
      assert.notEqual(error.code, 0);
      if (message) assert.match(error.stderr, message);
      assert.doesNotMatch(error.stdout || '', /"ok": true/);
      return true;
    });

    await t.test('routine checkout verification needs neither Git nor either upstream repository', async () => {
      await fs.writeFile(path.join(provenance, 'SOURCE-MANIFEST.json'), JSON.stringify(manifest));
      const offlineEnv = {...env, PATH:'', Path:''};
      const result = JSON.parse((await exec(process.execPath,[verifier],{cwd:candidate,env:offlineEnv,timeout:15000})).stdout);
      assert.equal(result.mode,'checkout');
      assert.equal(result.importedFiles,1);
      assert.equal(result.wikiFiles,1);
      assert.equal(result.unchangedFiles,2);
      assert.equal(result.historicalRecoveryVerified,false);
      assert.equal(result.upstreamAccessRequired,false);
      const target=path.join(candidate,'computer-link/capability.mjs');
      const deltaFile=path.join(provenance,'INTEGRATION-DELTAS.json');
      const integrated=Buffer.from('export const capability = "integrated";\n');
      const runOffline=()=>exec(process.execPath,[verifier,'--source','checkout'],{cwd:candidate,env:offlineEnv,timeout:15000});
      try {
        await fs.writeFile(target,integrated);
        await assert.rejects(runOffline(),/Undocumented source divergence/);
        await fs.writeFile(deltaFile,JSON.stringify({files:[{path:'computer-link/capability.mjs',upstreamSha256:sha256(originalBytes),sha256:sha256(integrated),reason:'Test integration'}]}));
        const changed=JSON.parse((await runOffline()).stdout);
        assert.equal(changed.integratedFiles,1);
        assert.equal(changed.unchangedFiles,1);
        await fs.writeFile(deltaFile,JSON.stringify({files:[{path:'computer-link/capability.mjs',upstreamSha256:'0'.repeat(64),sha256:sha256(integrated),reason:'Invalid origin'}]}));
        await assert.rejects(runOffline(),/Invalid documented integration delta/);
      } finally {
        await fs.writeFile(target,originalBytes);
        await fs.writeFile(deltaFile,JSON.stringify({files:[]}));
      }
      const incorrect=structuredClone(manifest);
      incorrect.importedFiles[0].sourceBlob=originalWikiBlob;
      await fs.writeFile(path.join(provenance,'SOURCE-MANIFEST.json'),JSON.stringify(incorrect));
      await assert.rejects(runOffline(),/Original source inventory mismatch/);
      const reduced=structuredClone(manifest);
      reduced.refs.pop();
      await fs.writeFile(path.join(provenance,'SOURCE-MANIFEST.json'),JSON.stringify(reduced));
      await assert.rejects(runOffline(),/Recorded import coverage mismatch/);
      await fs.writeFile(path.join(provenance,'SOURCE-MANIFEST.json'),JSON.stringify(manifest));
    });
    await t.test('advanced source and Wiki branches still recover exact recorded trees and complete history', async () => {
      const result = JSON.parse((await run()).stdout);
      assert.equal(result.ok, true);
      assert.equal(result.importedFiles, 1);
      assert.equal(result.restoredBranchTrees, 2);
      assert.equal(result.reachableCommits, 2);
      assert.equal(result.wikiCommits, 1);
      assert.equal(result.wikiFiles, 1);
      assert.equal(result.historyArchiveCreated, false);
      assert.deepEqual(result.sources.map(row => [row.repository, row.mode]), [[publicSource,'temporary-public-fetch'],[publicWiki,'temporary-public-fetch']]);
      assert.deepEqual(await fs.readFile(path.join(candidate, 'computer-link/capability.mjs')), originalBytes);
      assert.equal(await git(upstream, 'rev-parse', 'main'), advanced.commit, 'verification never rewrites the upstream source');
      assert.equal(await git(upstreamWiki, 'rev-parse', 'master'), advancedWiki.commit);
    });
    await t.test('an unavailable pinned object fails without falling back to the current branch', () => rejects(value => {value.refs[0].commit='f'.repeat(40);}));
    await t.test('a substituted existing commit cannot inherit the original tree identity', () => rejects(value => {value.refs[0].commit=advanced.commit;}, /Source tree mismatch/));
    await t.test('tampered recorded tree identity still fails', () => rejects(value => {value.refs[0].tree=advanced.tree;}, /Source tree mismatch/));
    await t.test('the complete historical commit count remains required', () => rejects(value => {value.historyCommitCount=3;}, /Source history commit count mismatch/));
    await t.test('original imported blob identity remains required', () => rejects(value => {value.importedFiles[0].sourceBlob=originalWikiBlob;}, /Original source path mismatch/));
    await t.test('original recovered bytes remain independently checked', () => rejects(value => {value.importedFiles[0].bytes+=1;}, /Original source recovery mismatch/));
    await t.test('documented local bytes cannot silently diverge', async () => {
      const target = path.join(candidate, 'computer-link/capability.mjs');
      await fs.writeFile(target, 'tampered imported source\n');
      try {await rejects(() => {}, /Undocumented source divergence/);} finally {await fs.writeFile(target, originalBytes);}
    });
    await t.test('unapproved upstream repositories remain rejected', () => rejects(value => {value.repository='https://example.invalid/Computer-Link';}, /Unexpected source repository/));
    await t.test('destination refs cannot be broadened to tags', () => rejects(value => {value.refs[0].ref='refs/tags/imported';}, /Unexpected source ref/));
    await t.test('mutable names cannot replace full commit pins', () => rejects(value => {value.refs[0].commit='main';}, /Unexpected source commit/));
    await t.test('tree pins must be complete object identities', () => rejects(value => {value.refs[0].tree='HEAD^{tree}';}, /Unexpected source tree/));
  } finally {
    await fs.rm(directory, {recursive:true, force:true});
  }
});
