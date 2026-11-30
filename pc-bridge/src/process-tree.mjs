import fs from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';

const MAX_PROCESSES = 8192;
const READ_BATCH = 32;

export async function linuxIdentity(pid) {
  if (!Number.isSafeInteger(pid) || pid < 1) return null;
  try {
    const text = await fs.readFile(`/proc/${pid}/stat`, 'utf8');
    const end = text.lastIndexOf(')');
    const fields = text.slice(end + 1).trim().split(/\s+/);
    if (end < 0 || fields.length < 20 || !/^\d+$/.test(fields[19])) return null;
    const parent = Number(fields[1]);
    if (!Number.isSafeInteger(parent) || parent < 0) return null;
    return { pid, parent, start: fields[19], state: fields[0] };
  } catch (error) {
    if (['ENOENT', 'ESRCH'].includes(error.code)) return null;
    throw error;
  }
}

function sameIdentity(first, second) {
  return first && second && first.pid === second.pid && first.start === second.start;
}

async function snapshotProcesses(deadline) {
  const rows = new Map();
  let batch = [], scanned = 0, complete = true;
  const readBatch = async () => {
    const values = await Promise.all(batch.map(linuxIdentity));
    for (const value of values) if (value) rows.set(value.pid, value);
    batch = [];
  };
  const directory = await fs.opendir('/proc');
  for await (const entry of directory) {
    if (!/^\d+$/.test(entry.name)) continue;
    if (++scanned > MAX_PROCESSES || Date.now() >= deadline) { complete = false; break; }
    batch.push(Number(entry.name));
    if (batch.length === READ_BATCH) await readBatch();
  }
  if (batch.length) await readBatch();
  return { rows, complete };
}

// Identities are captured before the first signal. Re-read the kernel start
// time immediately before each signal and reject observed PID reuse. The
// procfs check and signal are not atomic; a kernel pidfd would be required to
// eliminate that final race. Dependency parameters allow the observed boundary
// to be tested without creating or killing an unrelated real process.
export async function stopVerifiedProcesses(records, readIdentity = linuxIdentity, signal = (pid, name) => process.kill(pid, name), deadline = Date.now() + 1000) {
  const signalled = [];
  const captured = new Map(records.map(record => [record.pid, record]));
  let confirmed = true;
  for (const record of [...records].reverse()) {
    if (Date.now() >= deadline) { confirmed = false; break; }
    let current;
    try { current = await readIdentity(record.pid); }
    catch { confirmed = false; continue; }
    if (!sameIdentity(record, current) || current.state === 'Z') continue;
    // Keep ancestors alive until their captured descendants have been handled,
    // and reject stale ancestry as well as stale child identities.
    let parent = captured.get(record.parent), descendant = current, depth = 0, owned = true;
    while (parent) {
      if (++depth > 64 || Date.now() >= deadline) { owned = false; break; }
      let liveParent;
      try { liveParent = await readIdentity(parent.pid); } catch { owned = false; break; }
      if (!sameIdentity(parent, liveParent) || descendant.parent !== parent.pid) { owned = false; break; }
      descendant = liveParent; parent = captured.get(parent.parent);
    }
    if (!owned || Date.now() >= deadline) { confirmed = false; continue; }
    try { signal(record.pid, 'SIGKILL'); signalled.push(record); }
    catch (error) { if (error.code !== 'ESRCH') confirmed = false; }
  }
  return { confirmed, signalled };
}

export async function verifyStoppedProcesses(records, deadline, readIdentity = linuxIdentity) {
  const remaining = [];
  let complete = true;
  for (let index = 0; index < records.length; index += READ_BATCH) {
    if (Date.now() >= deadline) { remaining.push(...records.slice(index)); complete = false; break; }
    const batch = records.slice(index, index + READ_BATCH);
    const states = await Promise.allSettled(batch.map(record => readIdentity(record.pid)));
    for (let offset = 0; offset < batch.length; offset++) {
      const state = states[offset], record = batch[offset];
      if (state.status === 'rejected') { remaining.push(record); complete = false; }
      else if (sameIdentity(record, state.value) && state.value.state !== 'Z') remaining.push(record);
    }
  }
  return { remaining, complete };
}

export async function stopLinuxTree(root) {
  const deadline = Date.now() + 2200;
  const base = {
    cleanupScope: 'captured-processes', scopeCleanupConfirmed: false,
    treeCleanupConfirmed: false, capturedProcessCount: 0, processSnapshotComplete: false
  };
  // The root must still be the exact child observed immediately after spawn.
  // Without that anchor, numeric parent IDs cannot establish ownership.
  if (!root || !sameIdentity(root, await linuxIdentity(root.pid))) return base;
  let snapshot;
  try { snapshot = await snapshotProcesses(deadline - 1500); }
  catch { snapshot = { rows: new Map([[root.pid, root]]), complete: false }; }
  if (Date.now() >= deadline) return base;
  const currentRoot = await linuxIdentity(root.pid);
  if (!sameIdentity(root, currentRoot)) return base;
  snapshot.rows.set(root.pid, currentRoot);
  const children = new Map();
  for (const record of snapshot.rows.values()) {
    const siblings = children.get(record.parent) ?? [];
    siblings.push(record); children.set(record.parent, siblings);
  }
  const captured = [snapshot.rows.get(root.pid)], seen = new Set([root.pid]);
  for (let index = 0; index < captured.length; index++) {
    for (const child of children.get(captured[index].pid) ?? []) {
      if (!seen.has(child.pid)) { seen.add(child.pid); captured.push(child); }
    }
  }
  const stopped = await stopVerifiedProcesses(captured, linuxIdentity, (pid, name) => process.kill(pid, name), deadline - 500);
  let remaining = stopped.signalled;
  let verified = true;
  do {
    const check = await verifyStoppedProcesses(remaining, deadline);
    remaining = check.remaining;
    verified &&= check.complete;
    if (!verified || !remaining.length || Date.now() >= deadline) break;
    await delay(10);
  } while (true);
  // Even a complete snapshot cannot prove ownership of an earlier double-fork
  // that was reparented before capture. Never turn it into a whole-tree claim.
  return {
    ...base, scopeCleanupConfirmed: stopped.confirmed && verified && remaining.length === 0,
    capturedProcessCount: captured.length, processSnapshotComplete: snapshot.complete
  };
}
