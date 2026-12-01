(function () {
  'use strict';
  if (globalThis.PCXTaskRecoveryListener) return;
  globalThis.PCXTaskRecoveryListener = true;
  let managed = false, timer = null, lastSignature = '';
  chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (sender.id !== chrome.runtime.id) return;
    const page = globalThis.PCXTaskRecoveryPage;
    if (!page) return;
    if (message?.type === 'PCX_RECOVERY_INSPECT') { managed = true; respond(page.inspect(message.active)); }
    else if (message?.type === 'PCX_RECOVERY_ACT') {
      const authorize=async()=>{
        try{return (await chrome.runtime.sendMessage({type:'PCX_RECOVERY_ACTION_CHECK',token:message.action?.token,kind:message.action?.kind,activeKey:message.active?.key}))?.ok===true;}catch{return false;}
      };
      page.act(message.action, message.active,authorize).then(respond).catch(e => respond({ok: false, reason: String(e.message)})); return true;
    } else if (message?.type === 'PCX_RECOVERY_SCAN_MORE') respond(page.scanMore());
  });
  const observer = new MutationObserver(() => {
    if (!managed || timer) return;
    timer = setTimeout(() => {
      timer = null;
      const signature=globalThis.PCXTaskRecoveryPage.recoverySignature();
      if(signature===lastSignature)return;
      lastSignature=signature;
      chrome.runtime.sendMessage({type: 'PCX_RECOVERY_DOM_CHANGED',signature}).catch(() => {});
    }, 900);
  });
  const options={childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['hidden','aria-hidden','disabled','aria-disabled','data-state']};
  if (document.documentElement) observer.observe(document.documentElement,options);
  addEventListener('pagehide',()=>{observer.disconnect();if(timer)clearTimeout(timer);timer=null;});
  addEventListener('pageshow',()=>{lastSignature='';if(document.documentElement)observer.observe(document.documentElement,options);});
})();
