import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {spawn, spawnSync} from 'node:child_process';
import {inflateRawSync} from 'node:zlib';
import {Writable} from 'node:stream';
import test from 'node:test';
import {writeExactGitSourceZip} from '../tools/source-archive.mjs';

process.env.TZ='UTC';
const epoch=1767323046;
const commitEnv={...process.env,GIT_AUTHOR_NAME:'Archive fixture',GIT_AUTHOR_EMAIL:'archive@example.invalid',GIT_COMMITTER_NAME:'Archive fixture',GIT_COMMITTER_EMAIL:'archive@example.invalid',GIT_AUTHOR_DATE:`@${epoch} +0000`,GIT_COMMITTER_DATE:`@${epoch} +0000`};
function git(root,args,{input,encoding='utf8'}={}){
  const result=spawnSync('git',args,{cwd:root,env:commitEnv,input,encoding,maxBuffer:16*1024*1024});
  assert.equal(result.status,0,`git ${args[0]}: ${result.stderr}`);return result.stdout;
}
function fixture(){
  const directory=fs.mkdtempSync(path.join(os.tmpdir(),'pc-source-roundtrip-'));
  const root=path.join(directory,'repo');fs.mkdirSync(root);git(root,['init','-q']);git(root,['config','core.autocrlf','false']);
  return {directory,root,target:path.join(directory,'source.zip'),dispose:()=>fs.rmSync(directory,{recursive:true,force:true})};
}
function commitFiles(root,files){
  for(const [name,bytes] of files){const file=path.join(root,name);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,bytes);}
  git(root,['add','--all']);
  if(files.has('script.sh'))git(root,['update-index','--chmod=+x','script.sh']);
  git(root,['commit','-qm','Archive parity fixture']);return git(root,['rev-parse','HEAD']).trim();
}
function zipEntries(file){
  const bytes=fs.readFileSync(file),eocd=bytes.lastIndexOf(Buffer.from([0x50,0x4b,0x05,0x06]));
  assert.ok(eocd>=0);let offset=bytes.readUInt32LE(eocd+16);const count=bytes.readUInt16LE(eocd+10),rows=[];
  for(let i=0;i<count;i++){
    assert.equal(bytes.readUInt32LE(offset),0x02014b50);
    const method=bytes.readUInt16LE(offset+10),time=bytes.readUInt16LE(offset+12),date=bytes.readUInt16LE(offset+14),size=bytes.readUInt32LE(offset+24),compressedSize=bytes.readUInt32LE(offset+20);
    const nameLength=bytes.readUInt16LE(offset+28),extraLength=bytes.readUInt16LE(offset+30),commentLength=bytes.readUInt16LE(offset+32),mode=bytes.readUInt32LE(offset+38)>>>16,local=bytes.readUInt32LE(offset+42);
    const name=new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(offset+46,offset+46+nameLength));
    assert.equal(bytes.readUInt32LE(local),0x04034b50);
    const start=local+30+bytes.readUInt16LE(local+26)+bytes.readUInt16LE(local+28),compressed=bytes.subarray(start,start+compressedSize);
    assert.ok([0,8].includes(method));const data=method===0?compressed:inflateRawSync(compressed);
    assert.equal(data.length,size);rows.push({name,data,mode,time,date});offset+=46+nameLength+extraLength+commentLength;
  }
  return rows;
}
const sourceStages=()=>fs.readdirSync(os.tmpdir()).filter(name=>name.startsWith(`project-constellation-source-${process.pid}-`)).sort();
const digest=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');

