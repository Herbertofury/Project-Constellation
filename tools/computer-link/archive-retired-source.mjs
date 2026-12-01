#!/usr/bin/env node
// One-time private recovery; never invoked by routine CI or a release.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const provenance = path.join(root, 'recovery/computer-link');
const [mode, requested, ...extra] = process.argv.slice(2);
if (!['--destination', '--verify'].includes(mode) || !requested || !path.isAbsolute(requested) || extra.length)
  throw new Error('Usage: archive-retired-source.mjs --destination ABSOLUTE_NEW_PRIVATE_DIR | --verify ABSOLUTE_PRIVATE_DIR');
const parent = await fs.realpath(path.dirname(requested));
const destination = path.join(parent, path.basename(requested));
const relative = path.relative(await fs.realpath(root), destination);
if (!relative || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative)))
  throw new Error('Recovery must be outside the source checkout in an owner-selected private backup location');
const read = file => fs.readFile(file);
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const manifestBytes = await read(path.join(provenance, 'SOURCE-MANIFEST.json'));
const checkpointBytes = await read(path.join(provenance, 'RETIREMENT-CHECKPOINT.json'));
const manifest = JSON.parse(manifestBytes), checkpoint = JSON.parse(checkpointBytes);
const sourceUrl = 'https://github.com/Herbertofury/Computer-Link.git';
const wikiUrl = 'https://github.com/Herbertofury/Computer-Link.wiki.git';
if (manifest.repository + '.git' !== sourceUrl || manifest.wiki.repository !== wikiUrl ||
    !/^[a-f0-9]{40}$/.test(checkpoint.reviewedMain)) throw new Error('Unexpected source identity');
