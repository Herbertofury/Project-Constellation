import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { createHash, timingSafeEqual } from 'node:crypto';
import { linuxIdentity, stopLinuxTree } from './process-tree.mjs';

const MODERN = '2026-07-28';
const LEGACY = '2025-11-25';
const SERVER_INFO = { name: 'pcx-029-pc-bridge', version: '0.2.0' };
const SERVER_INFO_KEY = 'io.modelcontextprotocol/serverInfo';
const MAX_REQUEST_BYTES = 2 * 1024 * 1024;
const MAX_OUTPUT_BYTES = 1024 * 1024;

function log(event, detail = {}) {
  process.stderr.write(`${JSON.stringify({ ts: new Date().toISOString(), event, ...detail })}\n`);
}

function expandEnv(value) {
  return String(value).replace(/%([^%]+)%/g, (_, k) => process.env[k] ?? `%${k}%`);
}

function defaultConfig() {
  const home = os.homedir();
  return {
    roots: [home, path.join(home, 'Desktop'), path.join(home, 'Documents'), path.join(home, 'Downloads')],
    maxListEntries: 500,
    maxReadBytes: 1024 * 1024,
    commandTimeoutMs: 15000,
    commands: {
      identity: { file: process.platform === 'win32' ? 'whoami.exe' : 'whoami', args: [] },
      hostname: { file: process.platform === 'win32' ? 'hostname.exe' : 'hostname', args: [] },
      ipconfig: process.platform === 'win32'
        ? { file: 'ipconfig.exe', args: ['/all'] }
        : { file: 'ip', args: ['addr'] }
    }
  };
}

async function loadConfig() {
  const configPath = process.env.PCX_BRIDGE_CONFIG;
  if (!configPath) return defaultConfig();
  const parsed = JSON.parse(await fs.readFile(configPath, 'utf8'));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('config must be an object');
  const merged = { ...defaultConfig(), ...parsed };
  if (!Array.isArray(merged.roots) || merged.roots.some(value => typeof value !== 'string' || !value.trim())) {
    throw new Error('roots must be an array of non-empty paths');
  }
  merged.roots = merged.roots.map(expandEnv).map(p => path.resolve(p));
  // A supplied map is the complete allowlist, including an intentionally empty one.
  if (!merged.commands || typeof merged.commands !== 'object' || Array.isArray(merged.commands)) throw new Error('commands must be a map');
  for (const [id, spec] of Object.entries(merged.commands)) {
    if (!spec || Array.isArray(spec) || typeof spec.file !== 'string' || !spec.file.trim()
      || !Array.isArray(spec.args) || spec.args.some(value => typeof value !== 'string')) {
      throw new Error(`Invalid fixed command: ${id}`);
    }
    boundedNumber(spec.timeoutMs, merged.commandTimeoutMs, 100, 60000);
  }
  merged.maxListEntries = boundedNumber(merged.maxListEntries, 500, 1, 10000);
  merged.maxReadBytes = boundedNumber(merged.maxReadBytes, MAX_OUTPUT_BYTES, 1, MAX_OUTPUT_BYTES);
  merged.commandTimeoutMs = boundedNumber(merged.commandTimeoutMs, 15000, 100, 60000);
  return merged;
}

function boundedNumber(value, fallback, min, max) {
  const number = value === undefined ? fallback : value;
  if (!Number.isSafeInteger(number) || number < min || number > max) throw new Error(`Expected integer from ${min} to ${max}`);
  return number;
}

function jsonError(id, code, message, data) {
  return { jsonrpc: '2.0', id: id ?? null, error: { code, message, ...(data === undefined ? {} : { data }) } };
}

function withServerMeta(result) {
  const meta = { ...(result?._meta ?? {}), [SERVER_INFO_KEY]: SERVER_INFO };
  return { ...result, _meta: meta };
}

function result(id, body) {
  return { jsonrpc: '2.0', id, result: withServerMeta(body) };
}

function normalized(p) {
  return path.resolve(expandEnv(p));
}

async function canonicalExisting(p) {
  return fs.realpath(normalized(p));
}

function startsWithin(candidate, root) {
  const rel = path.relative(root, candidate);
  return rel === '' || (rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel));
}

async function requireAllowedPath(input, config) {
  if (typeof input !== 'string' || !input.trim()) throw new Error('path must be a non-empty string');
  const candidate = await canonicalExisting(input);
  const roots = await Promise.all(config.roots.map(async r => {
    try { return await fs.realpath(normalized(r)); } catch { return normalized(r); }
  }));
  if (!roots.some(root => startsWithin(candidate, root))) {
    const err = new Error('path is outside configured allowed roots');
    err.code = 'PCX_PATH_DENIED';
    throw err;
  }
  return candidate;
}

