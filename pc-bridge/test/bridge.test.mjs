import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import path from 'node:path';
import fs from 'node:fs/promises';
import http from 'node:http';
import readline from 'node:readline';
import { stopVerifiedProcesses, verifyStoppedProcesses } from '../src/process-tree.mjs';

const serverPath = fileURLToPath(new URL('../src/server.mjs', import.meta.url));
const fixtureRoot = fileURLToPath(new URL('../../logs/pc-bridge/', import.meta.url));
const token = 'local-fixture-token-with-at-least-32-characters';
const nodeCommand = (code, options = {}) => ({ file: process.execPath, args: ['-e', code], ...options });

async function deadline(promise, timeoutMs = 10000, message = 'fixture timed out') {
  let timer;
  try {
    return await Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(message)), timeoutMs); })]);
  } finally { clearTimeout(timer); }
}

async function withServer(fn, overrides = {}, options = {}) {
  await fs.mkdir(fixtureRoot, { recursive: true });
  const base = await fs.mkdtemp(path.join(fixtureRoot, 'case-'));
  const root = path.join(base, 'allowed');
  await fs.mkdir(root);
  await fs.writeFile(path.join(root, 'hello.txt'), 'hello bridge\n', 'utf8');
  const configured = typeof overrides === 'function' ? await overrides({ root, base }) : overrides;
  const configPath = path.join(base, 'config.json');
  await fs.writeFile(configPath, Object.hasOwn(options, 'rawConfig') ? options.rawConfig : JSON.stringify({
    roots: [root], commands: { fixture: nodeCommand('process.stdout.write("pcx-fixture\\n")') }, ...configured
  }), 'utf8');
  const child = spawn(process.execPath, [serverPath, options.http ? '--http' : '--stdio'], {
    cwd: path.resolve('.'),
    env: {
      ...process.env, PCX_BRIDGE_CONFIG: configPath, PCX_BRIDGE_HOST: '127.0.0.1',
      PCX_BRIDGE_PORT: '0', PCX_BRIDGE_TOKEN: token
    },
    stdio: ['pipe', 'pipe', 'pipe']
  });
  let stderr = '';
  child.stderr.on('data', chunk => { stderr = (stderr + chunk.toString('utf8')).slice(-65536); });
  child.stdin.on('error', () => {});
  const exit = new Promise((resolve, reject) => {
    child.once('exit', (code, signal) => resolve({ code, signal }));
    child.once('error', reject);
  });
  const rl = readline.createInterface({ input: child.stdout, crlfDelay: Infinity });
  const iterator = rl[Symbol.asyncIterator]();
  const events = readline.createInterface({ input: child.stderr, crlfDelay: Infinity });
  const ready = new Promise(resolve => {
    events.on('line', line => {
      try { const event = JSON.parse(line); if (event.event === 'http_started') resolve(event); } catch { /* startup errors are checked via exit */ }
    });
  });
  let id = 0;
  async function raw(line) {
    await new Promise((resolve, reject) => child.stdin.write(`${line}\n`, error => error ? reject(error) : resolve()));
    const { value, done } = await deadline(iterator.next());
    assert.equal(done, false, `server closed stdout: ${stderr}`);
    return JSON.parse(value);
  }
  async function rpc(method, params = {}) {
    const requestId = ++id;
    const response = await raw(JSON.stringify({ jsonrpc: '2.0', id: requestId, method, params }));
    assert.equal(response.id, requestId);
    return response;
  }
  const call = (name, args = {}) => rpc('tools/call', { name, arguments: args });
  try {
    let endpoint;
    if (options.http) {
      const started = await deadline(Promise.race([ready, exit.then(() => { throw new Error(`server exited before listening: ${stderr}`); })]));
      endpoint = `http://127.0.0.1:${started.port}/mcp`;
    }
    await fn({ rpc, call, raw, root, base, child, exit, endpoint, stderr: () => stderr });
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill();
    await deadline(exit, 5000, 'server did not exit during cleanup').catch(async error => {
      child.kill('SIGKILL');
      await deadline(exit, 3000);
      throw error;
    });
    rl.close(); events.close();
    await fs.rm(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
}

test('modern discovery advertises 2026-07-28 and tool capability', async () => {
  await withServer(async ({ rpc }) => {
    const response = await rpc('server/discover', { _meta: { 'io.modelcontextprotocol/protocolVersion': '2026-07-28' } });
    assert.deepEqual(response.result.supportedVersions, ['2026-07-28']);
    assert.ok(response.result.capabilities.tools);
    assert.equal(response.result._meta['io.modelcontextprotocol/serverInfo'].name, 'pcx-029-pc-bridge');
  });
});

test('legacy initialize remains available', async () => {
  await withServer(async ({ rpc }) => {
    const response = await rpc('initialize', { protocolVersion: '2025-11-25', capabilities: {}, clientInfo: { name: 'fixture', version: '1' } });
    assert.equal(response.result.protocolVersion, '2025-11-25');
    assert.equal(response.result.serverInfo.name, 'pcx-029-pc-bridge');
    assert.equal((await rpc('initialize', { protocolVersion: 'unrecognized' })).error.code, -32602);
  });
});

test('tool list exposes the stable guarded surface and configured bounds', async () => {
  await withServer(async ({ rpc }) => {
    const response = await rpc('tools/list');
    assert.deepEqual(response.result.tools.map(tool => tool.name), ['pc.status', 'fs.stat', 'fs.list', 'fs.read_text', 'pc.run_allowed']);
    assert.equal(response.result.tools.find(tool => tool.name === 'fs.list').inputSchema.properties.limit.maximum, 2);
    assert.equal(response.result.tools.find(tool => tool.name === 'fs.read_text').inputSchema.properties.maxBytes.maximum, 9);
  }, { maxListEntries: 2, maxReadBytes: 9 });
});

test('allowed file read succeeds and outside-root read is denied', async () => {
  await withServer(async ({ call, root }) => {
    const ok = await call('fs.read_text', { path: path.join(root, 'hello.txt') });
    assert.match(ok.result.content[0].text, /hello bridge/);
    assert.equal(ok.result.structuredContent.truncated, false);
    const denied = await call('fs.stat', { path: path.resolve(root, '..') });
    assert.equal(denied.error.data.code, 'PCX_PATH_DENIED');
  });
});

test('allowlisted command executes; arbitrary command id is rejected', async () => {
  await withServer(async ({ call }) => {
    const ok = await call('pc.run_allowed', { id: 'fixture' });
    assert.match(ok.result.structuredContent.stdout, /pcx-fixture/);
    const denied = await call('pc.run_allowed', { id: 'definitely-not-allowed' });
    assert.equal(denied.error.data.code, 'PCX_COMMAND_DENIED');
  });
});

test('symlink or Windows junction cannot escape roots; an inside-root link remains usable', async () => {
  await withServer(async ({ call, root, base }) => {
    const outside = path.join(base, 'allowed-sibling');
    const inside = path.join(root, 'nested');
    await fs.mkdir(outside); await fs.mkdir(inside);
    await fs.writeFile(path.join(outside, 'outside.txt'), 'outside-only');
    await fs.writeFile(path.join(inside, 'inside.txt'), 'inside-only');
    const kind = process.platform === 'win32' ? 'junction' : 'dir';
    await fs.symlink(outside, path.join(root, 'escape'), kind);
    await fs.symlink(inside, path.join(root, 'inside-link'), kind);
    for (const [name, target] of [
      ['fs.stat', path.join(root, 'escape')], ['fs.list', path.join(root, 'escape')],
      ['fs.read_text', path.join(root, 'escape', 'outside.txt')], ['fs.stat', outside]
    ]) assert.equal((await call(name, { path: target })).error.data.code, 'PCX_PATH_DENIED');
    const allowed = await call('fs.read_text', { path: path.join(root, 'inside-link', 'inside.txt') });
    assert.equal(allowed.result.content[0].text, 'inside-only');
  });
});

test('malformed JSON and invalid requests do not corrupt the following stdio response', async () => {
  await withServer(async ({ raw, rpc }) => {
    const parse = await raw('{this is not JSON');
    assert.equal(parse.id, null); assert.equal(parse.error.code, -32700);
    for (const line of ['null', '[]', '{"jsonrpc":"1.0","method":"ping"}']) {
      assert.equal((await raw(line)).error.code, -32600);
    }
    assert.ok((await rpc('ping')).result);
  });
});

test('oversized multibyte stdio frames are rejected by bytes and the next frame still works', async () => {
  await withServer(async ({ raw, rpc }) => {
    const line = JSON.stringify({ jsonrpc: '2.0', id: 777, method: 'ping', params: { padding: '€'.repeat(700000) } });
    assert.ok(line.length < 2 * 1024 * 1024); assert.ok(Buffer.byteLength(line) > 2 * 1024 * 1024);
    const response = await raw(line);
    assert.equal(response.error.data.code, 'PCX_REQUEST_TOO_LARGE');
    assert.ok((await rpc('ping', { padding: '€😀' })).result);
  });
});

test('an explicitly empty command allowlist never restores defaults', async () => {
  await withServer(async ({ call }) => {
    assert.deepEqual((await call('pc.status')).result.structuredContent.commandIds, []);
    for (const id of ['identity', 'hostname', 'ipconfig', 'fixture']) {
      assert.equal((await call('pc.run_allowed', { id })).error.data.code, 'PCX_COMMAND_DENIED');
    }
  }, { commands: {} });
});

test('prototype property names do not become command permissions', async () => {
  await withServer(async ({ call }) => {
    for (const id of ['__proto__', 'constructor', 'toString', 'valueOf', 'hasOwnProperty']) {
      assert.equal((await call('pc.run_allowed', { id })).error.data.code, 'PCX_COMMAND_DENIED');
    }
  });
});

test('only configured arguments execute; extra or mistyped client arguments are rejected', async () => {
  await withServer(async ({ call }) => {
    for (const args of [{ id: 'fixture', args: ['unsafe'] }, { id: 'fixture', shell: true }, { id: ['fixture'] }, {}]) {
      assert.equal((await call('pc.run_allowed', args)).error.data.code, 'PCX_INVALID_ARGUMENT');
    }
    const response = await call('pc.run_allowed', { id: 'fixture' });
    assert.equal(response.result.structuredContent.stdout, 'literal ; && $(nothing)');
  }, { commands: { fixture: { file: process.execPath, args: ['-e', 'process.stdout.write(process.argv[1])', 'literal ; && $(nothing)'] } } });
});

test('file reads enforce byte caps and explicitly report UTF-8 prefix truncation', async () => {
  await withServer(async ({ call, root }) => {
    const target = path.join(root, 'unicode.txt');
    await fs.writeFile(target, '€'.repeat(10));
    const response = await call('fs.read_text', { path: target, maxBytes: 7 });
    assert.equal(response.result.structuredContent.bytesRead, 7);
    assert.equal(response.result.structuredContent.truncated, true);
    assert.equal(response.result.content[0].text, Buffer.from('€'.repeat(10)).subarray(0, 7).toString('utf8'));
    assert.equal((await call('fs.read_text', { path: target })).result.structuredContent.bytesRead, 9);
    for (const maxBytes of [0, -1, 10, '7', 1.5, null]) {
      assert.ok((await call('fs.read_text', { path: target, maxBytes })).error, `rejected maxBytes=${maxBytes}`);
    }
  }, { maxReadBytes: 9 });
});

test('directory results disclose truncation and reject requests above configured limits', async () => {
  await withServer(async ({ call, root }) => {
    for (let index = 0; index < 4; index++) await fs.writeFile(path.join(root, `item-${index}.txt`), 'item');
    const response = await call('fs.list', { path: root });
    assert.equal(response.result.structuredContent.entries.length, 2);
    assert.equal(response.result.structuredContent.truncated, true);
    assert.ok((await call('fs.list', { path: root, limit: 3 })).error);
  }, { maxListEntries: 2 });
});

test('command stdout and stderr are independently byte bounded with visible truncation', async () => {
  await withServer(async ({ call }) => {
    const response = await call('pc.run_allowed', { id: 'large' });
    const output = response.result.structuredContent;
    assert.equal(output.exitCode, 0);
    assert.deepEqual(output.bytes, { stdout: 1048576, stderr: 1048576 });
    assert.deepEqual(output.truncated, { stdout: true, stderr: true });
    assert.equal(Buffer.byteLength(output.stdout), 1048576);
    assert.equal(Buffer.byteLength(output.stderr), 1048576);
  }, { commands: { large: nodeCommand('process.stdout.write(Buffer.alloc(1049000, "a")); process.stderr.write(Buffer.alloc(1049000, "b"));') } });
});

test('nonzero command results and spawn errors are truthful and leave the bridge responsive', async () => {
  await withServer(async ({ call, rpc }) => {
    const output = (await call('pc.run_allowed', { id: 'failure' })).result.structuredContent;
    assert.equal(output.exitCode, 23); assert.equal(output.stderr, 'fixture failure');
    assert.equal((await call('pc.run_allowed', { id: 'missing' })).error.data.code, 'ENOENT');
    assert.ok((await rpc('ping')).result);
  }, ({ base }) => ({ commands: {
    failure: nodeCommand('process.stderr.write("fixture failure"); process.exitCode = 23;'),
    missing: { file: path.join(base, 'executable-that-does-not-exist'), args: [] }
  } }));
});

async function isRunning(pid) {
  try { process.kill(pid, 0); } catch (error) { if (error.code === 'ESRCH') return false; throw error; }
  if (process.platform === 'linux') {
    try { return !/\) Z /.test(await fs.readFile(`/proc/${pid}/stat`, 'utf8')); }
    catch (error) { if (error.code === 'ENOENT') return false; throw error; }
  }
  return true;
}

async function stopFixturePid(pid) {
  if (!Number.isInteger(pid) || !(await isRunning(pid))) return;
  if (process.platform === 'win32') {
    const cleanup = spawn('taskkill.exe', ['/pid', String(pid), '/t', '/f'], { windowsHide: true, stdio: 'ignore' });
    await deadline(new Promise(resolve => { cleanup.once('error', resolve); cleanup.once('exit', resolve); }), 5000);
  } else { try { process.kill(pid, 'SIGKILL'); } catch (error) { if (error.code !== 'ESRCH') throw error; } }
}

for (const detached of [false, true]) test(`command timeout stops its real ${detached ? 'detached' : 'inherited-group'} descendant and the server accepts the next call`, { timeout: 15000 }, async () => {
  await withServer(async ({ call, rpc, base }) => {
    let pids;
    try {
      const response = await call('pc.run_allowed', { id: 'tree' });
      assert.equal(response.error.data.code, 'PCX_COMMAND_TIMEOUT');
      assert.equal(response.error.data.treeCleanupConfirmed, process.platform === 'win32');
      assert.equal(response.error.data.scopeCleanupConfirmed, true);
      assert.equal(response.error.data.cleanupScope, process.platform === 'win32' ? 'process-tree'
        : process.platform === 'linux' ? 'captured-processes' : 'process-group');
      if (process.platform === 'linux') assert.equal(response.error.data.capturedProcessCount, 2);
      pids = JSON.parse(await fs.readFile(path.join(base, 'pids.json'), 'utf8'));
      const marker = path.join(base, 'heartbeat.txt');
      const stoppedAt = await fs.readFile(marker, 'utf8');
      await delay(120);
      const portableFallback = detached && !['linux', 'win32'].includes(process.platform);
      if (portableFallback) assert.notEqual(await fs.readFile(marker, 'utf8'), stoppedAt, 'fallback must not certify escaped descendants');
      else assert.equal(await fs.readFile(marker, 'utf8'), stoppedAt, 'descendant heartbeat must stop');
      assert.equal(await isRunning(pids.parent), false, 'parent process must stop');
      assert.equal(await isRunning(pids.child), portableFallback, 'descendant cleanup must match its declared platform scope');
      assert.ok((await rpc('ping')).result);
    } finally {
      pids ??= await fs.readFile(path.join(base, 'pids.json'), 'utf8').then(JSON.parse).catch(() => null);
      if (pids) { await stopFixturePid(pids.child); await stopFixturePid(pids.parent); }
    }
  }, ({ base }) => {
    const childScript = `const fs = require('node:fs'); const beat = () => fs.writeFileSync(${JSON.stringify(path.join(base, 'heartbeat.txt'))}, String(Date.now())); beat(); setInterval(beat, 20);`;
    const parentScript = `const { spawn } = require('node:child_process'); const fs = require('node:fs'); const child = spawn(process.execPath, ['-e', ${JSON.stringify(childScript)}], { stdio: ${JSON.stringify(detached ? 'ignore' : 'inherit')}, detached: ${detached}, windowsHide: true }); fs.writeFileSync(${JSON.stringify(path.join(base, 'pids.json'))}, JSON.stringify({ parent: process.pid, child: child.pid })); setInterval(() => {}, 1000);`;
    return { commands: { tree: nodeCommand(parentScript, { timeoutMs: 2000 }) } };
  });
});

test('captured cleanup rejects reused child IDs and stale parent identities before sending a signal', async () => {
  const root = { pid: 10001, parent: 9000, start: '10', state: 'S' };
  const child = { pid: 10002, parent: 10001, start: '20', state: 'S' };
  let signalled = [];
  await stopVerifiedProcesses([root, child], async pid => pid === root.pid ? root : { ...child, start: '99' }, pid => signalled.push(pid));
  assert.deepEqual(signalled, [root.pid], 'a reused child PID must never receive a signal');
  signalled = [];
  const stale = await stopVerifiedProcesses([root, child], async pid => pid === root.pid ? { ...root, start: '99' } : child, pid => signalled.push(pid));
  assert.deepEqual(signalled, [], 'a reused parent cannot establish ownership of its current children');
  assert.equal(stale.confirmed, false);
});

test('large process verification stays bounded and incomplete evidence remains unconfirmed', async () => {
  const records = Array.from({ length: 97 }, (_, index) => ({ pid: index + 10000, parent: 9000, start: '20', state: 'S' }));
  let active = 0, peak = 0, reads = 0;
  const result = await verifyStoppedProcesses(records, Date.now() + 1000, async () => {
    active++; reads++; peak = Math.max(peak, active);
    await Promise.resolve(); active--; return null;
  });
  assert.equal(reads, 97); assert.ok(peak <= 32, `concurrent reads must be bounded, got ${peak}`);
  assert.equal(result.complete, true); assert.deepEqual(result.remaining, []);
  const expired = await verifyStoppedProcesses(records, Date.now() - 1, async () => { throw new Error('deadline must prevent new reads'); });
  assert.equal(expired.complete, false); assert.equal(expired.remaining.length, 97);
  const unavailable = await verifyStoppedProcesses(records.slice(0, 1), Date.now() + 1000, async () => { throw new Error('permission denied'); });
  assert.equal(unavailable.complete, false); assert.equal(unavailable.remaining.length, 1);
});

test('malformed or null permission configuration fails startup instead of widening access', async () => {
  for (const rawConfig of ['{bad json', 'null', '[]', '{"roots":"wrong"}', '{"roots":[9]}', '{"commands":null}', '{"commands":[]}', '{"commands":{"bad":{"file":"node","args":"wrong"}}}', '{"commandTimeoutMs":0}']) {
    await withServer(async ({ exit, stderr }) => {
      const result = await deadline(exit);
      assert.notEqual(result.code, 0, `config must fail: ${rawConfig}`);
      assert.ok(stderr().length > 0);
    }, {}, { rawConfig });
  }
});

async function post(endpoint, body, authorization = `Bearer ${token}`) {
  return fetch(endpoint, { method: 'POST', headers: { authorization, 'content-type': 'application/json' }, body });
}

const pingBody = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' });

test('actual HTTP transport requires the exact token and preserves JSON-RPC errors and notifications', async () => {
  await withServer(async ({ endpoint }) => {
    assert.equal((await post(endpoint, pingBody, '')).status, 401);
    assert.equal((await post(endpoint, pingBody, 'Bearer wrong-token')).status, 401);
    assert.equal((await fetch(endpoint)).status, 404);
    const malformed = await post(endpoint, '{malformed');
    assert.equal(malformed.status, 400); assert.equal((await malformed.json()).error.code, -32700);
    const valid = await post(endpoint, pingBody);
    assert.equal(valid.status, 200); assert.equal(valid.headers.get('cache-control'), 'no-store');
    assert.equal((await valid.json()).id, 1);
    const notification = await post(endpoint, JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }));
    assert.equal(notification.status, 202);
  }, {}, { http: true });
});

test('HTTP byte limit counts multibyte input and does not kill subsequent requests', async () => {
  await withServer(async ({ endpoint }) => {
    const body = JSON.stringify({ jsonrpc: '2.0', id: 9, method: 'ping', params: { padding: '€'.repeat(700000) } });
    assert.ok(body.length < 2097152); assert.ok(Buffer.byteLength(body) > 2097152);
    assert.equal((await post(endpoint, body)).status, 413);
    const valid = await post(endpoint, pingBody);
    assert.equal(valid.status, 200); assert.equal((await valid.json()).id, 1);
  }, {}, { http: true });
});

test('an aborted HTTP request leaves the actual server available', async () => {
  await withServer(async ({ endpoint }) => {
    await new Promise(resolve => {
      const request = http.request(endpoint, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-length': '10000' } });
      request.on('error', () => {});
      request.once('close', resolve);
      request.flushHeaders(); request.write('{"incomplete":');
      setTimeout(() => request.destroy(), 50);
    });
    await delay(50);
    const response = await post(endpoint, pingBody);
    assert.equal(response.status, 200); assert.equal((await response.json()).id, 1);
  }, {}, { http: true });
});
