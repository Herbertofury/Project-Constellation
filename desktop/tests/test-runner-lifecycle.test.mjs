import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
const execute=promisify(execFile),entry=fileURLToPath(new URL('../scripts/run-node-tests.mjs',import.meta.url));

test('the actual test-file supervisor fails a passing test with a leaked handle and names its file',{timeout:15000},async t=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'constellation-test-deadline-'));
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const leak=path.join(root,'deliberate-retained-handle.test.mjs'),clean=path.join(root,'clean.test.mjs');
  await fs.writeFile(leak,'import test from "node:test";test("assertion passes but fixture retains interval",()=>{setInterval(()=>{},1000);});\n');
  await fs.writeFile(clean,'import test from "node:test";test("clean fixture",()=>{});\n');
  let failed;
  try{await execute(process.execPath,[entry,'--timeout-ms=2500','--concurrency=2',leak,clean],{cwd:root,timeout:11000,maxBuffer:100000});}
  catch(error){failed=error;}
  assert.ok(failed,'a leaked file must fail the gate');assert.equal(failed.code,1);assert.equal(failed.signal,null);assert.equal(failed.killed,false,'the outer safety timeout must not be responsible for ending the test');
  assert.match(failed.stdout,/assertion passes but fixture retains interval/);
  assert.match(failed.stdout,/FAIL deliberate-retained-handle\.test\.mjs: file process exceeded2500ms|FAIL deliberate-retained-handle\.test\.mjs: file process exceeded 2500ms/);
  assert.match(failed.stdout,/supervisor exit observed/);assert.match(failed.stdout,/PASS clean\.test\.mjs/);
});
