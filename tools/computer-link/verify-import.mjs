#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const manifest = JSON.parse(await fs.readFile(path.join(root, 'recovery/computer-link/SOURCE-MANIFEST.json'), 'utf8'));
const deltas = JSON.parse(await fs.readFile(path.join(root, 'recovery/computer-link/INTEGRATION-DELTAS.json'), 'utf8'));
const changes = new Map(deltas.files.map(value => [value.path, value]));
const sha256 = data => createHash('sha256').update(data).digest('hex');
const exec = promisify(execFile);
const args = process.argv.slice(2);
let source = 'checkout', bundleDirectory = null, explicitSource = false;
for (let index = 0; index < args.length; index++) {
  if (args[index] === '--source' && ['checkout', 'auto', 'bundles', 'upstream'].includes(args[index + 1])) { source = args[++index]; explicitSource = true; }
  else if (args[index] === '--bundle-dir' && args[index + 1] && path.isAbsolute(args[index + 1])) bundleDirectory = args[++index];
  else throw new Error('Usage: verify-import.mjs [--source checkout|auto|bundles|upstream] [--bundle-dir ABSOLUTE_DIR]');
}
if (bundleDirectory && !explicitSource) source = 'bundles';
if (bundleDirectory && source === 'checkout') throw new Error('--bundle-dir requires historical bundle verification');
// Routine acceptance validates the canonical checkout, not the continued
// existence of a retired repository. Historical restoration remains explicit.
async function verifyCheckout() {
  if (!Array.isArray(manifest.refs) || !manifest.refs.length ||
      !Array.isArray(manifest.importedFiles) || !manifest.importedFiles.length ||
      !manifest.wiki || manifest.wiki.commit !== manifest.wikiCommit ||
      !Array.isArray(manifest.wiki.files) || !manifest.wiki.files.length)
    throw new Error('Incomplete checkout provenance manifest');
  if (changes.size !== deltas.files.length) throw new Error('Duplicate integration delta');
  const refs = new Map();
  for (const ref of manifest.refs) {
    if (!/^[a-f0-9]{40}$/.test(ref.commit) || !/^[a-f0-9]{40}$/.test(ref.tree) ||
        !/^refs\/remotes\/origin\/[a-zA-Z0-9_./-]+$/.test(ref.ref) ||
        ref.ref.includes('..') || !Array.isArray(ref.files))
      throw new Error('Invalid recorded source ref inventory');
    for (const key of [ref.commit, ref.ref, ref.ref.slice('refs/remotes/'.length)]) {
      if (refs.has(key) && refs.get(key) !== ref) throw new Error('Duplicate source ref identity');
      refs.set(key, ref);
    }
  }
  const seen = new Set(), usedDeltas = new Set();
  let unchangedFiles = 0, integratedFiles = 0;
  async function check(entry, wiki = false) {
    const target = entry.targetPath;
    if (typeof target !== 'string' || target.includes('\\') ||
        target.split('/').some(part => !part || part === '.' || part === '..') ||
        !/^(computer-link\/|recovery\/computer-link\/)/.test(target) ||
        seen.has(target)) throw new Error('Invalid or duplicate imported target: ' + target);
    seen.add(target);
    if (!/^[a-f0-9]{40}$/.test(entry.sourceBlob) ||
        !/^[a-f0-9]{64}$/.test(entry.sha256) ||
        !Number.isSafeInteger(entry.bytes) || entry.bytes < 0)
      throw new Error('Invalid imported source identity: ' + target);
    if (wiki) {
      if (entry.sourceRef !== manifest.wikiCommit ||
          !target.startsWith('recovery/computer-link/wiki/'))
        throw new Error('Invalid recorded wiki source: ' + target);
    } else {
      const sourceRef = refs.get(entry.sourceRef);
      if (!sourceRef || !sourceRef.files.some(file => file.path === entry.sourcePath &&
          file.blob === entry.sourceBlob && file.bytes === entry.bytes))
        throw new Error('Original source inventory mismatch: ' + target);
    }
    // Never follow a symlink at any point in the recorded checkout path.
    let location = root;
    for (const part of target.split('/')) {
      location = path.join(location, part);
      if ((await fs.lstat(location)).isSymbolicLink())
        throw new Error('Symlink in imported target: ' + target);
    }
    if (!(await fs.lstat(location)).isFile()) throw new Error('Imported target is not a file: ' + target);
    const bytes = await fs.readFile(location);
    const digest = sha256(bytes);
    const delta = !wiki && changes.get(target);
    if (delta) {
      if (delta.upstreamSha256 !== entry.sha256 ||
          !/^[a-f0-9]{64}$/.test(delta.sha256) || !delta.reason)
        throw new Error('Invalid documented integration delta: ' + target);
      usedDeltas.add(target);
    }
    if (digest === entry.sha256) {
      const blob = createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex');
      if (bytes.length !== entry.bytes || blob !== entry.sourceBlob)
        throw new Error('Original checkout byte/blob mismatch: ' + target);
      unchangedFiles++;
    } else if (delta && digest === delta.sha256) {
      integratedFiles++;
    } else {
      throw new Error('Undocumented source divergence: ' + target);
    }
  }
  for (const entry of manifest.importedFiles) await check(entry);
  for (const entry of manifest.wiki.files) await check(entry, true);
  if (usedDeltas.size !== changes.size) throw new Error('Unmapped integration delta');
  // Historical receipt counts protect the original import coverage. This
  // receipt is not proof that a backup is available in the current session.
  const receipt = JSON.parse(await fs.readFile(path.join(root,
    'recovery/computer-link/INTEGRATION-RECEIPT.json'), 'utf8')).sourceRecovery;
  if (!receipt || receipt.importedFiles !== manifest.importedFiles.length ||
      receipt.restoredBranchTrees !== manifest.refs.length ||
      receipt.reachableCommits !== manifest.historyCommitCount)
    throw new Error('Recorded import coverage mismatch');
  console.log(JSON.stringify({ ok: true, mode: 'checkout', importedFiles: manifest.importedFiles.length,
    wikiFiles: manifest.wiki.files.length, unchangedFiles, integratedFiles,
    recordedBranchTrees: manifest.refs.length, recordedReachableCommits: manifest.historyCommitCount,
    documentedDeltas: changes.size, historicalRecoveryVerified: false,
    upstreamAccessRequired: false, historyArchiveCreated: false }, null, 2));
}

