import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {runRuntimeFeatureProof} from '../src/runtime-feature-proof.mjs';

test('shipping runtime proof executes real history workers, persisted SQLite and a managed PTY',async t=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'pc-runtime-proof-test-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const steps=[],result=await runRuntimeFeatureProof({temporaryParent:root,onStep:name=>steps.push(name)});
  assert.equal(result.ok,true,JSON.stringify(result));
  assert.deepEqual(result.sessionHistory.providers,['claude','codex','opencode2']);
  assert.equal(result.sessionHistory.sessions,3);assert.equal(result.sessionHistory.persistedAcrossRestart,true);
  assert.equal(result.sessionHistory.workerThread,true);assert.equal(result.sessionHistory.sqliteIntegrity,true);
  assert.equal(result.pty.stdinTTY,true);assert.equal(result.pty.stdoutTTY,true);assert.equal(result.pty.rawInput,true);
  assert.deepEqual(result.pty.resized,{cols:103,rows:35});assert.equal(result.pty.exitCode,0);
  assert.ok(steps.includes('history-reopened')&&steps.includes('pty-exited'));
  assert.deepEqual(result.cleanup,{workersClosed:true,processesClosed:true,temporaryDirectoryRemoved:true,errors:[]});
  assert.deepEqual(await fs.readdir(root),[],'only the owned temporary fixture is removed');
});

test('proof failure reaps its active terminal and history worker before removing owned fixtures',async t=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'pc-runtime-proof-failure-'));t.after(()=>fs.rm(root,{recursive:true,force:true}));
  await fs.writeFile(path.join(root,'keep-owner-file'),'preserve');
  const result=await runRuntimeFeatureProof({temporaryParent:root,onStep:name=>{if(name==='pty-ready')throw new Error('Injected proof failure');}});
  assert.equal(result.ok,false);assert.equal(result.error.stage,'pty-ready');assert.match(result.error.message,/Injected proof failure/);
  assert.deepEqual(result.cleanup,{workersClosed:true,processesClosed:true,temporaryDirectoryRemoved:true,errors:[]});
  assert.deepEqual(await fs.readdir(root),['keep-owner-file']);
  assert.equal(await fs.readFile(path.join(root,'keep-owner-file'),'utf8'),'preserve');
});
