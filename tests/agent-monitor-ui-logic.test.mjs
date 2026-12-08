import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source=fs.readFileSync(new URL('../extension/agent-monitor.js',import.meta.url),'utf8');
const html=fs.readFileSync(new URL('../extension/agent-monitor.html',import.meta.url),'utf8');
// This fixture executes the actual dashboard. It proves routing/state behavior;
// browser-rendered layout, audio playback and OS notification proof stay separate.
class Element {
  constructor(tag='div'){this.tagName=tag.toUpperCase();this.className='';this.children=[];this.parentNode=null;this.ownText='';this.value='';this.hidden=false;this.disabled=false;this.listeners=new Map();this.attrs={};this.classList={contains:name=>this.className.split(' ').includes(name),toggle:(name,on)=>{const parts=new Set(this.className.split(' ').filter(Boolean));if(on)parts.add(name);else parts.delete(name);this.className=[...parts].join(' ');}};}
  set textContent(value){this.ownText=String(value);this.children=[];}
  get textContent(){return this.ownText+this.children.map(x=>x.textContent).join(' ');}
  get firstChild(){return this.children[0]||null;}
  get nextSibling(){if(!this.parentNode)return null;return this.parentNode.children[this.parentNode.children.indexOf(this)+1]||null;}
  append(...items){for(const item of items)this.insertBefore(item,null);}
  insertBefore(item,reference){if(item.parentNode)item.parentNode.removeChild(item);const at=reference?this.children.indexOf(reference):this.children.length;assert.ok(at>=0);this.children.splice(at,0,item);item.parentNode=this;return item;}
  removeChild(item){const at=this.children.indexOf(item);assert.ok(at>=0);if(item.contains(this.ownerDocument?.activeElement))this.ownerDocument.activeElement=null;this.children.splice(at,1);item.parentNode=null;return item;}
  replaceChild(next,previous){this.insertBefore(next,previous);this.removeChild(previous);return previous;}
  prepend(...items){for(const item of items.reverse())this.insertBefore(item,this.firstChild);}
  replaceChildren(...items){this.ownText='';for(const child of this.children)child.parentNode=null;this.children=[];this.append(...items);}
  setAttribute(key,value){this.attrs[key]=value;}
  addEventListener(type,fn){this.listeners.set(type,fn);}
  click(){return this.listeners.get('click')?.({});}
  contains(other){return this===other||this.children.some(child=>child.contains(other));}
  focus(){if(this.ownerDocument)this.ownerDocument.activeElement=this;}
}
const descendants=(root,predicate)=>root.children.flatMap(child=>[...(predicate(child)?[child]:[]),...descendants(child,predicate)]);
const flush=async()=>{for(let i=0;i<12;i++)await new Promise(setImmediate);};
async function dashboard(fixture,{firefox=false,sharedSettingsError='',connectResult,readErrors={},incompleteReads={},actionHandler,monitorRead,timers,clock,urlClass=URL,refresh={total:4,observed:2,rescanRequested:1,suspended:0,unavailable:1}}={}){
  const elements=new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(([,id])=>[id,new Element()]));
  elements.get('browserFilter').value='all';elements.get('sortOrder').value='attention';
  const calls=[],events=[],documentEvents=new Map();
  const filters=['all','attention','running','completed','unavailable'].map(value=>{const element=new Element('button');element.dataset={filter:value};return element;});
  let nextTimer=0;
  const document={getElementById:id=>elements.get(id),createElement:tag=>{const element=new Element(tag);element.ownerDocument=document;return element;},createTextNode:text=>{const el=new Element('#text');el.textContent=text;return el;},querySelectorAll:selector=>['[data-filter]','.filter-tabs [data-filter]'].includes(selector)?filters:[],addEventListener:(type,handler)=>documentEvents.set(type,handler),activeElement:null};
  for(const element of elements.values())element.ownerDocument=document;
  elements.get('searchAgents').tagName='INPUT';
  const context={console,URL:urlClass,Date:clock?class extends Date{static now(){return clock();}}:Date,Blob,Promise,queueMicrotask,
    setTimeout:(fn,ms)=>{const id=++nextTimer;timers?.set(id,{fn,ms});return id;},clearTimeout:id=>timers?.delete(id),
    document,
    chrome:{runtime:{getManifest:()=>({version:'0.27.18'}),onMessage:{addListener:fn=>events.push(fn)},sendMessage:async message=>{
      calls.push(structuredClone(message));
      if(readErrors[message.type])throw new Error(readErrors[message.type]);
      if(incompleteReads[message.type])return {ok:true};
      if(message.type==='PC_ATTENTION_GET')return {ok:true,attention:structuredClone(fixture.attention)};
      if(message.type==='PC_MONITOR_GET')return monitorRead?monitorRead(fixture):{ok:true,monitor:structuredClone(fixture.monitor)};
      if(message.type==='PC_MONITOR_CONNECT')return connectResult??{ok:true,monitor:structuredClone(fixture.monitor)};
      if(message.type==='PC_MONITOR_REFRESH')return {ok:true,monitor:{refresh}};
      if(message.type==='PC_MONITOR_ALERT_SETTINGS'&&sharedSettingsError)return {ok:false,error:sharedSettingsError};
      if(message.type==='PC_ATTENTION_TEST')return {ok:false,error:'Audio output is unavailable.',settingsNotice:'Explicit diagnostic: normal alerts are muted.',audio:{ok:false},notification:{ok:true}};
      if(actionHandler)return actionHandler(message,fixture);
      return {ok:true};
    }},permissions:{request:async request=>{calls.push({type:'permission-request',...request});return true;}}}
  };
  if(firefox){
    context.browser=context.chrome;
    context.chrome={runtime:{sendMessage:()=>{throw new Error('Firefox dashboard must use the promise-based browser API.');}}};
  }
  vm.runInNewContext(source,context,{filename:'agent-monitor.js'});await flush();
  return {elements,calls,events,context,documentEvents,filters};
}
const now=Date.now();
const own='chrome:work:session',foreign='edge:work:session',url='https://chatgpt.com/c/shared';
const settings={audioEnabled:true,notificationsEnabled:true,volume:.45,reminderMinutes:0};
const local={id:'local-issue',sourceId:'local',tabId:7,documentId:'chrome-doc',runId:'chrome-run',url,title:'Chrome request',kind:'error',status:'error',label:'Needs attention',severity:'critical',firstSeenAt:now,resolvedAt:0,acknowledgedAt:0};
const session={sessionId:foreign+':7',clientId:foreign,tabId:7,documentId:'edge-doc',runId:'edge-run',url,title:'Edge request',browser:'edge',status:'error',connected:true,observedAt:now};
const incident={incidentId:'native-issue',clientId:foreign,sessionId:session.sessionId,documentId:session.documentId,runId:session.runId,title:session.title,url:session.url,kind:'error',firstSeenAt:now,resolvedAt:null,acknowledgedAt:null};
const fixture={attention:{settings,sessions:[],incidents:[local],delivery:{},audioOwner:{enabled:true}},monitor:{connected:true,clientId:own,config:{browser:'chrome'},snapshot:{clients:[{clientId:own,browser:'chrome',connected:true},{clientId:foreign,browser:'edge',connected:true}],sessions:[session],incidents:[incident]}}};

