import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import {spawn, spawnSync} from 'node:child_process';
import {pipeline} from 'node:stream/promises';
import {pathToFileURL} from 'node:url';

function run(repoRoot, command, args, options = {}) {
  const result = spawnSync(command, args, {cwd: repoRoot, ...options});
  if (result.status !== 0) {
    const stderr = Buffer.isBuffer(result.stderr) ? result.stderr.toString('utf8') : String(result.stderr || '');
    const stdout = Buffer.isBuffer(result.stdout) ? result.stdout.toString('utf8') : String(result.stdout || '');
    throw new Error(`${command} ${args.join(' ')} failed: ${stderr || stdout || `exit ${result.status}`}`);
  }
  return result;
}

function sha256(file) {
  const hash = crypto.createHash('sha256');
  const buffer = Buffer.allocUnsafe(1024 * 1024);
  const descriptor = fs.openSync(file, 'r');
  try {
    for (let length; (length = fs.readSync(descriptor, buffer, 0, buffer.length, null)) > 0;) hash.update(buffer.subarray(0, length));
  } finally { fs.closeSync(descriptor); }
  return hash.digest('hex');
}

function parseTree(buffer) {
  const decoded = new TextDecoder('utf-8', {fatal:true}).decode(buffer);
  if (decoded && !decoded.endsWith('\0')) throw new Error('Truncated git ls-tree record.');
  const paths = new Set();
  return decoded.split('\0').filter(Boolean).map(record => {
    const tab = record.indexOf('\t');
    if (tab < 0) throw new Error(`Malformed git ls-tree record: ${record}`);
    const [mode, type, object] = record.slice(0, tab).split(' ');
    const filePath = record.slice(tab + 1);
    if (type !== 'blob') throw new Error(`Unsupported git tree entry type ${type}: ${filePath}`);
    if (!['100644', '100755'].includes(mode)) throw new Error(`Unsupported git file mode ${mode}: ${filePath}`);
    if (!/^[a-f0-9]{40}$|^[a-f0-9]{64}$/.test(object) || record.slice(0, tab) !== `${mode} ${type} ${object}`) throw new Error('Malformed git object identity.');
    const parts = filePath.split('/');
    if (!filePath || path.isAbsolute(filePath) || path.win32.isAbsolute(filePath) || parts.some(part => !part || part === '.' || part === '..') || /[\u0000-\u001f\u007f\\:]/.test(filePath) || filePath.startsWith('-')) {
      throw new Error(`Unsafe archive path: ${JSON.stringify(filePath)}`);
    }
    const key = process.platform === 'win32' ? filePath.toLowerCase() : filePath;
    if (paths.has(key)) throw new Error(`Duplicate archive path: ${JSON.stringify(filePath)}`);
    paths.add(key);
    return {mode, object, filePath};
  }).sort((a, b) => a.filePath.localeCompare(b.filePath));
}

// At most one stream chunk and a bounded header are retained. Blob bodies go
// directly to their staged file; large objects never become whole Buffers.
class GitBatchReader {
  constructor(stream) { this.iterator = stream[Symbol.asyncIterator](); this.chunk = Buffer.alloc(0); this.offset = 0; }
  async fill() {
    while (this.offset === this.chunk.length) {
      const next = await this.iterator.next();
      if (next.done) return false;
      this.chunk = next.value; this.offset = 0;
    }
    return true;
  }
  async header() {
    const parts = []; let length = 0;
    while (await this.fill()) {
      const end = this.chunk.indexOf(10, this.offset);
      const stop = end < 0 ? this.chunk.length : end;
      const part = this.chunk.subarray(this.offset, stop);
      length += part.length;
      if (length > 256) throw new Error('Git batch header exceeds 256 bytes.');
      parts.push(part); this.offset = stop;
      if (end >= 0) { this.offset++; return Buffer.concat(parts, length).toString('latin1'); }
    }
    throw new Error('Truncated git batch header.');
  }
  async body(length, write) {
    while (length > 0) {
      if (!await this.fill()) throw new Error('Truncated git batch blob.');
      const take = Math.min(length, this.chunk.length - this.offset);
      write(this.chunk.subarray(this.offset, this.offset + take));
      this.offset += take; length -= take;
    }
    if (!await this.fill() || this.chunk[this.offset++] !== 10) throw new Error('Invalid git batch blob terminator.');
  }
}

