/** Host-owned session search. Transcript reads and SQLite work run off the UI thread. */
import {Worker} from 'node:worker_threads';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import {validateSessionRoot} from './wsl-runtime.mjs';

export const SESSION_AGENTS = Object.freeze([
  ['claude','Claude'],['codebuddy','CodeBuddy'],['qoder','Qoder'],['codex','Codex'],['hermes','Hermes'],['pi','Pi'],['omp','OMP'],['prime-agent','Prime Agent'],['cursor','Cursor'],['antigravity','Antigravity'],['rovo','Rovo Dev'],['copilot','GitHub Copilot'],['opencode','OpenCode'],['opencode2','OpenCode 2'],['zcode','ZCode'],['grok','Grok'],['openclaw','OpenClaw'],['devin','Devin'],['droid','Droid'],['cline','Cline'],['kimi','Kimi'],['muse','Muse'],['jcode','Jcode'],['kiro','Kiro']
].map(([id,label])=>Object.freeze({id,label})));
const ROOT_KEYS=new Set(['claudeProjectsDir','codebuddyProjectsDir','qoderProjectsDir','codexSessionsDir','antigravityBrainDir','antigravityAppHome','antigravityChatBrainDir','copilotSessionsDir','cursorProjectsDir','opencodeStorageDir','zcodeDbPath','grokSessionsDir','devinTranscriptsDir','hermesHome','rovoSessionsDir','openclawStateDir','openclawLegacyStateDir','piSessionsDir','ompSessionsDir','primeAgentSessionsDir','droidSessionsDir','droidProjectsDir','clineSessionsDir','kimiSessionsDir','museSessionsDir','jcodeSessionsDir','kiroSessionsDir']);
const ROOT_ARRAYS=new Set(['additionalCodexSessionsDirs','claudeProfileProjectsDirs','wslHomeDirs','opencodeDbPaths','opencodeAccountDataDirs']);
const emptyStatus=()=>({phase:'idle',filesIndexed:0,filesDue:0,filesFailed:0,messagesIndexed:0,sessionsByAgent:{},degradedRoots:[],lastReconcileAt:null,lastSweepCompletedAt:null,generation:0});
function settingsFrom(config){const raw=config.sessionHistory||{};return {enabled:raw.enabled===true,historyDays:Number.isInteger(raw.historyDays)&&raw.historyDays>0?Math.min(3650,raw.historyDays):null,roots:raw.roots&&typeof raw.roots==='object'&&!Array.isArray(raw.roots)?raw.roots:{}};}
function cleanFilters(input={}){
  if(!input||typeof input!=='object'||Array.isArray(input))throw new Error('Session history arguments must be an object');
  const args={...input};
  if(args.query!=null&&typeof args.query!=='string')throw new Error('query must be text');
  if(args.query?.length>8192)throw new Error('Search query is too long');
  if(args.agents!==undefined){if(!Array.isArray(args.agents)||args.agents.some(x=>!SESSION_AGENTS.some(a=>a.id===x)))throw new Error('Unknown session agent');args.agents=[...new Set(args.agents)];}
  if(args.scopePaths!==undefined){if(!Array.isArray(args.scopePaths)||args.scopePaths.length>64||args.scopePaths.some(x=>typeof x!=='string'||!x||x.length>4096||x.includes('\0')))throw new Error('Invalid session scope paths');}
  if(args.scope!==undefined&&!['conversation','all'].includes(args.scope))throw new Error('Invalid search content scope');
  if(args.sort!==undefined&&!['updated','created','relevance','newest','recent'].includes(args.sort))throw new Error('Invalid session sort');
  for(const key of ['limit','offset'])if(args[key]!==undefined&&(!Number.isInteger(args[key])||args[key]<(key==='limit'?1:0)))throw new Error(`${key} must be a positive integer`);
  if(args.cursor!==undefined&&(typeof args.cursor!=='string'||args.cursor.length>512000))throw new Error('Invalid search cursor');
  if(args.since!==undefined){if(typeof args.since!=='string'||!Number.isFinite(Date.parse(args.since)))throw new Error('since must be an ISO date');args.since=new Date(args.since).toISOString();}
  return args;
}