{
  const h=await dashboard(fixture);
  assert.equal(h.elements.get('attentionCount').textContent,'2','equal numeric tab IDs and URLs in different browsers must not merge incidents');
  assert.match(h.elements.get('incidentList').textContent,/Chrome request/);
  assert.match(h.elements.get('incidentList').textContent,/Edge request/);
  const buttons=descendants(h.elements.get('incidentList'),x=>x.tagName==='BUTTON'&&x.textContent.startsWith('Open chat'));
  assert.equal(buttons.length,2);for(const button of buttons)await button.click();await flush();
  assert.ok(h.calls.some(x=>x.type==='PC_ATTENTION_FOCUS'&&x.id==='local-issue'),'local incident routes to its local identity');
  assert.ok(h.calls.some(x=>x.type==='PC_MONITOR_FOCUS'&&x.sessionId===foreign+':7'),'remote incident routes to its remote session');
  await h.elements.get('refreshMonitor').click();await flush();
  assert.equal(h.elements.get('toast').textContent,'This browser: 2 observed, 1 rescans requested, 0 suspended, 1 unavailable.','refresh reports actual outcomes');
}
{
  const input=structuredClone(fixture);input.attention.incidents=[];input.monitor.snapshot.sessions[0].status='suspended';
  const h=await dashboard(input);
  assert.match(h.elements.get('sessionList').textContent,/Unavailable|Suspended/);
  const sessionButton=descendants(h.elements.get('sessionList'),x=>x.tagName==='BUTTON')[0];
  assert.equal(sessionButton.disabled,true,'suspended tab is not focusable even while its sensor transport is connected');
  const incidentButton=descendants(h.elements.get('incidentList'),x=>x.tagName==='BUTTON'&&x.textContent.startsWith('Open chat'))[0];
  assert.equal(incidentButton.disabled,true,'incident source suspension prevents stale focus');
}
{
  const input=structuredClone(fixture);input.attention.incidents=[];input.monitor.snapshot.sessions=[];
  const h=await dashboard(input);
  const button=descendants(h.elements.get('incidentList'),x=>x.tagName==='BUTTON'&&x.textContent.startsWith('Open chat'))[0];
  assert.equal(button.disabled,true,'an absent source session cannot default to connected');
}
{
  const input=structuredClone(fixture);input.attention.incidents=[];
  Object.assign(input.monitor.snapshot.incidents[0],{title:'',url:'',documentId:'',runId:''});
  const h=await dashboard(input);
  assert.match(h.elements.get('incidentList').textContent,/Agent chat \(identity unavailable\)/);
  assert.doesNotMatch(h.elements.get('incidentList').textContent,/Edge request/,'migrated unknown history must not borrow the current chat title');
  const button=descendants(h.elements.get('incidentList'),x=>x.tagName==='BUTTON'&&x.textContent.startsWith('Open chat'))[0];
  assert.equal(button.disabled,true,'legacy incident identity is not enough to route to a reused tab');
}
for(const changed of [{documentId:'new-document'},{runId:'new-run'}]){
  const input=structuredClone(fixture);input.attention.incidents=[];
  Object.assign(input.monitor.snapshot.sessions[0],changed,{title:'A different task'});
  const h=await dashboard(input);
  assert.match(h.elements.get('incidentList').textContent,/Edge request/,'history retains its captured title');
  assert.doesNotMatch(h.elements.get('incidentList').textContent,/A different task/);
  const button=descendants(h.elements.get('incidentList'),x=>x.tagName==='BUTTON'&&x.textContent.startsWith('Open chat'))[0];
  assert.equal(button.disabled,true,'a different document or run must not receive stale incident focus');
}
for(const changed of [{},{documentId:'chrome-doc-truncated'},{runId:'new-run'},{documentId:'',runId:''}]){
  const input=structuredClone(fixture);
  Object.assign(input.monitor.snapshot.sessions[0],{clientId:own,sessionId:own+':7',documentId:local.documentId,runId:local.runId});
  Object.assign(input.monitor.snapshot.incidents[0],{clientId:own,sessionId:own+':7',documentId:local.documentId,runId:local.runId},changed);
  const h=await dashboard(input);
  assert.equal(h.elements.get('attentionCount').textContent,Object.keys(changed).length?'2':'1','dedup requires the same source, document, and known run; uncertain identity preserves both incidents');
}
{
  const input=structuredClone(fixture);input.monitor.connected=false;input.monitor.config.browser='firefox';
  const h=await dashboard(input,{firefox:true});
  assert.equal(h.elements.get('attentionCount').textContent,'2','disconnected remote incidents remain visible with unavailable sources');
  await h.elements.get('connectNative').click();await flush();
  assert.ok(h.calls.some(x=>x.type==='permission-request'&&x.permissions.includes('nativeMessaging')));
  assert.ok(h.calls.some(x=>x.type==='PC_MONITOR_CONNECT'),'Firefox connects through the promise-based browser API');
}
{
  const input=structuredClone(fixture);input.attention.audioOwner.enabled=false;
  input.monitor.snapshot.alertSettings={...settings,enabled:false,audioEnabled:false,notificationsEnabled:false,completionEnabled:true,volume:.9,reminderMinutes:15,muteUntil:Date.now()+60000};
  const h=await dashboard(input);
  assert.equal(h.elements.get('alertScope').textContent,'SHARED SETTINGS');
  assert.equal(h.elements.get('alertsEnabled').checked,false);
  assert.match(h.elements.get('alertDelivery').textContent,/Automatic alerts are off/);
  h.elements.get('alertsEnabled').checked=true;
  await h.elements.get('alertsEnabled').listeners.get('change')({});await flush();
  assert.ok(h.calls.some(x=>x.type==='PC_MONITOR_ALERT_SETTINGS'&&x.settings.enabled===true),'disabled shared automatic delivery can be explicitly enabled again');
  assert.equal(h.elements.get('soundEnabled').checked,false,'connected controls display the hub policy even before local settings synchronize');
  assert.equal(h.elements.get('notificationsEnabled').checked,false);
  assert.equal(h.elements.get('completionEnabled').checked,true);
  assert.equal(Number(h.elements.get('soundVolume').value),90);
  assert.equal(h.elements.get('reminderMinutes').value,'15');
  assert.equal(h.elements.get('unmute').hidden,false,'shared mute is visible when stale local settings are unmuted');
  assert.match(h.elements.get('alertDelivery').textContent,/Alerts muted until/);
  input.monitor.connected=false;
  const standalone=await dashboard(input);
  assert.equal(standalone.elements.get('alertScope').textContent,'THIS BROWSER');
  assert.equal(standalone.elements.get('soundEnabled').checked,true,'standalone controls ignore a stale disconnected hub snapshot');
  assert.equal(Number(standalone.elements.get('soundVolume').value),45);
  assert.equal(standalone.elements.get('unmute').hidden,true);
}
{
  const input=structuredClone(fixture);input.attention.audioOwner.enabled=false;
  const h=await dashboard(input);
  const requestedAt=Date.now();
  await h.elements.get('quietHour').click();await flush();
  const mute=h.calls.find(x=>x.type==='PC_MONITOR_ALERT_SETTINGS'&&x.settings.muteUntil);
  assert.ok(mute,'a follower dashboard sends Mute to the shared hub policy that controls the elected alert owner');
  assert.ok(mute.settings.muteUntil>=requestedAt+3600000&&mute.settings.muteUntil<=Date.now()+3600000);
  h.elements.get('soundVolume').value='30';
  await h.elements.get('soundVolume').listeners.get('change')({});await flush();
  assert.ok(h.calls.some(x=>x.type==='PC_MONITOR_ALERT_SETTINGS'&&x.settings.volume===.3),'follower volume applies to the elected owner through the hub');
  await h.elements.get('unmute').click();await flush();
  assert.ok(h.calls.some(x=>x.type==='PC_MONITOR_ALERT_SETTINGS'&&x.settings.muteUntil===0),'shared mute is cleared through the same hub policy');
  assert.equal(h.calls.some(x=>x.type==='PC_ATTENTION_SETTINGS'),false,'a connected follower must not give false assurance by changing only its unused local delivery settings');
}
{
  const input=structuredClone(fixture);input.monitor.connected=false;
  const h=await dashboard(input);
  await h.elements.get('quietHour').click();await flush();
  h.elements.get('soundVolume').value='25';
  await h.elements.get('soundVolume').listeners.get('change')({});await flush();
  assert.ok(h.calls.some(x=>x.type==='PC_ATTENTION_SETTINGS'&&x.settings.muteUntil>Date.now()),'standalone mute remains local');
  assert.ok(h.calls.some(x=>x.type==='PC_ATTENTION_SETTINGS'&&x.settings.volume===.25),'standalone volume remains local');
  assert.equal(h.calls.some(x=>x.type==='PC_MONITOR_ALERT_SETTINGS'),false,'a disconnected browser does not route standalone settings through an unavailable hub');
}
{
  const input=structuredClone(fixture);input.attention.audioOwner.enabled=false;
  const h=await dashboard(input,{sharedSettingsError:'Shared alert policy could not be saved.'});
  await h.elements.get('quietHour').click();await flush();
  assert.match(h.elements.get('toast').textContent,/Shared alert policy could not be saved/,'failed shared mute must be visible');
  assert.equal(h.calls.some(x=>x.type==='PC_ATTENTION_SETTINGS'),false,'failed shared policy must not silently fall back to follower-only mute');
}
{
  const input=structuredClone(fixture);
  input.attention.settings.muteUntil=Date.now()+60000;
  input.attention.delivery={lastTest:{at:now-5000,ok:true},lastError:'Audio document failed.',lastErrorAt:now};
  const h=await dashboard(input);
  const status=h.elements.get('alertDelivery').textContent;
  assert.match(status,/Alerts muted until/);assert.match(status,/Latest alert delivery failed: Audio document failed/);
  assert.doesNotMatch(status,/accepted by this browser/,'an older successful test must not hide a newer delivery failure');
  await h.elements.get('testAlert').click();await flush();
  assert.match(h.elements.get('toast').textContent,/Audio output is unavailable/);
  assert.match(h.elements.get('toast').textContent,/Explicit diagnostic: normal alerts are muted/);
}
{
  const input=structuredClone(fixture);
  input.monitor={connected:false,connecting:false,waitingForWindow:true,config:{enabled:true,browser:'chrome'}};
  const h=await dashboard(input);
  assert.match(h.elements.get('nativeStatus').textContent,/paused.*normal browser window/);
  assert.match(h.elements.get('monitorState').textContent,/paused/);
  assert.equal(h.elements.get('disconnectNative').hidden,false,'paused opt-in can be disabled without first connecting');
  assert.equal(h.elements.get('connectNative').disabled,true);
  await h.elements.get('disconnectNative').click();await flush();
  assert.ok(h.calls.some(x=>x.type==='PC_MONITOR_DISCONNECT'));
}
{
  const input=structuredClone(fixture);
  input.monitor={connected:false,connecting:true,config:{enabled:true,browser:'chrome'}};
  const h=await dashboard(input);
  assert.match(h.elements.get('nativeStatus').textContent,/not confirmed/);
  assert.equal(h.elements.get('disconnectNative').hidden,false,'a pending connection can be cancelled');
}
{
  const input=structuredClone(fixture);input.monitor.connected=false;
  const h=await dashboard(input,{connectResult:{ok:true}});
  await h.elements.get('connectNative').click();await flush();
  assert.match(h.elements.get('toast').textContent,/not confirmed/,'an opaque acknowledgement must not claim a connected hub');
  assert.doesNotMatch(h.elements.get('toast').textContent,/hub connected/);
}
{
  const input=structuredClone(fixture);input.attention.incidents=[];
  Object.assign(input.monitor.snapshot.sessions[0],{title:undefined,status:undefined,observedAt:undefined});
  const h=await dashboard(input);
  h.elements.get('sortOrder').value='title';
  h.elements.get('sortOrder').listeners.get('change')({});
  assert.match(h.elements.get('sessionList').textContent,/Untitled chat/);
  assert.match(h.elements.get('sessionList').textContent,/unknown/);
}