const spawnGitBatch = root => spawn('git', ['cat-file', '--batch'], {cwd:root, stdio:['pipe','pipe','pipe'], windowsHide:true});

async function stageGitObjects(root, stage, entries, stableTime, spawnBatch) {
  const child = spawnBatch(root);
  let stderr = '', inputError = null;
  child.stderr.on('data', chunk => { if (stderr.length < 4096) stderr += chunk.toString('utf8').slice(0, 4096 - stderr.length); });
  child.stdin.on('error', error => { inputError = error; });
  const closed = new Promise(resolve => {
    child.once('error', error => resolve({error}));
    child.once('close', (code, signal) => resolve({code, signal}));
  });
  const reader = new GitBatchReader(child.stdout);
  try {
    for (const entry of entries) {
      if (inputError) throw inputError;
      // Waiting for the write callback handles pipe backpressure and errors.
      // Only this object's request is outstanding, even for very large trees.
      await new Promise((resolve, reject) => child.stdin.write(`${entry.object}\n`, error => error ? reject(error) : resolve()));
      const header = await reader.header();
      const match = /^([a-f0-9]{40}|[a-f0-9]{64}) blob (0|[1-9][0-9]*)$/.exec(header);
      const size = match ? Number(match[2]) : NaN;
      if (!match || match[1] !== entry.object || !Number.isSafeInteger(size)) throw new Error(`Invalid git batch object header: ${header}`);
      const destination = path.join(stage, ...entry.filePath.split('/'));
      fs.mkdirSync(path.dirname(destination), {recursive:true});
      const mode = entry.mode === '100755' ? 0o755 : 0o644;
      const descriptor = fs.openSync(destination, 'wx', mode);
      const hash = crypto.createHash(entry.object.length === 64 ? 'sha256' : 'sha1').update(`blob ${size}\0`);
      try {
        await reader.body(size, chunk => {
          hash.update(chunk);
          let offset = 0;
          while (offset < chunk.length) {
            const written = fs.writeSync(descriptor, chunk, offset, chunk.length - offset, null);
            if (!Number.isSafeInteger(written) || written < 1) throw new Error('Could not write the complete git blob.');
            offset += written;
          }
        });
        if (hash.digest('hex') !== entry.object) throw new Error(`Git blob content hash mismatch: ${entry.filePath}`);
        fs.fchmodSync(descriptor, mode);
        fs.futimesSync(descriptor, stableTime, stableTime);
      } finally { fs.closeSync(descriptor); }
    }
    child.stdin.end();
    if (await reader.fill()) throw new Error('Unexpected trailing git batch output.');
    const result = await closed;
    if (result.error || result.code !== 0 || inputError) throw new Error(`Git batch failed: ${result.error?.message || stderr || result.signal || result.code || inputError?.message}`);
  } catch (error) {
    child.stdin.destroy(); child.stdout.destroy(); child.kill();
    const kill = setTimeout(() => child.kill('SIGKILL'), 1000); kill.unref();
    try { await closed; } finally { clearTimeout(kill); }
    throw error;
  }
}

async function zipExact(stage, target, entries, zipBackend) {
  fs.mkdirSync(path.dirname(target), {recursive: true});
  fs.rmSync(target, {force: true});
  if (zipBackend === 'portable') {
    // Windows' system tar interprets its stdin filename list through the active
    // code page. A streaming UTF-8 ZIP writer preserves names outside that page
    // and records exact Git modes even though NTFS chmod cannot represent them.
    const {ZipFile} = await import('yazl');
    const zip = new ZipFile();
    const inputs = new Map();
    let failure = null;
    zip.on('error', error => { failure ||= error; zip.outputStream.destroy(error); });
    const complete = pipeline(zip.outputStream, fs.createWriteStream(target, {flags:'wx'}));
    try {
      for (const entry of entries) {
        const file = path.join(stage, ...entry.filePath.split('/'));
        const stat = fs.statSync(file);
        if (!stat.isFile()) throw new Error(`Unsupported ZIP source: ${entry.filePath}`);
        zip.addReadStreamLazy(entry.filePath, {
          size:stat.size, mtime:entry.mtime || stat.mtime,
          mode:entry.mode ? Number.parseInt(entry.mode, 8) : stat.mode,
          forceDosTimestamp:true,
        }, callback => {
          if (failure) return callback(failure);
          const input = fs.createReadStream(file);
          inputs.set(input, new Promise(resolve => input.once('close', () => { inputs.delete(input); resolve(); })));
          input.once('error', error => zip.emit('error', error));
          callback(null, input);
        });
      }
      zip.end();
      await complete;
    } catch (error) {
      failure ||= error;
      zip.outputStream.destroy(error);
      await complete.catch(() => {});
      throw error;
    } finally {
      const pending = [...inputs];
      for (const [input] of pending) input.destroy();
      await Promise.all(pending.map(([, closed]) => closed));
    }
    return;
  }
  if (zipBackend !== 'native' || process.platform === 'win32') throw new Error(`Unsupported ZIP backend: ${zipBackend}`);
  const paths = entries.map(entry => entry.filePath);
  const input = `${paths.join('\n')}\n`;
  run(stage, 'zip', ['-X', '-q', target, '-@'], {encoding: 'utf8', input});
}


