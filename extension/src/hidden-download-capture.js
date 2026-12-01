/* Metadata-only capture for inactive tabs. No recurring timer or file download. */
(() => {
  'use strict';
  const SELECTOR = 'a[href], [download], [data-testid*="file"], [data-testid*="attachment"], [aria-label*="file" i], [aria-label*="download" i]';
  function create({ enabled, identity, collect, persist, document:doc = document, MutationObserver:Observer = MutationObserver, schedule = setTimeout, cancel = clearTimeout }) {
    const seen = new Map(), pending = new Map();
    let observer = null, timer = null, busy = false, stopped = false, failures = 0, generation = 0;
    let roots = [], nodes = [], cursor = 0, context = '';
    const active = () => !stopped && doc.hidden && enabled();
    function enqueueRoot(root) {
      if (!root) return;
      if (roots.includes(doc)) return;
      if (roots.length >= 64) roots = [doc];
      else if (!roots.includes(root)) roots.push(root);
    }
    function arm(delay = 40) {
      if (timer !== null || busy || !active()) return;
      timer = schedule(() => { timer = null; void drain(); }, delay);
    }
    function event(root = doc) {
      if (!active()) return;
      failures = 0;
      enqueueRoot(root);
      arm();
    }
    function candidates(root) {
      return [...(root.matches?.(SELECTOR) ? [root] : []), ...(root.querySelectorAll?.(SELECTOR) || [])];
    }
    async function drain() {
      if (!active() || busy) return;
      const nextContext = identity();
      if (nextContext !== context) { context = nextContext; generation += 1; seen.clear(); pending.clear(); nodes = []; cursor = 0; roots = [doc]; }
      const currentGeneration = generation;
      busy = true;
      try {
        let budget = 120;
        while (budget > 0 && active()) {
          if (cursor >= nodes.length) {
            if (!roots.length) break;
            nodes = candidates(roots.shift()); cursor = 0;
          }
          if (cursor >= nodes.length) continue;
          const node = nodes[cursor++]; budget -= 1;
          if (!node.isConnected) continue;
          const row = collect(node);
          if (row?.id && row.signature && seen.get(row.id) !== row.signature) pending.set(row.id, row);
        }
        if (active() && pending.size) {
          const batch = [...pending.values()].slice(0, 120);
          const result = await persist(batch.map(({ signature, ...record }) => record));
          if (!result?.ok || result.ignored) throw new Error('Metadata persistence was not acknowledged.');
          if (currentGeneration !== generation || identity() !== context) return;
          for (const row of batch) {
            seen.set(row.id, row.signature);
            if (pending.get(row.id)?.signature === row.signature) pending.delete(row.id);
          }
          failures = 0;
        }
      } catch (_) {
        failures += 1;
      } finally {
        busy = false;
        // After three failures, stop until a later mutation/visibility/route
        // event. Neither an unavailable worker nor a static hidden tab polls.
        if (active() && failures < 3 && (pending.size || roots.length || cursor < nodes.length)) arm(failures ? 200 * (2 ** failures) : 40);
      }
    }
    function refresh() {
      observer?.disconnect();
      if (timer !== null) { cancel(timer); timer = null; }
      if (!active()) return;
      if (!observer) observer = new Observer((mutations) => {
        if (!active()) return;
        for (const mutation of mutations) {
          if (mutation.type === 'attributes') enqueueRoot(mutation.target);
          for (const node of mutation.addedNodes || []) if (node.nodeType === 1) enqueueRoot(node);
        }
        failures = 0; arm();
      });
      observer.observe(doc.documentElement, { subtree:true, childList:true, attributes:true, attributeFilter:['href','download','data-testid','aria-label'] });
      event(doc);
    }
    function reset() { generation += 1; context = ''; seen.clear(); pending.clear(); roots = []; nodes = []; cursor = 0; refresh(); }
    function suspend() { stopped = true; observer?.disconnect(); if (timer !== null) cancel(timer); timer = null; }
    function resume() { stopped = false; refresh(); }
    return Object.freeze({ refresh, reset, suspend, resume, event, drain, inspect:() => ({ pending:pending.size, seen:seen.size, failures, observing:Boolean(observer && active()), queued:roots.length + Math.max(0,nodes.length - cursor) }) });
  }
  globalThis.ProjectConstellationHiddenDownloads = Object.freeze({ create, SELECTOR });
})();
