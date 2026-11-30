'use strict';
(()=>{
  const api=window.commanderShell,$=id=>document.getElementById(id);
  let opened=null,dirty=false,session='',timer=null,wide=false;
  $('workspace-toggle').onclick=()=>window.commanderNavigate?.('workspace');
  const OUTPUT_WINDOW=262144,outputOffsets=new Map(),outputReads=new Set(),terminalSessions=new Set();
  let sessionEpoch=0,previewText='',previewOmitted=false,totalBytes=0;
  const previewNote=document.createElement('p');previewNote.className='small muted';previewNote.id='terminal-preview-note';previewNote.hidden=true;$('terminal-output').after(previewNote);
  const retained=document.createElement('details');retained.id='terminal-retained-log';retained.className='subtle-details';
  const retainedSummary=document.createElement('summary');retainedSummary.textContent='Complete output log';
  const retainedInfo=document.createElement('p');retainedInfo.className='small muted';retainedInfo.textContent='Every captured byte remains in the saved log. Browse it in pages without loading the whole file into memory.';
  const retainedRange=document.createElement('p');retainedRange.id='terminal-log-range';retainedRange.className='small muted';retainedRange.setAttribute('role','status');
  const retainedNav=document.createElement('div');retainedNav.className='button-grid';
  const logButton=(id,label)=>{const button=document.createElement('button');button.id=id;button.className='ghost';button.textContent=label;retainedNav.append(button);return button;};
  const retainedFirst=logButton('terminal-log-first','First page'),retainedPrevious=logButton('terminal-log-previous','Previous page'),retainedNext=logButton('terminal-log-next','Next page'),retainedRefresh=logButton('terminal-log-refresh','Refresh page'),retainedCopy=logButton('terminal-copy-complete','Copy this page');
  const retainedText=document.createElement('pre');retainedText.id='terminal-retained-output';retainedText.className='direct-result';retainedText.tabIndex=0;retainedText.setAttribute('aria-label','Saved command output page');
  retained.append(retainedSummary,retainedInfo,retainedNav,retainedRange,retainedText);$('terminal-status').after(retained);
  const logPage={offset:0,next:0,total:0,more:false,previous:[],busy:false,ticket:0,error:''};
  function displayRetained(){
    const total=Math.max(logPage.total,totalBytes);retainedRange.textContent=logPage.error||(session?`Bytes ${logPage.offset.toLocaleString()}–${logPage.next.toLocaleString()} of ${total.toLocaleString()}${logPage.busy?' · Loading…':''}`:'Select a session to read its saved log.');
    retainedText.dataset.offset=String(logPage.offset);retainedText.dataset.nextOffset=String(logPage.next);
    retainedFirst.disabled=!session||logPage.busy||logPage.offset===0;retainedPrevious.disabled=!session||logPage.busy||!logPage.previous.length;
    retainedNext.disabled=!session||logPage.busy||!(logPage.more||logPage.next<total);retainedRefresh.disabled=!session||logPage.busy;retainedCopy.disabled=!session||logPage.busy;
  }
  function validateOutputPage(result,offset){if(result.cursor_unit!=='bytes'||!Number.isSafeInteger(result.next_offset)||result.next_offset<offset||!Number.isSafeInteger(result.total_bytes)||result.total_bytes<result.next_offset)throw new Error('The terminal did not return a valid output page.');}
  async function loadLog(offset=logPage.offset,previous=logPage.previous){
    if(!session||!retained.open)return;const target=session,ticket=++logPage.ticket;logPage.busy=true;logPage.error='';displayRetained();
    try{const result=await tool('read_process_output',{session_id:target,byte_offset:offset,max_bytes:OUTPUT_WINDOW,length:0});validateOutputPage(result,offset);
      if(ticket!==logPage.ticket||target!==session||!retained.open)return;
      Object.assign(logPage,{offset,next:result.next_offset,total:result.total_bytes,more:result.has_more===true,previous:[...previous]});retainedText.textContent=result.output||'';
    }catch(error){if(ticket===logPage.ticket)logPage.error=error.message;}finally{if(ticket===logPage.ticket){logPage.busy=false;displayRetained();}}
  }
  retained.ontoggle=()=>{if(retained.open)void loadLog();else{logPage.ticket++;logPage.busy=false;}};
  retainedFirst.onclick=()=>void loadLog(0,[]);
  retainedPrevious.onclick=()=>{if(logPage.previous.length)void loadLog(logPage.previous.at(-1),logPage.previous.slice(0,-1));};
  retainedNext.onclick=()=>void loadLog(logPage.next,logPage.next>logPage.offset?[...logPage.previous,logPage.offset]:logPage.previous);
  retainedRefresh.onclick=()=>void loadLog();
  retainedCopy.onclick=async()=>{try{await navigator.clipboard.writeText(retainedText.textContent);status('terminal-status','Output page copied.');}catch{status('terminal-status','Select this page and press Ctrl+C to copy.',true);}};
  let terminal=null,fit=null,terminalId='',terminalAlive=false,terminalReady=false,terminalQueue=Promise.resolve();
  function selectSession(target){
    if(target===session)return;session=target;sessionEpoch++;clearTimeout(timer);previewText='';previewOmitted=false;totalBytes=0;terminalAlive=false;terminalReady=false;outputOffsets.set(target,0);
    $('terminal-output').textContent='';$('terminal-stop').disabled=true;status('terminal-status',target?'Loading saved output…':'Choose a session.');previewNote.hidden=true;logPage.ticket++;Object.assign(logPage,{offset:0,next:0,total:0,more:false,previous:[],busy:false,error:''});retainedText.textContent='';displayRetained();
    if(retained.open)void loadLog();
  }
  async function displayOutput(target,chunk='',alive=false,epoch=sessionEpoch){
    if(target!==session||epoch!==sessionEpoch)return;const interactive=terminalSessions.has(target);displayRetained();
    $('terminal-output').hidden=interactive;$('terminal-emulator').hidden=!interactive;terminalAlive=alive;
    if(!interactive){previewText+=chunk;if(previewText.length>OUTPUT_WINDOW){previewOmitted=true;previewText=previewText.slice(-OUTPUT_WINDOW);if(/^[\uDC00-\uDFFF]/.test(previewText))previewText=previewText.slice(1);}
      previewNote.hidden=!previewOmitted;previewNote.textContent='Showing recent output. Every earlier byte is available in the complete output log below.';$('terminal-output').textContent=previewText;$('terminal-output').scrollTop=$('terminal-output').scrollHeight;return;}
    previewNote.hidden=true;
    if(!terminal){
      if(!window.Terminal||!window.FitAddon)throw new Error('Interactive terminal assets are unavailable. Reinstall the complete desktop package.');
      terminal=new window.Terminal({cursorBlink:true,convertEol:false,scrollback:10000,fontSize:13,theme:{background:'#101318',foreground:'#e8edf5'}});
      fit=new window.FitAddon.FitAddon();terminal.loadAddon(fit);terminal.open($('terminal-emulator'));
      terminal.onData(input=>{if(session&&terminalAlive&&terminalReady)void tool('interact_with_process',{session_id:session,input,raw:true,read:false}).catch(e=>status('terminal-status',e.message,true));});
      terminal.onResize(({cols,rows})=>{if(session&&terminalAlive)void tool('interact_with_process',{session_id:session,input:'',raw:true,read:false,cols,rows}).catch(e=>status('terminal-status',e.message,true));});
      new ResizeObserver(()=>{if(!$('terminal-emulator').hidden)fit.fit();}).observe($('terminal-emulator'));
    }
    const write=terminalQueue.then(async()=>{if(target!==session||epoch!==sessionEpoch)return;if(terminalId!==`${target}:${epoch}`){terminal.reset();terminalId=`${target}:${epoch}`;}if(chunk)await new Promise(resolve=>terminal.write(chunk,resolve));if(target===session&&epoch===sessionEpoch)fit.fit();});
    terminalQueue=write.catch(()=>{});await write;
  }
  function status(id,message,bad=false){$(id).textContent=message;$(id).classList.toggle('error-text',bad);}
  async function tool(name,args){const response=await api.runTool(name,args);if(response?.ok===false)throw new Error(response.error||'Tool failed');return response.result??response;}
  function guardDirty(){return !dirty||window.confirm('Discard unsaved editor changes?');}
  async function openFile(p){
    if(!guardDirty())return;
    try{const result=await tool('read_file',{path:p,length:0});opened={path:result.path,hash:result.sha256,lineEnding:result.line_ending};dirty=false;$('editor-filename').textContent=result.path.split(/[\\/]/).pop();$('editor-dirty').classList.add('hidden');$('workspace-path').value=result.path;$('workspace-editor').value=result.content;$('workspace-save').disabled=false;status('workspace-status',`Opened ${result.path}`);}
    catch(e){status('workspace-status',e.message,true);}
  }
  async function browse(p){
    try{const info=await tool('get_file_info',{path:p});if(info.isFile)p=info.parent;const result=await tool('list_directory',{path:p,depth:1});$('workspace-path').value=result.root;$('terminal-cwd').value=result.root;const list=$('workspace-list');list.replaceChildren();
      for(const entry of result.entries){const button=document.createElement('button');button.className='ghost';button.textContent=`${entry.type==='directory'?'Folder: ':'File: '}${entry.name}`;button.onclick=()=>entry.type==='directory'?browse(entry.path):openFile(entry.path);list.append(button);}
      $('file-filter').dispatchEvent(new Event('input'));status('workspace-status',`${result.entries.length} entries${dirty?' / editor has unsaved changes':''}`);
    }catch(e){status('workspace-status',e.message,true);}
  }
  $('workspace-editor').addEventListener('input',()=>{dirty=true;$('editor-dirty').classList.remove('hidden');status('workspace-status','Unsaved changes');});
  $('workspace-open').onclick=()=>openFile($('workspace-path').value);
  $('workspace-browse').onclick=()=>browse($('workspace-path').value);
  $('workspace-up').onclick=async()=>{try{const info=await tool('get_file_info',{path:$('workspace-path').value});await browse(info.parent);}catch(e){status('workspace-status',e.message,true);}};
  $('workspace-reveal').onclick=async()=>{try{await tool('open_path',{path:$('workspace-path').value});}catch(e){status('workspace-status',e.message,true);}};
  $('workspace-save').onclick=async()=>{
    if(!opened)return;$('workspace-save').disabled=true;
    try{const result=await tool('write_file',{path:opened.path,content:opened.lineEnding==='crlf'?$('workspace-editor').value.replace(/\r?\n/g,'\r\n'):$('workspace-editor').value,expected_sha256:opened.hash});opened.hash=result.sha256;dirty=false;$('editor-dirty').classList.add('hidden');status('workspace-status','Saved and verified.');}
    catch(e){status('workspace-status',e.message,true);}finally{$('workspace-save').disabled=false;}
  };
  window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue='';}});
  async function loadSessions(){
    const result=await tool('list_sessions',{});const select=$('terminal-session');select.replaceChildren();
    const empty=document.createElement('option');empty.value='';empty.textContent='Select a session';select.add(empty);
    for(const item of result.sessions){if(item.terminal)terminalSessions.add(item.session_id);const option=document.createElement('option');option.value=item.session_id;option.textContent=`${item.status}: ${item.command}`;select.add(option);}
    select.value=session;return result.sessions;
  }
  async function refreshOutput(target=session,epoch=sessionEpoch){
    const key=`${target}:${epoch}`;if(!target||target!==session||epoch!==sessionEpoch||outputReads.has(key))return;outputReads.add(key);
    try{const offset=outputOffsets.get(target)||0;const result=await tool('read_process_output',{session_id:target,byte_offset:offset,max_bytes:OUTPUT_WINDOW,length:0});validateOutputPage(result,offset);
      if(target!==session||epoch!==sessionEpoch)return;if(result.terminal)terminalSessions.add(target);totalBytes=result.total_bytes;
      await displayOutput(target,result.output||'',result.status==='running',epoch);
      if(target!==session||epoch!==sessionEpoch)return;outputOffsets.set(target,result.next_offset);terminalReady=result.status==='running'&&!result.has_more;
      status('terminal-status',`${result.has_more?'Loading saved output · '+result.next_offset.toLocaleString()+' / '+result.total_bytes.toLocaleString()+' bytes · ':''}${result.status}${result.exit_code!=null?' (exit '+result.exit_code+')':''}${result.error?' - '+result.error:''}`,['failed','timed_out','interrupted'].includes(result.status));$('terminal-stop').disabled=!['starting','running','stopping'].includes(result.status);
      if(retained.open&&!logPage.busy&&!logPage.more&&logPage.next<totalBytes)void loadLog();
      clearTimeout(timer);if(result.has_more||['starting','running','stopping'].includes(result.status))timer=setTimeout(()=>void refreshOutput(),result.has_more&&result.next_offset>offset?0:400);
      else await loadSessions();
    }catch(e){if(target===session&&epoch===sessionEpoch)status('terminal-status',e.message,true);}finally{outputReads.delete(key);}
  }
  $('terminal-run').onclick=async()=>{
    $('terminal-run').disabled=true;
    try{const result=await tool('start_process',{command:$('terminal-command').value,cwd:$('terminal-cwd').value});selectSession(result.session_id);await loadSessions();await refreshOutput();}
    catch(e){status('terminal-status',e.message,true);}finally{$('terminal-run').disabled=false;}
  };
  $('terminal-send').onclick=async()=>{
    if(!session)return status('terminal-status','Choose a running session first.',true);
    try{await tool('interact_with_process',{session_id:session,input:$('terminal-stdin').value+'\n',read:false});
      $('terminal-stdin').value='';await refreshOutput();
    }catch(e){status('terminal-status',e.message,true);}
  };
  $('terminal-stdin').onkeydown=e=>{if(e.key==='Enter'){$('terminal-send').click();e.preventDefault();}};
  $('terminal-copy').textContent='Copy displayed output';$('terminal-copy').onclick=async()=>{try{let text=previewText;if(terminalSessions.has(session)&&terminal){const buffer=terminal.buffer.active;text=terminal.getSelection()||Array.from({length:terminal.rows},(_,i)=>buffer.getLine(buffer.viewportY+i)?.translateToString(true)||'').join('\n');}await navigator.clipboard.writeText(text);status('terminal-status','Displayed output copied.');}catch(e){status('terminal-status','Select output and press Ctrl+C to copy.',true);}};
  $('file-filter').oninput=()=>{const q=$('file-filter').value.toLowerCase();for(const b of $('workspace-list').querySelectorAll('button'))b.hidden=!b.textContent.toLowerCase().includes(q);};
  $('terminal-stop').onclick=async()=>{try{await tool('force_terminate',{session_id:session});await refreshOutput();}catch(e){status('terminal-status',e.message,true);}};
  $('terminal-session').onchange=()=>{selectSession($('terminal-session').value);void displayOutput(session);void refreshOutput();};
  window.addEventListener('commander-session-resumed',async event=>{const result=event.detail;if(!result?.session_id||result.remote)return;if(result.terminal)terminalSessions.add(result.session_id);selectSession(result.session_id);await loadSessions();await refreshOutput();terminal?.focus();});
  window.addEventListener('commander-view',()=>{if(terminal&&!$('terminal-emulator').hidden)requestAnimationFrame(()=>fit.fit());});
  window.addEventListener('commander-snapshot',event=>{
    const snapshot=event.detail;
    const root=snapshot.config?.allowedRoots?.find(p=>p!=='*');
    if(root&&!$('workspace-path').value)$('workspace-path').value=root;
    if(root&&!$('terminal-cwd').value)$('terminal-cwd').value=root;
    const results=snapshot.pendingResults||[];$('outbox-panel').classList.toggle('hidden',!results.length);$('pending-results').replaceChildren();
    for(const result of results){const button=document.createElement('button');button.textContent=`Retry sending: ${result.tool}`;button.onclick=async()=>{try{await api.retryResult(result.id);}catch(e){button.textContent=e.message;}};$('pending-results').append(button);}
  });
  window.addEventListener('unhandledrejection',event=>{status('workspace-status',String(event.reason?.message||event.reason),true);});
  void loadSessions().catch(e=>status('terminal-status',e.message,true));
  void api.snapshot().then(detail=>window.dispatchEvent(new CustomEvent('commander-snapshot',{detail}))).catch(()=>{});
})();