function asText(text) {
  return { content: [{ type: 'text', text: String(text) }] };
}

async function toolStatus(config) {
  return {
    ...asText('PC Bridge is healthy.'),
    structuredContent: {
      server: SERVER_INFO,
      protocolVersions: [MODERN, LEGACY],
      platform: process.platform,
      hostname: os.hostname(),
      uptimeSeconds: Math.floor(os.uptime()),
      roots: config.roots,
      commandIds: Object.keys(config.commands)
    }
  };
}

async function toolStat(args, config) {
  const target = await requireAllowedPath(args?.path, config);
  const st = await fs.stat(target);
  return {
    ...asText(`${target}\n${st.isDirectory() ? 'directory' : st.isFile() ? 'file' : 'other'}\n${st.size} bytes`),
    structuredContent: {
      path: target,
      type: st.isDirectory() ? 'directory' : st.isFile() ? 'file' : 'other',
      size: st.size,
      modified: st.mtime.toISOString(),
      created: st.birthtime.toISOString()
    }
  };
}

async function toolList(args, config) {
  const target = await requireAllowedPath(args?.path, config);
  const entries = await fs.readdir(target, { withFileTypes: true });
  const limit = boundedNumber(args?.limit, config.maxListEntries, 1, config.maxListEntries);
  const rows = entries.slice(0, limit).map(e => ({ name: e.name, type: e.isDirectory() ? 'directory' : e.isFile() ? 'file' : 'other' }));
  return {
    ...asText(rows.map(x => `${x.type}\t${x.name}`).join('\n') || '(empty)'),
    structuredContent: { path: target, entries: rows, truncated: entries.length > rows.length }
  };
}

async function toolReadText(args, config) {
  const target = await requireAllowedPath(args?.path, config);
  const max = boundedNumber(args?.maxBytes, config.maxReadBytes, 1, config.maxReadBytes);
  const handle = await fs.open(target, 'r');
  try {
    const st = await handle.stat();
    if (!st.isFile()) throw new Error('path is not a file');
    const buf = Buffer.alloc(Math.min(st.size, max));
    const { bytesRead } = await handle.read(buf, 0, buf.length, 0);
    const text = buf.subarray(0, bytesRead).toString('utf8');
    return {
      ...asText(text),
      structuredContent: { path: target, bytesRead, truncated: st.size > bytesRead }
    };
  } finally {
    await handle.close();
  }
}

async function stopOwnedTree(child, initialIdentity) {
  const scope = process.platform === 'win32' ? 'process-tree' : 'process-group';
  const result = confirmed => ({
    cleanupScope: scope, scopeCleanupConfirmed: confirmed,
    treeCleanupConfirmed: process.platform === 'win32' && confirmed
  });
  if (!Number.isInteger(child.pid)) return result(false);
  if (process.platform === 'linux') return stopLinuxTree(await initialIdentity);
  if (process.platform !== 'win32') {
    // A reaped parent no longer proves ownership of its numeric group ID.
    if (child.exitCode !== null || child.signalCode !== null) return result(false);
    try { process.kill(-child.pid, 'SIGKILL'); return result(true); }
    catch (error) {
      if (error.code === 'ESRCH') return result(true);
      child.kill('SIGKILL');
      return result(false);
    }
  }
  if (child.exitCode !== null || child.signalCode !== null) return result(false);
  return new Promise(resolve => {
    // taskkill handles the tree; killing only node.exe would orphan its children.
    const killer = spawn('taskkill.exe', ['/pid', String(child.pid), '/t', '/f'], { windowsHide: true, stdio: 'ignore' });
    let settled = false;
    const finish = stopped => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (!stopped) child.kill('SIGKILL');
      resolve(result(stopped));
    };
    const timer = setTimeout(() => { killer.kill('SIGKILL'); finish(false); }, 2000);
    killer.once('error', () => finish(false));
    killer.once('close', code => finish(code === 0));
  });
}