{
  const input=structuredClone(fixture),readErrors={};
  const h=await dashboard(input,{readErrors});
  readErrors.PC_ATTENTION_GET='Extension service worker did not answer.';
  readErrors.PC_MONITOR_GET='Native bridge did not answer.';
  h.events[0]({type:'PC_MONITOR_CHANGED'});await flush();
  assert.equal(h.elements.get('totalCount').textContent,'1','failed reads retain the last known source inventory');
  assert.equal(h.elements.get('attentionCount').textContent,'2','a failed read never erases unresolved work');
  assert.match(h.elements.get('monitorState').textContent,/unavailable/);
  assert.match(h.elements.get('nativeStatus').textContent,/status is unavailable/);
  assert.match(h.elements.get('lastUpdated').textContent,/last known state/);
  assert.equal(h.elements.get('coverageCount').textContent,'0 / 4','stale data cannot claim connected coverage');
  assert.equal(h.elements.get('alertsEnabled').disabled,true,'unconfirmed shared ownership cannot silently route settings to local policy');
  assert.ok(descendants(h.elements.get('sessionList'),x=>x.tagName==='BUTTON').every(x=>x.disabled));
  assert.ok(descendants(h.elements.get('incidentList'),x=>x.tagName==='BUTTON').every(x=>x.disabled));
  delete readErrors.PC_ATTENTION_GET;delete readErrors.PC_MONITOR_GET;
  h.events[0]({type:'PC_MONITOR_CHANGED'});await flush();
  assert.match(h.elements.get('monitorState').textContent,/hub connected/);
  assert.equal(h.elements.get('alertsEnabled').disabled,false);
  assert.equal(h.elements.get('coverageCount').textContent,'2 / 4');
}
{
  const input=structuredClone(fixture),incompleteReads={PC_MONITOR_GET:true};
  const h=await dashboard(input,{incompleteReads});
  assert.match(h.elements.get('loadError').textContent,/incomplete status/,'an opaque GET success is not live connection evidence');
  assert.equal(h.elements.get('loadError').hidden,false);
  assert.match(h.elements.get('nativeStatus').textContent,/unavailable/);
}
{
  const input=structuredClone(fixture);input.monitor.connected=false;
  const h=await dashboard(input);
  assert.equal(h.elements.get('totalCount').textContent,'1','remote source inventory survives hub disconnect');
  assert.match(h.elements.get('sessionList').textContent,/Unavailable/);
  assert.ok(descendants(h.elements.get('sessionList'),x=>x.tagName==='BUTTON').every(x=>x.disabled));
  assert.match(h.elements.get('incidentList').textContent,/Source unavailable/);
  assert.equal(h.elements.get('coverageCount').textContent,'1 / 4');
}
{
  const input=structuredClone(fixture);input.attention.incidents=[];
  input.monitor.snapshot.sessions=Array.from({length:121},(_,i)=>({...session,sessionId:foreign+':'+i,tabId:i,title:'Chat '+String(i).padStart(3,'0'),observedAt:now-i}));
  input.monitor.snapshot.incidents=Array.from({length:61},(_,i)=>({...incident,incidentId:'issue-'+i,sessionId:foreign+':'+i,title:'Issue '+String(i).padStart(3,'0'),firstSeenAt:now-i}));
  const h=await dashboard(input);
  assert.equal(h.elements.get('totalCount').textContent,'121');assert.equal(h.elements.get('attentionCount').textContent,'61');
  assert.equal(h.elements.get('sessionList').children.length,121,'every observed row is rendered; no cap or viewport culling');
  assert.equal(h.elements.get('incidentList').children.length,61,'all incidents remain rendered');
  const originalSessions=[...h.elements.get('sessionList').children],originalIncidents=[...h.elements.get('incidentList').children];
  h.events[0]({type:'PC_MONITOR_CHANGED'});await flush();
  assert.deepEqual(h.elements.get('sessionList').children,originalSessions,'unchanged events preserve all existing row nodes');
  assert.deepEqual(h.elements.get('incidentList').children,originalIncidents,'unchanged events preserve incident nodes and focused actions');
  input.monitor.snapshot.sessions[120].title='Changed last chat';
  h.events[0]({type:'PC_MONITOR_CHANGED'});await flush();
  assert.equal(h.elements.get('sessionList').children.length,121);
  assert.equal(h.elements.get('sessionList').children[0],originalSessions[0]);
  assert.notEqual(h.elements.get('sessionList').children[120],originalSessions[120]);
  assert.match(h.elements.get('sessionList').children[120].textContent,/Changed last chat/);
  input.monitor.snapshot.sessions[120].title='Chat 120';
  h.events[0]({type:'PC_MONITOR_CHANGED'});await flush();
  h.elements.get('searchAgents').value='Chat 120';h.elements.get('searchAgents').listeners.get('input')({});
  assert.equal(h.elements.get('sessionList').children.length,1,'search spans all data, including the final rendered row');
  assert.match(h.elements.get('sessionList').textContent,/Chat 120/);
  assert.match(h.elements.get('incidentList').textContent,/No incidents match/);
  assert.match(h.elements.get('activityHint').textContent,/1 of 121/);
  h.elements.get('searchAgents').value='absent';h.elements.get('searchAgents').listeners.get('input')({});
  assert.match(h.elements.get('activityHint').textContent,/0 of 121/,'empty search updates the count instead of retaining stale results');
}
{
  const input=structuredClone(fixture);input.attention.incidents=[];
  input.monitor.snapshot.incidents=[incident,{...incident,incidentId:'acknowledged',acknowledgedAt:now,title:'Handled issue'},
    {...incident,incidentId:'snoozed',snoozedUntil:now+600000,title:'Quiet issue'}];
  const h=await dashboard(input);
  h.elements.get('inboxFilter').value='pending';h.elements.get('inboxFilter').listeners.get('change')({});
  assert.equal(h.elements.get('incidentList').children.length,1);assert.match(h.elements.get('incidentList').textContent,/Edge request/);
  h.elements.get('inboxFilter').value='acknowledged';h.elements.get('inboxFilter').listeners.get('change')({});
  assert.equal(h.elements.get('incidentList').children.length,1);assert.match(h.elements.get('incidentList').textContent,/Handled issue/);
  h.elements.get('inboxFilter').value='snoozed';h.elements.get('inboxFilter').listeners.get('change')({});
  assert.equal(h.elements.get('incidentList').children.length,1);assert.match(h.elements.get('incidentList').textContent,/Quiet issue/);
  assert.equal(h.elements.get('attentionCount').textContent,'3','triage views do not drop incidents from the total');
}
{
  const input=structuredClone(fixture);
  input.attention.incidents[0].resolvedAt=now-10;
  Object.assign(input.monitor.snapshot.incidents[0],{clientId:own,sessionId:own+':7',documentId:local.documentId,runId:local.runId,resolvedAt:now});
  const h=await dashboard(input);await h.elements.get('showResolved').click();
  assert.equal(h.elements.get('incidentList').children.length,1,'resolved local and hub copies do not duplicate history because their clocks differ');
}