export class SessionHistoryService {
  constructor({baseDir,config,saveConfig=async()=>{},onChange=()=>{}}){
    if(!baseDir)throw new Error('Session history requires a state directory');
    this.baseDir=path.resolve(baseDir);this.config=config;this.saveConfig=saveConfig;this.onChange=onChange;
    this.hostId=config.deviceId||`local-${crypto.createHash('sha256').update(os.hostname()+'\0'+this.baseDir).digest('hex').slice(0,16)}`;
    this.worker=null;this.ready=null;this.pending=new Map();this.nextId=0;this.latest=emptyStatus();this.closed=false;this.policyChanges=0;this.policySnapshot=null;this.initializing=null;this.transition=Promise.resolve();
  }
  get settings(){return settingsFrom(this.config);}
  get directory(){return path.join(this.baseDir,'session-history');}
  async ensure(){
    if(this.closed)throw new Error('Session history service is closed');
    if(this.policyChanges)throw new Error('Session filesystem permissions are changing; retry after the settings update');
    const policySnapshot=JSON.stringify([this.config.allowedRoots||[],this.config.defaultShell||'']);
    if(this.initializing)return this.initializing;
    if(this.ready&&this.policySnapshot===policySnapshot)return this.ready;
    if(this.worker){
      const restart=this.stopWorker().then(()=>this.startWorker(policySnapshot));
      this.initializing=restart.finally(()=>{this.initializing=null;});return this.initializing;
    }
    return this.startWorker(policySnapshot);
  }
  startWorker(policySnapshot){
    if(this.closed)throw new Error('Session history service is closed');
    if(this.policyChanges)throw new Error('Session filesystem permissions are changing; retry after the settings update');
    this.policySnapshot=policySnapshot;
    const worker=new Worker(new URL('./worker.mjs',import.meta.url),{name:'constellation-session-history',resourceLimits:{maxOldGenerationSizeMb:512,maxYoungGenerationSizeMb:16,codeRangeSizeMb:64}});
    this.worker=worker;
    worker.on('message',message=>{
      if(message.event==='status'){this.latest=message.status;try{this.onChange({...message.status,hostId:this.hostId});}catch{};return;}
      const item=this.pending.get(message.id);if(!item)return;
      this.pending.delete(message.id);clearTimeout(item.timer);
      if(message.ok)item.resolve(message.result);else item.reject(Object.assign(new Error(message.error||'Session history worker failed'),{code:message.code}));
    });
    const lost=error=>{if(this.worker!==worker)return;this.worker=null;this.ready=null;this.latest={...this.latest,phase:'degraded',degradedRoots:[...this.latest.degradedRoots,{reason:error.message}]};for(const item of this.pending.values()){clearTimeout(item.timer);item.reject(error);}this.pending.clear();};
    worker.on('error',lost);worker.on('exit',code=>lost(new Error(`Session history worker exited (${code}); refresh to reconnect`)));
    this.ready=this.request('initialize',{directory:this.directory,hostId:this.hostId,settings:this.settings,allowedRoots:this.config.allowedRoots||[],shell:this.config.defaultShell|| (process.platform==='win32'?'powershell':'bash')},180000).catch(async error=>{if(this.worker===worker){this.worker=null;this.ready=null;await worker.terminate();}throw error;});
    return this.ready;
  }
  request(method,args={},timeoutMs=180000){
    if(!this.worker)return Promise.reject(new Error('Session history worker is unavailable'));
    const id=++this.nextId;return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{this.pending.delete(id);reject(new Error('Session history operation timed out; status reports whether indexing is still running'))},timeoutMs);timer.unref?.();
      this.pending.set(id,{resolve,reject,timer});try{this.worker.postMessage({id,method,args});}catch(error){clearTimeout(timer);this.pending.delete(id);reject(error);}
    });
  }
  async call(method,args={}){await this.transition;await this.ensure();return this.request(method,args);}
  async status(){
    if(this.closed)return {...emptyStatus(),enabled:false,phase:'closed',hostId:this.hostId,settings:this.settings,agents:SESSION_AGENTS};
    await this.transition;
    if(this.settings.enabled){await this.ensure();this.latest=await this.request('status',{});}
    return {...this.latest,enabled:this.settings.enabled,hostId:this.hostId,settings:this.settings,agents:SESSION_AGENTS};
  }
  async configure(patch={}){
    if(!patch||typeof patch!=='object'||Array.isArray(patch))throw new Error('Settings must be an object');
    const change={};
    for(const key of Object.keys(patch))if(!['enabled','historyDays','roots'].includes(key))throw new Error(`Unknown session history setting: ${key}`);
    if('enabled'in patch){if(typeof patch.enabled!=='boolean')throw new Error('enabled must be boolean');change.enabled=patch.enabled;}
    if('historyDays'in patch){if(patch.historyDays!==null&&(!Number.isInteger(patch.historyDays)||patch.historyDays<1||patch.historyDays>3650))throw new Error('historyDays must be null or 1–3650');change.historyDays=patch.historyDays;}
    if('roots'in patch){
      if(!patch.roots||typeof patch.roots!=='object'||Array.isArray(patch.roots))throw new Error('roots must be an object');
      const roots={};for(const [key,value]of Object.entries(patch.roots)){
        if(ROOT_KEYS.has(key)){if(typeof value!=='string')throw new Error(`Invalid root ${key}`);roots[key]=validateSessionRoot(value,this.config);}
        else if(ROOT_ARRAYS.has(key)){if(!Array.isArray(value)||value.length>64)throw new Error(`Invalid roots ${key}`);roots[key]=value.map(p=>validateSessionRoot(p,this.config));}
        else throw new Error(`Unknown session source: ${key}`);
      }change.roots=roots;
    }
    const operation=this.transition.then(async()=>{
      if(this.closed)throw new Error('Session history service is closed');
      const next={...this.settings,...change};
      const before=this.config.sessionHistory;this.config.sessionHistory=next;
      try{await this.saveConfig();}catch(error){this.config.sessionHistory=before;throw error;}
      // Consent is durable before any worker exists. Termination cancels queued reads on disable.
      await this.stopWorker();this.latest=emptyStatus();
      if(next.enabled){await this.ensure();await this.request('refresh',{});}
    });
    this.transition=operation.catch(()=>{});await operation;return this.status();
  }
  async refresh(){await this.transition;if(!this.settings.enabled)return {kind:'unavailable',reason:'disabled',hostId:this.hostId};return this.call('refresh');}
  async list(args={}){return this.call('list',cleanFilters(args));}
  async search(args={}){const clean=cleanFilters(args);await this.transition;if(!this.settings.enabled)return {kind:'unavailable',reason:'disabled',hostId:this.hostId};return this.call('search',clean);}
  async details({id}={}){if(typeof id!=='string'||!/^session_[a-f0-9]{40}$/.test(id))throw new Error('Unknown session ID');return this.call('details',{id});}
  async resume({id}={}){
    if(typeof id!=='string'||!/^session_[a-f0-9]{40}$/.test(id))throw new Error('Unknown session ID');
    const plan=await this.call('resume',{id});
    if(!plan.canResume)return plan;
    if(plan.cwd)validateSessionRoot(plan.cwd,this.config);
    return plan;
  }
  async open({id,target='file'}={}){
    if(typeof id!=='string'||!/^session_[a-f0-9]{40}$/.test(id))throw new Error('Unknown session ID');
    if(!['file','folder','project'].includes(target))throw new Error('Unknown session resource');
    const plan=await this.call('open',{id,target});if(plan.canOpen)validateSessionRoot(plan.path,this.config);return plan;
  }
  async clear(){
    const operation=this.transition.then(async()=>{await this.stopWorker();for(const suffix of['','-wal','-shm','-journal'])await fs.rm(path.join(this.directory,'session-search.sqlite')+suffix,{force:true});this.latest=emptyStatus();});
    this.transition=operation.catch(()=>{});await operation;return {...this.latest,enabled:this.settings.enabled,hostId:this.hostId};
  }
  async stopWorker(){
    const worker=this.worker;this.worker=null;this.ready=null;
    for(const item of this.pending.values()){clearTimeout(item.timer);item.reject(new Error('Session history operation cancelled by settings change or shutdown'));}this.pending.clear();
    if(worker)await worker.terminate();
  }
  async permissionsChanged(){
    this.policyChanges++;const prior=this.transition,initializing=this.initializing;
    const operation=(async()=>{await this.stopWorker();await Promise.allSettled([prior,initializing]);await this.stopWorker();this.latest=emptyStatus();})();
    this.transition=operation.catch(()=>{});try{await operation;}finally{this.policyChanges--;}
  }
  async close(){
    this.closed=true;
    // Stop active reads before joining settings transitions: a configure->refresh
    // may be waiting for this worker, including a blocked WSL source operation.
    await this.stopWorker();await Promise.allSettled([this.transition,this.initializing]);await this.stopWorker();
  }
}
