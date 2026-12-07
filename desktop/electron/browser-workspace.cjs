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
const isId = value => typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value);
function label(value) {
  return typeof value === 'string' ? value.trim().replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 60) : '';
}
function normalize(input) {
  const profiles = [], ids = new Set([ORIGINAL]);
  for (const item of Array.isArray(input?.profiles) ? input.profiles : []) {
    const name = label(item?.name);
    if (!isId(item?.id) || ids.has(item.id) || !name || !Object.hasOwn(PROVIDERS, item.provider)) continue;
    ids.add(item.id);
    profiles.push({id:item.id, name, provider:item.provider});
  }
  const left = ids.has(input?.left) ? input.left : ORIGINAL;
  const right = ids.has(input?.right) && input.right !== left ? input.right : null;
  const splitSize = typeof input?.splitSize === 'string' && Object.hasOwn(SPLIT_RATIOS, input.splitSize) ? input.splitSize : 'equal';
  return {profiles, left, right, focus: right && input?.focus === 'right' ? 'right' : 'left', splitSize};
}
function mutation(input, command) {
  const state = normalize(input);
  const exists = id => id === ORIGINAL || state.profiles.some(p => p.id === id);
  if (command?.action === 'create') {
    const name = label(command.name);
    if (!name || !Object.hasOwn(PROVIDERS, command.provider)) throw new Error('Enter a name and choose a supported browser provider.');
    const id = randomUUID();
    state.profiles.push({id,name,provider:command.provider});
    if (state.right && state.focus === 'right') state.right = id;
    else state.left = id;
  } else if (command?.action === 'rename') {
    const item = state.profiles.find(p => p.id === command.id), name = label(command.name);
    if (!item || !name) throw new Error('Select a named container and enter a new name.');
    item.name = name;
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
module.exports = { ORIGINAL, PROVIDERS, normalize, mutation, partition, paneBounds, allowNavigation };