const git = (args, cwd = root, options = {}) => exec('git', args, {
  cwd, timeout: 45000, maxBuffer: 4 * 1024 * 1024,
  env: { ...process.env, GIT_TERMINAL_PROMPT: '0' }, ...options,
});
let checkedFiles = 0;
const sources = [];

async function restore(bundleName, repository, entries, destination) {
  const bundle = manifest.bundles.find(value => path.basename(value.path) === bundleName);
  if (!bundle) throw new Error(`Missing recorded bundle identity: ${bundleName}`);
  const file = bundleDirectory ? path.join(bundleDirectory, bundleName) : path.join(root, bundle.path);
  let present = false;
  if (source !== 'upstream') {
    try { const stat = await fs.lstat(file); if (!stat.isFile() || stat.isSymbolicLink()) throw new Error(`Bundle is not a regular file: ${bundleName}`); present = true; }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  if (source !== 'upstream' && present) {
    const actual = await fs.readFile(file);
    if (actual.length !== bundle.bytes || sha256(actual) !== bundle.sha256) throw new Error(`Bundle identity changed: ${bundleName}`);
    await git(['clone', '--mirror', file, destination]);
    // A source ZIP has no .git of its own. Verify inside the disposable restored
    // repository so privately supplied complete bundles remain usable there.
    await git(['bundle', 'verify', file], destination);
    sources.push({ repository, mode: 'private-local-bundle', verifiedBundle: bundleName });
  } else {
    if (source === 'bundles') throw new Error(`Private history bundle is not supplied: ${bundleName}`);
    // Restore the recorded immutable commits, even after the public branches
    // advance. The original refs are local verification aliases, not a request
    // to replace the historical import with today's upstream contents.
    // No bundle/archive is created, published, re-encoded or added to a release.
    if (!/^https:\/\/github\.com\/Herbertofury\/Computer-Link(?:\.wiki)?\.git$/.test(repository)) throw new Error('Unexpected source repository');
    await git(['init', '--bare', destination]);
    const refspecs = entries.map(entry => {
      const upstream = entry.ref.replace(/^refs\/remotes\/origin\//, 'refs/heads/');
      if (!/^refs\/heads\/[a-zA-Z0-9_./-]+$/.test(upstream) || upstream.includes('..')) throw new Error('Unexpected source ref');
      if (!/^[a-f0-9]{40}$/.test(entry.commit)) throw new Error('Unexpected source commit');
      if (!/^[a-f0-9]{40}$/.test(entry.tree)) throw new Error('Unexpected source tree');
      return `+${entry.commit}:${entry.ref}`;
    });
    await git(['fetch', '--no-tags', '--no-write-fetch-head', repository, ...refspecs], destination);
    sources.push({ repository, mode: 'temporary-public-fetch' });
  }
  for (const entry of entries) {
    const { stdout: commit } = await git(['rev-parse', `${entry.ref}^{commit}`], destination);
    const { stdout: tree } = await git(['rev-parse', `${entry.ref}^{tree}`], destination);
    if (commit.trim() !== entry.commit) throw new Error(`Source commit mismatch: ${entry.ref}`);
    if (tree.trim() !== entry.tree) throw new Error(`Source tree mismatch: ${entry.ref}`);
  }
  await git(['fsck', '--full', '--no-reflogs'], destination);
}

async function verifyOriginal(restored, entry, permitIntegration = false) {
  const bytes = await fs.readFile(path.join(root, entry.targetPath));
  const digest = sha256(bytes), change = permitIntegration && changes.get(entry.targetPath);
  if (digest !== entry.sha256 && (!change || digest !== change.sha256)) throw new Error(`Undocumented source divergence: ${entry.targetPath}`);
  const { stdout: blob } = await git(['rev-parse', `${entry.sourceRef}:${entry.sourcePath}`], restored);
  if (blob.trim() !== entry.sourceBlob) throw new Error(`Original source path mismatch: ${entry.targetPath}`);
  const { stdout } = await git(['cat-file', 'blob', entry.sourceBlob], restored, { encoding: 'buffer' });
  if (stdout.length !== entry.bytes || sha256(stdout) !== entry.sha256) throw new Error(`Original source recovery mismatch: ${entry.targetPath}`);
}

if (source === 'checkout') {
  await verifyCheckout();
} else {
const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'constellation-source-verify-'));
try {
  const restored = path.join(temporary, 'Computer-Link.git');
  await restore('Computer-Link-all-history.bundle', `${manifest.repository}.git`, manifest.refs, restored);
  const { stdout: commitCount } = await git(['rev-list', '--count', ...manifest.refs.map(entry => entry.ref)], restored);
  if (Number(commitCount.trim()) !== manifest.historyCommitCount) throw new Error('Source history commit count mismatch');
  for (const entry of manifest.importedFiles) { await verifyOriginal(restored, entry, true); checkedFiles++; }

  const wiki = manifest.wiki;
  if (!wiki || wiki.commit !== manifest.wikiCommit) throw new Error('Exact wiki source metadata is missing');
  const restoredWiki = path.join(temporary, 'Computer-Link.wiki.git');
  await restore('Computer-Link-wiki-history.bundle', wiki.repository, [wiki], restoredWiki);
  const { stdout: wikiCount } = await git(['rev-list', '--count', wiki.ref], restoredWiki);
  if (Number(wikiCount.trim()) !== wiki.historyCommitCount) throw new Error('Wiki history commit count mismatch');
  for (const entry of wiki.files) await verifyOriginal(restoredWiki, entry);
  console.log(JSON.stringify({ ok: true, importedFiles: checkedFiles, restoredBranchTrees: manifest.refs.length, reachableCommits: Number(commitCount.trim()), wikiCommits: Number(wikiCount.trim()), wikiFiles: wiki.files.length, sources, documentedDeltas: changes.size, historyArchiveCreated: false }, null, 2));
} finally { await fs.rm(temporary, { recursive: true, force: true }); }
}
