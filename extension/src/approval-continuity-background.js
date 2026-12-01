import './approval-continuity-core.js';

const core = globalThis.ProjectConstellationApprovalContinuity;
const KEY = 'projectConstellationApprovalContinuity';
const SETTINGS = 'projectConstellationBrainSettings';
const MAX_REQUESTS = 4096;
let serial = Promise.resolve();

async function validate(message, sender) {
  const route = core.route(message.route);
  if (!route || sender?.frameId !== 0 || typeof sender.documentId !== 'string' || !sender.documentId || !Number.isInteger(sender?.tab?.id) || core.route(sender.url) !== route || core.route(sender.tab.url) !== route) throw new Error('Approval context is not the current top-frame conversation.');
  const tab = await chrome.tabs.get(sender.tab.id);
  if (core.route(tab?.url) !== route || tab?.discarded) throw new Error('Approval conversation changed or became unavailable.');
  const stored = await chrome.storage.local.get(SETTINGS);
  const grant = core.classify(message);
  if (!grant || (message.action !== 'deny' && !core.permitted(stored?.[SETTINGS]?.approvalAutopilot, grant))) throw new Error('Acknowledged approval policy does not permit this exact control.');
  const current = await chrome.tabs.get(sender.tab.id);
  if (core.route(current?.url) !== route || current?.discarded) throw new Error('Approval conversation changed while policy was being checked.');
  return { route, grant, key:core.requestKey(message) };
}

export async function handleApprovalContinuity(message, sender) {
  const task = serial.then(async () => {
    const { route, grant, key } = await validate(message, sender);
    if (!key) throw new Error('Approval request has no stable conversation epoch.');
    const stored = await chrome.storage.local.get(KEY);
    const journal = stored?.[KEY] || { version:1, requests:{} };
    if (journal.version !== 1 || !journal.requests || typeof journal.requests !== 'object' || Array.isArray(journal.requests)) throw new Error('Approval journal requires manual review.');
    const exists = Object.prototype.hasOwnProperty.call(journal.requests,key);
    const previous = journal.requests[key];
    if (exists && (!previous || typeof previous !== 'object')) throw new Error('Approval intent record is corrupt; manual review required.');
    if (message.action === 'deny' && !previous) {
      if (Object.keys(journal.requests).length >= MAX_REQUESTS) return {ok:false,action:'manual-review',reason:'Approval journal is full.'};
      journal.requests[key] = { state:'denied', connector:grant.connector, scope:grant.scope, route, epoch:message.epoch, requestId:String(message.requestId || ''), tabId:sender.tab.id, documentId:String(sender.documentId || ''), at:Date.now() };
      await chrome.storage.local.set({[KEY]:journal});
      return {ok:true};
    }
    if (message.action === 'reserve') {
      if (previous) return { ok:false, action:'manual-review', reason:'This request already has a durable approval intent; uncertain or completed actions are never replayed.' };
      if (Object.keys(journal.requests).length >= MAX_REQUESTS) return { ok:false, action:'manual-review', reason:'Approval journal is full; review and export it before clearing records.' };
      const ticket = crypto.randomUUID();
      journal.requests[key] = { ticket, state:'reserved', connector:grant.connector, scope:grant.scope, route, epoch:message.epoch, requestId:String(message.requestId || ''), tabId:sender.tab.id, documentId:String(sender.documentId || ''), at:Date.now() };
      await chrome.storage.local.set({ [KEY]:journal });
      // Validate after the durable write as well; denial leaves the reservation
      // intact so a navigation, restart or lost reply cannot cause replay.
      await validate(message, sender);
      return { ok:true, ticket };
    }
    if (!previous || previous.ticket !== message.ticket || previous.tabId !== sender.tab.id || previous.documentId !== String(sender.documentId || '')) throw new Error('Approval reservation does not belong to this document.');
    if (message.action === 'authorize') {
      if (previous.state !== 'reserved') return { ok:false, action:'manual-review', reason:'Approval intent was already consumed.' };
      if (previous.connector !== grant.connector || previous.scope !== grant.scope) throw new Error('Approval scope changed after reservation.');
      previous.state = 'executing'; previous.executingAt = Date.now();
      await chrome.storage.local.set({ [KEY]:journal });
      await validate(message, sender);
      return { ok:true, ticket:previous.ticket };
    }
    if (message.action === 'outcome' && previous.state === 'executing') {
      previous.state = message.closed === true ? 'dialog-closed' : 'unconfirmed';
      previous.finishedAt = Date.now();
      await chrome.storage.local.set({ [KEY]:journal });
      return { ok:true };
    }
    return { ok:false, action:'manual-review', reason:'Approval intent cannot be repeated.' };
  });
  serial = task.catch(() => {});
  return task;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type !== 'PC_APPROVAL_CONTINUITY') return false;
  handleApprovalContinuity(message, sender).then(sendResponse).catch((error) => sendResponse({ ok:false, action:'manual-review', reason:String(error?.message || error) }));
  return true;
});
