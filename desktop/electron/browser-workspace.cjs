'use strict';
const { randomUUID } = require('node:crypto');
const ORIGINAL = 'original';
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
  return {profiles, left, right, focus: right && input?.focus === 'right' ? 'right' : 'left'};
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
function paneBounds(box, split) {
  const top = 48;
  const full = {...box, y:box.y+top, height:Math.max(1,box.height-top)};
  if (!split) return {left:full, right:null};
  const gutter = 8;
  const first = Math.max(1,Math.floor((full.width-gutter)/2));
  return {left:{...full,width:first},right:{...full,x:full.x+first+gutter,width:Math.max(1,full.width-first-gutter)}};
}
function allowNavigation(raw, fixture) {
  if (fixture && raw === fixture) return true;
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' && Boolean(url.hostname) && !url.username && !url.password;
  } catch { return false; }
}
module.exports = { ORIGINAL, PROVIDERS, normalize, mutation, partition, paneBounds, allowNavigation };
