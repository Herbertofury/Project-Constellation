'use strict';
const { randomUUID } = require('node:crypto');
const ORIGINAL = 'original';
const SPLIT_RATIOS = Object.freeze({left: 0.64, equal: 0.5, right: 0.36});
const PROVIDERS = Object.freeze({
  chatgpt: 'https://chatgpt.com/',
  claude: 'https://claude.ai/',
  grok: 'https://grok.com/',
  gemini: 'https://gemini.google.com/'
});
const CHAT_PATH = Object.freeze({
  chatgpt: /^\/c\/[a-zA-Z0-9_-]{1,128}$/,
  claude: /^\/chat\/[a-zA-Z0-9_-]{1,128}$/,
  gemini: /^\/app\/[a-zA-Z0-9_-]{1,128}$/
});
const MAX_EXTRA_TABS = 32;
function chatPage(provider, input) {
  if (!Object.hasOwn(CHAT_PATH, provider) || typeof input !== 'string' || input.length > 4096) return null;
  try {
    const candidate = new URL(input), home = new URL(PROVIDERS[provider]);
    if (candidate.origin !== home.origin || candidate.username || candidate.password || !CHAT_PATH[provider].test(candidate.pathname)) return null;
    return home.origin + candidate.pathname;
  } catch { return null; }
}
// An explicit provider home clears the previous page. Login and other unsupported
// routes never overwrite a valid restore address or become restore targets.
function restoreObservation(provider, url) {
  if (!Object.hasOwn(PROVIDERS, provider)) return undefined;
  if (url === PROVIDERS[provider]) return null;
  if (!Object.hasOwn(CHAT_PATH, provider)) return undefined;
  return chatPage(provider, url) ?? undefined;
}
// History events belong to the last committed main document. A failed
// document can change its own address but cannot supply a restore target.
function restoreRecorder(provider, {notice, remember}) {
  let revision = 0;
  let committed = false;
  function failed(code, mainFrame, expected = revision) {
    if (code === -3 || mainFrame !== true || expected !== revision) return;
    revision++;
    committed = false;
    notice('load-failed');
  }
  async function good(url) {
    const current = ++revision;
    if (restoreObservation(provider, url) === undefined) {
      notice('unsupported');
      return;
    }
    notice(null);
    try { await remember(url); }
    catch { if (revision === current) notice('save-failed'); }
  }
  return {
    revision: () => revision,
    commit(url, status) {
      if (!Number.isInteger(status) || status < 200 || status >= 400) {
        failed(status, true);
        return;
      }
      committed = true;
      return good(url);
    },
    inPage(url, mainFrame) {
      if (committed && mainFrame === true) return good(url);
    },
    failed
  };
}
const isId = value => typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value);
function label(value) {
  return typeof value === 'string' ? value.trim().replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 60) : '';
}
// Tab labels are local user metadata, never derived from a provider page.
function tabLabel(value) {
  if (typeof value !== 'string') return '';
  const plain = value.replace(/[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim();
  // Limit by UTF-16 units (the form's limit) without bisecting a code point.
  return plain.slice(0, 60).replace(/[\ud800-\udbff]$/, '').trimEnd();
}
function normalize(input) {
  const profiles = [], ids = new Set([ORIGINAL]);
  for (const item of Array.isArray(input?.profiles) ? input.profiles : []) {
    const name = label(item?.name);
    if (!isId(item?.id) || ids.has(item.id) || !name || !Object.hasOwn(PROVIDERS, item.provider)) continue;
    ids.add(item.id);
    profiles.push({id:item.id, name, provider:item.provider});
  }
  const tabs = profiles.map(p=>({id:p.id,profileId:p.id,name:'',url:null}));
  const byTab = new Map(tabs.map(t=>[t.id,t]));
  const profileById = new Map(profiles.map(p=>[p.id,p]));
  const accepted = new Set();
  const incoming = Array.isArray(input?.tabs) ? input.tabs : [];
  for (const item of incoming.slice(0, tabs.length+MAX_EXTRA_TABS)) {
    if (!isId(item?.id) || accepted.has(item.id)) continue;
    const profile = profileById.get(item.profileId);
    const existing = byTab.get(item.id);
    if (!profile || (existing && existing.profileId !== profile.id)) continue;
    const url = chatPage(profile.provider,item.url);
    const name = tabLabel(item.name);
    if (existing) Object.assign(existing, {name, url});
    else {
      if (tabs.length >= profiles.length+MAX_EXTRA_TABS || ids.has(item.id)) continue;
      ids.add(item.id); tabs.push({id:item.id,profileId:profile.id,name,url});
    }
    accepted.add(item.id);
  }
  const left = ids.has(input?.left) ? input.left : ORIGINAL;
  const right = ids.has(input?.right) && input.right !== left ? input.right : null;
  const splitSize = typeof input?.splitSize === 'string' && Object.hasOwn(SPLIT_RATIOS, input.splitSize) ? input.splitSize : 'equal';
  return {profiles, tabs, left, right, focus: right && input?.focus === 'right' ? 'right' : 'left', splitSize};
}
function viewState(state, notices = new Map()) {
  const selectedNotices = Object.fromEntries(state.tabs.flatMap(({id})=>{
    const notice = notices.get(id);
    return notice === 'unsupported' || notice === 'save-failed' || notice === 'load-failed' ? [[id,notice]] : [];
  }));
  return {...state,tabs:state.tabs.map(({id,profileId,name})=>({id,profileId,name})),restoreNotices:selectedNotices};
}
function observe(input, id, url) {
  const state = normalize(input);
  const tab = state.tabs.find(t=>t.id===id);
  const profile = tab && state.profiles.find(p=>p.id===tab.profileId);
  if (!profile) return null;
  const page = restoreObservation(profile.provider,url);
  if (page === undefined || page === tab.url) return null;
  tab.url=page;
  return state;
}
// New tabs and account forms bind to the pane the owner was using when they started.
function destinationPane(state, requested, expectedTab) {
  if (requested != null &&
      (!['left','right'].includes(requested) || !state[requested] || state[requested] !== expectedTab)) {
    throw new Error('This browser pane changed. Close this action and try again from the intended pane.');
  }
  return requested ?? state.focus;
}
function mutation(input, command) {
  const state = normalize(input);
  const exists = id => id === ORIGINAL || state.tabs.some(t => t.id === id);
  if (command?.action === 'create') {
    const name = label(command.name);
    if (!name || !Object.hasOwn(PROVIDERS, command.provider)) throw new Error('Enter a name and choose a supported browser provider.');
    const side = destinationPane(state, command.side, command.expectedTabId);
    const id = randomUUID();
    state.profiles.push({id,name,provider:command.provider});
    state[side]=id;
  } else if (command?.action === 'rename') {
    const item = state.profiles.find(p => p.id === command.id), name = label(command.name);
    if (!item || !name) throw new Error('Select a named container and enter a new name.');
    item.name = name;
  } else if (command?.action === 'rename-tab') {
    const tab = state.tabs.find(t=>t.id===command.id);
    if (!tab || typeof command.name !== 'string') throw new Error('Select a tab in a named browser account.');
    tab.name = tabLabel(command.name);
  } else if (command?.action === 'new-tab') {
    const opener=state.tabs.find(t=>t.id===command.openerId);
    const side = destinationPane(state, command.side, command.openerId);
    if (!opener || state.tabs.length-state.profiles.length>=MAX_EXTRA_TABS) {
      throw new Error('Select a named account and keep fewer than 32 additional tabs.');
    }
    const id=randomUUID();
    state.tabs.push({id,profileId:opener.profileId,name:'',url:null});
    state[side]=id;
  } else if (command?.action === 'close-tab') {
    const tab=state.tabs.find(t=>t.id===command.id);
    if (!tab || tab.id===tab.profileId) throw new Error('Only additional browser tabs can be closed.');
    const side = state.left === tab.id ? 'left' : state.right === tab.id ? 'right' : null;
    if (side) {
      const other = side === 'left' ? 'right' : 'left';
      const accountTabs = state.tabs.filter(t=>t.profileId===tab.profileId);
      const at = accountTabs.findIndex(t=>t.id===tab.id);
      const neighbor = [...accountTabs.slice(at+1), ...accountTabs.slice(0,at).reverse()]
        .find(t=>t.id!==state[other]);
      if (neighbor) state[side] = neighbor.id;
      else {
        // The account's remaining tab is already in the other pane. Keep its
        // exact view rather than duplicating it or choosing another account.
        state.left = state[other];
        state.right = null;
        state.focus = 'left';
      }
    }
    state.tabs=state.tabs.filter(t=>t.id!==tab.id);
  } else if (command?.action === 'select') {
    const side = command.side;
    if (!['left','right'].includes(side) || !exists(command.id)) throw new Error('Unknown pane or browser container.');
    const other = side === 'left' ? 'right' : 'left';
    if (state[other] === command.id) {
      if (!state[side]) throw new Error('Choose a different container for the second pane.');
      state[other] = state[side];
    }
    state[side] = command.id;
    state.focus = side;
  } else if (command?.action === 'resize') {
    if (!state.right || typeof command.size !== 'string' || !Object.hasOwn(SPLIT_RATIOS, command.size)) {
      throw new Error('Choose a split size with two browser panes open.');
    }
    state.splitSize = command.size;
  } else if (command?.action === 'single') {
    if (state.right && state.focus === 'right') state.left = state.right;
    state.right = null;
    state.focus = 'left';
  } else if (command?.action === 'swap') {
    if (!state.right) throw new Error('Open a second pane first.');
    [state.left, state.right] = [state.right, state.left];
    state.focus = state.focus === 'left' ? 'right' : 'left';
  } else throw new Error('Unsupported browser workspace action.');
  return normalize(state);
}
function partition(id) {
  if (!isId(id)) throw new Error('Unknown isolated browser profile.');
  return 'persist:constellation-browser-' + id;
}
function paneBounds(box, split, splitSize = 'equal') {
  const top = 48;
  const full = {...box, y:box.y+top, height:Math.max(1,box.height-top)};
  if (!split) return {left:full, right:null};
  const gutter = Math.min(8, Math.max(0, full.width - 2));
  const available = full.width - gutter;
  if (available < 2) return {left:full, right:{...full,x:full.x+full.width,width:0}};
  const minimum = Math.min(260, Math.floor(available / 2));
  const ratio = typeof splitSize === 'string' && Object.hasOwn(SPLIT_RATIOS, splitSize) ? SPLIT_RATIOS[splitSize] : SPLIT_RATIOS.equal;
  const first = Math.max(minimum,Math.min(available-minimum,Math.floor(available*ratio)));
  return {left:{...full,width:first},right:{...full,x:full.x+first+gutter,width:available-first}};
}
function allowNavigation(raw, fixture) {
  if (fixture && raw === fixture) return true;
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' && Boolean(url.hostname) && !url.username && !url.password;
  } catch { return false; }
}
module.exports = { ORIGINAL, PROVIDERS, normalize, viewState, mutation, observe, chatPage, restoreObservation, restoreRecorder, partition, paneBounds, allowNavigation };