const pins = manifest.refs.map(ref => ({ ...ref, head: ref.ref.replace(/^refs\/remotes\/origin\//, 'refs/heads/') }));
const specs = [
  { name: 'source', url: sourceUrl, bundle: 'Computer-Link-final-history.bundle', pins, imports: manifest.importedFiles,
    expectedHeads: Object.fromEntries(pins.map(ref => [ref.head, ref.head === 'refs/heads/main' ? checkpoint.reviewedMain : ref.commit])) },
  { name: 'wiki', url: wikiUrl, bundle: 'Computer-Link-final-wiki.bundle', pins: [{ ...manifest.wiki, head: manifest.wiki.ref }],
    imports: manifest.wiki.files, expectedHeads: { [manifest.wiki.ref]: manifest.wiki.commit } },
];
const exec = promisify(execFile);
const git = (cwd, args, encoding = 'utf8') => exec('git', args, { cwd, encoding, timeout: 120000,
  maxBuffer: 16 * 1024 * 1024, env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }).then(r => r.stdout);
const refs = raw => Object.fromEntries(raw.trim().split('\n').filter(Boolean).map(line => {
  const [sha, ref] = line.trim().split(/\s+/); return [ref, sha];
}).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
const equal = (a, b, message) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(message); };
const bundleIdentity = async file => {
  const stat = await fs.lstat(file);
  if (!stat.isFile() || stat.isSymbolicLink()) throw new Error('Not a regular private bundle: ' + file);
  const bytes = await read(file);
  return { bytes: bytes.length, sha256: sha256(bytes) };
};
const snapshot = async repo => ({ refs: refs(await git(repo, ['show-ref'])),
  head: (await git(repo, ['symbolic-ref', 'HEAD'])).trim(),
  commits: Number((await git(repo, ['rev-list', '--count', '--all'])).trim()) });
function checkHeads(spec, row) {
  const heads = Object.fromEntries(Object.entries(row.refs).filter(([ref]) => ref.startsWith('refs/heads/')));
  equal(heads, Object.fromEntries(Object.entries(spec.expectedHeads).sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0)),
    spec.name + ' branch heads differ from the reviewed migration; re-audit before retirement');
  if (!(row.head in row.refs) || !Number.isSafeInteger(row.commits) || row.commits < 1) throw new Error('Incomplete snapshot');
}
async function proveOriginals(repo, spec) {
  const byRef = new Map();
  for (const pin of spec.pins) {
    const actual = (await git(repo, ['rev-parse', pin.commit + '^{tree}'])).trim();
    if (actual !== pin.tree) throw new Error('Original tree mismatch: ' + pin.ref);
    await git(repo, ['merge-base', '--is-ancestor', pin.commit, pin.head]);
    for (const name of [pin.ref, pin.commit, pin.ref.replace(/^refs\/remotes\//, '')]) byRef.set(name, pin.commit);
  }
  for (const entry of spec.imports) {
    const commit = byRef.get(entry.sourceRef);
    if (!commit || (await git(repo, ['rev-parse', commit + ':' + entry.sourcePath])).trim() !== entry.sourceBlob)
      throw new Error('Original source path mismatch: ' + entry.sourcePath);
    const data = await git(repo, ['cat-file', 'blob', entry.sourceBlob], 'buffer');
    if (data.length !== entry.bytes || sha256(data) !== entry.sha256) throw new Error('Original byte mismatch: ' + entry.sourcePath);
  }
}
if (mode === '--destination') await fs.mkdir(destination, { mode: 0o700 });
else if (!(await fs.lstat(destination)).isDirectory() || (await fs.lstat(destination)).isSymbolicLink())
  throw new Error('Expected a real private recovery directory');
const scratch = await fs.mkdtemp(path.join(destination, '.verification-'));
const receiptFile = path.join(destination, 'RETIREMENT-RECEIPT.json');
try {
  const saved = mode === '--verify' ? JSON.parse(await read(receiptFile)) : null;
  const baseline = { manifestSha256: sha256(manifestBytes), checkpointSha256: sha256(checkpointBytes) };
  if (saved) equal(saved.baseline, baseline, 'Recovery baseline identity changed');
  const rows = [];
  for (const spec of specs) {
    const file = path.join(destination, spec.bundle);
    const origin = path.join(scratch, spec.name + '-origin.git');
    const restored = path.join(scratch, spec.name + '-restored.git');
    let recorded;
    if (!saved) {
      await git(scratch, ['clone', '--mirror', spec.url, origin]);
      await git(origin, ['fsck', '--full', '--no-reflogs']);
      recorded = await snapshot(origin);
      checkHeads(spec, recorded);
      await git(origin, ['bundle', 'create', file, '--all']);
      recorded = { ...recorded, ...await bundleIdentity(file) };
    } else {
      recorded = saved.repositories.find(row => row.name === spec.name);
      if (!recorded || recorded.bundle !== spec.bundle || recorded.url !== spec.url) throw new Error('Missing recorded bundle');
      equal(await bundleIdentity(file), { bytes: recorded.bytes, sha256: recorded.sha256 }, 'Bundle digest mismatch');
    }
    await git(scratch, ['clone', '--mirror', file, restored]);
    await git(restored, ['bundle', 'verify', file]);
    await git(restored, ['fsck', '--full', '--no-reflogs']);
    const actual = await snapshot(restored);
    equal(actual, { refs: recorded.refs, head: recorded.head, commits: recorded.commits }, 'Restored refs or history mismatch');
    checkHeads(spec, actual);
    await proveOriginals(restored, spec);
    if (!saved) equal(refs(await git(scratch, ['ls-remote', '--refs', spec.url])), actual.refs,
      'Upstream changed during backup; re-audit before retirement');
    rows.push({ name: spec.name, url: spec.url, bundle: spec.bundle, ...actual, ...await bundleIdentity(file), originalFilesVerified: spec.imports.length });
  }
  const metadata = ['SOURCE-MANIFEST.json', 'RETIREMENT-CHECKPOINT.json', 'GITHUB-METADATA.json', 'INTEGRATION-RECEIPT.json', 'INTEGRATION-DELTAS.json'];
  const metadataDigests = {};
  for (const name of metadata) {
    if (!saved) await fs.copyFile(path.join(provenance, name), path.join(destination, name));
    metadataDigests[name] = sha256(await read(path.join(destination, name)));
  }
  if (metadataDigests['SOURCE-MANIFEST.json'] !== baseline.manifestSha256 ||
      metadataDigests['RETIREMENT-CHECKPOINT.json'] !== baseline.checkpointSha256)
    throw new Error('Archived baseline bytes differ from canonical provenance');
  if (saved) equal(metadataDigests, saved.metadataDigests, 'Archived metadata digest mismatch');
  else for (const row of rows) equal(refs(await git(scratch, ['ls-remote', '--refs', row.url])), row.refs,
    'Upstream changed before recovery receipt; re-audit before retirement');
  const receipt = { schema: 1, ok: true, restored: true, baseline, repositories: rows, metadataDigests,
    recordedUtc: saved ? saved.recordedUtc : new Date().toISOString(), upstreamAccessRequiredForVerification: false,
    limitation: 'Git histories and recorded GitHub metadata only; unrecorded hosted discussions, Actions logs and private machine state are not exported.' };
  if (!saved) await fs.writeFile(receiptFile, JSON.stringify(receipt, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  console.log(JSON.stringify({ ok: true, mode: saved ? 'offline-restore-verification' : 'private-backup-and-restore', receipt: receiptFile,
    sourceCommits: rows[0].commits, wikiCommits: rows[1].commits, originalFilesVerified: rows.reduce((n,row) => n + row.originalFilesVerified, 0) }, null, 2));
} finally {
  await fs.rm(scratch, { recursive: true, force: true });
}
