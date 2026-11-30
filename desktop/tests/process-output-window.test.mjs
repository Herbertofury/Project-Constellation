import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {readManagedOutput} from '../src/process-manager.mjs';
const hash=value=>crypto.createHash('sha256').update(value).digest('hex');
async function fixture(t,data,status='finished'){
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'constellation-output-window-')),logPath=path.join(dir,'output.log');
  await fs.writeFile(logPath,data);t.after(()=>fs.rm(dir,{recursive:true,force:true}));
  return{id:'fixture',logPath,status,readBytes:0,exitCode:status==='finished'?0:null,writeQueue:Promise.resolve()};
}

test('bounded independent byte windows reconstruct a large Unicode log without consuming other readers',async t=>{
  const expected=Buffer.from('🙂héllo星: constellation output\n'.repeat(100003)),session=await fixture(t,expected);
  const shared=await readManagedOutput(session,{length:0});assert.ok(Buffer.byteLength(shared.output)<=262144);assert.equal(shared.has_more,true);const sharedCursor=session.readBytes;
  const chunks=[];let cursor=0,pages=0;
  for(;;){
    const page=await readManagedOutput(session,{byte_offset:cursor,max_bytes:65537,length:0});
    assert.equal(page.cursor_unit,'bytes');assert.equal(page.total_bytes,expected.length);assert.ok(Buffer.byteLength(page.output)<=65537);assert.ok(!page.output.includes('\ufffd'));assert.equal(page.next_offset,cursor+Buffer.byteLength(page.output));
    chunks.push(page.output);cursor=page.next_offset;pages++;assert.ok(pages<100);
    if(!page.has_more)break;
    assert.ok(page.output.length>0);
  }
  assert.ok(pages>40);assert.equal(cursor,expected.length);assert.equal(hash(chunks.join('')),hash(expected));assert.equal(session.readBytes,sharedCursor);
  const interleaved=await readManagedOutput(session,{byte_offset:0,max_bytes:4,length:0});assert.equal(interleaved.output,'🙂');assert.equal(interleaved.next_offset,4);assert.equal(session.readBytes,sharedCursor);
  const nextShared=await readManagedOutput(session,{length:0});assert.equal(nextShared.next_offset,sharedCursor+Buffer.byteLength(nextShared.output));assert.equal(nextShared.output,expected.subarray(sharedCursor,nextShared.next_offset).toString('utf8'));
});

test('a UTF-8 character spanning a live file tail remains pending until it is complete',async t=>{
  const glyph=Buffer.from('星'),session=await fixture(t,Buffer.concat([Buffer.from('ready:'),glyph.subarray(0,2)]),'running');
  const first=await readManagedOutput(session,{byte_offset:0,max_bytes:9,length:0});assert.equal(first.output,'ready:');assert.equal(first.next_offset,6);assert.equal(first.has_more,false);assert.equal(first.total_bytes,8);
  const pending=await readManagedOutput(session,{byte_offset:first.next_offset,max_bytes:4,length:0});assert.equal(pending.output,'');assert.equal(pending.next_offset,6);assert.equal(pending.has_more,false);
  await fs.appendFile(session.logPath,glyph.subarray(2));session.status='finished';session.exitCode=0;
  const final=await readManagedOutput(session,{byte_offset:pending.next_offset,max_bytes:4,length:0});assert.equal(final.output,'星');assert.equal(final.next_offset,9);assert.equal(final.has_more,false);
});

test('line limits compose with byte pagination, and invalid byte budgets cannot allocate unbounded buffers',async t=>{
  const session=await fixture(t,'one\r\ntwo\r\nthree\r\n');
  const first=await readManagedOutput(session,{byte_offset:0,length:1,max_bytes:16});assert.equal(first.output,'one\r\n');assert.equal(first.has_more,true);
  const next=await readManagedOutput(session,{byte_offset:first.next_offset,length:0,max_bytes:16});assert.equal(next.output,'two\r\nthree\r\n');assert.equal(next.has_more,false);
  const legacy=await readManagedOutput(session,{offset:-2,length:1});assert.equal(legacy.output,'three');assert.equal(legacy.cursor_unit,'lines');
  for(const max_bytes of[0,1,3,8*1024*1024+1,1.5,Infinity,NaN])await assert.rejects(readManagedOutput(session,{byte_offset:0,max_bytes}),/max_bytes/);
});