function runProcess(file, args, timeoutMs) {
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, { windowsHide: true, shell: false, detached: process.platform !== 'win32', stdio: ['ignore', 'pipe', 'pipe'] });
    const initialIdentity = process.platform === 'linux'
      ? linuxIdentity(child.pid).then(identity => identity?.parent === process.pid ? identity : null).catch(() => null)
      : Promise.resolve(null);
    const output = { stdout: [], stderr: [] }, sizes = { stdout: 0, stderr: 0 }, truncated = { stdout: false, stderr: false };
    let timedOut = false, settled = false, closed = false, cleanupDone = false, cleanupDeadline;
    let cleanup = { cleanupScope: 'unconfirmed', scopeCleanupConfirmed: false, treeCleanupConfirmed: false };
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearTimeout(cleanupDeadline);
      if (error) reject(error); else resolve(value);
    };
    const timeoutError = () => {
      const confirmed = cleanup.scopeCleanupConfirmed && closed;
      const description = cleanup.cleanupScope === 'captured-processes' ? 'captured processes'
        : cleanup.cleanupScope === 'process-group' ? 'owned process group' : 'owned process tree';
      return Object.assign(new Error(confirmed
        ? `command timed out; ${description} stopped${cleanup.treeCleanupConfirmed ? '' : '; whole-tree cleanup cannot be certified'}`
        : 'command timed out; process cleanup could not be confirmed'), {
        code: 'PCX_COMMAND_TIMEOUT', ...cleanup,
        scopeCleanupConfirmed: confirmed, treeCleanupConfirmed: cleanup.treeCleanupConfirmed && closed
      });
    };
    const timer = setTimeout(() => {
      timedOut = true;
      // Even a failed OS termination helper must not hold an MCP call forever.
      cleanupDeadline = setTimeout(() => {
        child.kill('SIGKILL');
        child.stdout.destroy();
        child.stderr.destroy();
        finish(timeoutError());
      }, 3000);
      void stopOwnedTree(child, initialIdentity).then(outcome => {
        cleanupDone = true;
        cleanup = outcome;
        if (closed) finish(timeoutError());
      }, () => {
        cleanupDone = true;
        if (closed) finish(timeoutError());
      });
    }, timeoutMs);
    for (const channel of ['stdout', 'stderr']) child[channel].on('data', data => {
      const remaining = MAX_OUTPUT_BYTES - sizes[channel];
      if (data.length > remaining) truncated[channel] = true;
      if (remaining > 0) {
        const kept = data.subarray(0, remaining);
        output[channel].push(kept);
        sizes[channel] += kept.length;
      }
    });
    child.once('error', error => finish(error));
    child.once('close', (code, signal) => {
      closed = true;
      if (timedOut) { if (cleanupDone) finish(timeoutError()); return; }
      finish(null, {
        code, signal, stdout: Buffer.concat(output.stdout).toString('utf8'),
        stderr: Buffer.concat(output.stderr).toString('utf8'), bytes: sizes, truncated
      });
    });
  });
}

async function toolCommand(args, config) {
  const id = String(args?.id ?? '');
  const spec = Object.hasOwn(config.commands, id) ? config.commands[id] : null;
  if (!spec) {
    const err = new Error(`command id not allowed: ${id}`);
    err.code = 'PCX_COMMAND_DENIED';
    throw err;
  }
  const timeoutMs = boundedNumber(spec.timeoutMs, config.commandTimeoutMs, 100, 60000);
  const completed = await runProcess(spec.file, spec.args, timeoutMs);
  return {
    ...asText([completed.stdout.trim(), completed.stderr.trim()].filter(Boolean).join('\n')),
    structuredContent: {
      id, exitCode: completed.code, signal: completed.signal, stdout: completed.stdout, stderr: completed.stderr,
      bytes: completed.bytes, truncated: completed.truncated
    }
  };
}

const toolDefinitions = [
  {
    name: 'pc.status',
    description: 'Read-only bridge health, host identity, configured roots, and allowed command IDs.',
    inputSchema: { type: 'object', additionalProperties: false, properties: {} }
  },
  {
    name: 'fs.stat',
    description: 'Read metadata for an existing path confined to configured allowed roots.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['path'], properties: { path: { type: 'string' } } }
  },
  {
    name: 'fs.list',
    description: 'List a directory confined to configured allowed roots.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['path'], properties: { path: { type: 'string' }, limit: { type: 'integer', minimum: 1, maximum: 10000 } } }
  },
  {
    name: 'fs.read_text',
    description: 'Read a bounded UTF-8 prefix of a file confined to configured allowed roots.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['path'], properties: { path: { type: 'string' }, maxBytes: { type: 'integer', minimum: 1, maximum: 1048576 } } }
  },
  {
    name: 'pc.run_allowed',
    description: 'Execute one preconfigured allowlisted command by stable ID. Arbitrary command strings are never accepted.',
    inputSchema: { type: 'object', additionalProperties: false, required: ['id'], properties: { id: { type: 'string' } } }
  }
];

