/** Real runtime acceptance, imported only by the Electron TEST_MODE smoke. */
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {SessionHistoryService} from './session-history/service.mjs';
import {startManagedProcess,readManagedOutput,interactManagedProcess,stopManagedProcess} from './process-manager.mjs';

const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const shellQuote=value=>`'${String(value).replaceAll("'","'\\''")}'`;
const requireProof=(condition,message)=>{if(!condition)throw new Error(message);};
const markers={claude:'constellationclaudeproof',codex:'constellationcodexproof',opencode2:'constellationsqliteproof'};
function isolatedRoots(root){
  const keys=['claudeProjectsDir','codebuddyProjectsDir','qoderProjectsDir','codexSessionsDir','antigravityBrainDir','antigravityAppHome','antigravityChatBrainDir','copilotSessionsDir','cursorProjectsDir','opencodeStorageDir','zcodeDbPath','grokSessionsDir','devinTranscriptsDir','hermesHome','rovoSessionsDir','openclawStateDir','openclawLegacyStateDir','piSessionsDir','ompSessionsDir','primeAgentSessionsDir','droidSessionsDir','droidProjectsDir','clineSessionsDir','kimiSessionsDir','museSessionsDir','jcodeSessionsDir','kiroSessionsDir'];
  return {...Object.fromEntries(keys.map(key=>[key,path.join(root,key)])),additionalCodexSessionsDirs:[],claudeProfileProjectsDirs:[],wslHomeDirs:[],opencodeDbPaths:[],opencodeAccountDataDirs:[]};
}
async function jsonl(file,records){await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(file,records.map(row=>JSON.stringify(row)).join('\n')+'\n');}
async function writeHistories(root,workspace){
  const roots=isolatedRoots(path.join(root,'sources')),at='2026-11-30T12:00:00.000Z';
  await jsonl(path.join(roots.claudeProjectsDir,'project','runtime-claude.jsonl'),['user','assistant'].map((role,index)=>({type:role,uuid:`runtime-claude-${index}`,sessionId:'runtime-claude',cwd:workspace,timestamp:at,message:{role,content:role==='user'?`${markers.claude} Unicode 星`:'Runtime fixture answer.'}})));
  await jsonl(path.join(roots.codexSessionsDir,'2026','11','30','rollout-runtime-codex.jsonl'),[
    {type:'session_meta',timestamp:at,payload:{id:'runtime-codex',cwd:workspace,model_provider:'openai'}},
    {type:'response_item',timestamp:at,payload:{type:'message',role:'user',content:[{type:'input_text',text:`${markers.codex} Unicode λ`}]}},
    {type:'response_item',timestamp:at,payload:{type:'message',role:'assistant',content:[{type:'output_text',text:'Runtime fixture answer.'}]}}
  ]);
  const database=path.join(root,'opencode-next.db'),db=new DatabaseSync(database);
  try{
    db.exec('CREATE TABLE session_v2 (id TEXT PRIMARY KEY,project_id TEXT NOT NULL,parent_id TEXT,slug TEXT NOT NULL,directory TEXT NOT NULL,title TEXT,version TEXT NOT NULL,time_created INTEGER NOT NULL,time_updated INTEGER NOT NULL,time_archived INTEGER); CREATE TABLE session_message (id TEXT PRIMARY KEY,session_id TEXT NOT NULL,type TEXT NOT NULL,seq INTEGER NOT NULL,time_created INTEGER NOT NULL,time_updated INTEGER NOT NULL,data TEXT NOT NULL);');
    db.prepare("INSERT INTO session_v2 VALUES ('runtime-oc2','project',NULL,'runtime',?,'Runtime SQLite fixture','0.0.0-next-1',1796040000000,1796040001000,NULL)").run(workspace);
    db.prepare("INSERT INTO session_message VALUES ('runtime-message','runtime-oc2','user',1,1796040000000,1796040001000,?)").run(JSON.stringify({id:'runtime-message',type:'user',text:`${markers.opencode2} SQLite 星`,time:{created:1796040000000}}));
  }finally{db.close();}
  roots.opencodeDbPaths=[database];return roots;
}

