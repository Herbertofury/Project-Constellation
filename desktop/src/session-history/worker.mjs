import {parentPort,setEnvironmentData} from 'node:worker_threads';
import {watch} from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import {parseWslPath,validateSessionRoot,materializeWslReaders,prepareWslSqliteReaders,createWslResumeLaunch,wrapWslResumeCommand,startWslWatchers} from './wsl-runtime.mjs';
const require=createRequire(import.meta.url);
let engine,settings,hostId,directory,policy,shell,store,queryEngine,unregister;
let roots={},known=new Map(),sessions=[],issues=[],scannedAt=null,refreshing=null,previousRoots,dirty=false,watchTimer=null;
let watchers=[],watchFailures=[],wslReaders,wslIssues=[],closing=false;
let progress={phase:'idle',filesIndexed:0,filesDue:0,filesFailed:0,messagesIndexed:0,sessionsByAgent:{},degradedRoots:[],lastReconcileAt:null,lastSweepCompletedAt:null,generation:0};
const identity=session=>'session_'+crypto.createHash('sha256').update([hostId,session.agent,session.sessionId,session.filePath].join('\0')).digest('hex').slice(0,40);
const allowed=value=>validateSessionRoot(value,policy);
const wsl=value=>process.platform==='win32'?parseWslPath(value):null;
async function sourceStat(value){const target=allowed(value);return wsl(target)?engine.wslGatedStat(target,'exact'):fs.stat(target);}
function projectPath(session){const source=wsl(physicalPath(session));return source&&session.cwd?.startsWith('/')?`\\\\wsl.localhost\\${source.distro}${session.cwd.replaceAll('/','\\')}`:session.cwd;}
async function prepareWsl(){
  if(process.platform!=='win32')return;
  const configured=Object.values(settings.roots||{}).flat().some(value=>parseWslPath(value));if(!configured)return;
  wslReaders??=await materializeWslReaders(directory);
  setEnvironmentData('constellation-session-wsl-fs-helper',wslReaders.filesystem);
  roots.wslOpenCodeReaders=await prepareWslSqliteReaders({roots:settings.roots||{},allowedRoots:policy.allowedRoots,directory,readers:wslReaders});
  wslIssues=roots.wslOpenCodeReaders.filter(entry=>entry.error).map(entry=>({root:`WSL: ${entry.distro}`,reason:entry.error}));
}
function counts(){
  if(store){const c=store.stateCounts();progress={...progress,filesIndexed:c.current,filesDue:c.due,filesFailed:c.failed,messagesIndexed:c.messages,sessionsByAgent:c.sessionsByAgent,generation:queryEngine.generation()};}
  return {...progress,enabled:settings?.enabled===true,hostId};
}
function publish(){parentPort.postMessage({event:'status',status:counts()});}
function remember(session){const id=identity(session);known.set(id,session);return id;}
function publicSession(session,{presence='present'}={}){
  const id=remember(session);
  let logPath=engine.aiVaultSessionLogFilePath(session);if(logPath){try{logPath=allowed(logPath);}catch{logPath=null;}}
  return {...session,id,hostId,logPath,sourcePresence:presence,canResume:presence==='present'&&engine.isAiVaultSessionResumableContent({...session,previewMessages:session.previewMessages||[]}),project:session.cwd?path.basename(session.cwd):null,sourceVerifiedAt:scannedAt};
}
function cutoff(){return settings.historyDays===null?null:Date.now()-settings.historyDays*86400000;}
function ensureIndex(){
  if(!settings.enabled)return false;
  if(!store){store=new engine.SessionSearchStore(path.join(directory,'session-search.sqlite'),error=>{progress={...progress,phase:'degraded',degradedRoots:[...progress.degradedRoots,{reason:String(error.message||error)}]};});store.setRetentionCutoffMs(cutoff());unregister=engine.registerSessionSearchIndexConsumer(store);queryEngine=new engine.SessionSearchEngine(store.connection,{retentionCutoffMs:cutoff()});pruneForbiddenRows();}
  return true;
}
function pruneForbiddenRows(){
  if(!store)return;
  // Cached text loses visibility with its source permission. Revocation applies
  // to existing indexes as well as new reads, including renamed symlink targets.
  const rows=store.connection.prepare('SELECT s.agent,s.file_path AS filePath,f.path AS candidatePath FROM files AS f JOIN sessions AS s ON s.id=f.session_row_id').all();
  for(const row of rows){try{allowed(physicalPath(row));}catch{store.removeFile(row.candidatePath);}}
}
function closeIndex(){unregister?.();unregister=null;store?.close();store=null;queryEngine=null;}
async function refresh(){
  if(!settings.enabled)return {kind:'unavailable',reason:'disabled',hostId};
  if(refreshing){dirty=true;return refreshing;}
  ensureIndex();progress.phase='indexing';publish();
  refreshing=(async()=>{
    await prepareWsl();
    const read=await engine.runSessionSearchPass({store,roots,full:true,recentPerAgent:12,previousRootsWithFiles:previousRoots,listings:new engine.SessionSearchDirectoryListings()});
    if(!read.completed)throw new Error('Session index pass did not complete');
    previousRoots=read.rootsWithFiles;
    const listing=await engine.scanAiVaultSessions({...roots,unlimited:true});
    // A proven refresh replaces the catalog; failed root details remain visible in issues.
    sessions=listing.sessions;issues=listing.issues;scannedAt=listing.scannedAt;known=new Map(sessions.map(s=>[identity(s),s]));
    progress={...progress,phase:read.degradedRoots.length||wslIssues.length||store.stateCounts().failed?'degraded':'current',degradedRoots:[...read.degradedRoots,...wslIssues,...watchFailures],lastReconcileAt:Date.now(),lastSweepCompletedAt:read.outOfTime?progress.lastSweepCompletedAt:Date.now(),filesDue:read.left};
    await installWatchers();publish();return counts();
  })().catch(error=>{progress={...progress,phase:'degraded',degradedRoots:[...progress.degradedRoots,{reason:String(error.message||error)}]};publish();throw error;}).finally(()=>{
    refreshing=null;
    if(dirty&&!closing){dirty=false;scheduleRefresh();}
  });
  return refreshing;
}
function scheduleRefresh(){
  if(closing||!settings.enabled)return;
  if(refreshing){dirty=true;return;}
  clearTimeout(watchTimer);watchTimer=setTimeout(()=>{watchTimer=null;void refresh().catch(()=>{});},350);watchTimer.unref?.();
}
function declaredRoots(){
  const result=new Set();
  for(const source of Object.values(engine.AI_VAULT_AGENT_SOURCES))for(const root of source.rootDirs(roots,roots.wslHomeDirs||[]))result.add(root);
  result.add(roots.hermesHome||engine.getHermesHome());
  result.add(path.dirname(roots.opencodeStorageDir||engine.resolveOpenCodeStorageDirectory()));
  result.add(roots.zcodeDbPath||path.join(os.homedir(),'.zcode','cli','db','db.sqlite'));
  result.add(roots.antigravityBrainDir||path.join(roots.antigravityAppHome||os.homedir(),'.gemini','antigravity-cli','brain'));
  for(const key of ['opencodeDbPaths','opencodeAccountDataDirs'])for(const root of roots[key]||[])result.add(root);
  return [...result].filter(Boolean);
}
async function installWatchers(){
  for(const watcher of watchers)watcher.close();watchers=[];watchFailures=[];
  if(!settings.enabled)return;
  const groups=new Map(),wslTargets=[];
  for(const target of declaredRoots()){
    let current=target;
    try{
      if(wsl(target)){allowed(target);wslTargets.push(target);continue;}
      allowed(target);
      for(;;){try{const stat=await fs.stat(current);if(!stat.isDirectory())current=path.dirname(current);break;}catch(error){if(!['ENOENT','ENOTDIR'].includes(error.code))throw error;const parent=path.dirname(current);if(parent===current)throw error;current=parent;}}
      allowed(current);const set=groups.get(current)||new Set();set.add(path.resolve(target));groups.set(current,set);
    }catch(error){watchFailures.push({root:target,reason:`Change notifications unavailable: ${error.code||error.message}`});}
  }
  if(wslTargets.length&&wslReaders){
    const watcher=await startWslWatchers({targets:[...new Set(wslTargets)],helper:wslReaders.filesystem,allowedRoots:policy.allowedRoots,admit:engine.admitWslTranscriptPath,onChange:scheduleRefresh,onError:error=>{watchFailures.push({root:'WSL',reason:`Change notifications failed: ${error.message}`});progress.phase='degraded';progress.degradedRoots=[...progress.degradedRoots,...watchFailures];publish();}});
    watchers.push(watcher);watchFailures.push(...watcher.failures);
  }
  for(const [root,targets]of groups){
    try{
      const watcher=watch(root,{recursive:true,persistent:false},(_event,filename)=>{
        if(!filename){scheduleRefresh();return;}
        const changed=path.resolve(root,String(filename));
        if([...targets].some(target=>changed===target||changed===target+'-wal'||changed===target+'-shm'||changed.startsWith(target+path.sep)||target.startsWith(changed+path.sep)))scheduleRefresh();
      });
      watcher.on('error',error=>{watchFailures.push({root,reason:`Change notifications failed: ${error.code||error.message}`});progress.phase='degraded';progress.degradedRoots=[...progress.degradedRoots,...watchFailures];publish();});watchers.push(watcher);
    }catch(error){watchFailures.push({root,reason:`Change notifications unavailable: ${error.code||error.message}`});}
  }
  if(watchFailures.length){progress.phase='degraded';progress.degradedRoots=[...progress.degradedRoots,...watchFailures];}
}
async function list(args={}){
  if(args.fresh===true||scannedAt===null){
    if(settings.enabled)await refresh();else{await prepareWsl();const listing=await engine.scanAiVaultSessions({...roots,unlimited:true});sessions=listing.sessions;issues=[...listing.issues,...wslIssues.map(issue=>({message:issue.reason,path:issue.root}))];scannedAt=listing.scannedAt;known=new Map(sessions.map(s=>[identity(s),s]));}
  }
  let result=engine.filterAiVaultSessions(sessions,{query:args.query||'',agents:args.agents??engine.AI_VAULT_AGENTS,scope:args.scopePaths?.length?'workspace':'all',sort:args.sort==='created'?'created':'updated',activeWorktreePaths:args.scopePaths||[],hideEmptySessions:args.hideEmpty===true});
  if(args.since)result=result.filter(session=>(Date.parse(session.updatedAt||session.modifiedAt)||0)>=Date.parse(args.since));
  const offset=Math.min(result.length,args.offset||0),limit=Math.min(500,args.limit||100),page=result.slice(offset,offset+limit);
  return {sessions:page.map(s=>publicSession(s)),total:result.length,offset,nextOffset:offset+page.length,hasMore:offset+page.length<result.length,issues,scannedAt,hostId,queryTruncated:Buffer.byteLength(args.query||'')>2048};
}
async function search(args){
  if(!ensureIndex())return {kind:'unavailable',reason:'disabled',hostId};
  try{
    if(args.agents?.length===0)return {kind:'results',hits:[],page:{hasMore:false,cursor:null},truncated:{candidates:false,query:false,snippets:0,freshness:progress.phase==='indexing'||progress.phase==='degraded'},generation:queryEngine.generation(),hostId};
    const result=queryEngine.search({query:args.query||'',scope:args.scope||'all',limit:args.limit,cursor:args.cursor,filters:{agents:args.agents,scopePaths:args.scopePaths,since:args.since,sort:args.sort==='recent'?'newest':args.sort||'relevance'}});
    const visibility=await Promise.all(result.hits.map(async hit=>{try{const source=physicalPath(hit);if(wsl(source))await sourceStat(source);else allowed(source);return true;}catch{return false;}}));
    const visible=result.hits.filter((_hit,index)=>visibility[index]);
    return {...result,kind:'results',hostId,hits:visible.map(hit=>{
      const found=known.get(identity(hit));
      const session=found||{...hit,previewMessages:[],createdAt:null,model:null,totalTokens:0,queuedMessageCount:0,subagentTranscriptCount:0,modifiedAt:hit.updatedAt};
      return {...publicSession(session,{presence:hit.source}),...hit,id:remember(session),hostId,source:{presence:hit.source},canResume:hit.source==='present'&&hit.messageCount>0};
    }),truncated:{...result.truncated,permissions:result.hits.length-visible.length,freshness:progress.phase==='indexing'||progress.phase==='degraded'},debug:result.planner};
  }catch(error){
    if(error.name==='SessionSearchCursorError')return error.rejection==='stale-generation'?{kind:'stale-cursor',generation:error.actualGeneration,expectedGeneration:error.expectedGeneration,hostId}:{kind:'malformed-cursor',hostId};
    throw error;
  }
}
async function findSession(id){
  let session=known.get(id);if(session)return session;
  if(scannedAt===null)await list();session=known.get(id);
  if(!session)throw new Error('This exact session is no longer in the catalog. Refresh Session History; no other session will be substituted.');
  return session;
}
function physicalPath(session){
  // Lists expose SQLite store paths; a synthetic index candidate includes #sessionId.
  if(['opencode','opencode2','zcode','hermes'].includes(session.agent)){
    const candidate=engine.splitOpenCodeSqliteCandidate(session.filePath,session.agent);if(candidate)return candidate.dbPath;
  }
  return session.filePath;
}
async function present(session){try{await sourceStat(physicalPath(session));return true;}catch{return false;}}
async function details(args){
  const session=await findSession(args.id),exists=await present(session);
  if(!exists)return {session:publicSession(session,{presence:'missing'}),firstPrompt:null,subagents:[],issues:[{message:'The original transcript is unavailable. Resume is disabled.'}],hostId};
  const first=await engine.readAiVaultFirstUserPrompt({agent:session.agent,filePath:session.filePath,sessionId:session.sessionId,codexHome:session.codexHome});
  let children={sessions:[],issues:[]};
  if(session.agent==='claude'||session.agent==='omp')children=await engine.listLocalAiVaultSubagentSessions({agent:session.agent,parentFilePath:session.filePath});
  return {session:publicSession(session),logPath:publicSession(session).logPath,firstPrompt:first.prompt,subagents:children.sessions.map(s=>publicSession(s)),issues:children.issues,hostId};
}
async function resume(args){
  const previous=await findSession(args.id),base={id:args.id,hostId,cwd:previous.cwd,canResume:false};
  // Reparse the exact source immediately before planning a launch. A file can have
  // been replaced since the result was displayed; never resume its replacement.
  let session;
  try{
    const stat=await sourceStat(physicalPath(previous));
    session=await engine.parseAgentSessionFile({agent:previous.agent,codexHome:previous.codexHome||null,file:{path:previous.filePath,mtimeMs:stat.mtimeMs,modifiedAt:new Date(stat.mtimeMs).toISOString(),sizeBytes:stat.size,dev:stat.dev,ino:stat.ino,nlink:stat.nlink}},wsl(physicalPath(previous))?'linux':process.platform);
  }catch{return {...base,reason:'The original transcript is unavailable or cannot be verified'};}
  if(!session||session.agent!==previous.agent||session.sessionId!==previous.sessionId||session.filePath!==previous.filePath)return {...base,reason:'The original session identity changed. Refresh Session History before resuming.'};
  remember(session);base.cwd=session.cwd;
  if(!engine.isAiVaultSessionResumableContent({...session,previewMessages:session.previewMessages||[]}))return {...base,reason:'This session has no resumable conversation yet'};
  if(session.cwd){try{const s=await sourceStat(projectPath(session));if(!s.isDirectory())return {...base,reason:'The original working directory is unavailable'};}catch{return {...base,reason:'The original working directory is unavailable or outside allowed folders'};}}
  if(!session.sessionId||session.sessionId.includes('\0'))return {...base,reason:'The session ID is invalid'};
  const guest=wsl(physicalPath(session));
  if(guest){
    const guestFile=parseWslPath(session.filePath)?.linuxPath||session.filePath,guestHome=parseWslPath(session.codexHome)?.linuxPath||session.codexHome;
    const guestCommand=engine.buildAiVaultResumeCommand({agent:session.agent,sessionId:session.agent==='pi'?guestFile:session.sessionId,cwd:session.cwd,platform:'linux',codexHome:guestHome,resumeFilePath:guestFile,shell:'posix'});
    const command=wrapWslResumeCommand(guest.distro,guestCommand);
    return {...base,cwd:projectPath(session),canResume:true,command,launch:createWslResumeLaunch(guest.distro,guestCommand),shell:'powershell',agent:session.agent,sessionId:session.sessionId,wslDistro:guest.distro,guestCwd:session.cwd,...engine.realHomeCodexResumeEnvDeletion(session)};
  }
  const platform=process.platform,shellName=/powershell|pwsh/i.test(shell)?'powershell':/cmd/i.test(shell)?'cmd':/fish/i.test(shell)?'fish':'posix';
  const command=engine.buildAiVaultResumeCommand({agent:session.agent,sessionId:session.agent==='pi'?session.filePath:session.sessionId,cwd:session.cwd,platform,codexHome:session.codexHome,resumeFilePath:session.filePath,shell:shellName});
  return {...base,canResume:true,command,shell,agent:session.agent,sessionId:session.sessionId,...engine.realHomeCodexResumeEnvDeletion(session)};
}
async function openPlan(args){
  const session=await findSession(args.id),base={id:args.id,hostId,target:args.target,canOpen:false};
  const candidate=args.target==='project'?projectPath(session):args.target==='folder'?path.dirname(physicalPath(session)):engine.aiVaultSessionLogFilePath(session);
  if(!candidate)return {...base,reason:args.target==='file'?'This provider stores sessions in a shared database or compound format; there is no standalone log file':'This session has no recorded project folder'};
  try{
    const target=allowed(candidate),stat=await sourceStat(target);
    if(args.target==='file'?!stat.isFile():!stat.isDirectory())return {...base,reason:'The original source is not the expected file or folder'};
    return {...base,path:target,canOpen:true};
  }catch{return {...base,reason:'The original source is unavailable or outside allowed folders'};}
}
async function initialize(args){
  directory=args.directory;hostId=args.hostId;settings=args.settings;policy={allowedRoots:args.allowedRoots};shell=args.shell;
  setEnvironmentData('constellation-session-allowed-roots',args.allowedRoots);
  engine=require('./upstream/engine.cjs');roots={...settings.roots,executionHostId:'local'};
  if(settings.enabled){await fs.mkdir(directory,{recursive:true,mode:0o700});ensureIndex();await installWatchers();}
  return counts();
}
if(!parentPort)throw new Error('Session history requires a worker');
parentPort.on('message',async({id,method,args})=>{
  try{
    let result;
    if(method==='initialize')result=await initialize(args);
    else if(method==='status')result=counts();
    else if(method==='refresh')result=await refresh();
    else if(method==='list')result=await list(args);
    else if(method==='search'){if(args.fresh===true||scannedAt===null)await refresh();result=await search(args);}
    else if(method==='details')result=await details(args);
    else if(method==='resume')result=await resume(args);
    else if(method==='open')result=await openPlan(args);
    else throw new Error('Unknown session history operation');
    parentPort.postMessage({id,ok:true,result});
  }catch(error){parentPort.postMessage({id,ok:false,error:String(error.message||error),code:error.code||'SESSION_HISTORY_ERROR'});}
});
process.on('exit',()=>{closing=true;clearTimeout(watchTimer);for(const watcher of watchers)watcher.close();closeIndex();});