for (const zipBackend of process.platform === 'win32' ? ['portable'] : ['native', 'portable']) {
test(`${zipBackend}: real Git archive preserves every committed byte, order, mode and time despite attributes and a dirty worktree`,async()=>{
  const f=fixture();
  try{
    const binary=Buffer.alloc(2*1024*1024+37);for(let i=0;i<binary.length;i++)binary[i]=(i*73+19)%256;
    const files=new Map([
      ['.gitattributes',Buffer.from('* text eol=lf\ncrlf.txt -text\nbinary.bin -text\nexport-ignored.txt export-ignore\nexpanded.txt export-subst\n')],
      ['crlf.txt',Buffer.from('first\r\nsecond\r\n')],['unicode/雪 é.txt',Buffer.from('雪と星\n')],
      ['space folder/a b.txt',Buffer.from('spaces stay intact\n')],['duplicate-a.txt',Buffer.from('same blob\n')],['duplicate-b.txt',Buffer.from('same blob\n')],
      ['empty',Buffer.alloc(0)],['script.sh',Buffer.from('#!/bin/sh\nprintf "archive parity\\n"\n')],['binary.bin',binary],
      ['export-ignored.txt',Buffer.from('This committed file must remain in the source archive.\n')],['expanded.txt',Buffer.from('$Format:%H$\n')]
    ]);
    const commit=commitFiles(f.root,files);
    const first=await writeExactGitSourceZip({repoRoot:f.root,commit,target:f.target,zipBackend});
    assert.equal(first.files,files.size);assert.equal(first.sha256,digest(fs.readFileSync(f.target)));
    const rows=zipEntries(f.target),names=[...files.keys()].sort((a,b)=>a.localeCompare(b));
    assert.deepEqual(rows.map(row=>row.name),names,'all filenames retain the same exact sorted archive order');
    const time=(3<<11)|(4<<5)|3,date=((2026-1980)<<9)|(1<<5)|2;
    for(const row of rows){
      assert.deepEqual(row.data,files.get(row.name),`${row.name}: archive uses exact Git blob bytes`);
      assert.equal(row.time,time);assert.equal(row.date,date);
      assert.equal(row.mode&0o777,row.name==='script.sh'?0o755:0o644,row.name);
    }
    for(const name of files.keys())fs.writeFileSync(path.join(f.root,name),'dirty working copy');
    fs.chmodSync(path.join(f.root,'script.sh'),0o644);fs.writeFileSync(path.join(f.root,'untracked'),'not committed');
    const dirty=await writeExactGitSourceZip({repoRoot:f.root,commit,target:f.target,zipBackend});
    assert.equal(dirty.sha256,first.sha256,'dirty files, permissions and untracked content cannot alter the source ZIP');
    const original=fs.writeSync;let partialWrites=0;
    fs.writeSync=(descriptor,buffer,offset,length,position)=>{const take=Math.max(1,Math.floor(length/3));if(take<length)partialWrites++;return original(descriptor,buffer,offset,take,position);};
    try{
      const partial=await writeExactGitSourceZip({repoRoot:f.root,commit,target:f.target,zipBackend});
      assert.equal(partial.sha256,first.sha256,'short filesystem writes cannot truncate a blob');
    }finally{fs.writeSync=original;}
    assert.ok(partialWrites>files.size);
  }finally{f.dispose();}
});

}

test('invalid revisions and symlink/submodule/empty trees fail without replacing an existing archive',async()=>{
  const f=fixture();
  try{
    commitFiles(f.root,new Map([['payload',Buffer.from('payload\n')]]));fs.writeFileSync(f.target,'KEEP');
    for(const commit of ['does-not-exist','--help','HEAD:payload']){
      await assert.rejects(writeExactGitSourceZip({repoRoot:f.root,commit,target:f.target}));assert.equal(fs.readFileSync(f.target,'utf8'),'KEEP');
    }
    const blob=git(f.root,['hash-object','-w','--stdin'],{input:'../outside'}).trim(),head=git(f.root,['rev-parse','HEAD']).trim();
    for(const [mode,type,object,name] of [['120000','blob',blob,'link'],['160000','commit',head,'submodule']]){
      const tree=git(f.root,['mktree'],{input:`${mode} ${type} ${object}\t${name}\n`}).trim();
      const commit=git(f.root,['commit-tree',tree,'-m','Unsupported source entry']).trim();
      await assert.rejects(writeExactGitSourceZip({repoRoot:f.root,commit,target:f.target}),/Unsupported git (file mode|tree entry type)/);
    }
    const empty=git(f.root,['mktree'],{input:''}).trim(),commit=git(f.root,['commit-tree',empty,'-m','Empty']).trim();
    await assert.rejects(writeExactGitSourceZip({repoRoot:f.root,commit,target:f.target}),/contains no files/);
    assert.equal(fs.readFileSync(f.target,'utf8'),'KEEP');
  }finally{f.dispose();}
});

test('unsafe paths and invalid UTF-8 never reach the staging filesystem',async()=>{
  const f=fixture();
  try{
    const object=git(f.root,['hash-object','-w','--stdin'],{input:'payload'}).trim();
    for(const name of [Buffer.from('line\nbreak'),Buffer.from('back\\slash'),Buffer.from('a:b'),Buffer.from('-option'),Buffer.from([0xff,0x61])]){
      const input=Buffer.concat([Buffer.from(`100644 blob ${object}\t`),name,Buffer.from([0])]);
      const tree=git(f.root,['mktree','-z'],{input}).trim(),commit=git(f.root,['commit-tree',tree,'-m','Unsafe source filename']).trim();
      await assert.rejects(writeExactGitSourceZip({repoRoot:f.root,commit,target:f.target}),/Unsafe archive path|encoded data was not valid/);
      assert.equal(fs.existsSync(f.target),false);
    }
  }finally{f.dispose();}
});

