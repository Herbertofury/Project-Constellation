(function(){
  'use strict';
  if (globalThis.PCXScheduleRecoveryPage) return;
  let tokens=new Map();
  let domNoticeTimer=0;
  let lastDomSignature='';
  const norm=s=>String(s||'').replace(/[\u2010-\u2015]/g,'-').replace(/\s+/g,' ').trim();
  const hash=s=>{let h=2166136261;for(const c of String(s)){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}return(h>>>0).toString(16)};
  const visible=e=>!!e&&e.isConnected&&!e.closest('[hidden],[aria-hidden="true"],[inert]')&&getComputedStyle(e).display!=='none'&&getComputedStyle(e).visibility!=='hidden'&&!!e.getClientRects().length;
  const label=e=>norm(e?.getAttribute('aria-label')||e?.innerText||e?.textContent||e?.value||'');
  const text=e=>norm(e?.innerText||e?.textContent||'');
  const controls=s=>[...s.querySelectorAll('button,a[href],[role="button"]')].filter(visible);
  const schedule=()=>/^\/(scheduled|schedules|tasks)(\/|$)/.test(location.pathname);
  const security=/permission required|approval required|approve (this|the) action|allow (this|the) (app|action)|grant .*access|additional approval|administrator consent|two.factor|2fa|one.time (code|password)|confirm (the )?(payment|purchase|deletion|transfer)/i;
  const forbidden=/^(allow(?: .*)?|approve(?: .*)?|confirm(?: .*)?|grant(?: .*)?|review access|review permission|always allow|never ask|don.t ask again|accept(?: .*)?)$/i;
  const recoveryControl=/^(follow[ -]?up|resume|continue generating|continue|view details|open task|log in|sign in|stop generating|stop streaming|stop response|allow(?: .*)?|approve(?: .*)?)$/i;
  const scopes=()=>{const d=[...document.querySelectorAll('[role="dialog"],[aria-modal="true"]')].filter(visible);return d.length?d:[document.querySelector('main')||document.body]};
  const approval=()=>scopes().some(s=>controls(s).some(c=>forbidden.test(label(c)))||security.test(text(s)));
  const composer=()=>[...document.querySelectorAll('#prompt-textarea,[contenteditable="true"][role="textbox"],textarea')].find(visible);
  const draft=()=>{const e=composer();return !!e&&!!norm(e.value??e.innerText)};
  const busy=()=>controls(document).some(e=>/^(stop generating|stop streaming|stop response)$/i.test(label(e))||e.getAttribute('data-testid')==='stop-button');
  const signedOut=()=>/^\/(auth|login|signin)(\/|$)/.test(location.pathname)||(controls(document).some(b=>/^(log in|sign in)$/i.test(label(b)))&&!composer());
  const challenge=()=>/^(just a moment|verify you are human|security verification)/i.test(document.title)||!![...document.querySelectorAll('iframe[src*="challenges.cloudflare.com"]')].find(visible);
  const identity=b=>JSON.stringify([norm(b?.title),b?.id||'',b?.runId||'',b?.conversationUrl||'']);
  function conversationPath(value){try{const u=new URL(value,location.origin);return u.origin==='https://chatgpt.com'&&!u.username&&!u.password&&/^\/c\/[^/]+\/?$/.test(u.pathname)?u.pathname.replace(/\/$/,''):''}catch{return''}}
  function boundScope(active){
    const target=conversationPath(active?.conversationUrl||active?.runId||'');
    if(target)return conversationPath(location.href)===target?(document.querySelector('main')||document.body):null;
    if(!schedule()||!active)return null;
    const matches=cardRoots().filter(r=>{
      const title=norm(r.getAttribute('data-task-title')||[...r.querySelectorAll('h1,h2,h3,h4,[role="heading"]')].filter(visible).map(text).find(Boolean));
      const id=r.getAttribute('data-task-id')||r.getAttribute('data-automation-id')||'';
      const runId=r.getAttribute('data-run-id')||r.querySelector('a[href^="/c/"]')?.getAttribute('href')||'';
      return title===norm(active.title)&&(!active.id||id===active.id)&&(!active.runId||runId===active.runId);
    });
    if(matches.length!==1)return null;
    const dialogs=[...document.querySelectorAll('[role="dialog"],[aria-modal="true"]')].filter(visible);
    if(dialogs.length)return dialogs.length===1&&[...dialogs[0].querySelectorAll('h1,h2,h3,h4,[role="heading"]')].filter(visible).some(e=>text(e)===norm(active.title))?dialogs[0]:null;
    return matches[0];
  }
  function frontier(scope){
    const turns=[...scope.querySelectorAll('[data-message-author-role]')].filter(visible);
    const user=turns.findLastIndex(e=>e.getAttribute('data-message-author-role')==='user');
    return turns.slice(user+1).findLast(e=>e.getAttribute('data-message-author-role')==='assistant')||null;
  }
  function progress(scope){const last=frontier(scope);if(!last)return'';const copy=last.cloneNode(true);copy.querySelectorAll('button,[role="button"],[role="status"],[role="toolbar"],[aria-live],[data-testid*="spinner"]').forEach(e=>e.remove());const body=text(copy);return body?hash([last.getAttribute('data-message-id')||'',body].join('|')):'';}
  function running(scope){const turns=scope.querySelectorAll('[data-message-author-role]');return(!turns.length||!!frontier(scope))&&controls(scope).some(e=>/^(stop generating|stop streaming|stop response)$/i.test(label(e))||e.getAttribute('data-testid')==='stop-button');}
  function complete(scope){const current=frontier(scope);const turns=scope.querySelectorAll('[data-message-author-role]');if(turns.length&&!current)return false;const target=current||scope;return /^(completed|finished successfully)$/i.test(norm(target.getAttribute('data-task-status')))||/(^|[.!?]\s)(task|run)\s+(completed|finished successfully)[.!]?($|\s)/i.test(text(target));}
  function tok(el,kind,binding){const id=crypto.randomUUID?.()||String(Date.now())+Math.random();tokens.set(id,{el,kind,binding,bindingKey:identity(binding),url:location.href,name:label(el)});return{token:id,kind}}
  function cardRoots(){return[...document.querySelectorAll('article,[role="listitem"],[data-task-id],[data-automation-id],[data-testid*="task"]')].filter(visible)}
  function cards(){
    if(!schedule())return[]; const roots=cardRoots(); const out=[];
    for(const r of roots){const raw=text(r);const h=[...r.querySelectorAll('h1,h2,h3,h4,[role="heading"]')].filter(visible).map(text).find(Boolean);const title=norm(r.getAttribute('data-task-title')||h||raw.split('\n')[0]); if(!title||/^(scheduled|tasks)$/i.test(title))continue;
      const b=controls(r).find(x=>/^(follow[ -]?up|resume|view details|open task)$/i.test(label(x))); const attention=/needs (your )?attention|action required|follow[ -]?up/i.test(raw);
      const id=r.getAttribute('data-task-id')||r.getAttribute('data-automation-id')||''; const runId=r.getAttribute('data-run-id')||r.querySelector('a[href^="/c/"]')?.getAttribute('href')||'';
      const conversationUrl=r.querySelector('a[href^="/c/"]')?.href||'';
      out.push({title,id,runId,conversationUrl,attention,paused:/\bpaused\b|\bdisabled\b/i.test(raw),fingerprint:hash([title,id,runId,attention,raw.replace(/\b\d+\s+(seconds?|minutes?|hours?|days?)\s+ago\b/gi,'AGE')].join('|')),openAction:b?tok(b,'open-followup',{title,id,runId,conversationUrl}):null});
    } return out;
  }
  function recoveryDomSignature(){
    const taskState=schedule()?cardRoots().map(r=>{
      const raw=text(r).replace(/\b\d+\s+(seconds?|minutes?|hours?|days?)\s+ago\b/gi,'AGE');
      const id=r.getAttribute('data-task-id')||r.getAttribute('data-automation-id')||'';
      const runId=r.getAttribute('data-run-id')||r.querySelector('a[href^="/c/"]')?.getAttribute('href')||'';
      const controlLabels=controls(r).map(label).filter(x=>recoveryControl.test(x));
      return [id,runId,/needs (your )?attention|action required|follow[ -]?up/i.test(raw)?1:0,/\bpaused\b|\bdisabled\b/i.test(raw)?1:0,controlLabels.join(','),hash(raw)].join(':');
    }):[];
    const activeScopes=scopes();
    const stateControls=[...new Set(activeScopes.flatMap(controls).map(label).filter(x=>recoveryControl.test(x)))];
    // Stable chrome is not progress. Include the actual current-turn output
    // and completion evidence so streaming under an unchanged Stop control
    // wakes verification without treating clocks, spinners or toolbars as work.
    const output=activeScopes.map(scope=>[progress(scope),complete(scope)]);
    return hash(JSON.stringify({path:location.pathname,title:norm(document.title).slice(0,160),schedule:schedule(),auth:signedOut(),challenge:challenge(),approval:approval(),draft:draft(),running:busy(),controls:stateControls,tasks:taskState,output}));
  }
  function emitDomChanged(){
    const signature=recoveryDomSignature();
    if(signature===lastDomSignature)return;
    lastDomSignature=signature;
    chrome.runtime.sendMessage({type:'PC_SCHEDULE_RECOVERY_DOM_CHANGED',signature}).catch(()=>{});
  }
  function queueDomChanged(delay=900){
    // Coalesce event bursts without postponing the first observation forever
    // while tokens continue to stream. There is no timer without a DOM/input event.
    if(domNoticeTimer)return;
    domNoticeTimer=setTimeout(()=>{domNoticeTimer=0;emitDomChanged()},Math.max(150,Number(delay||0)));
  }
  function inspect(active=null){tokens=new Map();const tasks=cards();const snap={url:location.href,recognized:schedule(),auth:signedOut(),challenge:challenge(),approval:approval(),draft:draft(),running:false,tasks,bound:false,completed:false,ambiguous:false,action:null,progressFingerprint:''};if(!active)return snap;
    const scope=boundScope(active);snap.bound=!!scope;if(!scope)return snap;
    snap.running=running(scope);snap.progressFingerprint=progress(scope);
    if(snap.auth||snap.challenge||snap.approval||snap.running||snap.draft)return snap;
    const ctx=text(scope);snap.completed=complete(scope);const opts=controls(scope).filter(e=>/^(continue generating|resume|continue)$/i.test(label(e)));if(opts.length>1){snap.ambiguous=true;return snap}const el=opts[0];snap.fingerprint=hash([active.title,ctx,label(el)].join('|'));if(!snap.completed&&el&&(/^continue generating$/i.test(label(el))||/interrupted|paused|stopped|resume (this|the) (task|run)|continue (this|the) (task|run)/i.test(ctx)))snap.action=tok(el,/^resume$/i.test(label(el))?'resume':'continue-generating',active);return snap;
  }
  async function act(action,active){const e=tokens.get(action?.token);tokens.clear();if(!e||e.kind!==action.kind||e.url!==location.href||!visible(e.el)||label(e.el)!==e.name||identity(active||e.binding)!==e.bindingKey)return{ok:false,reason:'STALE_CONTROL'};
    if(signedOut()||challenge()||approval()||draft())return{ok:false,reason:'STATE_CHANGED_OR_APPROVAL'};
    if(e.kind==='open-followup'){
      const card=e.el.closest('article,[role="listitem"],[data-task-id],[data-automation-id],[data-testid*="task"]');
      if(!schedule()||!card||!/needs (your )?attention|action required|follow[ -]?up/i.test(text(card))||/\bpaused\b|\bdisabled\b/i.test(text(card)))return{ok:false,reason:'TASK_STATE_CHANGED'};
      const candidate=cards().find(t=>identity(t)===e.bindingKey);if(!candidate||candidate.paused||!candidate.attention)return{ok:false,reason:'TASK_BINDING_UNVERIFIED'};
    }else{const scope=boundScope(active||e.binding);if(!scope||!scope.contains(e.el)||running(scope)||complete(scope))return{ok:false,reason:'TASK_BINDING_OR_STATE_CHANGED'};}
    if(forbidden.test(label(e.el))||e.el.disabled||e.el.getAttribute('aria-disabled')==='true')return{ok:false,reason:'UNSAFE_CONTROL'};e.el.click();queueDomChanged(250);return{ok:true,status:'CLICK_DISPATCHED_NOT_VERIFIED',kind:e.kind}}
  globalThis.PCXScheduleRecoveryPage={inspect,act,recoveryDomSignature};
  chrome.runtime.onMessage.addListener((m,s,r)=>{if(s.id!==chrome.runtime.id)return;if(m?.type==='PC_SCHEDULE_RECOVERY_INSPECT')r(inspect(m.active));else if(m?.type==='PC_SCHEDULE_RECOVERY_ACT'){act(m.action,m.active).then(r);return true;}});
  const mo=new MutationObserver(()=>queueDomChanged());
  if(document.documentElement)mo.observe(document.documentElement,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['hidden','aria-hidden','disabled','aria-disabled','aria-label','href','data-state','data-task-status','data-task-id','data-automation-id','data-task-title','data-run-id','data-message-id','data-message-author-role']});
  document.addEventListener('input',()=>queueDomChanged(150),true);
  document.addEventListener('change',()=>queueDomChanged(150),true);
  addEventListener('popstate',()=>queueDomChanged(150));
  addEventListener('hashchange',()=>queueDomChanged(150));
  addEventListener('pageshow',()=>queueDomChanged(200));
  queueDomChanged(250);
})();
