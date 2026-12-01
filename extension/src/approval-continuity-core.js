/* Exact, explicitly acknowledged conversation grants. No provider Retry/Send. */
(() => {
  'use strict';
  const normalize = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();
  const connectors = Object.freeze({ github: 'GitHub', 'google-drive': 'Google Drive' });
  const broader = /\b(?:all repositories|every repository|all files|all data|all projects|every project|all resources|all permissions|entire account|account[- ]wide|organization[- ]wide|org[- ]wide|full access|full control|admin(?:istrator)? access|owner access|write access|read and write|manage all|manage repositories|manage your account|all of your)\b/i;
  function route(value) {
    try {
      const url = new URL(value);
      if (url.protocol !== 'https:' || url.username || url.password || url.port || !['chatgpt.com', 'chat.openai.com'].includes(url.hostname)) return '';
      if (!/^\/(?:g\/[^/]+\/)?c\/[^/]+\/?$/.test(url.pathname)) return '';
      return `${url.origin}${url.pathname.replace(/\/$/, '')}${url.search}`;
    } catch (_) { return ''; }
  }
  function classify({ prompt = '', label = '', connector = '' } = {}) {
    const text = normalize(prompt), button = normalize(label);
    if (broader.test(text) || !connectors[connector]) return null;
    const recognized = connector === 'github' ? /\bgithub\b/i : /\b(?:google drive|drive\.google\.com)\b/i;
    if (!recognized.test(text) || !/\b(?:allow|permission|access|connect(?:or)?)\b/i.test(text)) return null;
    // Refuse mixed or mismatched connector labels even when the prompt names a
    // trusted service. A generic exact scope remains supported by provider UI.
    const match = button.match(/^allow(?: (github|google drive|drive))? for this (conversation|chat)$/i);
    if (match) {
      const named = (match[1] || '').toLowerCase();
      if (named && (connector === 'github' ? named !== 'github' : !['google drive', 'drive'].includes(named))) return null;
      return { connector, scope:'conversation', label:button };
    }
    if (/^allow once$/i.test(button)) return { connector, scope:'once', label:button };
    return null;
  }
  function permitted(policy, grant) {
    return Boolean(policy?.enabled === true && policy?.acknowledged === true && grant &&
      (grant.scope === 'conversation' ? policy.alwaysAllow !== false : grant.scope === 'once' && policy.fallbackAllowOnce === true));
  }
  function requestKey({ route: url, connector, epoch, requestId = '' } = {}) {
    const canonical = route(url);
    if (!canonical || !connectors[connector] || typeof epoch !== 'string' || !epoch || epoch.length > 300 || String(requestId).length > 300) return '';
    // Prompt text, button wording and grant scope deliberately do not participate:
    // their mutation must never permit a second action on an uncertain request.
    const conversation = new URL(canonical);
    return JSON.stringify([`${conversation.origin}${conversation.pathname}`, connector, epoch, String(requestId)]);
  }
  globalThis.ProjectConstellationApprovalContinuity = Object.freeze({ normalize, route, classify, permitted, requestKey });
})();
