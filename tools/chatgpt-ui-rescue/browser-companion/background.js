import './core.js';
const C = globalThis.PCXTaskRecoveryCore;
const ALARM = 'pcx-task-recovery-check-v1';
const CONFIG_KEY = C.KEY + '.config';
const FILE_ROOT = new URL('.', import.meta.url).pathname.slice(1);
const RUN_LEASE_MS = 10 * 60 * 1000;
const DISCOVERY_LEASE_MS = 2 * 60 * 1000;
let flight = null, pending = false, pendingTimer = null;
const now = () => new Date().toISOString();
async function load() {
  const values = await chrome.storage.local.get([C.KEY, CONFIG_KEY]);
  const state = values[C.KEY] || C.initial();
  state.config = C.config(values[CONFIG_KEY] || (state.version === C.VERSION ? state.config : {}));
  state.version = C.VERSION;
  state.incidents ||= {}; state.sessions ||= {}; state.history ||= []; state.scannedKeys ||= []; state.discoveryActions ||= {};
  return state;
}
async function save(state) {
  const current = (await chrome.storage.local.get(CONFIG_KEY))[CONFIG_KEY];
  if (current) state.config = C.config(current);
  await chrome.storage.local.set({[C.KEY]: state});
}
async function isEnabled() { return (await load()).config.enabled; }
async function ensureAlarm() {
  const state = await load();
  if (!state.config.enabled || !(state.inspectionLeaseUntil > Date.now())) { await chrome.alarms.clear(ALARM); return; }
  const sessions=Object.values(state.sessions).filter(s=>!s.detached&&!s.resolved);
  const active=sessions.some(s=>/WAITING|ACTION_INTENT|OPENING/.test(s.status));
  const running=sessions.some(s=>s.status==='RUNNING_OBSERVED');
  const delay=active?30000:running?5*60000:state.config.intervalMinutes*60000;
  // Every alarm is one-shot and belongs to a finite inspection lease. DOM,
  // browser and user events drive normal observation; there is no minute poll.
  const when=Math.min(Date.now()+delay,state.inspectionLeaseUntil);
  await chrome.alarms.create(ALARM,{when});
}
async function getTab(id) { if (!Number.isInteger(id)) return null; try { return await chrome.tabs.get(id); } catch { return null; } }
async function message(tabId, data) {
  try { return await chrome.tabs.sendMessage(tabId, data, {frameId: 0}); }
  catch (error) {
    // Only a read can be retried after listener injection. A lost action receipt
    // may mean the click already happened; resending would duplicate it.
    if (data.type !== 'PCX_RECOVERY_INSPECT') throw error;
    const tab = await getTab(tabId);
    if (!tab || tab.pendingUrl || tab.status==='loading' || !C.site(tab.url) || data.expectedUrl && tab.url!==data.expectedUrl) throw new Error('Managed page unavailable or outside ChatGPT');
    await chrome.scripting.executeScript({target: {tabId, frameIds: [0]}, files: [FILE_ROOT + 'core.js', FILE_ROOT + 'page.js', FILE_ROOT + 'content.js']});
    return chrome.tabs.sendMessage(tabId, data, {frameId: 0});
  }
}
async function ensureScheduler(state) {
  const current = await getTab(state.schedulerTabId);
  if (current && C.schedule(current.url || current.pendingUrl)) return current;
  // An unexpected navigation is user-owned. Never commandeer that tab.
  if (current) C.audit(state, 'SCHEDULER_NAVIGATED_AWAY', {tabId: current.id});
  if (!await isEnabled()) throw new Error('Recovery paused before creating a scheduler tab');
  const tab = await chrome.tabs.create({url: 'https://chatgpt.com/schedules', active: false});
  state.schedulerTabId = tab.id; state.lastRefresh = now(); state.scannedKeys = [];
  C.audit(state, 'CONTROL_TAB_CREATED', {tabId: tab.id});
  await save(state);
  return tab;
}
async function perform(state, tabId, session, plan) {
  const incident = state.incidents[plan.key];
  incident.actions ||= {};
  incident.actions[plan.actionKey] = {at: now(), status: 'INTENT_PERSISTED'};
  incident.resetByHealthy=false;
  session.lastActionAt = Date.now();
  session.status = 'ACTION_INTENT_PERSISTED';
  session.pendingToken = plan.action.token;
  session.pendingKind = plan.action.kind;
  C.audit(state, 'ACTION_INTENT', {task: session.title, kind: plan.action.kind, tabId});
  // Write before clicking. If Chrome dies between dispatch and receipt, no blind replay.
  await save(state);
  const live=await getTab(tabId), current=(await load()).config;
  if (!current.enabled || !C.allowed({...session,attention:true},current) || plan.action.kind==='continue-run'&&!current.allowContinuation || !live || live.pendingUrl || live.status==='loading' || live.url!==session.inspectedUrl) {
    incident.actions[plan.actionKey].status='CANCELLED_BEFORE_DISPATCH'; session.status='STATE_CHANGED_BEFORE_ACTION'; session.pendingToken=null; await save(state); return;
  }
  const ack = await message(tabId, {type: 'PCX_RECOVERY_ACT', action: plan.action, active: session})
    .catch(error => ({ok: false, reason: 'ACK_UNAVAILABLE: ' + error.message}));
  incident.actions[plan.actionKey].status = ack?.ok ? 'CLICK_DISPATCHED_NOT_VERIFIED' : 'NOT_EXECUTED_OR_UNCERTAIN';
  session.status = ack?.ok ? 'WAITING_FOR_RUN_EVIDENCE' : 'ACTION_NOT_VERIFIED';
  session.pendingToken=null;
  C.audit(state, 'ACTION_RESULT', {task: session.title, kind: plan.action.kind, ok: !!ack?.ok, reason: ack?.reason || ''});
  await save(state);
  if(state.inspectionLeaseUntil>Date.now()) requestWake('post-action', 500);
}
function observe(state, session, status) {
  if (session.status !== status) C.audit(state, 'RUN_OBSERVATION', {task: session.title, status});
  session.status = status; session.lastObserved = now();
  const incident = state.incidents[session.key];
  if (incident) {
    incident.status = status;
    incident.lastObserved = session.lastObserved;
  }
}
async function checkSession(state, tabId, session) {
  if(session.detached||session.resolved) return;
  const tab = await getTab(tabId);
  if (!tab) { observe(state, session, 'RECOVERY_TAB_CLOSED'); session.detached=true; return; }
  if (tab.pendingUrl || !C.site(tab.url)) { observe(state, session, 'USER_NAVIGATED_AWAY'); session.detached=true; return; }
  if (tab.status === 'loading') return;
  if (session.conversationUrl && C.conversation(tab.url) && new URL(tab.url).pathname !== new URL(session.conversationUrl).pathname) {
    observe(state, session, 'USER_NAVIGATED_TO_ANOTHER_RUN'); session.detached=true; return;
  }
  const snapshot = await message(tabId, {type: 'PCX_RECOVERY_INSPECT', active: session, expectedUrl:tab.url});
  const live=await getTab(tabId);
  if(!live||live.pendingUrl||live.status==='loading'||live.url!==tab.url||snapshot.url!==tab.url){observe(state,session,'STATE_CHANGED_DURING_INSPECTION');return;}
  const incident=state.incidents[session.key]||(state.incidents[session.key]={actions:{},actionEpoch:0});
  session.inspectedUrl=snapshot.url;
  // Only new current assistant output resets continuation deduplication. A
  // stale Stop button, spinner, toolbar, new label or old answer cannot do it.
  if(snapshot.bound&&!C.safety(snapshot)&&snapshot.running&&snapshot.progressFingerprint&&snapshot.progressFingerprint!==incident.progressFingerprint){
    if(incident.progressFingerprint!==undefined){incident.actionEpoch=(incident.actionEpoch||0)+1;incident.resetByHealthy=true;}
    incident.progressFingerprint=snapshot.progressFingerprint;
    session.leaseUntil=Date.now()+RUN_LEASE_MS;
  }
  incident.progressFingerprint??=snapshot.progressFingerprint||'';
  session.leaseUntil ||= Date.parse(session.openedAt||now())+RUN_LEASE_MS;
  if(Date.now()>=session.leaseUntil){observe(state,session,'OBSERVATION_LEASE_EXPIRED');return;}
  const plan = C.plan(snapshot, state, session);
  if (plan.status === 'ACTION_READY') { await perform(state, tabId, session, plan); return; }
  // Asynchronously mounted dialogs/routes need time, not another Follow-up click.
  if (plan.status!=='ACTION_ALREADY_ATTEMPTED' && !C.safety(snapshot) && !snapshot.running && !snapshot.completed && Date.now() - session.lastActionAt < 8000) {
    session.status = 'WAITING_FOR_UI_TRANSITION'; requestWake('transition', 500); return;
  }
  observe(state, session, plan.status==='ACTION_ALREADY_ATTEMPTED'?'AWAITING_PROGRESS_OR_REVIEW':plan.status);
  if (state.schedulerTabId === tabId) state.schedulerTabId = null;
  if (plan.status === 'UI_COMPLETION_OBSERVED') {
    session.resolved=true;
    incident.resetByHealthy=false;
    // A positively completed, controller-owned idle tab can be retired without altering the task.
    const current=await getTab(tabId);
    if (session.openedByController && current && !current.active && !current.pinned && !current.pendingUrl && current.url===session.inspectedUrl && !snapshot.draft && await isEnabled()) { await chrome.tabs.remove(tabId); session.detached=true; }
  }
  // Other sessions remain under observation, including those waiting for legitimate consent.
  // When consent changes, this very same method resumes safe continuation automatically.
}
async function scanScheduler(state, reason) {
  const tab = await ensureScheduler(state);
  if (tab.status === 'loading') { state.status = 'PAGE_LOADING'; return; }
  const snapshot = await message(tab.id, {type: 'PCX_RECOVERY_INSPECT', expectedUrl:tab.url});
  const unsafe = C.safety(snapshot);
  if (unsafe) { state.status = unsafe; return; }
  for (const task of snapshot.tasks || []) {
    const k = C.key(task);
    if (!state.scannedKeys.includes(k)) state.scannedKeys.push(k);
    const incident = state.incidents[k];
    if (incident && (task.running || task.completed) && !task.attention && !task.paused) incident.resetByHealthy = true;
  }
  const plan = C.plan(snapshot, state);
  state.lastInspection = now(); state.status = plan.status;
  state.coverage = 'SCANNING_VISIBLE_LIST';
  if (plan.status === 'ACTION_READY') {
    const session = {key: plan.key, title: plan.task.title, id: plan.task.id, runId: plan.task.runId,
      conversationUrl:plan.task.conversationUrl||'', inspectedUrl:snapshot.url,
      openedByController: true, openedAt: now(), lastActionAt: Date.now(), leaseUntil:Date.now()+RUN_LEASE_MS, status: 'OPENING_FOLLOWUP'};
    state.incidents[plan.key] = {title: plan.task.title, fingerprint: plan.task.fingerprint,
      wasAttention: true, resetByHealthy: false, actions: {}, actionEpoch:0, progressFingerprint:snapshot.progressFingerprint||'', status: session.status};
    state.sessions[tab.id] = session;
    // Reserve the origin tab before the click to prevent duplicate handling after a crash.
    await perform(state, tab.id, session, plan);
    return;
  }
  if (snapshot.recognized) {
    if(!(state.discoveryLeaseUntil>Date.now())){state.coverage='DISCOVERY_LEASE_EXPIRED';return;}
    const scanKey=tab.id+'|'+(snapshot.discoveryFingerprint||C.hash(JSON.stringify(snapshot.tasks||[])));
    if(state.discoveryActions[scanKey]){state.coverage='WAITING_FOR_LIST_CHANGE';return;}
    state.discoveryActions[scanKey]={at:now(),status:'INTENT_PERSISTED'};
    await save(state);
    const current=await getTab(tab.id);
    if(!await isEnabled()||!current||current.pendingUrl||current.status==='loading'||current.url!==snapshot.url){state.coverage='DISCOVERY_STATE_CHANGED';return;}
    const more = await message(tab.id, {type: 'PCX_RECOVERY_SCAN_MORE'});
    state.discoveryActions[scanKey].status=more.status;
    state.coverage = more.status;
    if (['SCROLLED', 'MORE_TASKS_REQUESTED', 'NEXT_PAGE_REQUESTED', 'LOADING_MORE'].includes(more.status)&&state.discoveryLeaseUntil>Date.now()) requestWake('list-discovery', 600);
  }
}
async function cycle(reason) {
  const state = await load();
  if (!state.config.enabled) return;
  if(['user-check','configuration','startup','installed','page-ready','dom-change','tab-closed'].includes(reason)||!state.inspectionLeaseUntil){
    state.inspectionLeaseUntil=Date.now()+state.config.intervalMinutes*60000;
    if(['user-check','configuration','startup','installed'].includes(reason)||!state.discoveryLeaseUntil) state.discoveryLeaseUntil=Date.now()+DISCOVERY_LEASE_MS;
    if(reason==='user-check')for(const session of Object.values(state.sessions))if(!session.detached&&!session.resolved)session.leaseUntil=Date.now()+RUN_LEASE_MS;
  }
  if(Date.now()>=state.inspectionLeaseUntil){state.status='INSPECTION_LEASE_EXPIRED';await save(state);return;}
  const started = Date.now();
  // Round-robin cursor keeps many blocked runs from starving later ones.
  const ids = Object.keys(state.sessions);
  const offset = ids.length ? (state.sessionCursor || 0) % ids.length : 0;
  for (let n = 0; n < ids.length; n++) {
    if (!await isEnabled()) return;
    const index = (offset + n) % ids.length, id = ids[index];
    try { await checkSession(state, Number(id), state.sessions[id]); }
    catch (error) { if(state.sessions[id])observe(state, state.sessions[id], 'INSPECTION_UNAVAILABLE'); if(state.schedulerTabId===Number(id))state.schedulerTabId=null; C.audit(state, 'INSPECTION_ERROR', {message: String(error.message)}); }
    state.sessionCursor = (index + 1) % ids.length;
    await save(state);
    // This is a resumable work lease, not a cap on tasks inspected.
    if (Date.now() - started > 18000) { requestWake('session-continuation', 500); return; }
  }
  if (!await isEnabled()) return;
  if (state.schedulerTabId !== null && state.sessions[state.schedulerTabId]&&!state.sessions[state.schedulerTabId].detached&&!state.sessions[state.schedulerTabId].resolved) { await save(state); return; }
  try { await scanScheduler(state, reason); }
  catch (error) { state.status = 'PAGE_NOT_READY'; C.audit(state, 'SCHEDULE_INSPECTION_ERROR', {message: String(error.message)}); }
  await save(state);
  const blockers = Object.values(state.sessions).filter(x => /REQUIRED|AMBIGUOUS|UNVERIFIED|NO_SAFE|NOT_VERIFIED/.test(x.status));
  await chrome.action.setBadgeText({text: blockers.length ? '!' : Object.values(state.sessions).some(s => s.status === 'RUNNING_OBSERVED') ? '>' : ''}).catch(() => {});
}
function requestWake(reason, ms = 250) {
  if (pendingTimer) return;
  pendingTimer = setTimeout(() => { pendingTimer = null; void kick(reason); }, ms);
}
function kick(reason) {
  if (flight) { pending = true; return flight; }
  flight = (async () => {
    try { await cycle(reason); }
    catch (error) {
      const state = await load(); state.status = 'CONTROLLER_ERROR';
      C.audit(state, 'CONTROLLER_ERROR', {message: String(error.message)}); await save(state);
    } finally { await ensureAlarm().catch(()=>{}); flight = null; if (pending) { pending = false; requestWake('coalesced-event'); } }
  })();
  return flight;
}
chrome.alarms.onAlarm.addListener(a => { if (a.name === ALARM) void kick('alarm'); });
chrome.runtime.onStartup.addListener(() => { void ensureAlarm().then(() => kick('startup')); });
chrome.runtime.onInstalled.addListener(() => { void ensureAlarm().then(() => kick('installed')); });
chrome.tabs.onUpdated.addListener((id, changes) => {
  if (changes.status !== 'complete') return;
  void load().then(s => { if (s.schedulerTabId === id || s.sessions[id]) requestWake('page-ready'); });
});
chrome.tabs.onRemoved?.addListener(id=>{void load().then(s=>{if(s.schedulerTabId===id||s.sessions[id])requestWake('tab-closed');});});
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (sender.id !== chrome.runtime.id) return;
  if(msg?.type==='PCX_RECOVERY_ACTION_CHECK'&&sender.tab&&sender.frameId===0){
    (async()=>{
      const state=await load(),session=state.sessions[sender.tab.id],tab=await getTab(sender.tab.id);
      const ok=!!(state.config.enabled&&session&&C.allowed({...session,attention:true},state.config)&&!session.detached&&!session.resolved&&session.pendingToken===msg.token&&session.pendingKind===msg.kind&&session.key===msg.activeKey&&
        (msg.kind!=='continue-run'||state.config.allowContinuation)&&tab&&!tab.pendingUrl&&tab.status!=='loading'&&tab.url===session.inspectedUrl&&sender.url===session.inspectedUrl&&C.site(sender.url));
      reply({ok});
    })().catch(()=>reply({ok:false})); return true;
  }
  if (msg?.type === 'PCX_RECOVERY_DOM_CHANGED' && sender.tab && sender.frameId === 0) {
    if(!C.site(sender.url)||typeof msg.signature!=='string'||msg.signature.length>128)return;
    void load().then(s => { if (s.schedulerTabId === sender.tab.id || s.sessions[sender.tab.id]) requestWake('dom-change'); });
    return;
  }
  if (!sender.url?.startsWith(chrome.runtime.getURL(''))) return;
  if (msg?.type === 'PCX_RECOVERY_STATE') { load().then(reply); return true; }
  if (msg?.type === 'PCX_RECOVERY_CHECK') { kick('user-check').then(load).then(reply); return true; }
  if (msg?.type === 'PCX_RECOVERY_CONFIG') {
    (async () => {
      const state = await load(), cfg = C.config({...state.config, ...msg.config});
      await chrome.storage.local.set({[CONFIG_KEY]: cfg}); await ensureAlarm(); reply({ok: true, config: cfg});
      if (cfg.enabled) requestWake('configuration');
      else { if(pendingTimer)clearTimeout(pendingTimer);pendingTimer=null;pending=false; }
    })(); return true;
  }
});
void chrome.storage.local.setAccessLevel({accessLevel: 'TRUSTED_CONTEXTS'}).catch(() => {});
void ensureAlarm();