test('batch corruption, truncation, child errors and write failures clean up while preserving the prior archive',async()=>{
  const f=fixture(),before=sourceStages(),payload=Buffer.from('payload\n');
  try{
    const commit=commitFiles(f.root,new Map([['payload',payload]]));
    const object=git(f.root,['rev-parse','HEAD:payload']).trim();
    const valid=Buffer.concat([Buffer.from(`${object} blob ${payload.length}\n`),payload,Buffer.from('\n')]);
    const cases=[
      ['truncated header',Buffer.from(object.slice(0,10)),0],
      ['oversized header',Buffer.from('a'.repeat(257)+'\n'),0],
      ['wrong identity',Buffer.from(`${'f'.repeat(40)} blob 0\n\n`),0],
      ['unsafe size',Buffer.from(`${object} blob 9007199254740992\n`),0],
      ['truncated blob',Buffer.from(`${object} blob 8\nabc`),0],
      ['bad terminator',Buffer.concat([valid.subarray(0,-1),Buffer.from('X')]),0],
      ['wrong body hash',Buffer.from(`${object} blob 8\nchanged\n\n`),0],
      ['extra output',Buffer.concat([valid,Buffer.from('unexpected')]),0],
      ['late child failure',valid,7],
      ['early child failure',Buffer.alloc(0),7]
    ];
    for(const [name,bytes,code] of cases){
      fs.writeFileSync(f.target,'KEEP');let child;
      const spawnBatch=root=>child=spawn(process.execPath,['-e',`process.stdin.once('data',()=>process.stdout.write(Buffer.from(${JSON.stringify(bytes.toString('base64'))},'base64'),()=>process.exit(${code})));`],{cwd:root,stdio:['pipe','pipe','pipe']});
      await assert.rejects(writeExactGitSourceZip({repoRoot:f.root,commit,target:f.target,spawnBatch}),undefined,name);
      assert.equal(fs.readFileSync(f.target,'utf8'),'KEEP',name);assert.deepEqual(sourceStages(),before,name);
      assert.ok(child.exitCode!==null||child.signalCode!==null,`${name}: child must be reaped before rejection`);
    }
    for(const zeroProgress of [false,true]){
      const original=fs.writeSync;
      fs.writeSync=()=>{if(zeroProgress)return 0;throw new Error('Injected disk write failure');};
      try{await assert.rejects(writeExactGitSourceZip({repoRoot:f.root,commit,target:f.target}),/write failure|complete git blob/);}
      finally{fs.writeSync=original;}
      assert.equal(fs.readFileSync(f.target,'utf8'),'KEEP');assert.deepEqual(sourceStages(),before);
    }
    assert.deepEqual(fs.readdirSync(f.directory).filter(name=>name.startsWith('.pc-source-')),[]);
  }finally{f.dispose();}
});

// The portable writer is also exercised on Linux so failure cleanup is not
// deferred to release packaging or dependent on the local Windows code page.
test('portable ZIP write failures close their input and preserve the previous archive',async()=>{
  const f=fixture(),before=sourceStages();
  try{
    const commit=commitFiles(f.root,new Map([['unicode/雪 é.txt',Buffer.alloc(2*1024*1024,7)]]));
    fs.writeFileSync(f.target,'KEEP');
    const original=fs.createWriteStream,originalRead=fs.createReadStream,readers=[];
    fs.createReadStream=(...args)=>{const reader=originalRead(...args);readers.push(reader);return reader;};
    fs.createWriteStream=()=>new Writable({write(_chunk,_encoding,callback){callback(new Error('Injected ZIP output failure'));}});
    try{await assert.rejects(writeExactGitSourceZip({repoRoot:f.root,commit,target:f.target,zipBackend:'portable'}),/Injected ZIP output failure/);}
    finally{fs.createWriteStream=original;fs.createReadStream=originalRead;}
    assert.ok(readers.length>0);assert.ok(readers.every(reader=>reader.closed),'every opened input is closed before rejection');
    assert.equal(fs.readFileSync(f.target,'utf8'),'KEEP');assert.deepEqual(sourceStages(),before);
    assert.deepEqual(fs.readdirSync(f.directory).filter(name=>name.startsWith('.pc-source-')),[]);
  }finally{f.dispose();}
});

test('portable ZIP waits for earlier slow-closing input handles before source cleanup',async()=>{
  const f=fixture(),readers=[];
  try{
    const commit=commitFiles(f.root,new Map([['a.txt',Buffer.from('first')],['b.txt',Buffer.from('second')]]));
    const original=fs.createReadStream;
    fs.createReadStream=(...args)=>{
      const reader=original(...args);
      if(readers.length===0){
        const destroy=reader._destroy;
        reader._destroy=function(error,callback){setTimeout(()=>destroy.call(this,error,callback),150);};
      }
      readers.push(reader);return reader;
    };
    try{await writeExactGitSourceZip({repoRoot:f.root,commit,target:f.target,zipBackend:'portable'});}
    finally{fs.createReadStream=original;}
    assert.equal(readers.length,2);
    assert.ok(readers.every(reader=>reader.closed),'all input handles, including earlier slow closures, finish before return');
    assert.deepEqual(zipEntries(f.target).map(row=>row.data.toString()),['first','second']);
  }finally{f.dispose();}
});
