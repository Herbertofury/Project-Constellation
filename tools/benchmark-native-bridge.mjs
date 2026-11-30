// Deterministic whole-operation benchmark of the browser adapter against its
// exact Git baseline. APIs are controlled fixtures, not native IPC/disk/audio.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {performance} from 'node:perf_hooks';
import {harness,flush} from '../tests/helpers/native-monitor-harness.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const args=process.argv.slice(2);
const option=(name,fallback)=>{const index=args.indexOf(name);return index<0?fallback:args[index+1];};
const baseline=option('--baseline','5f1b103297f9f45cf9d9adb1d2c7876a0c7b5e6f');
const rounds=Number(option('--rounds','21'));
const output=path.resolve(root,option('--output','logs/native-bridge-benchmark.json'));
assert.ok(Number.isInteger(rounds)&&rounds>=5&&rounds<=100);
const sourcePath='extension/src/native-monitor-bridge.js';
const sources={baseline:execFileSync('git',['show',`${baseline}:${sourcePath}`],{cwd:root,encoding:'utf8'}),candidate:await fs.readFile(path.join(root,sourcePath),'utf8')};
const digest=value=>createHash('sha256').update(typeof value==='string'?value:JSON.stringify(value)).digest('hex');
const own='chrome:benchmark:browser-session';
const time=1_800_000_000_000;
const fixture=count=>{
  const sessions=Array.from({length:count},(_,index)=>({
    sourceId:'local',sessionId:`${own}:${index+1}`,clientId:own,tabId:index+1,browser:'chrome',profileId:'benchmark',
    documentId:`document-${index}-猫猫猫`,runId:`run-${index}-🐈🐈`,url:`https://chatgpt.com/c/benchmark-${index}`,
    title:`Agent ${index} · ${'猫🐈'.repeat(40)}`,reason:'A current permission request needs review.',status:'permission_required',kind:'permission_required',
    connected:true,authoritative:true,observedAt:time
  }));
  const incidents=sessions.map((row,index)=>({...row,id:`local-${index}`,incidentId:`native-${index}`,kind:'permission_required',resolvedAt:0,acknowledgedAt:0,snoozedUntil:0}));
  return {sessions,incidents};
};
const records={};
const outputHashes={};
function measure(fn){
  const wall=performance.now(),cpu=process.cpuUsage();
  return Promise.resolve(fn()).then(value=>{const elapsed=process.cpuUsage(cpu);return {wallMs:performance.now()-wall,cpuMs:(elapsed.user+elapsed.system)/1000,value};});
}
async function run(source,count){
  const input=fixture(count);let h;
  const first=await measure(async()=>{
    h=harness({bridgeSource:source,config:{browser:'chrome',profileId:'benchmark'},sessions:input.sessions,incidents:input.incidents});
    await flush();await h.monitor().connect(true);
    await h.snapshot({revision:2,clientId:own,clients:[{clientId:own,connected:true}],sessions:input.sessions,incidents:input.incidents.map(row=>({...row,acknowledgedAt:time}))});
    assert.equal((await h.monitor().get()).connected,true);
    assert.equal(h.acknowledged.length,count);assert.equal(h.attention.sessions.length,count);assert.equal(h.attention.incidents.length,count);
  });
  const stable=await measure(async()=>{
    for(let i=0;i<4;i++)await h.snapshot({...h.ports.at(-1).snapshot,revision:3+i});
    assert.equal(h.acknowledged.length,count,'unchanged snapshot never repeats suppression');
  });
  const changed=await measure(async()=>{
    h.advance(1000);
    await h.snapshot({...h.ports.at(-1).snapshot,revision:7,incidents:input.incidents.map(row=>({...row,acknowledgedAt:h.now()}))});
    assert.equal(h.acknowledged.length,2*count,'every changed suppression is applied exactly once');
  });
  const wire=await measure(async()=>{
    for(let i=0;i<count;i++)await h.monitor().observe({...input.sessions[i],observedAt:h.now()});
    assert.equal(h.sent.filter(row=>row.op==='observe').length,2*count,'all initial and changed local observations reach the native boundary');
  });
  const hash=digest({
    events:h.sent.filter(row=>row.op==='observe').map(row=>row.event),
    incidents:h.attention.incidents.map(({id,documentId,runId,url,acknowledgedAt,snoozedUntil})=>({id,documentId,runId,url,acknowledgedAt,snoozedUntil})),
    acknowledgements:h.acknowledged,owners:h.ownerCalls
  });
  await h.monitor().disconnect();
  assert.equal(h.timers.size,0);assert.equal(h.alarms.size,0);
  return {first,stable,changed,wire,hash};
}
for(const count of [8,128]){
  records[count]={baseline:{first:[],stable:[],changed:[],wire:[]},candidate:{first:[],stable:[],changed:[],wire:[]}};
  for(let round=0;round<rounds;round++){
    for(const variant of round%2?['candidate','baseline']:['baseline','candidate']){
      const result=await run(sources[variant],count);
      if(outputHashes[count])assert.equal(result.hash,outputHashes[count],'baseline and candidate preserve the complete deterministic workload outputs');
      else outputHashes[count]=result.hash;
      for(const workload of ['first','stable','changed','wire'])records[count][variant][workload].push({wallMs:result[workload].wallMs,cpuMs:result[workload].cpuMs});
    }
  }
}
const percentiles=values=>{
  const sorted=[...values].sort((a,b)=>a-b);
  const at=fraction=>Number(sorted[Math.min(sorted.length-1,Math.ceil(sorted.length*fraction)-1)].toFixed(4));
  return {p50:at(.5),p95:at(.95),p99:at(.99),min:sorted[0],max:sorted.at(-1)};
};
const summary={};
for(const [count,variants] of Object.entries(records)){
  summary[count]={};
  for(const [variant,workloads] of Object.entries(variants))summary[count][variant]=Object.fromEntries(Object.entries(workloads).map(([name,rows])=>[name,{wallMs:percentiles(rows.map(x=>x.wallMs)),cpuMs:percentiles(rows.map(x=>x.cpuMs))}]));
}
const report={schema:'constellation-browser-bridge-benchmark-v1',baseline,rounds,sourceSha256:Object.fromEntries(Object.entries(sources).map(([name,source])=>[name,digest(source)])),
  toolSha256:digest(await fs.readFile(fileURLToPath(import.meta.url),'utf8')),fixtureOutputSha256:outputHashes,
  environment:{node:process.version,platform:process.platform,arch:process.arch,cpu:os.cpus()[0]?.model},
  methodology:{order:'alternating baseline/candidate; fresh VM for each round; no prewarming',first:'VM startup, identity initialization, hello, every local observation and first full fleet suppression synchronization',
    stable:'four complete unchanged snapshots in the existing session',changed:'one complete snapshot with changed suppressions for every incident',wire:'one fully acknowledged observe per session after initialization',
    size:'8 and 128 sessions; 128 is the current native protocol session limit',parity:'full ordered wire events, full local incident identity/suppression state, acknowledgements and ownership transitions; exact SHA-256 equality for every run',
    limitations:'Controlled browser APIs and native-message replies; excludes native Rust disk/IPC, real browser rendering, provider accounts and physical audio. CPU timings are process measurements; no heap or RSS reduction claim.'},
  summary,records};
await fs.mkdir(path.dirname(output),{recursive:true});await fs.writeFile(output,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({output,summary},null,2));