function windowsTerminalProbe(){
  return `$ErrorActionPreference='Stop'
[Console]::InputEncoding=[System.Text.UTF8Encoding]::new($false)
[Console]::OutputEncoding=[System.Text.UTF8Encoding]::new($false)
$pcInputRedirected=[Console]::IsInputRedirected
$pcOutputRedirected=[Console]::IsOutputRedirected
[Console]::WriteLine(('PC_PS_REDIRECTED:{0},{1}' -f $pcInputRedirected.ToString().ToLowerInvariant(),$pcOutputRedirected.ToString().ToLowerInvariant()))
function PcSize { [Console]::WriteLine(('PC_SIZE:{0}x{1}' -f [Console]::WindowWidth,[Console]::WindowHeight)) }
PcSize
[Console]::WriteLine('PC_READY')
$pcReceived=[System.Text.StringBuilder]::new()
while($true){
  $pcKey=[Console]::ReadKey($true)
  if([int]$pcKey.KeyChar -eq 4){[Console]::WriteLine('PC_END:✓星');break}
  if([int]$pcKey.KeyChar -eq 18){PcSize;continue}
  [void]$pcReceived.Append($pcKey.KeyChar)
  if($pcReceived.ToString() -eq 'héllo星'){[Console]::WriteLine('PC_INPUT:héllo星')}
}`;
}

async function terminalCommand(root){
  if(process.platform==='win32')return {command:windowsTerminalProbe(),shell:'powershell'};
  const script=path.join(root,'terminal-probe.cjs');
  await fs.writeFile(script,`process.stdin.setRawMode(true);
process.stdin.setEncoding('utf8');
console.log('PC_TTY:'+Boolean(process.stdin.isTTY)+','+Boolean(process.stdout.isTTY));
const size=()=>console.log('PC_SIZE:'+process.stdout.columns+'x'+process.stdout.rows);
process.stdout.on('resize',size);
size();console.log('PC_READY');
let received='';
process.stdin.on('data',value=>{for(const ch of value){if(ch==='\\u0004'){console.log('PC_END:✓星');process.exit(0)}else if(ch==='\\u0012'){size()}else{received+=ch;if(received==='héllo星')console.log('PC_INPUT:héllo星')}}});
`);
  // A packaged Electron executable must run this owned fixture as Node, not
  // start a second GUI instance. The environment applies only to this child.
  return {command:`${process.versions.electron?'ELECTRON_RUN_AS_NODE=1 ':''}${shellQuote(process.execPath)} ${shellQuote(script)}`};
}