{
  const input=structuredClone(fixture);
  input.attention.incidents[0].resolvedAt=now-10;
  input.attention.incidents.push({...input.attention.incidents[0],id:'second-local-episode',title:'A second failure',firstSeenAt:now+100,resolvedAt:now+150});
  Object.assign(input.monitor.snapshot.incidents[0],{clientId:own,sessionId:own+':7',documentId:local.documentId,runId:local.runId,resolvedAt:now});
  const h=await dashboard(input);await h.elements.get('showResolved').click();
  assert.equal(h.elements.get('incidentList').children.length,2,'native/local reconciliation is one-to-one and preserves unmatched historical episodes');
  assert.match(h.elements.get('incidentList').textContent,/A second failure/);
}
{
  const input=structuredClone(fixture),readErrors={};input.attention.incidents=[];input.monitor.snapshot.sessions=[];
  const h=await dashboard(input,{readErrors});
  assert.ok(descendants(h.elements.get('incidentList'),x=>x.tagName==='BUTTON'&&x.textContent==='Acknowledge').some(x=>!x.disabled));
  readErrors.PC_MONITOR_GET='Bridge unavailable';h.events[0]({type:'PC_MONITOR_CHANGED'});await flush();
  assert.ok(descendants(h.elements.get('incidentList'),x=>x.tagName==='BUTTON').every(x=>x.disabled),'unavailable-source cards invalidate cached edit eligibility when the hub read fails');
}
{
  const input=structuredClone(fixture),h=await dashboard(input);
  h.elements.get('browserIdentity').value='firefox';
  h.elements.get('profileLabel').value='Research profile';
  h.elements.get('browserIdentity').listeners.get('change')?.({});
  h.elements.get('profileLabel').listeners.get('input')?.({});
  h.events[0]({type:'PC_MONITOR_CHANGED'});await flush();
  assert.equal(h.elements.get('browserIdentity').value,'firefox','live observations must not discard an unsaved browser choice');
  assert.equal(h.elements.get('profileLabel').value,'Research profile','a blurred profile draft survives background updates');
}
{
  const input=structuredClone(fixture),h=await dashboard(input);
  h.elements.get('searchAgents').value='chatgpt.com/c/shared';h.elements.get('searchAgents').listeners.get('input')({});
  assert.equal(h.elements.get('sessionList').children.length,1,'a copied chat URL finds its observed session');
  assert.equal(h.elements.get('incidentList').children.length,2,'URL search covers local and remote incidents');
}
const selectVisible=h=>{h.elements.get('selectVisibleIncidents').checked=true;h.elements.get('selectVisibleIncidents').listeners.get('change')({});};
const triageCalls=h=>h.calls.filter(x=>/^PC_(ATTENTION|MONITOR)_(ACK|SNOOZE)$/.test(x.type));
const applyTriage=(message,input)=>{
  const rows=message.type.startsWith('PC_MONITOR_')?input.monitor.snapshot.incidents:input.attention.incidents;
  const row=rows.find(x=>(x.incidentId||x.id)===message.id);
  if(message.type.endsWith('_ACK'))row.acknowledgedAt=now;
  if(message.type.endsWith('_SNOOZE')){row.snoozedUntil=now+message.minutes*60000;row.acknowledgedAt=0;}
  return {ok:true};
};
{
  const input=structuredClone(fixture);input.attention.incidents[0].id=incident.incidentId;
  const h=await dashboard(input,{actionHandler:applyTriage});
  selectVisible(h);assert.match(h.elements.get('selectionCount').textContent,/2 selected/);
  await h.elements.get('acknowledgeSelected').click();await flush();
  assert.deepEqual(triageCalls(h).map(x=>[x.type,x.id]).sort(),[['PC_ATTENTION_ACK','native-issue'],['PC_MONITOR_ACK','native-issue']],'matching IDs in different sources stay distinct');
  assert.match(h.elements.get('bulkResult').textContent,/2 acknowledged\. 0 not confirmed/);
  assert.match(h.elements.get('selectionCount').textContent,/0 selected/);
  assert.ok(input.attention.incidents[0].acknowledgedAt&&input.monitor.snapshot.incidents[0].acknowledgedAt);
}
{
  const input=structuredClone(fixture);
  const h=await dashboard(input,{actionHandler:(message,data)=>message.type==='PC_MONITOR_ACK'?{ok:false,error:'Native disk write rejected'}:applyTriage(message,data)});
  selectVisible(h);await h.elements.get('acknowledgeSelected').click();await flush();
  assert.match(h.elements.get('bulkResult').textContent,/1 acknowledged\. 1 not confirmed/);
  assert.match(h.elements.get('bulkResult').textContent,/Edge request: Native disk write rejected/);
  assert.match(h.elements.get('selectionCount').textContent,/1 selected/,'only failed work remains selected for review');
  assert.equal(triageCalls(h).length,2,'failure is not silently retried');
}
{
  const input=structuredClone(fixture),h=await dashboard(input,{actionHandler:applyTriage});
  selectVisible(h);h.elements.get('browserFilter').value='edge';h.elements.get('browserFilter').listeners.get('change')({});
  assert.match(h.elements.get('selectionCount').textContent,/0 selected/,'changing view clears hidden selections');
  selectVisible(h);h.elements.get('bulkSnoozeMinutes').value='30';await h.elements.get('snoozeSelected').click();await flush();
  assert.deepEqual(triageCalls(h).map(x=>[x.type,x.id,x.minutes]),[['PC_MONITOR_SNOOZE','native-issue',30]]);
  assert.match(h.elements.get('bulkResult').textContent,/1 snoozed for 30 minutes/);
}
{
  const input=structuredClone(fixture),h=await dashboard(input);
  selectVisible(h);input.monitor.snapshot.incidents[0].runId='replacement-run';
  h.events[0]({type:'PC_MONITOR_CHANGED'});await flush();
  assert.match(h.elements.get('selectionCount').textContent,/1 selected/,'selection does not carry into a changed incident context');
  input.attention.incidents[0].resolvedAt=now;h.events[0]({type:'PC_MONITOR_CHANGED'});await flush();
  assert.match(h.elements.get('selectionCount').textContent,/0 selected/,'resolved incidents leave selection');
}
const batchFixture=()=>{
  const input=structuredClone(fixture);input.attention.incidents=[];
  input.monitor.snapshot.incidents=Array.from({length:10},(_,i)=>({...incident,incidentId:`batch-${i}`,title:`Batch ${i}`,firstSeenAt:now-i}));
  return input;
};
{
  const input=batchFixture(),pending=[];
  const h=await dashboard(input,{actionHandler:(message,data)=>new Promise(resolve=>pending.push(()=>resolve(applyTriage(message,data))))});
  selectVisible(h);const work=h.elements.get('acknowledgeSelected').click();await flush();
  assert.equal(pending.length,4,'a batch sends no more than four requests at a time');
  await h.elements.get('stopBulkAction').click();pending.forEach(done=>done());await work;await flush();
  assert.equal(triageCalls(h).length,4,'stop does not send the six remaining requests');
  assert.match(h.elements.get('bulkResult').textContent,/4 acknowledged\. 0 not confirmed\. 6 not sent/);
  assert.match(h.elements.get('selectionCount').textContent,/6 selected/,'unsent work remains available after stopping');
}
{
  const input=batchFixture(),timers=new Map();
  const h=await dashboard(input,{timers,actionHandler:()=>new Promise(()=>{})});
  selectVisible(h);const work=h.elements.get('acknowledgeSelected').click();await flush();
  const deadlines=[...timers.values()].filter(x=>x.ms===15000);assert.equal(deadlines.length,4);
  for(const timer of deadlines)timer.fn();await work;await flush();
  assert.equal(triageCalls(h).length,4,'uncertain completion stops dispatching further actions');
  assert.match(h.elements.get('bulkResult').textContent,/0 acknowledged\. 4 not confirmed\. 6 not sent/);
  assert.match(h.elements.get('bulkResult').textContent,/may have completed/);
  assert.match(h.elements.get('selectionCount').textContent,/10 selected/);
}
{
  const h=await dashboard(batchFixture(),{actionHandler:()=>{throw new Error('The message port closed before a response was received.');}});
  selectVisible(h);await h.elements.get('acknowledgeSelected').click();await flush();
  assert.equal(triageCalls(h).length,4,'transport rejection is uncertain and stops unsent actions');
  assert.match(h.elements.get('bulkResult').textContent,/0 acknowledged\. 4 not confirmed\. 6 not sent/);
  assert.match(h.elements.get('bulkResult').textContent,/may have completed/);
  assert.match(h.elements.get('selectionCount').textContent,/10 selected/);
}
for(const result of [undefined,null,{}, {ok:'true'}]){
  const h=await dashboard(batchFixture(),{actionHandler:()=>result});
  selectVisible(h);await h.elements.get('acknowledgeSelected').click();await flush();
  assert.equal(triageCalls(h).length,4,'a missing or malformed acknowledgement stops unsent work');
  assert.match(h.elements.get('bulkResult').textContent,/0 acknowledged\. 4 not confirmed\. 6 not sent/);
  assert.match(h.elements.get('bulkResult').textContent,/may have completed/);
}
{
  const h=await dashboard(batchFixture(),{actionHandler:()=>({ok:false,error:'Confirmed backend refusal'})});
  selectVisible(h);await h.elements.get('acknowledgeSelected').click();await flush();
  assert.equal(triageCalls(h).length,10,'a confirmed per-item refusal does not suppress unrelated selected work');
  assert.match(h.elements.get('bulkResult').textContent,/0 acknowledged\. 10 not confirmed\. 0 not sent/);
}
{
  const input=structuredClone(fixture);let complete;
  const h=await dashboard(input,{actionHandler:(message,data)=>new Promise(resolve=>{complete=()=>{Object.assign(data.monitor.config,message.settings);resolve({ok:true});};})});
  h.elements.get('profileLabel').value='First draft';h.elements.get('profileLabel').listeners.get('input')({});
  const saving=h.elements.get('saveProfile').click();await flush();
  h.elements.get('profileLabel').value='Newer draft';h.elements.get('profileLabel').listeners.get('input')({});
  complete();await saving;await flush();
  assert.equal(input.monitor.config.label,'First draft');
  assert.equal(h.elements.get('profileLabel').value,'Newer draft','an earlier save cannot consume edits made while it was in flight');
  assert.match(h.elements.get('profileFeedback').textContent,/newer changes are still unsaved/);
  await h.elements.get('resetProfile').click();assert.equal(h.elements.get('profileLabel').value,'First draft');
}
{
  const input=structuredClone(fixture),h=await dashboard(input,{actionHandler:()=>({ok:false,error:'Profile write failed'})});
  h.elements.get('browserIdentity').value='firefox';h.elements.get('browserIdentity').listeners.get('change')({});
  await h.elements.get('saveProfile').click();await flush();
  assert.equal(h.elements.get('browserIdentity').value,'firefox');assert.match(h.elements.get('profileFeedback').textContent,/Profile write failed/);
}
for(const includeConfig of [false,true]){
  const input=structuredClone(fixture),readErrors={};input.monitor.config.label='Original profile';
  const h=await dashboard(input,{readErrors,actionHandler:(message,data)=>{
    Object.assign(data.monitor.config,message.settings);readErrors.PC_MONITOR_GET='Profile status unavailable';
    return {ok:true,...(includeConfig?{monitor:{config:structuredClone(data.monitor.config)}}:{})};
  }});
  h.elements.get('profileLabel').value='Saved new profile';h.elements.get('profileLabel').listeners.get('input')({});
  await h.elements.get('saveProfile').click();await flush();
  assert.equal(input.monitor.config.label,'Saved new profile');
  assert.equal(h.elements.get('profileLabel').value,'Saved new profile','a failed follow-up read cannot restore the pre-save profile');
  assert.match(h.elements.get('profileFeedback').textContent,includeConfig?/Browser profile saved/:/current profile status is not confirmed/);
}
{
  const input=structuredClone(fixture);input.monitor.config.label='Original profile';let reads=0,finishOldRead;
  const h=await dashboard(input,{monitorRead:data=>{
    if(++reads===1)return {ok:true,monitor:structuredClone(data.monitor)};
    if(reads===2){const old=structuredClone(data.monitor);return new Promise(resolve=>{finishOldRead=()=>resolve({ok:true,monitor:old});});}
    throw new Error('Later status unavailable');
  },actionHandler:(message,data)=>{
    data.monitor.config={...data.monitor.config,...message.settings,label:message.settings.label.trim()};
    return {ok:true,monitor:{config:structuredClone(data.monitor.config)}};
  }});
  h.events[0]({type:'PC_MONITOR_CHANGED'});await flush();
  h.elements.get('profileLabel').value='  Saved profile  ';h.elements.get('profileLabel').listeners.get('input')({});
  const saving=h.elements.get('saveProfile').click();await flush();finishOldRead();await saving;await flush();
  assert.equal(h.elements.get('profileLabel').value,'Saved profile','a pre-save status reply cannot overwrite the normalized accepted configuration');
  assert.equal(h.elements.get('resetProfile').hidden,true,'a proven accepted configuration need not remain an unsaved draft');
  assert.match(h.elements.get('profileFeedback').textContent,/Browser profile saved/);
}
{
  const input=structuredClone(fixture),timers=new Map();let at=now;
  input.monitor.snapshot.alertSettings={...settings,muteUntil:now+1000};
  const h=await dashboard(input,{timers,clock:()=>at});
  const deadline=[...timers.values()].find(x=>x.ms===1001);assert.ok(deadline,'existing mute schedules one local deadline render');
  const reads=h.calls.length;at+=1002;deadline.fn();await flush();
  assert.equal(h.elements.get('unmute').hidden,true,'expired mute controls update without another provider event');
  assert.equal(h.calls.length,reads,'deadline rendering does not poll the extension or provider');
}
{
  const input=structuredClone(fixture),timers=new Map();let at=now;
  input.attention.incidents=[];input.monitor.snapshot.incidents[0].snoozedUntil=now+1000;
  input.monitor.snapshot.incidents[0].firstSeenAt=now-59000;input.monitor.snapshot.sessions[0].observedAt=now-59000;
  const h=await dashboard(input,{timers,clock:()=>at});
  const beforeIncident=h.elements.get('incidentList').children[0],beforeSession=h.elements.get('sessionList').children[0];
  assert.match(beforeIncident.textContent,/Snoozed until/);assert.match(beforeSession.textContent,/59s ago/);
  assert.equal(h.elements.get('nextIncident').disabled,true);
  descendants(beforeIncident,element=>element.tagName==='BUTTON'&&element.textContent.startsWith('Open chat'))[0].focus();
  const deadline=[...timers.values()].find(timer=>timer.ms===1001);assert.ok(deadline);
  const reads=h.calls.length;at+=1002;deadline.fn();await flush();
  const afterIncident=h.elements.get('incidentList').children[0],afterSession=h.elements.get('sessionList').children[0];
  assert.notEqual(afterIncident,beforeIncident,'unchanged model data still expires the previously rendered snooze state');
  assert.notEqual(afterSession,beforeSession,'the rendered age projection changes when time advances');
  assert.doesNotMatch(afterIncident.textContent,/Snoozed until/);
  assert.match(afterIncident.textContent,/1m ago/);assert.match(afterSession.textContent,/1m ago/);
  assert.equal(h.elements.get('nextIncident').disabled,false);
  assert.equal(h.context.document.activeElement,descendants(afterIncident,element=>element.tagName==='BUTTON'&&element.textContent.startsWith('Open chat'))[0],'deadline rendering preserves the same-context action focus');
  assert.equal(h.calls.length,reads,'snooze expiry and age updates perform no additional status read');
}
{
  const input=structuredClone(fixture);input.attention.incidents=[];
  Object.assign(input.monitor.snapshot.incidents[0],{acknowledgedAt:now,resolvedAt:now});
  const h=await dashboard(input,{clock:()=>now});await h.elements.get('showResolved').click();
  const before=h.elements.get('incidentList').children[0];assert.match(before.textContent,/Acknowledged/);
  Object.assign(input.monitor.snapshot.incidents[0],{acknowledgedAt:now+10,resolvedAt:now+20});
  h.events[0]({type:'PC_MONITOR_CHANGED'});await flush();
  assert.equal(h.elements.get('incidentList').children[0],before,'different truthy acknowledgement/resolution timestamps preserve the unchanged rendered Boolean state');
  input.monitor.snapshot.incidents[0].acknowledgedAt=0;h.events[0]({type:'PC_MONITOR_CHANGED'});await flush();
  assert.notEqual(h.elements.get('incidentList').children[0],before,'a changed Boolean acknowledgement state replaces its displayed metadata');
  assert.doesNotMatch(h.elements.get('incidentList').textContent,/Acknowledged/);
}
{
  const input=structuredClone(fixture);
  input.attention.incidents[0].delivery={audio:'interrupted',notification:'accepted',audioError:'Reply lost after playback claim',retryExhausted:false};
  const h=await dashboard(input);
  assert.match(h.elements.get('incidentList').textContent,/Sound: interrupted; playback is uncertain/);
  assert.match(h.elements.get('incidentList').textContent,/Notification: accepted by browser/);
  assert.match(h.elements.get('incidentList').textContent,/Reply lost after playback claim/);
}
{
  const input=structuredClone(fixture);input.attention.incidents[0].delivery={audio:'failed',notification:'accepted',audioError:'Initial delivery failure'};
  const h=await dashboard(input,{clock:()=>now});
  const localCard=()=>h.elements.get('incidentList').children.find(element=>element.textContent.includes('Chrome request'));
  const before=localCard();assert.match(before.textContent,/Initial delivery failure/);
  h.events[0]({type:'PC_MONITOR_CHANGED'});await flush();
  assert.equal(localCard(),before,'an equivalent cloned delivery receipt retains its existing row');
  input.attention.incidents[0].delivery={audio:'started',notification:'accepted'};
  h.events[0]({type:'PC_MONITOR_CHANGED'});await flush();
  assert.notEqual(localCard(),before,'changed delivery text updates the existing incident even when its identity and status are unchanged');
  assert.match(localCard().textContent,/Sound: playback started/);assert.doesNotMatch(localCard().textContent,/Initial delivery failure/);
}
{
  const input=structuredClone(fixture);input.attention.incidents=[{...local,id:'remote-delivery',sourceId:'native:'+foreign,documentId:session.documentId,runId:session.runId,delivery:{audio:'failed',notification:'accepted',audioError:'Output unavailable'}}];
  const h=await dashboard(input);
  assert.match(h.elements.get('incidentList').textContent,/Sound: failed/,'exact live remote context can show this browser delivery journal');
  input.attention.incidents[0].runId='older-run';h.events[0]({type:'PC_MONITOR_CHANGED'});await flush();
  assert.doesNotMatch(h.elements.get('incidentList').textContent,/Output unavailable/,'a different run cannot inherit a delivery result');
  input.attention.incidents[0].runId=session.runId;input.attention.incidents.push({...input.attention.incidents[0],id:'ambiguous-episode'});
  h.events[0]({type:'PC_MONITOR_CHANGED'});await flush();
  assert.doesNotMatch(h.elements.get('incidentList').textContent,/Output unavailable/,'ambiguous open episodes do not guess delivery identity');
}
{
  const input=structuredClone(fixture);
  input.attention.incidents=[{...local,sourceId:'native:'+foreign,documentId:session.documentId,runId:session.runId,delivery:{audio:'failed',notification:'accepted',audioError:'Unique local receipt'}}];
  input.monitor.snapshot.incidents.push({...incident,incidentId:'duplicate-native-context'});
  const h=await dashboard(input);
  assert.equal(h.elements.get('incidentList').children.length,2,'ambiguous native history remains visible');
  assert.doesNotMatch(h.elements.get('incidentList').textContent,/Unique local receipt/,'one delivery record cannot be attributed to two open native episodes');
}
const viewChange=(h,id,value)=>{h.elements.get(id).value=value;h.elements.get(id).listeners.get(id==='searchAgents'?'input':'change')({});};
const visibleRows=(h,id,cls)=>h.elements.get(id).children.filter(element=>element.classList.contains(cls));
{
  const input=structuredClone(fixture),other='chrome:work:other-session';
  input.monitor.config.label='Work';
  input.monitor.snapshot.clients[0].label='Work';
  input.monitor.snapshot.clients.push({clientId:other,browser:'chrome',label:'Work',connected:true});
  input.monitor.snapshot.sessions.push({...session,clientId:own,sessionId:own+':7',browser:'chrome',documentId:local.documentId,runId:local.runId,title:'Own account'},
    {...session,clientId:other,sessionId:other+':7',browser:'chrome',title:'Other account'});
  input.monitor.snapshot.incidents.push({...incident,clientId:other,sessionId:other+':7',incidentId:'other-profile',title:'Other account'});
  const h=await dashboard(input,{actionHandler:applyTriage});
  const options=h.elements.get('profileFilter').children;
  assert.equal(options.length,4,'each exact source profile has one option, even when browser and labels match');
  const ownOption=options.find(option=>option.value==='this-browser'),otherOption=options.find(option=>option.value==='client:'+other);
  assert.notEqual(ownOption.textContent,otherOption.textContent,'duplicate profile labels receive an identity disambiguator');
  assert.match(ownOption.textContent,/1 chats.*1 need attention/,'native own session and pending local incident share this browser scope');
  viewChange(h,'profileFilter','this-browser');
  assert.equal(visibleRows(h,'sessionList','session').length,1);
  assert.match(h.elements.get('sessionList').textContent,/Own account/);
  assert.equal(visibleRows(h,'incidentList','incident').length,1);
  assert.match(h.elements.get('incidentList').textContent,/Chrome request/);
  assert.match(h.elements.get('scopeSummary').textContent,/1 of 3 chats.*1 incidents shown/);
  selectVisible(h);viewChange(h,'profileFilter','client:'+other);
  assert.match(h.elements.get('selectionCount').textContent,/0 selected/,'profile changes cannot keep another profile selected');
  selectVisible(h);await h.elements.get('acknowledgeSelected').click();await flush();
  assert.deepEqual(triageCalls(h).map(message=>[message.type,message.id]),[['PC_MONITOR_ACK','other-profile']],'a profile batch cannot acknowledge same-URL incidents in other accounts');
  assert.equal(input.attention.incidents[0].acknowledgedAt,0);
}
{
  const input=structuredClone(fixture);
  input.monitor.snapshot.clients.push({clientId:'chrome:alpha:browser-session',browser:'chrome',label:'Same label',connected:true},
    {clientId:'chrome:beta:browser-session',browser:'chrome',label:'Same label',connected:true});
  const h=await dashboard(input);
  const options=h.elements.get('profileFilter').children.filter(option=>option.textContent.includes('Same label'));
  assert.equal(options.length,2);
  assert.notEqual(options[0].textContent,options[1].textContent,'distinct profiles with the same instance suffix must remain distinguishable');
}
{
  const input=structuredClone(fixture);input.monitor.config.label='Local research';input.monitor.snapshot=null;input.monitor.connected=false;
  input.attention.sessions=[{...local,key:'local:7',status:'error'}];
  const h=await dashboard(input);
  viewChange(h,'searchAgents','Local research');
  assert.equal(visibleRows(h,'sessionList','session').length,1,'standalone session search includes the configured profile label');
  assert.equal(visibleRows(h,'incidentList','incident').length,1,'standalone incident search includes the same configured profile label');
  assert.match(h.elements.get('sessionList').textContent,/Local research/);
}
{
  const input=structuredClone(fixture),h=await dashboard(input);
  viewChange(h,'profileFilter','client:'+foreign);
  input.monitor.snapshot.clients=input.monitor.snapshot.clients.filter(client=>client.clientId!==foreign);
  input.monitor.snapshot.sessions=[];input.monitor.snapshot.incidents=[];
  h.events[0]({type:'PC_MONITOR_CHANGED'});await flush();
  assert.equal(h.elements.get('profileFilter').value,'client:'+foreign,'a disappearing profile does not silently expand the active view');
  assert.ok(h.elements.get('profileFilter').children.some(option=>option.value==='client:'+foreign&&/no current observations/.test(option.textContent)));
  assert.equal(visibleRows(h,'incidentList','incident').length,0,'local incident is still outside the selected missing profile');
  assert.equal(h.elements.get('attentionCount').textContent,'1','global incident count remains truthful outside the current scope');
  await h.elements.get('clearFilters').click();
  assert.equal(visibleRows(h,'incidentList','incident').length,1);
  assert.equal(h.elements.get('profileFilter').value,'all');
  assert.equal(h.context.document.activeElement,h.elements.get('searchAgents'));
}
{
  const input=structuredClone(fixture);
  input.monitor.snapshot.sessions[0].url='https://claude.ai/chat/shared';
  input.monitor.snapshot.incidents[0].url='https://claude.ai/chat/shared';
  const h=await dashboard(input);
  assert.deepEqual(h.elements.get('providerFilter').children.map(option=>option.value),['all','ChatGPT','Claude']);
  viewChange(h,'providerFilter','Claude');
  assert.equal(visibleRows(h,'sessionList','session').length,1);
  assert.equal(visibleRows(h,'incidentList','incident').length,1);
  assert.match(h.elements.get('incidentList').textContent,/Edge request/);
  viewChange(h,'browserFilter','chrome');
  assert.equal(visibleRows(h,'incidentList','incident').length,0,'browser and provider scopes intersect');
  await h.elements.get('clearFilters').click();
  assert.equal(visibleRows(h,'incidentList','incident').length,2);
  assert.equal(h.elements.get('clearFilters').hidden,true);
}
{
  const input=structuredClone(fixture);
  input.monitor.snapshot.sessions[0].url='https://not-chatgpt.com/c/shared';
  input.monitor.snapshot.incidents[0].url='https://not-chatgpt.com/c/shared';
  const h=await dashboard(input);
  viewChange(h,'providerFilter','ChatGPT');
  assert.equal(visibleRows(h,'sessionList','session').length,0,'lookalike hostnames must not claim a known provider');
  assert.equal(visibleRows(h,'incidentList','incident').length,1);
}
{
  const input=structuredClone(fixture),h=await dashboard(input),reads=h.calls.length;
  await h.elements.get('nextIncident').click();
  const first=h.context.document.activeElement;
  assert.equal(first.tagName,'BUTTON');assert.match(first.textContent,/Open chat/);
  let prevented=false;
  h.documentEvents.get('keydown')({key:'n',preventDefault(){prevented=true;}});
  assert.equal(prevented,true);assert.notEqual(h.context.document.activeElement,first,'N advances through pending visible incidents');
  h.documentEvents.get('keydown')({key:'N',shiftKey:true,preventDefault(){}});
  assert.equal(h.context.document.activeElement,first,'Shift+N moves back');
  assert.equal(h.calls.length,reads,'keyboard triage only changes focus; it never opens a chat or sends work');
  viewChange(h,'searchAgents','Chrome');h.elements.get('searchAgents').focus();
  h.documentEvents.get('keydown')({key:'n',preventDefault(){throw new Error('Typing N must remain text input');}});
  h.documentEvents.get('keydown')({key:'Escape',preventDefault(){}});
  assert.equal(h.elements.get('searchAgents').value,'');
  assert.equal(visibleRows(h,'incidentList','incident').length,2);
  h.context.document.activeElement={tagName:'DIV',isContentEditable:true};
  h.documentEvents.get('keydown')({key:'/',preventDefault(){throw new Error('Contenteditable input must retain its slash');}});
}
{
  const input=structuredClone(fixture);input.attention.incidents[0].acknowledgedAt=now;input.monitor.snapshot.incidents[0].snoozedUntil=now+60000;
  const h=await dashboard(input);
  assert.equal(h.elements.get('nextIncident').disabled,true,'pending navigation skips acknowledged and snoozed incidents');
}
for(const name of ['session','incident']){
  const input=structuredClone(fixture),h=await dashboard(input),id=name==='session'?'sessionList':'incidentList';
  const row=visibleRows(h,id,name)[0],open=descendants(row,element=>element.tagName==='BUTTON')[0];
  open.focus();
  if(name==='session')input.monitor.snapshot.sessions[0].reason='Still running a known tool';
  else input.monitor.snapshot.incidents[0].reason='A more precise failure description';
  // The newest native incident is first because equal timestamps keep source order.
  h.events[0]({type:'PC_MONITOR_CHANGED'});await flush();
  const replaced=visibleRows(h,id,name)[0],nextOpen=descendants(replaced,element=>element.tagName==='BUTTON')[0];
  assert.notEqual(replaced,row,'changed evidence updates its row');
  assert.equal(h.context.document.activeElement,nextOpen,'same-context evidence replacement preserves the focused action');
  if(name==='session')input.monitor.snapshot.sessions[0].documentId='new-document';
  else input.monitor.snapshot.incidents[0].documentId='new-document';
  h.events[0]({type:'PC_MONITOR_CHANGED'});await flush();
  assert.notEqual(h.context.document.activeElement,descendants(visibleRows(h,id,name)[0],element=>element.tagName==='BUTTON')[0],'focus does not transfer into a different document');
}
for(const action of ['selection','acknowledge','snooze']){
  const input=structuredClone(fixture);input.attention.incidents=[];
  const h=await dashboard(input);
  const control=()=>descendants(visibleRows(h,'incidentList','incident')[0],element=>action==='selection'?element.tagName==='INPUT':element.tagName==='BUTTON'&&element.textContent.startsWith(action==='acknowledge'?'Acknowledge':'Snooze'))[0];
  const previous=control();previous.focus();
  input.monitor.snapshot.incidents[0].reason='A newer observation in the same run';
  h.events[0]({type:'PC_MONITOR_CHANGED'});await flush();
  assert.notEqual(control(),previous);
  assert.equal(h.context.document.activeElement,control(),`${action} retains its exact action focus when evidence changes`);
  input.monitor.snapshot.incidents[0].runId='replacement-run';
  h.events[0]({type:'PC_MONITOR_CHANGED'});await flush();
  assert.notEqual(h.context.document.activeElement,control(),`${action} cannot inherit focus across a changed run even if the action remains enabled`);
}
{
  const input=structuredClone(fixture);input.attention.incidents=[];
  const h=await dashboard(input);
  const acknowledge=descendants(h.elements.get('incidentList'),element=>element.tagName==='BUTTON'&&element.textContent==='Acknowledge')[0];
  acknowledge.focus();input.monitor.snapshot.incidents[0].acknowledgedAt=now;
  h.events[0]({type:'PC_MONITOR_CHANGED'});await flush();
  assert.equal(h.context.document.activeElement,null,'a removed action cannot transfer focus to another action in the same row');
  h.elements.get('searchAgents').focus();input.monitor.snapshot.sessions[0].reason='Another live observation';
  h.events[0]({type:'PC_MONITOR_CHANGED'});await flush();
  assert.equal(h.context.document.activeElement,h.elements.get('searchAgents'),'refreshes do not scan or disturb focus outside the row lists');
}
{
  const input=structuredClone(fixture),parsed=[];
  const urlClass=class extends URL{constructor(value){super(value);parsed.push(value);}};
  const h=await dashboard(input,{urlClass});
  assert.deepEqual(parsed,[url],'shared session/incident URLs are classified once for the complete model');
  h.events[0]({type:'PC_MONITOR_CHANGED'});await flush();
  viewChange(h,'searchAgents','ChatGPT');viewChange(h,'searchAgents','');
  assert.equal(parsed.length,1,'unchanged status and filtering reuse URL-derived labels without reparsing');
  const nextUrl='https://claude.ai/chat/replacement';
  input.monitor.snapshot.sessions[0].url=nextUrl;input.monitor.snapshot.incidents[0].url=nextUrl;
  h.events[0]({type:'PC_MONITOR_CHANGED'});await flush();
  assert.deepEqual(parsed,[url,nextUrl],'navigation classifies a changed URL immediately');
  viewChange(h,'providerFilter','ChatGPT');
  assert.equal(visibleRows(h,'sessionList','session').length,0);
  assert.equal(visibleRows(h,'incidentList','incident').length,1,'provider filtering uses the current exact URLs in both lists');
  input.attention.incidents=[];h.events[0]({type:'PC_MONITOR_CHANGED'});await flush();
  assert.equal(h.elements.get('providerFilter').value,'ChatGPT','removing the last matching URL does not widen the selected scope');
  assert.equal(visibleRows(h,'incidentList','incident').length,0);
  input.attention.incidents=[structuredClone(local)];h.events[0]({type:'PC_MONITOR_CHANGED'});await flush();
  assert.deepEqual(parsed,[url,nextUrl,url],'URL metadata is bounded to the current complete model; removed URLs are evicted');
  assert.equal(visibleRows(h,'incidentList','incident').length,1,'a reintroduced source immediately returns to its existing provider scope');
}
{
  const input=batchFixture(),pending=[];
  const h=await dashboard(input,{actionHandler:(message,data)=>new Promise(resolve=>pending.push(()=>resolve(applyTriage(message,data))))});
  selectVisible(h);const work=h.elements.get('acknowledgeSelected').click();await flush();
  viewChange(h,'profileFilter','this-browser');
  pending.forEach(done=>done());await work;await flush();
  assert.equal(triageCalls(h).length,4,'changing the profile view stops queued work from the previous scope');
  assert.match(h.elements.get('bulkResult').textContent,/4 acknowledged\. 0 not confirmed\. 6 not sent/);
}
{
  const h=await dashboard(fixture,{refresh:{total:4,observed:1,rescanRequested:0,suspended:0,unavailable:1,superseded:2}});
  await h.elements.get('refreshMonitor').click();await flush();
  assert.match(h.elements.get('toast').textContent,/1 observed.*2 superseded observations ignored/);
}
{
  const input=structuredClone(fixture),states=['failed','cancelled','incomplete','waiting_for_user','queued','completed','running'];
  input.attention.incidents=[];
  input.monitor.snapshot.sessions=states.map((status,index)=>({...session,sessionId:`${foreign}:${index+1}`,tabId:index+1,status,title:`Lifecycle ${status}`}));
  input.monitor.snapshot.incidents=states.slice(0,4).map((kind,index)=>({...incident,incidentId:`lifecycle-${index}`,sessionId:`${foreign}:${index+1}`,kind,title:`Lifecycle ${kind}`}));
  const h=await dashboard(input);
  assert.equal(h.elements.get('totalCount').textContent,'7');
  assert.equal(h.elements.get('attentionCount').textContent,'4');
  assert.equal(h.elements.get('runningCount').textContent,'1','queued and stopped runs cannot inflate the running count');
  assert.equal(h.elements.get('completedCount').textContent,'1','incomplete cannot match completed');
  for(const [status,label,tone] of [['failed','Failed','danger'],['cancelled','Cancelled','warning'],['incomplete','Incomplete','warning'],['waiting_for_user','Your input needed','warning'],['queued','Queued',''],['completed','Completed','good']]){
    const row=visibleRows(h,'sessionList','session').find(element=>element.textContent.includes(`Lifecycle ${status}`));
    const badge=descendants(row,element=>element.classList.contains('session-status'))[0];
    assert.equal(badge.textContent,label);if(tone)assert.ok(badge.classList.contains(tone),`${status} has its honest severity`);
  }
  const failures=visibleRows(h,'incidentList','incident');
  assert.equal(failures.find(row=>row.textContent.includes('Lifecycle failed')).classList.contains('warning'),false,'native failed incidents retain critical severity');
  for(const status of ['cancelled','incomplete'])assert.ok(failures.find(row=>row.textContent.includes(`Lifecycle ${status}`)).classList.contains('warning'));
  for(const [filter,count] of [['attention',4],['running',1],['completed',1],['all',7]]){
    await h.filters.find(element=>element.dataset.filter===filter).click();
    assert.equal(visibleRows(h,'sessionList','session').length,count,`${filter} includes exactly the matching lifecycles`);
  }
}
console.log('agent-monitor-ui-logic.test.mjs: PASS (identity, focus, settings drafts, complete rendering/search, exact profile/provider scopes, scoped bulk triage, context-aware keyboard navigation, partial failures, stop/deadline behavior, honest delivery evidence, distinct lifecycle labels and filters)');