function listedTools(config) {
  return toolDefinitions.map(tool => {
    const bounded = tool.name === 'fs.list' ? ['limit', config.maxListEntries]
      : tool.name === 'fs.read_text' ? ['maxBytes', config.maxReadBytes] : null;
    if (!bounded) return tool;
    const [key, maximum] = bounded;
    return {
      ...tool, inputSchema: {
        ...tool.inputSchema, properties: {
          ...tool.inputSchema.properties, [key]: { ...tool.inputSchema.properties[key], maximum }
        }
      }
    };
  });
}

async function callTool(name, args, config) {
  const definition = toolDefinitions.find(tool => tool.name === name);
  if (definition) {
    const fail = message => { throw Object.assign(new Error(message), { code: 'PCX_INVALID_ARGUMENT' }); };
    if (!args || typeof args !== 'object' || Array.isArray(args)) fail('arguments must be an object');
    for (const key of definition.inputSchema.required ?? []) {
      if (!Object.hasOwn(args, key)) fail(`Missing required argument: ${key}`);
    }
    for (const [key, value] of Object.entries(args)) {
      if (!Object.hasOwn(definition.inputSchema.properties, key)) fail(`Unexpected argument: ${key}`);
      const rule = definition.inputSchema.properties[key];
      if (rule.type === 'string' && typeof value !== 'string') fail(`${key} must be a string`);
      if (rule.type === 'integer' && (!Number.isSafeInteger(value) || value < rule.minimum || value > rule.maximum)) {
        fail(`${key} must be an integer from ${rule.minimum} to ${rule.maximum}`);
      }
    }
  }
  switch (name) {
    case 'pc.status': return toolStatus(config);
    case 'fs.stat': return toolStat(args, config);
    case 'fs.list': return toolList(args, config);
    case 'fs.read_text': return toolReadText(args, config);
    case 'pc.run_allowed': return toolCommand(args, config);
    default: {
      const err = new Error(`unknown tool: ${name}`);
      err.code = 'PCX_UNKNOWN_TOOL';
      throw err;
    }
  }
}

function requestedVersion(req) {
  return req?.params?._meta?.['io.modelcontextprotocol/protocolVersion'] ?? req?.params?.protocolVersion;
}

async function dispatch(req, config) {
  if (!req || req.jsonrpc !== '2.0' || typeof req.method !== 'string') return jsonError(req?.id, -32600, 'Invalid Request');
  const id = req.id;
  try {
    switch (req.method) {
      case 'server/discover':
        return result(id, {
          supportedVersions: [MODERN],
          capabilities: { tools: {} },
          instructions: 'Authorized local PC bridge. Prefer read-only filesystem tools and preconfigured command IDs. Paths are confined to configured roots.'
        });
      case 'initialize': {
        const offered = requestedVersion(req) ?? LEGACY;
        if (offered !== LEGACY) return jsonError(id, -32602, 'Unsupported legacy protocol version', { supported: [LEGACY] });
        return result(id, { protocolVersion: LEGACY, capabilities: { tools: {} }, serverInfo: SERVER_INFO });
      }
      case 'notifications/initialized':
        return null;
      case 'ping':
        return result(id, {});
      case 'tools/list':
        return result(id, { tools: listedTools(config) });
      case 'tools/call': {
        const name = req.params?.name;
        const args = req.params?.arguments ?? {};
        const body = await callTool(name, args, config);
        return result(id, body);
      }
      default:
        return jsonError(id, -32601, 'Method not found');
    }
  } catch (err) {
    log('tool_error', { method: req.method, code: err?.code, message: err?.message });
    return jsonError(id, -32000, err?.message ?? 'Bridge operation failed', {
      code: err?.code ?? 'PCX_ERROR',
      ...(typeof err?.treeCleanupConfirmed === 'boolean' ? {
        treeCleanupConfirmed: err.treeCleanupConfirmed, cleanupScope: err.cleanupScope,
        scopeCleanupConfirmed: err.scopeCleanupConfirmed,
        ...(Number.isSafeInteger(err.capturedProcessCount) ? {
          capturedProcessCount: err.capturedProcessCount, processSnapshotComplete: err.processSnapshotComplete
        } : {})
      } : {})
    });
  }
}

