import assert from 'node:assert/strict';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import fsp from 'node:fs/promises';
import { createBrowserBridge } from '../src/browser-bridge.mjs';
import { loadConfig, VERSION } from '../src/config.mjs';

const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'cc-bridge-smoke-'));
process.env.CONSTELLATION_COMMANDER_HOME = path.join(root, 'home');
process.env.CONSTELLATION_ALLOWED_ROOTS = root;
const port = 47731;
const origin = 'chrome-extension://geljambmkfjkhodgkpjhnmfojkpcamig';
const base = `http://127.0.0.1:${port}`;
const loadedConfig = await loadConfig();
let onOwnerCheck;
const bridge = await createBrowserBridge({ port, loadedConfig, isOwnerStopping: () => { onOwnerCheck?.(); return false; } });
await bridge.start();

async function json(url, options = {}) {
  const response = await fetch(url, options);
  const body = await response.json();
  return { status: response.status, body };
}

try {
  const health = await json(`${base}/health`);
  assert.equal(health.status, 200);
  assert.equal(health.body.mode, 'normal-chat-loopback');
  assert.equal(health.body.quotaEnforced, false);

  const stale = await json(`${base}/v1/companion/hello`, {
    method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ version: '0.4.0', extensionId: 'geljambmkfjkhodgkpjhnmfojkpcamig' })
  });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.versionMismatch, true);
  const staleHealth = await json(`${base}/health`);
  assert.equal(staleHealth.body.companionVersionMatch, false);

  const hello = await json(`${base}/v1/companion/hello`, {
    method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ version: VERSION, extensionId: 'geljambmkfjkhodgkpjhnmfojkpcamig' })
  });
  assert.equal(hello.status, 200);
  assert.equal(hello.body.ok, true);
  const healthAfterHello = await json(`${base}/health`);
  assert.equal(healthAfterHello.body.companionConnected, true);
  assert.equal(healthAfterHello.body.companionVersion, VERSION);
  assert.equal(healthAfterHello.body.companionVersionMatch, true);
  assert.equal(healthAfterHello.body.companionExtensionId, 'geljambmkfjkhodgkpjhnmfojkpcamig');

  const event = await json(`${base}/v1/companion/event`, {
    method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ event: 'context-injected', detail: { smoke: true } })
  });
  assert.equal(event.status, 200);
  const healthAfterEvent = await json(`${base}/health`);
  assert.equal(healthAfterEvent.body.lastDiagnostic.event, 'context-injected');

  const denied = await json(`${base}/v1/session/bootstrap`, {
    method: 'POST', headers: { origin: 'https://chatgpt.com', 'content-type': 'application/json' }, body: '{}'
  });
  assert.equal(denied.status, 403);

  const boot = await json(`${base}/v1/session/bootstrap`, {
    method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ chatId: 'smoke-chat' })
  });
  assert.equal(boot.status, 200);
  assert.equal(boot.body.ok, true);
  assert.ok(boot.body.sessionToken);
  assert.ok(boot.body.nonce);
  assert.ok(boot.body.tools.some(tool => tool.name === 'fs_write_text'));
  assert.ok(boot.body.tools.some(tool => tool.name === 'start_process'));

  const target = path.join(root, 'bridge-proof.txt');
  const writeCall = { nonce: boot.body.nonce, id: 'call-write', tool: 'fs_write_text', args: { path: target, content: 'normal-chat-bridge-proof', mode: 'rewrite' } };
  const write = await json(`${base}/v1/session/call`, {
    method: 'POST', headers: { origin, authorization: `Bearer ${boot.body.sessionToken}`, 'content-type': 'application/json' }, body: JSON.stringify(writeCall)
  });
  assert.equal(write.status, 200);
  assert.equal(write.body.ok, true);
  assert.equal(await fsp.readFile(target, 'utf8'), 'normal-chat-bridge-proof');

  const duplicate = await json(`${base}/v1/session/call`, {
    method: 'POST', headers: { origin, authorization: `Bearer ${boot.body.sessionToken}`, 'content-type': 'application/json' }, body: JSON.stringify(writeCall)
  });
  assert.equal(duplicate.status, 409);

  const badNonce = await json(`${base}/v1/session/call`, {
    method: 'POST', headers: { origin, authorization: `Bearer ${boot.body.sessionToken}`, 'content-type': 'application/json' }, body: JSON.stringify({ nonce: 'wrong', id: 'call-x', tool: 'ping', args: {} })
  });
  assert.equal(badNonce.status, 401);

  const read = await json(`${base}/v1/session/call`, {
    method: 'POST', headers: { origin, authorization: `Bearer ${boot.body.sessionToken}`, 'content-type': 'application/json' }, body: JSON.stringify({ nonce: boot.body.nonce, id: 'call-read', tool: 'fs_read_text', args: { path: target, offset: 0, length: 10 } })
  });
  assert.equal(read.status, 200);
  assert.match(JSON.stringify(read.body.result), /normal-chat-bridge-proof/);

  const headers = { origin, authorization: `Bearer ${boot.body.sessionToken}`, 'content-type': 'application/json' };
  const post = (endpoint, body) => json(`${base}/v1/session/${endpoint}`, { method: 'POST', headers, body: JSON.stringify(body) });
  for (const nonce of [undefined, '', null, 7]) {
    assert.equal((await post('call', { nonce, id: 'read-proof', tool: 'ping' })).status, 401);
    assert.equal((await post('refresh', { nonce })).status, 401);
  }
  assert.equal((await post('call', { nonce: boot.body.nonce, id: 'read-proof', tool: 'ping' })).status, 200);
  const refreshed = await post('refresh', { nonce: boot.body.nonce });
  assert.equal(refreshed.status, 200);
  assert.notEqual(refreshed.body.nonce, boot.body.nonce);
  const edit = { id: 'write-after-refresh', tool: 'fs_replace_text', args: {
    path: target, old_string: 'normal-chat-bridge-proof', new_string: 'verified-local-edit'
  }};
  assert.equal((await post('call', { ...edit, nonce: boot.body.nonce })).status, 401);
  assert.equal(await fsp.readFile(target, 'utf8'), 'normal-chat-bridge-proof');
  assert.equal((await post('call', { ...edit, nonce: refreshed.body.nonce })).status, 200);
  assert.equal(await fsp.readFile(target, 'utf8'), 'verified-local-edit');

  assert(!boot.body.tools.some(tool => ['shutdown','set_config_value'].includes(tool.name)));
  assert.equal((await post('call', { nonce: refreshed.body.nonce, id: 'owner-only-tool', tool: 'set_config_value' })).status, 404);
  loadedConfig.config.localToolMode = 'off';
  assert.equal((await post('call', { nonce: refreshed.body.nonce, id: 'owner-disabled', tool: 'ping' })).status, 403);
  assert.equal((await post('refresh', { nonce: refreshed.body.nonce })).status, 403);
  loadedConfig.config.localToolMode = 'auto';
  assert.equal((await post('call', { nonce: refreshed.body.nonce, id: 'owner-restored', tool: 'ping' })).status, 401);
  const reconnected = await post('bootstrap', { chatId: 'reconnected-smoke-chat' });
  assert.equal(reconnected.status, 200);
  assert.notEqual(reconnected.body.sessionToken, boot.body.sessionToken);
  assert.equal((await json(`${base}/v1/session/call`, {
    method: 'POST', headers: { ...headers, authorization: `Bearer ${reconnected.body.sessionToken}` },
    body: JSON.stringify({ nonce: reconnected.body.nonce, id: 'new-owner-session', tool: 'ping' })
  })).status, 200);
  assert.equal(await fsp.readFile(target, 'utf8'), 'verified-local-edit');

  // A request that was only waiting for its body cannot acquire fresh access
  // across a deliberate Owner stop, even if computer tools are now re-enabled.
  const waiting = JSON.stringify({ chatId: 'request-waiting-at-owner-stop' });
  let pendingRequest;
  const pending = new Promise((resolve, reject) => {
    pendingRequest = http.request(`${base}/v1/session/bootstrap`, {
      method: 'POST', headers: { origin, 'content-type':'application/json', 'content-length': Buffer.byteLength(waiting) },
      timeout: 5000
    }, response => { response.resume(); response.once('end', () => resolve(response.statusCode)); });
    pendingRequest.once('error', reject);
    pendingRequest.once('timeout', () => pendingRequest.destroy(new Error('Timed out waiting for held test request')));
  });
  const reached = new Promise(resolve => { onOwnerCheck = () => { onOwnerCheck = null; resolve(true); }; });
  pendingRequest.flushHeaders();
  const started = await Promise.race([reached, pending.then(() => false)]);
  assert.equal(started, true);
  bridge.revokeSessions();
  pendingRequest.end(waiting);
  assert.equal(await pending, 403);
  assert.equal((await post('bootstrap', { chatId: 'new-explicit-conversation' })).status, 200);

  console.log('Project Constellation browser bridge smoke: PASS');
} finally {
  await bridge.stop();
  await fsp.rm(root, { recursive: true, force: true });
}