export async function runRuntimeFeatureProof({temporaryParent=os.tmpdir(),timeoutMs=30000,onStep=()=>{}}={}){
  if(process.versions.electron&&process.env.CONSTELLATION_ELECTRON_SMOKE!=='1')throw new Error('Electron runtime proof is available only in TEST_MODE.');
  if(!Number.isFinite(timeoutMs)||timeoutMs<=0)throw new Error('Runtime proof timeout must be positive.');
  const start=Date.now(),end=start+timeoutMs,services=[];
  const report={ok:false,runtime:{platform:process.platform,node:process.versions.node,electron:process.versions.electron||null},sessionHistory:null,pty:null,cleanup:null};
  let root,state,stage='setup';
  async function bounded(operation,label){
    const remaining=end-Date.now();if(remaining<=0)throw new Error(`Runtime proof timed out at ${label}.`);
    let timer;
    try{return await Promise.race([operation(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(`Runtime proof timed out at ${label}.`)),remaining);})]);}
    finally{clearTimeout(timer);}
  }
  async function step(name,detail={}){stage=name;await bounded(()=>Promise.resolve(onStep(name,detail)),name);}
  async function outputUntil(session,pattern){
    return bounded(async()=>{
      while(Date.now()<end){
        const current=await readManagedOutput(session,{byte_offset:0,length:0});
        if(pattern.test(current.output))return current.output;
        if(session.finishedAt)throw new Error(`Terminal exited before ${pattern}: ${current.output}`);
        await delay(25);
      }
      throw new Error(`Terminal did not produce ${pattern}.`);
    },`terminal output ${pattern}`);
  }
  try{
    await fs.mkdir(temporaryParent,{recursive:true});root=await fs.mkdtemp(path.join(temporaryParent,'constellation-runtime-proof-'));
    const workspace=path.join(root,'workspace'),baseDir=path.join(root,'state'),configFile=path.join(root,'settings.json');
    await fs.mkdir(workspace);const roots=await writeHistories(root,workspace);
    const config={deviceId:'runtime-proof',allowedRoots:[root],enableShell:true,blockedCommands:[],defaultShell:process.platform==='win32'?'powershell':'/bin/bash',sessionHistory:{enabled:false,historyDays:null,roots}};
    await step('fixtures-created',{providers:3});
    const service=new SessionHistoryService({baseDir,config,saveConfig:()=>fs.writeFile(configFile,JSON.stringify(config))});services.push(service);
    const indexed=await bounded(()=>service.configure({enabled:true}),'session index');
    requireProof(service.worker?.threadId>0,'Session index did not use its real worker.');
    const listing=await bounded(()=>service.list(),'session catalog');
    requireProof(listing.sessions.length===3,'Synthetic session catalog did not preserve all three providers.');
    const providers=listing.sessions.map(row=>row.agent).sort();
    requireProof(JSON.stringify(providers)===JSON.stringify(['claude','codex','opencode2']),'Session provider discovery mismatch.');
    const ids={};
    for(const [agent,query]of Object.entries(markers)){
      const found=await bounded(()=>service.search({query,scope:'conversation',agents:[agent],limit:20}),`${agent} search`);
      requireProof(found.kind==='results'&&found.hits.length===1,`${agent} search did not return its actual indexed session.`);
      const hit=found.hits[0];ids[agent]=hit.id;
      requireProof(hit.evidence?.snippet?.includes(`[[${query}]]`),`${agent} snippet did not highlight the indexed match.`);
      const details=await bounded(()=>service.details({id:hit.id}),`${agent} detail`);
      requireProof(details.firstPrompt?.includes(query),`${agent} source prompt did not survive native parsing.`);
    }
    await step('history-indexed',{providers,messagesIndexed:indexed.messagesIndexed,worker:true});
    await bounded(()=>service.close(),'first history worker shutdown');
    requireProof(service.worker===null&&service.pending.size===0,'First history worker did not close.');
    const indexFile=path.join(baseDir,'session-history','session-search.sqlite');
    requireProof((await fs.stat(indexFile)).size>0,'Session index was not persisted.');
    const index=new DatabaseSync(indexFile,{readOnly:true});let persistedSessions;
    try{
      requireProof(index.prepare('PRAGMA quick_check').get().quick_check==='ok','Persisted SQLite integrity check failed.');
      persistedSessions=Number(index.prepare('SELECT count(*) AS count FROM sessions').get().count);
      requireProof(persistedSessions===3,'Persisted SQLite session inventory changed.');
    }finally{index.close();}
    const restoredConfig=JSON.parse(await fs.readFile(configFile,'utf8'));
    const reopened=new SessionHistoryService({baseDir,config:restoredConfig});services.push(reopened);
    for(const [agent,query]of Object.entries(markers)){
      const found=await bounded(()=>reopened.search({query,scope:'conversation',agents:[agent],limit:20}),`${agent} persisted search`);
      requireProof(found.kind==='results'&&found.hits.length===1&&found.hits[0].id===ids[agent],`${agent} persisted result did not reopen with the same identity.`);
    }
    report.sessionHistory={ok:true,providers,sessions:persistedSessions,messagesIndexed:indexed.messagesIndexed,workerThread:true,sqliteIntegrity:true,snippetsVerified:true,firstPromptsVerified:true,persistedAcrossRestart:true};
    await step('history-reopened',{sessions:persistedSessions});

    state={baseDir:path.join(root,'terminal-state'),processes:new Map()};
    const command=await terminalCommand(root);
    const started=await bounded(()=>startManagedProcess({...command,cwd:workspace,timeout_ms:timeoutMs},config,state,null,{pty:true,cols:91,rows:27}),'PTY launch');
    requireProof(started.terminal===true,'Managed process did not launch through the PTY backend.');
    const session=state.processes.get(started.session_id);
    const ready=await outputUntil(session,/PC_READY/);
    requireProof(ready.includes(process.platform==='win32'?'PC_PS_REDIRECTED:false,false':'PC_TTY:true,true'),'Terminal input/output are redirected instead of attached to a real console.');
    requireProof(ready.includes('PC_SIZE:91x27'),'Initial terminal dimensions were not applied.');
    await step('pty-ready',{terminal:true,stdinTTY:true,stdoutTTY:true});
    await bounded(()=>interactManagedProcess(session,{input:'',raw:true,read:false,cols:103,rows:35}),'PTY resize');
    await bounded(()=>interactManagedProcess(session,{input:'\x12',raw:true,read:false}),'PTY resize query');
    await outputUntil(session,/PC_SIZE:103x35/);await step('pty-resized',{cols:103,rows:35});
    await bounded(()=>interactManagedProcess(session,{input:'héllo星',raw:true,read:false}),'PTY raw Unicode input');
    await outputUntil(session,/PC_INPUT:héllo星/);await step('pty-input',{raw:true,unicode:true});
    await bounded(()=>interactManagedProcess(session,{input:'\x04',raw:true,read:false}),'PTY completion input');
    await bounded(()=>session.closed,'PTY exit and durable output');
    requireProof(session.status==='finished'&&session.exitCode===0,'PTY did not finish successfully.');
    const log=await fs.readFile(session.logPath,'utf8'),metadata=JSON.parse(await fs.readFile(session.metaPath,'utf8'));
    requireProof(log.includes('PC_END:✓星')&&metadata.terminal===true&&metadata.exitCode===0,'Terminal output or completion metadata was not durably preserved.');
    report.pty={ok:true,stdinTTY:true,stdoutTTY:true,PSConsoleIsInputRedirected:process.platform==='win32'?false:null,initial:{cols:91,rows:27},resized:{cols:103,rows:35},rawInput:true,unicodeInput:true,unicodeOutput:true,durableOutput:true,exitCode:0};
    await step('pty-exited',{exitCode:0});report.ok=true;
  }catch(error){report.error={stage,message:String(error?.message||error)};}
  finally{
    const errors=[];
    for(const service of services){
      try{
        // Cancel an outstanding configure/refresh before close waits for its
        // transition. A failed native reader must not leave a worker behind.
        await service.stopWorker();await service.close();
        requireProof(service.worker===null&&service.pending.size===0,'History worker cleanup was incomplete.');
      }catch(error){errors.push(`history: ${error.message}`);}
    }
    for(const session of state?.processes.values()||[]){
      try{await stopManagedProcess(session);requireProof(Boolean(session.finishedAt),'Owned terminal exit was not confirmed.');}
      catch(error){errors.push(`terminal: ${error.message}`);}
    }
    let removed=!root;
    if(root&&!errors.length){
      try{await fs.rm(root,{recursive:true,force:true,maxRetries:5,retryDelay:50});removed=true;}
      catch(error){errors.push(`fixtures: ${error.message}`);}
    }
    report.cleanup={workersClosed:services.every(service=>service.worker===null&&service.pending.size===0),processesClosed:[...state?.processes.values()||[]].every(session=>Boolean(session.finishedAt)),temporaryDirectoryRemoved:removed,errors};
    report.ok=report.ok&&removed&&errors.length===0;report.durationMs=Date.now()-start;
  }
  return report;
}
