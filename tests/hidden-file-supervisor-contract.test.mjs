import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import '../extension/src/brain-core.js';
import '../extension/src/provider-core.js';
import '../extension/src/hidden-download-capture.js';

// Execute the production extractor, including its real filename, provider and
// identity helpers. The queue harness below intentionally supplies its own
// collector and cannot detect files rejected before they enter that queue.
function productionCollector() {
  const source = readFileSync(new URL('../extension/src/content.js', import.meta.url), 'utf8');
  const start = source.indexOf('  function likelyFileName(');
  const end = source.indexOf('  const pendingVisibleFiles = ', start);
  assert.ok(start >= 0 && end > start, 'production file extractor boundaries exist');
  let chatId = 'chatgpt:metadata';
  const providers = globalThis.ProjectConstellationProviders;
  const collect = runInNewContext(`${source.slice(start, end)}\nfileRecordForNode`, {
    URL, brain: globalThis.ProjectConstellationBrainCore, providers,
    provider: { id: 'chatgpt' }, location: { href: 'https://chatgpt.com/c/metadata' },
    document: { hidden: true }, currentChatId: () => chatId, hashText: providers.hashString
  });
  return { collect, route: value => { chatId = value; } };
}

function fileNode(attributes = {}, text = '', owned = false) {
  const attrs = new Map(Object.entries(attributes));
  return {
    textContent: text,
    get href() { return attrs.has('href') ? new URL(attrs.get('href'), 'https://chatgpt.com/').href : ''; },
    getAttribute: name => attrs.get(name) ?? null,
    hasAttribute: name => attrs.has(name),
    setAttribute: (name, value) => attrs.set(name, value),
    matches: () => attrs.has('href') || attrs.has('download'),
    querySelector: () => null,
    closest: () => owned ? {} : null
  };
}

test('production collector captures explicit download names before URLs exist', () => {
  const { collect } = productionCollector();
  for (const name of ['final.txt', 'README', 'archive.tar.gz', 'résumé export']) {
    const row = collect(fileNode({ download: name }));
    assert.ok(row, `explicit download ${name} is metadata`);
    assert.equal(row.name, name);
    assert.equal(row.href, '');
    assert.equal(row.source, 'hidden-dom-metadata');
    assert.equal(row.embeddedDataUrl, undefined);
    assert.equal(row.text, undefined);
  }
  assert.equal(collect(fileNode({ download: '' }, 'Export data')).name, 'Export data');
  assert.equal(collect(fileNode({ download: '' })).name, 'file');
});

test('production collector preserves download identity across wrapper scans and URL promotion', () => {
  const { collect, route } = productionCollector();
  for (const name of ['final.txt', 'README']) {
    const node = fileNode({ download: name });
    const wrapper = fileNode({ 'data-testid': 'attachment' });
    wrapper.querySelector = () => node;
    const before = collect(wrapper);
    assert.ok(before);
    assert.equal(collect(node).signature, before.signature);
    assert.equal(collect(node).id, before.id);
    node.setAttribute('href', `https://chatgpt.com/download/${name}`);
    const after = collect(wrapper);
    assert.equal(after.id, before.id);
    assert.equal(after.name, name);
    assert.notEqual(after.signature, before.signature);
    assert.equal(collect(node).signature, after.signature);
    route('chatgpt:next-conversation');
    assert.notEqual(collect(node).id, before.id);
    route('chatgpt:metadata');
  }
});

test('production collector ignores ordinary placeholders, navigation and owned controls', () => {
  const { collect } = productionCollector();
  assert.equal(collect(fileNode({ 'data-testid': 'attachment' }, 'Preparing export')), null);
  assert.equal(collect(fileNode()), null);
  assert.equal(collect(fileNode({ href: 'https://chatgpt.com/c/next' }, 'Continue')), null);
  assert.equal(collect(fileNode({ download: 'final.txt' }, '', true)), null);
});
function harness(count=241){let observer,context='chat1',isEnabled=true,attempts=0,reject=false;const timers=new Map(),saved=[];let id=0;const rows=Array.from({length:count},(_,i)=>({id:`f${i}`,signature:`s${i}`,isConnected:true,nodeType:1,querySelectorAll:()=>[],matches:()=>true}));const doc={hidden:true,documentElement:{},querySelectorAll:()=>rows};const api=globalThis.ProjectConstellationHiddenDownloads.create({document:doc,enabled:()=>isEnabled,identity:()=>context,collect:n=>({id:n.id,signature:n.signature,name:n.id}),persist:async batch=>{attempts++;if(reject)throw Error('offline');saved.push(...batch);return{ok:true};},MutationObserver:class{constructor(fn){observer=fn;}observe(){}disconnect(){}},schedule:fn=>{timers.set(++id,fn);return id;},cancel:i=>timers.delete(i)});return{api,doc,rows,saved,timers,attempts:()=>attempts,fail:v=>reject=v,enable:v=>isEnabled=v,route:v=>context=v,mutate:()=>observer([{type:'childList',addedNodes:rows}]),async tick(){const [key,fn]=timers.entries().next().value||[];if(fn){timers.delete(key);fn();for(let i=0;i<10;i++)await Promise.resolve();}},async flush(){for(let i=0;i<50&&timers.size;i++)await this.tick();assert.equal(timers.size,0);}};}
test('241-file backlog drains every bounded batch once without polling',async()=>{const h=harness();h.api.refresh();await h.flush();assert.equal(h.saved.length,241);assert.equal(new Set(h.saved.map(x=>x.id)).size,241);assert.equal(h.api.inspect().seen,241);h.mutate();await h.flush();assert.equal(h.saved.length,241);assert.ok(h.attempts()>=3);});
test('failed batches are not marked seen; retry stops at three then event recovers all',async()=>{const h=harness();h.fail(true);h.api.refresh();await h.flush();assert.equal(h.attempts(),3);assert.equal(h.api.inspect().seen,0);assert.equal(h.saved.length,0);h.fail(false);h.mutate();await h.flush();assert.equal(h.saved.length,241);});
test('visible and disabled tabs never scan; resume captures current metadata',async()=>{const h=harness(3);h.doc.hidden=false;h.api.refresh();assert.equal(h.timers.size,0);h.doc.hidden=true;h.enable(false);h.api.refresh();assert.equal(h.timers.size,0);h.enable(true);h.api.refresh();await h.flush();assert.equal(h.saved.length,3);h.api.suspend();h.mutate();assert.equal(h.timers.size,0);h.rows[0].signature='changed';h.api.resume();await h.flush();assert.equal(h.saved.length,4);});
test('route reset does not reuse previous-conversation deduplication',async()=>{const h=harness(2);h.api.refresh();await h.flush();h.route('chat2');h.api.reset();await h.flush();assert.equal(h.saved.length,4);});
test('detached controls never become artifacts',async()=>{const h=harness(2);h.rows[0].isConnected=false;h.api.refresh();await h.flush();assert.equal(h.saved.length,1);});