function collectFiles(root, relative = '') {
  const dir = path.join(root, ...relative.split('/').filter(Boolean));
  const rows = [];
  for (const entry of fs.readdirSync(dir, {withFileTypes: true})) {
    const rel = relative ? `${relative}/${entry.name}` : entry.name;
    if (entry.isDirectory()) rows.push(...collectFiles(root, rel));
    else if (entry.isFile()) rows.push(rel);
    else throw new Error(`Unsupported archive entry: ${rel}`);
  }
  return rows.sort((a, b) => a.localeCompare(b));
}

export async function writeDirectoryFilesZip({source, target, zipBackend = process.platform === 'win32' ? 'portable' : 'native'}) {
  const stage = path.resolve(source);
  const out = path.resolve(target);
  const paths = collectFiles(stage);
  if (!paths.length) throw new Error(`Archive source contains no files: ${stage}`);
  await zipExact(stage, out, paths.map(filePath => ({filePath})), zipBackend);
  return {target: out, files: paths.length, sha256: sha256(out)};
}

export async function writeExactGitSourceZip({repoRoot, commit = 'HEAD', target, spawnBatch = spawnGitBatch, zipBackend = process.platform === 'win32' ? 'portable' : 'native'}) {
  const root = path.resolve(repoRoot);
  const out = path.resolve(target);
  const resolvedCommit = String(run(root, 'git', ['rev-parse', '--verify', '--end-of-options', `${commit}^{commit}`], {encoding:'utf8'}).stdout).trim();
  if (!/^[a-f0-9]{40}$|^[a-f0-9]{64}$/.test(resolvedCommit)) throw new Error('Could not resolve an exact source commit.');
  const treeResult = run(root, 'git', ['ls-tree', '-r', '-z', resolvedCommit], {encoding: null, maxBuffer: 64 * 1024 * 1024});
  const entries = parseTree(treeResult.stdout);
  if (!entries.length) throw new Error('Source commit contains no files.');
  const timestampResult = run(root, 'git', ['show', '-s', '--format=%ct', resolvedCommit], {encoding: 'utf8'});
  const epochSeconds = Number(String(timestampResult.stdout).trim());
  if (!Number.isFinite(epochSeconds)) throw new Error('Could not resolve source commit timestamp.');
  const stableTime = new Date(Math.max(epochSeconds, 315532800) * 1000); // ZIP timestamps cannot predate 1980.
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), `project-constellation-source-${process.pid}-`));
  let outputStage;
  try {
    await stageGitObjects(root, stage, entries, stableTime, spawnBatch);
    fs.mkdirSync(path.dirname(out), {recursive:true});
    outputStage = fs.mkdtempSync(path.join(path.dirname(out), '.pc-source-'));
    const stagedZip = path.join(outputStage, 'source.zip');
    await zipExact(stage, stagedZip, entries.map(entry => ({...entry, mtime:stableTime})), zipBackend);
    const digest = sha256(stagedZip);
    fs.renameSync(stagedZip, out);
    return {target: out, files: entries.length, sha256: digest, commit};
  } finally {
    fs.rmSync(stage, {recursive: true, force: true});
    if (outputStage) fs.rmSync(outputStage, {recursive:true, force:true});
  }
}

const invoked = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (invoked) {
  const repoRoot = path.resolve(process.argv[2] || '.');
  const commit = process.argv[3] || 'HEAD';
  const target = path.resolve(process.argv[4] || path.join(repoRoot, 'Project-Constellation-source.zip'));
  console.log(JSON.stringify(await writeExactGitSourceZip({repoRoot, commit, target}), null, 2));
}
