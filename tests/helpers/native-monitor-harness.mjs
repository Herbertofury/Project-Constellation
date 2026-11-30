import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import { randomUUID } from 'node:crypto';

const source=await fs.readFile(new URL('../../extension/src/native-monitor-bridge.js',import.meta.url),'utf8');
const attentionSource=await fs.readFile(new URL('../../extension/src/attention-service.js',import.meta.url),'utf8');
const DEFAULTS={enabled:true,audioEnabled:true,notificationsEnabled:true,completionEnabled:false,volume:0.45,reminderMinutes:0,maxReminders:3,muteUntil:0};
const KEY='projectConstellationMonitorConnectionV1';
const INSTANCE='projectConstellationMonitorInstanceV1';
const RETRY='project-constellation-monitor-reconnect';
const clone=(value)=>structuredClone(value);
const plain=(value)=>JSON.parse(JSON.stringify(value));
const flush=async()=>{for(let index=0;index<12;index++)await new Promise(setImmediate);};
function event(){const listeners=[];return {addListener(fn){listeners.push(fn);},emit(...args){return listeners.map(fn=>fn(...args));},listeners};}

export function harness(options={}) {
  let time=1_800_000_000_000;
  const values={[KEY]:clone(options.config||{}),[INSTANCE]:options.instanceId||'browser-session'};
  const timers=new Map(),alarms=new Map(),ports=[],sent=[],ownerCalls=[],observed=[],closed=[],acknowledged=[],snoozed=[],focused=[],windows=[],tabMessages=[],announcements=[],settingsCalls=[],timeline=[],sounds=[];
  const attention={sessions:clone(options.sessions||[]),incidents:clone(options.incidents||[]),settings:{...DEFAULTS,...clone(options.settings||{})}};
  let sharedSettings=options.sharedSettings?{...DEFAULTS,...clone(options.sharedSettings)}:null;
  const tabs=new Map((options.tabs||[]).map(tab=>[tab.id,clone(tab)]));
  const browserWindows=new Map((options.browserWindows||[{id:1,type:'normal'}]).map(window=>[window.id,clone(window)]));
  const subscribers=[];
  let timerId=0,connectCount=0,failed=Boolean(options.failConnect),attentionId=0,pauseAttentionGet=null;
  const api={
    runtime:{id:'test-extension',getURL:path=>`chrome-extension://test-extension/${path}`,onMessage:event(),lastError:null,
      sendMessage:async value=>{announcements.push(clone(value));return {ok:true};},
      connectNative(name){
        assert.equal(name,'com.project_constellation.monitor');connectCount++;
        const port={onMessage:event(),onDisconnect:event(),disconnected:false,
          emit(value){port.onMessage.emit(clone(value));},
          disconnect(){if(port.disconnected)return;port.disconnected=true;port.onDisconnect.emit();},
          fail(message='Native host unavailable'){api.runtime.lastError={message};port.disconnect();api.runtime.lastError=null;},
          postMessage(value){
            sent.push(clone(value));
            if(failed){queueMicrotask(()=>port.fail());return;}
            if(options.silentOperations?.includes(value.op))return;
            if(options.failObservations&&value.op==='observe'){
              queueMicrotask(()=>port.emit({v:1,id:value.id,ok:false,error:{message:'Observation could not be saved',code:'persistence_failed'}}));return;
            }
            if(value.op==='hello'){
              const client={...clone(value.client),clientId:`${value.client.browser}:${value.client.profileId}:${value.client.instanceId}`,connected:true,updatedAt:time};
              sharedSettings??=clone(value.alertSettings);
              const native=clone(options.nativeSnapshot||{clients:[],sessions:[],incidents:[]});
              port.snapshot={protocolVersion:1,revision:1,updatedAt:time,clientId:client.clientId,clients:[client,...native.clients],sessions:native.sessions,incidents:native.incidents,alertSettings:clone(sharedSettings),capabilities:{sharedAlertSettings:!options.oldCompanion}};
              queueMicrotask(()=>port.emit({v:1,id:value.id,ok:true,kind:'snapshot',data:port.snapshot}));
            }else if(value.op==='snapshot')queueMicrotask(()=>port.emit({v:1,id:value.id,ok:true,kind:'snapshot',data:port.snapshot}));
            else if(value.op==='alert_settings'){
              if(options.failSettings){queueMicrotask(()=>port.emit({v:1,id:value.id,ok:false,error:{message:'Shared policy could not be saved',code:'persistence_failed'}}));return;}
              sharedSettings={...sharedSettings,...clone(value.settings)};
              port.snapshot={...port.snapshot,revision:port.snapshot.revision+1,alertSettings:clone(sharedSettings)};
              queueMicrotask(()=>port.emit({v:1,id:value.id,ok:true,kind:'snapshot',data:port.snapshot}));
            }
            else queueMicrotask(()=>port.emit({v:1,id:value.id,ok:true,kind:'ack',data:{routed:true}}));
          }};
        ports.push(port);return port;
      }},
    storage:{
      local:{get:async key=>({[key]:clone(values[key])}),set:async patch=>Object.assign(values,clone(patch))},
      session:{get:async key=>{if(options.delaySessionRead)await options.delaySessionRead;return {[key]:clone(values[key])};},set:async patch=>Object.assign(values,clone(patch))}},
    permissions:{contains:async()=>options.permission!==false},
    alarms:{create:async(name,info)=>alarms.set(name,clone(info)),clear:async name=>alarms.delete(name),onAlarm:event()},
    tabs:{onRemoved:event(),onUpdated:event(),query:async()=>[...tabs.values()].map(clone),
      get:async id=>{if(!tabs.has(id))throw new Error('No such tab');return clone(tabs.get(id));},
      update:async(id,patch)=>{focused.push({id,patch:clone(patch)});return {...tabs.get(id),...patch};},
      sendMessage:async(id,message)=>{tabMessages.push({id,message:clone(message)});return options.sendTabMessage?options.sendTabMessage(id,message):{ok:true};}},
    windows:{onCreated:event(),onRemoved:event(),
      getAll:async options=>[...browserWindows.values()].filter(window=>!options?.windowTypes||options.windowTypes.includes(window.type)).map(clone),
      update:async(id,patch)=>windows.push({id,patch:clone(patch)})},
  };
  const context={chrome:api,crypto:{randomUUID},URL,TextEncoder,console,structuredClone,queueMicrotask,
    navigator:{userAgent:options.userAgent||'Chrome/158'},
    Date:class extends Date{static now(){return time;}},
    setTimeout(fn,ms){const id=++timerId;timers.set(id,{fn,at:time+ms});return id;},clearTimeout:id=>timers.delete(id),
    pcAttention:{
      closeTab:async(tabId,sourceId)=>{closed.push({tabId,sourceId});for(const row of attention.sessions.filter(x=>x.tabId===tabId&&x.sourceId===sourceId))row.status='closed';},
      acknowledge:async id=>{acknowledged.push(id);const item=attention.incidents.find(x=>x.id===id);if(item)item.acknowledgedAt=time;},
      snooze:async(id,minutes)=>snoozed.push({id,minutes}),
      settings:async patch=>{settingsCalls.push(clone(patch));timeline.push({type:'settings',settings:clone(patch)});attention.settings={...attention.settings,...clone(patch)};subscribers.forEach(fn=>fn({type:'settings'}));return clone(attention);},
      applyIncidentState:async(id,state)=>{timeline.push({type:'incident-state',id,state:clone(state)});const item=attention.incidents.find(x=>x.id===id);if(item)Object.assign(item,clone(state));if(state.acknowledgedAt)acknowledged.push(id);if(state.snoozedUntil)snoozed.push({id,snoozedUntil:state.snoozedUntil});return {ok:true};},
    },
    pcAttentionGet:async()=>{if(pauseAttentionGet)await pauseAttentionGet;return clone(attention);},
    pcAttentionSubscribe:fn=>subscribers.push(fn),
    pcAttentionSetAudioOwner:async value=>{ownerCalls.push(clone(value));timeline.push({type:'owner',...clone(value),settings:clone(attention.settings)});},
    pcAttentionObserve:async row=>{
      observed.push(clone(row));
      if(options.failRemoteObservation&&row.sourceId.startsWith('native:')){
        if(options.failRemoteObservation==='throw')throw new Error('Local observation storage failed');
        return {ok:false,error:'Local observation storage failed'};
      }
      timeline.push({type:'observe',sourceId:row.sourceId,status:row.status});
      const index=attention.sessions.findIndex(x=>x.tabId===row.tabId&&x.sourceId===row.sourceId);
      if(index<0)attention.sessions.push(clone(row));else attention.sessions[index]={...attention.sessions[index],...clone(row)};
      if(['permission_required','error'].includes(row.status)&&!attention.incidents.some(x=>x.tabId===row.tabId&&x.sourceId===row.sourceId&&x.kind===row.status&&!x.resolvedAt)){
        attention.incidents.push({id:`local-incident-${++attentionId}`,sourceId:row.sourceId,tabId:row.tabId,documentId:row.documentId,runId:row.runId,url:row.url,kind:row.status,resolvedAt:0});
      }
      return {ok:true};
    },
    ProjectConstellationProviders:{detectProvider:url=>/^https:\/\/(chatgpt\.com|claude\.ai)\//.test(url)},
  };
  if(options.realAttention){
    vm.runInNewContext(attentionSource,context,{filename:'attention-service.js'});
    const service=context.ProjectConstellationAttentionService.createService({now:()=>time,
      read:async()=>clone(attention),write:async(_key,value)=>Object.assign(attention,clone(value)),
      sound:async value=>{sounds.push({...clone(value),at:time});return {ok:true};},notify:async()=>({ok:true}),clearNotification:async()=>{},
      alarm:async(name,when)=>alarms.set(name,{when}),clearAlarm:async name=>alarms.delete(name)});
    context.pcAttention={...service,settings:async patch=>{settingsCalls.push(clone(patch));timeline.push({type:'settings',settings:clone(patch)});return service.settings(patch);},
      applyIncidentState:async(id,state)=>{timeline.push({type:'incident-state',id,state:clone(state)});return service.applyIncidentState(id,state);}};
    context.pcAttentionGet=()=>service.get();context.pcAttentionSubscribe=fn=>service.subscribe(fn);
    context.pcAttentionSetAudioOwner=async value=>{ownerCalls.push(clone(value));timeline.push({type:'owner',...clone(value),settings:clone(attention.settings)});return service.setAudioOwner(value);};
    context.pcAttentionObserve=async row=>{observed.push(clone(row));timeline.push({type:'observe',sourceId:row.sourceId,status:row.status});return service.observe(row);};
  }
  vm.runInNewContext(options.bridgeSource||source,context,{filename:'native-monitor-bridge.js'});
  const ui={id:'test-extension',url:'chrome-extension://test-extension/agent-monitor.html'};
  const send=(message,sender=ui)=>new Promise((resolve,reject)=>{
    let answered=false;
    const respond=value=>{answered=true;resolve(plain(value));};
    const handled=api.runtime.onMessage.emit(message,sender,respond).some(x=>x===true);
    if(!handled&&!answered)reject(new Error('Message was not handled'));
  });
  return {api,context,values,timers,alarms,ports,sent,ownerCalls,observed,closed,acknowledged,snoozed,focused,windows,tabMessages,announcements,attention,tabs,browserWindows,send,settingsCalls,timeline,sounds,
    monitor:()=>context.pcNativeMonitor,
    setFailure(value){failed=value;},
    pauseGet(value){pauseAttentionGet=value;},
    connectCount:()=>connectCount,
    now:()=>time,
    advance(ms){time+=ms;},
    async alarm(){const current=alarms.get(RETRY);assert.ok(current);time=current.when;alarms.delete(RETRY);api.alarms.onAlarm.emit({name:RETRY});await flush();},
    async snapshot(data){const port=ports.at(-1);const full={alertSettings:clone(sharedSettings),capabilities:{sharedAlertSettings:true},...clone(data)};sharedSettings=clone(full.alertSettings);port.snapshot=full;port.emit({v:1,kind:'snapshot',data:full});await flush();},
    local(row){subscribers.forEach(fn=>fn({session:{sourceId:'local',...row}}));},
  };
}


export {DEFAULTS,KEY,INSTANCE,RETRY,clone,plain,flush};
