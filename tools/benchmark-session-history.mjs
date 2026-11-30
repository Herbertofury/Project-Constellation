// Complete synthetic indexing/query workload. No owner transcripts or credentials.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {SessionHistoryService} from '../desktop/src/session-history/service.mjs';

const root=path.resolve(process.argv[2]||'build/session-history-workload');
const count=Number(process.argv[3]||500);
if(!Number.isInteger(count)||count<1||count>10000)throw new Error('Workload session count must be 1–10000.');
await fs.mkdir(root,{recursive:true});
const owned=await fs.mkdtemp(path.join(root,'run-')),source=path.join(owned,'claude'),workspace=path.join(owned,'project');
const sourceKeys=['codebuddyProjectsDir','qoderProjectsDir','codexSessionsDir','antigravityBrainDir','antigravityAppHome','antigravityChatBrainDir','copilotSessionsDir','cursorProjectsDir','opencodeStorageDir','zcodeDbPath','grokSessionsDir','devinTranscriptsDir','hermesHome','rovoSessionsDir','openclawStateDir','openclawLegacyStateDir','piSessionsDir','ompSessionsDir','primeAgentSessionsDir','droidSessionsDir','droidProjectsDir','clineSessionsDir','kimiSessionsDir','museSessionsDir','jcodeSessionsDir','kiroSessionsDir'];
const roots=Object.fromEntries(sourceKeys.map(key=>[key,path.join(owned,'empty',key)]));
Object.assign(roots,{claudeProjectsDir:source,additionalCodexSessionsDirs:[],claudeProfileProjectsDirs:[],opencodeDbPaths:[],opencodeAccountDataDirs:[],wslHomeDirs:[]});
await fs.mkdir(path.join(source,'project'),{recursive:true});await fs.mkdir(workspace);
const config={deviceName:'synthetic-workload',allowedRoots:[owned],enableShell:false,defaultShell:process.platform==='win32'?'powershell':'/bin/bash',sessionHistory:{enabled:false,historyDays:null,roots}};
let service;
const report={schema:'constellation-session-history-workload-v1',count,messagesPerSession:10,node:process.version,platform:process.platform,prewarming:false,queries:[]};
try{
  for(let id=0;id<count;id++){
    const rows=[];
    for(let message=0;message<10;message++)rows.push({type:message%2?'assistant':'user',sessionId:`workload-${id}`,uuid:`workload-${id}-${message}`,cwd:workspace,timestamp:new Date(1796040000000+id*1000+message).toISOString(),message:{role:message%2?'assistant':'user',content:`Project constellation indexing evidence topic${id%25} session${id} turn${message}. Unicode 星 λ café. Preserve the full source and result inventory.`}});
    await fs.writeFile(path.join(source,'project',`workload-${id}.jsonl`),rows.map(row=>JSON.stringify(row)).join('\n')+'\n');
  }
  // Source creation is reported separately from application indexing. No index
  // exists before the measured configure/startup call below.
  const start=performance.now();service=new SessionHistoryService({baseDir:path.join(owned,'state'),config});
  const status=await service.configure({enabled:true});report.coldIndexMs=performance.now()-start;report.indexed=status;
  const all=[];let offset=0;
  do{const page=await service.list({limit:100,offset});all.push(...page.sessions);if(!page.hasMore)break;offset=page.nextOffset;}while(true);
  if(all.length!==count)throw new Error(`Incomplete inventory: ${all.length}/${count}`);
  for(let i=0;i<25;i++){
    const query=`topic${i}`,at=performance.now();let cursor,ids=[];
    do{const found=await service.search({query,limit:50,...(cursor?{cursor}:{})});if(found.kind!=='results')throw new Error(`Query failed: ${found.kind}`);ids.push(...found.hits.map(hit=>hit.sessionId));cursor=found.page?.cursor;if(!found.page?.hasMore)break;}while(true);
    const expected=Array.from({length:count},(_,id)=>id).filter(id=>id%25===i).map(id=>`workload-${id}`).sort();
    if(JSON.stringify(ids.slice().sort())!==JSON.stringify(expected))throw new Error(`Query lost or duplicated sessions for ${query}`);
    report.queries.push({query,milliseconds:performance.now()-at,count:ids.length,resultSha256:crypto.createHash('sha256').update(JSON.stringify(ids.slice().sort())).digest('hex')});
  }
  await service.close();service=null;
  const restart=performance.now();service=new SessionHistoryService({baseDir:path.join(owned,'state'),config});
  const reopened=await service.list({limit:1});report.persistedRestartMs=performance.now()-restart;if(reopened.total!==count)throw new Error('Persistent index inventory changed.');
  report.sourceInventorySha256=crypto.createHash('sha256').update(JSON.stringify(all.map(row=>row.sessionId).sort())).digest('hex');report.complete=true;
  console.log(JSON.stringify(report,null,2));
}finally{await service?.close();await fs.rm(owned,{recursive:true,force:true});}