function tokenMatches(expected, actual) {
  const a = Buffer.from(createHash('sha256').update(expected).digest());
  const b = Buffer.from(createHash('sha256').update(actual).digest());
  return timingSafeEqual(a, b);
}

async function* requestLines(input) {
  let chunks = [], bytes = 0, oversized = false;
  for await (const chunk of input) {
    let start = 0;
    while (start < chunk.length) {
      const newline = chunk.indexOf(10, start);
      const end = newline < 0 ? chunk.length : newline;
      const part = chunk.subarray(start, end);
      bytes += part.length;
      if (bytes > MAX_REQUEST_BYTES) { oversized = true; chunks = []; }
      if (!oversized) chunks.push(part);
      if (newline >= 0) {
        yield oversized ? null : Buffer.concat(chunks).toString('utf8');
        chunks = []; bytes = 0; oversized = false;
      }
      start = end + 1;
    }
  }
  if (bytes || oversized) yield oversized ? null : Buffer.concat(chunks).toString('utf8');
}

function writeStdio(response) {
  return new Promise((resolve, reject) => {
    process.stdout.write(`${JSON.stringify(response)}\n`, error => error ? reject(error) : resolve());
  });
}

async function serveStdio(config) {
  log('stdio_started', { server: SERVER_INFO });
  for await (const line of requestLines(process.stdin)) {
    if (line === null) {
      await writeStdio(jsonError(null, -32600, 'Request exceeds 2097152 bytes', { code: 'PCX_REQUEST_TOO_LARGE' }));
      continue;
    }
    if (!line.trim()) continue;
    let req;
    try { req = JSON.parse(line); }
    catch { await writeStdio(jsonError(null, -32700, 'Parse error')); continue; }
    const response = await dispatch(req, config);
    if (response) await writeStdio(response);
  }
}

function readHttpBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let bytes = 0;
    const cleanup = () => {
      req.off('data', onData); req.off('end', onEnd); req.off('aborted', onAbort); req.off('error', onError);
    };
    const onData = chunk => {
      bytes += chunk.length;
      if (bytes > MAX_REQUEST_BYTES) {
        cleanup();
        req.pause();
        reject(Object.assign(new Error('Request too large'), { code: 'PCX_REQUEST_TOO_LARGE' }));
      } else chunks.push(chunk);
    };
    const onEnd = () => { cleanup(); resolve(Buffer.concat(chunks).toString('utf8')); };
    const onAbort = () => { cleanup(); reject(Object.assign(new Error('Request aborted'), { code: 'PCX_REQUEST_ABORTED' })); };
    const onError = error => { cleanup(); reject(error); };
    req.on('data', onData); req.once('end', onEnd); req.once('aborted', onAbort); req.once('error', onError);
  });
}

async function serveHttp(config) {
  const host = process.env.PCX_BRIDGE_HOST ?? '127.0.0.1';
  const port = boundedNumber(Number(process.env.PCX_BRIDGE_PORT ?? 8765), 8765, 0, 65535);
  const token = process.env.PCX_BRIDGE_TOKEN;
  if (!token || token.length < 32) throw new Error('PCX_BRIDGE_TOKEN must be set to a secret of at least 32 characters for HTTP mode');
  const server = http.createServer(async (req, res) => {
    if (req.method !== 'POST' || req.url !== '/mcp') { res.writeHead(404).end(); return; }
    const auth = req.headers.authorization ?? '';
    const supplied = auth.startsWith('Bearer ') ? auth.slice(7) : '';
    if (!supplied || !tokenMatches(token, supplied)) { res.writeHead(401).end(); return; }
    let body;
    try { body = await readHttpBody(req); }
    catch (error) {
      if (error.code === 'PCX_REQUEST_TOO_LARGE') {
        res.writeHead(413, { connection: 'close' }).end();
        req.resume();
      } else if (!res.destroyed) res.writeHead(400).end();
      return;
    }
    let rpc;
    try { rpc = JSON.parse(body); }
    catch { res.writeHead(400, { 'content-type': 'application/json' }).end(JSON.stringify(jsonError(null, -32700, 'Parse error'))); return; }
    const response = await dispatch(rpc, config);
    if (!response) { res.writeHead(202).end(); return; }
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(response));
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, resolve);
  });
  log('http_started', { host, port: server.address().port, endpoint: '/mcp' });
}

const config = await loadConfig();
const mode = process.argv.includes('--http') ? 'http' : 'stdio';
if (mode === 'http') await serveHttp(config); else await serveStdio(config);
