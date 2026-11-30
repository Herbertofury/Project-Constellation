import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const sourceScope = ['package.json', 'computer-link', 'tools/computer-link/build.mjs', 'tools/computer-link/build-provenance.mjs'];

export async function readBuildProvenance(root) {
  const [{ stdout: commit }, { stdout: dirty }, { stdout: names }] = await Promise.all([
    execFileAsync('git', ['rev-parse', 'HEAD'], { cwd: root }),
    execFileAsync('git', ['status', '--porcelain=v1', '--untracked-files=all', '--', ...sourceScope], { cwd: root }),
    execFileAsync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', ...sourceScope], { cwd: root }),
  ]);
  const compiledSources = [];
  let version;
  for (const name of [...new Set(names.split('\0').filter(Boolean))].sort()) {
    const bytes = await fs.readFile(path.join(root, name));
    compiledSources.push({ path: name, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') });
    // The manifest version must come from the exact bytes covered by provenance.
    if (name === 'package.json') version = JSON.parse(bytes.toString('utf8')).version;
  }
  if (typeof version !== 'string' || !version) throw new Error('Root package version is missing from Computer Tools source provenance');
  return {
    version, constellationCommit: commit.trim(), sourceDirty: Boolean(dirty.trim()),
    sourceFingerprint: createHash('sha256').update(JSON.stringify(compiledSources)).digest('hex'), compiledSources,
  };
}
