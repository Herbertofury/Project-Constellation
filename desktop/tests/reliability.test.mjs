import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createToolHandler} from '../src/tools.mjs';
import {createRuntimeState} from '../src/state.mjs';
import {recoverProcesses,buildShellSpec,resolveWindowsPowerShell,parseWindowsDirectNativeInvocation} from '../src/process-manager.mjs';
import {CallLedger} from '../electron/call-ledger.cjs';
const root=await fs.mkdtemp(path.join(os.tmpdir(),'commander-regression-'));
const workspace=path.join(root,'workspace');await fs.mkdir(workspace);await fs.mkdir(path.join(root,'searches'));
const config={allowedRoots:[workspace],blockedCommands:[],enableShell:true,enableGuiAutomation:false,searchIgnore:[],defaultShell:process.platform==='win32'?'powershell':'/bin/bash'};
const state=createRuntimeState(root),call=createToolHandler({config,configPath:path.join(root,'config.json'),state});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const nodeCommand=code=>process.platform==='win32'?`& '${process.execPath.replaceAll("'","''")}' -e '${code.replaceAll("'","''")}'`:`'${process.execPath}' -e '${code.replaceAll("'","'\\''")}'`;
async function finish(id){let result,all='';for(let i=0;i<100;i++){result=await call('read_process_output',{session_id:id});all+=result.output;if(!['starting','running','stopping'].includes(result.status))return {...result,all};await sleep(30);}throw new Error('Process did not finish');}
await test('Windows PowerShell process wrapper prefers PowerShell 7 Standard argument passing and preserves source safely',()=>{const raw=`& 'C:\\Program Files\\nodejs\\node.exe' -e 'process.stdout.write("quoted");process.exit(7)'`;const script='C:\\Temp\\pc-command.ps1';const spec=buildShellSpec(raw,'pwsh','win32',script);assert.equal(spec.exe,'pwsh.exe');assert.ok(spec.args.includes('-File'));assert.ok(spec.args.includes(script));assert.doesNotMatch(spec.args.join(' '),/Invoke-Expression|-EncodedCommand/);assert.match(spec.scriptContent,/PSNativeCommandArgumentPassing='Standard'/);assert.match(spec.scriptContent,/process\.stdout\.write\("quoted"\)/);assert.match(spec.scriptContent,/exit \$pcExitCode/);assert.equal(spec.scriptPath,script);assert.equal(buildShellSpec(raw,'powershell.exe','win32',script).exe,'powershell.exe');assert.equal(resolveWindowsPowerShell('powershell',{Path:'C:\\Tools;C:\\Program Files\\PowerShell\\7'},candidate=>candidate.toLowerCase().endsWith('\\pwsh.exe')),'pwsh.exe');});
await test('Windows explicit native call bypass preserves embedded argv quotes byte-for-byte',()=>{const raw=`& 'C:\\Program Files\\nodejs\\node.exe' -e 'process.stdout.write("first");setTimeout(()=>process.stdout.write("second\\n"),250)'`;const spec=parseWindowsDirectNativeInvocation(raw);assert.deepEqual(spec,{exe:'C:\\Program Files\\nodejs\\node.exe',args:['-e','process.stdout.write("first");setTimeout(()=>process.stdout.write("second\\n"),250)'],direct:true});assert.equal(parseWindowsDirectNativeInvocation(`& 'C:\\Program Files\\nodejs\\node.exe' -e 'x' | Out-String`),null);assert.equal(parseWindowsDirectNativeInvocation(`& "$env:ProgramFiles\\node.exe" -e 'x'`),null);assert.equal(parseWindowsDirectNativeInvocation(`Write-Output 'x'`),null);});
await test('move onto same path never deletes source',async()=>{const p=path.join(workspace,'same.txt');await fs.writeFile(p,'safe');await call('move_file',{source:p,destination:p,overwrite:true});assert.equal(await fs.readFile(p,'utf8'),'safe');});
await test('directory self moves refuse exact child components before creating anything',async()=>{
 const source=path.join(workspace,'move-source');
 await fs.mkdir(source);
 const kept=path.join(source,'keep.txt');await fs.writeFile(kept,'preserve');
 for(const child of ['ordinary','..literal']){
  await assert.rejects(call('move_file',{source,destination:path.join(source,child,'nested','moved'),overwrite:true}),/Cannot move a directory into itself/);
  assert.deepEqual(await fs.readdir(source),['keep.txt']);
  assert.equal(await fs.readFile(kept,'utf8'),'preserve');
 }
 const sibling=path.join(workspace,'..valid-sibling');
 await call('move_file',{source,destination:sibling,overwrite:false});
 assert.equal(await fs.readFile(path.join(sibling,'keep.txt'),'utf8'),'preserve');
 await assert.rejects(fs.stat(source),{code:'ENOENT'});
});
await test('overwrite move retains old destination backup',async()=>{const a=path.join(workspace,'a.txt'),b=path.join(workspace,'b.txt');await fs.writeFile(a,'new');await fs.writeFile(b,'old');const result=await call('move_file',{source:a,destination:b,overwrite:true});assert.equal(await fs.readFile(b,'utf8'),'new');assert.equal(await fs.readFile(result.backup,'utf8'),'old');});
await test('symlink or junction cannot escape roots',async()=>{const outside=path.join(root,'outside');await fs.mkdir(outside);await fs.writeFile(path.join(outside,'secret.txt'),'fixture');await fs.symlink(outside,path.join(workspace,'link'),process.platform==='win32'?'junction':'dir');await assert.rejects(call('read_file',{path:path.join(workspace,'link','secret.txt')}),/outside allowed/);await assert.rejects(call('write_file',{path:path.join(workspace,'link','new.txt'),content:'denied'}),/outside allowed/);});
await test('30 simultaneous calls all recorded exactly once',async()=>{const before=JSON.parse(await fs.readFile(state.statsPath,'utf8')).totalCalls;await Promise.all(Array.from({length:30},()=>call('ping',{})));const after=JSON.parse(await fs.readFile(state.statsPath,'utf8')).totalCalls;assert.equal(after-before,30);});
await test('stale save is rejected without changing newer bytes',async()=>{const p=path.join(workspace,'conflict.txt');await fs.writeFile(p,'original');const opened=await call('read_file',{path:p,length:0});await fs.writeFile(p,'external update');await assert.rejects(call('write_file',{path:p,content:'stale',expected_sha256:opened.sha256}),/changed since/);assert.equal(await fs.readFile(p,'utf8'),'external update');});
await test('valid hash save returns verified hash',async()=>{const p=path.join(workspace,'save.txt');await fs.writeFile(p,'first');const opened=await call('read_file',{path:p});const saved=await call('write_file',{path:p,content:'second',expected_sha256:opened.sha256});assert.equal((await call('read_file',{path:p})).sha256,saved.sha256);});
await test('text edit refuses invalid UTF-8 and NUL without rewriting unrelated bytes',async()=>{
 for(const [name,original,error] of [
  ['invalid',Buffer.concat([Buffer.from('prefix FIND suffix '),Buffer.from([0xff]),Buffer.from('\r\n')]),/not valid UTF-8/],
  ['binary',Buffer.from('prefix FIND suffix \x00\r\n'),/Binary or UTF-16/],
 ]){
  const p=path.join(workspace,name+'.dat');
  await fs.writeFile(p,original);
  await assert.rejects(call('edit_block',{path:p,old_string:'FIND',new_string:'changed'}),error);
  assert.deepEqual(await fs.readFile(p),original);
 }
});
await test('valid block edit preserves UTF-8 BOM, CRLF and surrounding Unicode',async()=>{
 const p=path.join(workspace,'block-with-bom.txt');
 await fs.writeFile(p,'\uFEFFfirst\r\nsource FIND \u96ea\r\n','utf8');
 const read=await call('read_file',{path:p});
 const result=await call('edit_block',{path:p,old_string:'FIND',new_string:'changed',expected_sha256:read.sha256});
 assert.equal(result.replacements,1);
 assert.deepEqual(await fs.readFile(p),Buffer.from('\uFEFFfirst\r\nsource changed \u96ea\r\n','utf8'));
});
await test('verbatim text pages round trip exact Windows and mixed line endings',async()=>{
 const p=path.join(workspace,'verbatim.txt');
 const original='\uFEFFfirst\r\nsecond \u96ea\nthird\r\n';
 await fs.writeFile(p,original,'utf8');
 const normalized=await call('read_file',{path:p,length:0});
 const opts={path:p,preserve_line_endings:true};
 const first=await call('read_file',{...opts,length:2});
 const next=await call('read_file',{...opts,offset:first.next_offset,length:2});
 assert.equal(normalized.content,'\uFEFFfirst\nsecond \u96ea\nthird\n');
 assert.equal(first.content,'\uFEFFfirst\r\nsecond \u96ea\n');
 assert.equal(first.next_offset,2);
 assert.equal(first.content+next.content,original);
 assert.equal(next.next_offset,normalized.total_lines);
 assert.equal(first.sha256,normalized.sha256);
 assert.equal((await call('read_file',{...opts,offset:-2})).content,'third\r\n');
 assert.equal((await call('read_file',{...opts,length:0})).content,original);
 await call('edit_block',{path:p,old_string:first.content,new_string:'\uFEFFedited\r\nsecond \u96ea\n',expected_sha256:first.sha256});
 assert.deepEqual(await fs.readFile(p),Buffer.from('\uFEFFedited\r\nsecond \u96ea\nthird\r\n','utf8'));
});
await test('batch reads retain exact edit hashes and reject undecodable items individually',async()=>{
 const fixtures={
  valid:path.join(workspace,'batch-valid.txt'),
  invalid:path.join(workspace,'batch-malformed.dat'),
  binary:path.join(workspace,'batch-binary.dat'),
  outside:path.join(root,'outside','secret.txt'),
  second:path.join(workspace,'batch-second.txt')
 };
 const original='\uFEFFfirst\r\nsecond \u96ea\n';
 await fs.writeFile(fixtures.valid,original,'utf8');
 const malformed=Buffer.from([0x61,0xff,0x62]);
 const binary=Buffer.from([0x61,0x00,0x62]);
 await fs.writeFile(fixtures.invalid,malformed);
 await fs.writeFile(fixtures.binary,binary);
 await fs.writeFile(fixtures.second,'unrelated\r\n','utf8');
 const {files}=await call('read_multiple_files',{paths:Object.values(fixtures)});
 assert.deepEqual(files.map(entry=>entry.path),Object.values(fixtures));
 assert.match(files[1].error,/not valid UTF-8/);
 assert.match(files[2].error,/Binary or UTF-16/);
 assert.match(files[3].error,/outside allowed/);
 assert.ok(files.slice(1,4).every(entry=>!Object.hasOwn(entry,'content')));
 assert.equal(files[0].content,original);
 assert.equal(files[4].content,'unrelated\r\n');
 assert.equal(files[0].sha256,(await call('read_file',{path:fixtures.valid})).sha256);
 assert.equal(files[4].sha256,(await call('read_file',{path:fixtures.second})).sha256);
 await fs.appendFile(fixtures.valid,'external change');
 await assert.rejects(call('edit_block',{path:fixtures.valid,old_string:'first',new_string:'changed',expected_sha256:files[0].sha256}),/changed since/);
 assert.equal(await fs.readFile(fixtures.valid,'utf8'),original+'external change');
 assert.deepEqual(await fs.readFile(fixtures.invalid),malformed);
 assert.deepEqual(await fs.readFile(fixtures.binary),binary);
});
await test('scoped single reads withhold text and base64 when access stops during the read',async()=>{
 const p=path.join(workspace,'scope-single.txt');await fs.writeFile(p,'synthetic read');
 for(const encoding of ['utf8','base64']){
  let checks=0;
  await assert.rejects(call('read_file',{path:p,encoding},{owner:'browser:synthetic',canContinue:()=>{
   if(++checks===2)throw new Error('Read access stopped');
  }}),/Read access stopped/);
  assert.equal(checks,2);
 }
});
await test('a revoked scoped batch returns no partial content and does not evaluate later paths',async()=>{
 const first=path.join(workspace,'scope-batch-first.txt');
 const later=path.join(workspace,'scope-batch-later.txt');
 await fs.writeFile(first,'synthetic first');await fs.writeFile(later,'synthetic later');
 let checks=0,seenLater=0;
 const paths=[first,later];
 Object.defineProperty(paths,1,{get(){seenLater++;return later;}});
 await assert.rejects(call('read_multiple_files',{paths},{owner:'browser:synthetic',canContinue:()=>{
  if(++checks===2)throw new Error('Read access stopped');
 }}),/Read access stopped/);
 assert.equal(checks,2);assert.equal(seenLater,0);
 const allowed=await call('read_multiple_files',{paths:[first,later]},{owner:'browser:synthetic',canContinue:()=>{}});
 assert.equal(allowed.files.length,2);
 assert.deepEqual(allowed.files.map(row=>row.content),['synthetic first','synthetic later']);
});
await test('scoped reads recheck authorization after the execution audit without double-counting',async()=>{
 const p=path.join(workspace,'scope-audit.txt');await fs.writeFile(p,'synthetic late read');
 const before=JSON.parse(await fs.readFile(state.statsPath,'utf8')).totalCalls;
 let checks=0;
 await assert.rejects(call('read_file',{path:p},{owner:'browser:synthetic',canContinue:()=>{
  if(++checks===3)throw new Error('Read access stopped at delivery');
 }}),/Read access stopped at delivery/);
 assert.equal(checks,3);
 const after=JSON.parse(await fs.readFile(state.statsPath,'utf8')).totalCalls;
 assert.equal(after-before,1);
});
await test('empty edit match cannot corrupt file',async()=>{await assert.rejects(call('edit_block',{path:path.join(workspace,'save.txt'),old_string:'',new_string:'x'}),/cannot be empty/);});
await test('missing required arguments rejected before mutation',async()=>{await assert.rejects(call('write_file',{path:path.join(workspace,'oops')}),/required argument/);});
await test('invalid search regex fails immediately',async()=>{await assert.rejects(call('start_search',{path:workspace,query:'[',regex:true}),/regular expression/i);});
await test('bad cwd does not crash runtime',async()=>{await assert.rejects(call('start_process',{command:'echo test',cwd:path.join(workspace,'missing')}));assert.equal((await call('ping',{})).pong,true);});
await test('missing executable reports spawn failure without crash',async()=>{await assert.rejects(call('start_process',{command:'echo test',cwd:workspace,shell:path.join(workspace,'missing-shell')}),/Could not start/);assert.equal((await call('ping',{})).pong,true);});
await test('incremental output preserves partial lines',async()=>{const started=await call('start_process',{command:nodeCommand('process.stdout.write("first");setTimeout(()=>process.stdout.write("second\\n"),250)'),cwd:workspace});let first='';for(let i=0;i<50&&!first;i++){first+=(await call('read_process_output',{session_id:started.session_id})).output;if(!first)await sleep(20);}const remaining=await finish(started.session_id);assert.equal(first+remaining.all,'firstsecond\n');});
await test('large output flushed before terminal finished state',async()=>{const started=await call('start_process',{command:nodeCommand('process.stdout.write("x".repeat(150000))'),cwd:workspace});const result=await finish(started.session_id);assert.equal(result.all.length,150000);assert.equal(result.exit_code,0);});
await test('nonzero exit shown as failure',async()=>{const started=await call('start_process',{command:nodeCommand('process.exit(7)'),cwd:workspace});const result=await finish(started.session_id);assert.equal(result.status,'failed');assert.equal(result.exit_code,7);});
await test('timeout remains timed_out after process close',async()=>{const started=await call('start_process',{command:nodeCommand('setInterval(()=>{},1000)'),cwd:workspace,timeout_ms:100});const result=await finish(started.session_id);await sleep(120);assert.equal((await call('read_process_output',{session_id:started.session_id})).status,'timed_out');});
await test('Emergency Lock blocks file writes and commands',async()=>{config.emergencyLock=true;try{await assert.rejects(call('write_file',{path:path.join(workspace,'locked'),content:'no'}),/Emergency Lock/);await assert.rejects(call('start_process',{command:'echo no'}),/Emergency Lock/);assert.equal((await call('ping',{})).pong,true);}finally{config.emergencyLock=false;}});
await test('shell disabled gates process input and kill',async()=>{config.enableShell=false;try{await assert.rejects(call('kill_process',{pid:123456}),/disabled/);await assert.rejects(call('interact_with_process',{session_id:'x',input:'x'}),/disabled/);}finally{config.enableShell=true;}});
await test('process results recovered after application restart',async()=>{const recovered=createRuntimeState(root);await recoverProcesses(recovered);assert.ok(recovered.processes.size>=4);const entry=[...recovered.processes.values()].find(s=>s.exitCode===7);assert.ok(entry);assert.equal(entry.child,undefined);assert.equal(entry.pid,null);});
await test('one hundred duplicate calls execute once, including concurrent duplicates',async()=>{const ledger=new CallLedger(),session={nonce:'test-nonce',expiresAt:Date.now()+60000};let executions=0;const call={id:'test-id',nonce:session.nonce,tool:'write_file',args:{path:'fixture',content:'x'}};const outputs=await Promise.all(Array.from({length:100},()=>ledger.execute(session,call,async()=>{executions++;await sleep(10);return 'done';})));assert.equal(executions,1);assert.equal(outputs.length,100);assert.throws(()=>ledger.execute(session,{...call,args:{content:'changed'}},()=>{}),/reused/);});
await test('stale, absent, expired authorization never runs',()=>{const ledger=new CallLedger();const s={nonce:'good',expiresAt:Date.now()+1000};for(const nonce of ['',undefined,'old'])assert.throws(()=>ledger.execute(s,{id:'x',nonce,tool:'ping',args:{}},()=>assert.fail('ran')),/authorization/);assert.throws(()=>ledger.execute({...s,expiresAt:0},{id:'x',nonce:'good'},()=>{}),/expired/);});
await test('binary data cannot be silently rewritten by text editor',async()=>{const p=path.join(workspace,'binary.dat');await fs.writeFile(p,Buffer.from([0,255,0,2]));await assert.rejects(call('read_file',{path:p}),/Binary or UTF-16/);assert.equal((await call('read_file',{path:p,encoding:'base64'})).content,'AP8AAg==');});
await test('audit failure does not relabel a successful action as failure',async()=>{const old=state.callsPath;state.callsPath=workspace;try{assert.equal((await call('ping',{})).pong,true);assert.ok(state.auditError);}finally{state.callsPath=old;}});
await fs.rm(root,{recursive:true,force:true});
