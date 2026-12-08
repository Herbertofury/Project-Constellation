import asyncio,json,pathlib,threading,functools,re,os,tempfile
from collections import deque
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from playwright.async_api import async_playwright
BASE=pathlib.Path(__file__).resolve().parents[1];E=BASE/'test-results';E.mkdir(exist_ok=True);TEMP=tempfile.TemporaryDirectory(prefix='commander-ui-');os.environ['COMMANDER_UI_TEST_HOME']=TEMP.name
async def main():
 server=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(SimpleHTTPRequestHandler,directory=str(BASE)));threading.Thread(target=server.serve_forever,daemon=True).start();origin=f'http://127.0.0.1:{server.server_port}'
 # JSON evidence for 40 real sessions exceeds asyncio's 64 KiB default line
 # limit. Also allow JSON escaping of a bounded 256 KiB terminal log page.
 proc=await asyncio.create_subprocess_exec('node',str(BASE/'tests/ui-worker.mjs'),stdin=asyncio.subprocess.PIPE,stdout=asyncio.subprocess.PIPE,stderr=asyncio.subprocess.PIPE,limit=2*1024*1024)
 lock=asyncio.Lock();n=0;results=[];history_trace=deque(maxlen=32)
 async def rpc(op,args=None):
  nonlocal n
  async with lock:
   n+=1;trace=None;tool=(args or {}).get('name','') if op=='runTool' else op
   if tool.startswith('session_history_') or op=='session-fixtures':
    arguments=(args or {}).get('args',{});trace={'id':n,'tool':tool,'state':'pending','arguments':{key:arguments[key] for key in ['query','scope','sort','limit','offset'] if key in arguments}}
    trace['arguments'].update({key+'Count':len(arguments[key]) for key in ['agents','hosts','scopePaths'] if isinstance(arguments.get(key),list)})
    trace['arguments']['hasCursor']=bool(arguments.get('cursor'));history_trace.append(trace)
   proc.stdin.write((json.dumps({'id':n,'op':op,'args':args or {}})+'\n').encode());await proc.stdin.drain()
   response=json.loads(await proc.stdout.readline())
   if 'error' in response:
    if trace is not None:trace.update(state='error',error=str(response['error'])[:1500])
    raise RuntimeError(response['error'])
   if trace is not None:
    payload=response['result'];payload=payload.get('result',payload) if isinstance(payload,dict) else payload
    trace['state']='returned'
    if isinstance(payload,dict):
     trace['response']={key:payload[key] for key in ['kind','enabled','total','nextOffset','hasMore'] if key in payload}
     trace['response'].update({key+'Count':len(payload[key]) for key in ['hits','sessions','issues','hosts'] if isinstance(payload.get(key),list)})
     trace['response']['pageHasMore']=(payload.get('page') or {}).get('hasMore')
     if payload.get('reason'):trace['response']['reason']=str(payload['reason'])[:500]
   return response['result']
 try:
  native_status=await rpc('native-status')
  assert native_status['mcp']['available'], 'Build the real host connector with node tools/computer-link/build.mjs before running the desktop UI gate.'
  async with async_playwright() as p:
   browser=await p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),headless=True,args=['--no-sandbox'])
   page=await browser.new_page(viewport={'width':1400,'height':1000})
   ui_errors=[];page.on('pageerror',lambda error:ui_errors.append(str(error)))
   async def wait_for_history(expression,**kwargs):
    try:return await page.wait_for_function(expression,**kwargs)
    except Exception as error:
     # Retain the original failing assertion. Capture only bounded synthetic
     # fixture state, before Playwright closes the page, without a second query.
     failure={'failed':[str(error)[:2000]],'passed':results,'pageErrors':[value[:1500] for value in ui_errors[-10:]],'historyTools':list(history_trace)}
     try:
      failure['renderer']=await asyncio.wait_for(page.evaluate('''()=>{
       const byId=id=>document.getElementById(id),text=id=>(byId(id)?.textContent||'').slice(0,1500),value=id=>(byId(id)?.value||'').slice(0,512);
       return {view:document.body.dataset.view,readyState:document.readyState,status:text('history-status'),issues:text('history-issues'),count:text('history-count'),
        query:value('history-query'),scope:value('history-scope'),sort:value('history-sort'),group:value('history-group'),since:value('history-since'),
        agents:[...document.querySelectorAll('#history-agents input:checked')].map(el=>el.value),hostsChecked:document.querySelectorAll('#history-hosts input:checked').length,
        cards:document.querySelectorAll('.history-card').length,firstCards:[...document.querySelectorAll('.history-card')].slice(0,3).map(el=>el.textContent.slice(0,300)),
        consentHidden:byId('history-consent')?.hidden,moreHidden:byId('history-more')?.hidden,moreDisabled:byId('history-more')?.disabled,
        inputHandler:typeof byId('history-query')?.oninput,activeElement:document.activeElement?.id,terminalStatus:text('terminal-status'),
        terminalPreviewChars:byId('terminal-output')?.textContent.length,retainedLogChars:byId('terminal-retained-output')?.textContent.length};
      }'''),5)
      await page.screenshot(path=str(E/'session-history-failure.png'),full_page=False,timeout=5000)
     except Exception as capture_error:failure['captureError']=str(capture_error)[:1500]
     (E/'browser-regression-failure.json').write_text(json.dumps(failure,indent=2))
     print(json.dumps(failure,indent=2),flush=True)
     raise
   await page.expose_function('__tool',rpc)
   mock=r'''window.__ui={theme:'dark',chatZoom:1,alwaysOnTop:false};
   window.__views=[];window.__overlay=false;window.__eventListeners=new Set();
   window.__browserRestoreNotices={};
   let browserFocus=null;
   const browserSnapshot=async command=>{
     if(command?.action==='new-tab'&&window.__holdNewTab){
       window.__holdNewTab=false;
       await new Promise(resolve=>{window.__releaseNewTab=resolve;});
       delete window.__releaseNewTab;
     }
     const focus=browserFocus;
     const state=await window.__tool('browser-workspace-fixture',{...command,fixtureFocus:focus});
     if(command?.action && browserFocus===focus)browserFocus=null;
     return {...state,restoreNotices:window.__browserRestoreNotices};
   };
   window.__nativeAccess={};window.__nativeFixture=null;window.__nativeReads=0;window.__nativeOpens=0;
   window.__emit=e=>{if(e.type==='browser-focus')browserFocus=e.detail.side;for(const fn of window.__eventListeners)fn(e);};
   window.commanderShell={
     snapshot:async()=>{
       const hold=window.__holdNextSnapshot;window.__holdNextSnapshot=false;
       const s=await window.__tool('snapshot');
       const snapshot={...s,config:{...s.config,...window.__nativeAccess},emergencyLock:Boolean(window.__nativeAccess.emergencyLock),ui:window.__ui,platform:window.__nativeFixture?.platform||'linux',browserWorkspace:await browserSnapshot()};
       if(hold){await new Promise(resolve=>{window.__releaseHeldSnapshot=resolve;});delete window.__releaseHeldSnapshot;}
       return snapshot;
     },
     browserWorkspace:command=>browserSnapshot(command),
     listTools:()=>window.__tool('listTools'),runTool:(name,args)=>window.__tool('runTool',{name,args}),
     onEvent:fn=>{window.__eventListeners.add(fn);return ()=>window.__eventListeners.delete(fn);},
     setWorkspaceVisible:()=>Promise.resolve({ok:true}),setView:async(view)=>{window.__views.push(view);return {ok:true,view}},
     setOverlayVisible:async(visible)=>{window.__overlay=visible;return {ok:true}},
     setPreferences:async(patch)=>{Object.assign(window.__ui,patch);return {ok:true,preferences:window.__ui}},
     setSidebarCollapsed:async()=>({ok:true}),retryResult:async()=>({ok:true}),setEmergencyLock:async()=>({ok:true}),
     computerLinkStatus:async()=>{window.__nativeReads++;if(window.__nativeStatusFailure)throw new Error('Fixture: native discovery failed');return window.__nativeFixture?structuredClone(window.__nativeFixture):window.__tool('native-status');},
     computerLinkSessionStatus:async()=>window.__nativeProbeFailure?{available:true,verified:false,reason:'Fixture: native connection timed out'}:window.__tool('native-session'),
     openComputerLink:async()=>{window.__nativeOpens++;if(!window.__nativeFixture)throw new Error('UI fixture is required for Windows owner actions');window.__nativeFixture.owner.running=true;window.__nativeFixture.owner.pid=12345;return {started:true};},
     stopComputerLink:async()=>{if(window.__nativeStopFailure)return {stopped:false,reason:'Fixture: native process has not confirmed exit'};if(!window.__nativeFixture)throw new Error('UI fixture is required for Windows owner actions');window.__nativeFixture.owner.running=false;window.__nativeFixture.owner.pid=null;return {stopped:true};}
   };'''

   # The sandbox blocks both HTTP and file navigations. Mount the owned document in
   # a test page; only transport/loading are substituted, never production CSP.
   shell=(BASE/'electron/shell.html').read_text()
   shell=re.sub(r'<meta\b[^>]*http-equiv="Content-Security-Policy"[^>]*>','',shell,flags=re.I)
   shell=re.sub(r'<script\b[^>]*>.*?</script\s*>','',shell,flags=re.I|re.S)
   shell=re.sub(r'<link\b[^>]*rel="stylesheet"[^>]*>','',shell,flags=re.I)
   await page.route('https://constellation-shell.test/**',lambda route:route.fulfill(status=200,content_type='text/html',body=shell))
   await page.add_init_script(mock)
   async def mount_shell_assets():
    await page.add_style_tag(content=(BASE/'electron/shell.css').read_text())
    await page.add_style_tag(content=(BASE/'node_modules/@xterm/xterm/css/xterm.css').read_text())
    for asset in ['@xterm/xterm/lib/xterm.js','@xterm/addon-fit/lib/addon-fit.js']:await page.add_script_tag(content=(BASE/'node_modules'/asset).read_text())
    for name in ['shell.js','workspace.js','computer-link.js','chrome.js','tasks.js','session-history.js']:await page.add_script_tag(content=(BASE/'electron'/name).read_text())
   await page.goto('https://constellation-shell.test/shell')
   await mount_shell_assets()
   await page.wait_for_function("document.getElementById('workspace-path').value.length>0")
   # Production renderer and workspace model, with test-only IPC transport.
   tab_name=page.get_by_role('button',name='Name tab',exact=True)
   assert await tab_name.is_disabled()
   await page.click('#browser-add');await page.get_by_label('Account name',exact=True).fill('Work')
   await page.get_by_role('button',name='Create',exact=True).click()
   await page.wait_for_function("document.querySelector('#browser-left optgroup')?.label==='Work · ChatGPT'")
   first=await page.locator('#browser-left').input_value()
   await tab_name.click()
   await page.get_by_label('Tab name',exact=True).fill('Inbox')
   await page.get_by_label('Tab name',exact=True).press('Enter')
   await page.wait_for_function("document.querySelector('#browser-left option:checked')?.text==='Work / Inbox'")
   await page.click('#browser-new-tab')
   await page.wait_for_function("document.querySelector('#browser-left option:checked')?.text==='Work / tab 2'")
   extra=await page.locator('#browser-left').input_value()
   await page.locator('#browser-right').select_option(first)
   await page.wait_for_function("document.getElementById('browser-status').textContent==='Two tabs in this account'")
   await page.evaluate("window.__emit({type:'browser-focus',detail:{side:'left'}})")
   await tab_name.click()
   await page.get_by_label('Tab name',exact=True).fill('<Review>')
   await page.evaluate("window.__emit({type:'browser-focus',detail:{side:'right'}})")
   await page.get_by_role('button',name='Save name',exact=True).click()
   await page.wait_for_function("document.querySelector('#browser-left option:checked')?.text==='Work / <Review>'")
   assert await page.locator('#browser-right option:checked').text_content()=='Work / Inbox'
   await page.click('#browser-add')
   await page.get_by_label('Account name',exact=True).fill('Personal')
   await page.locator('#browser-provider').select_option('claude')
   await page.get_by_text('Opens in the right pane.',exact=False).wait_for()
   await page.evaluate("window.__emit({type:'browser-focus',detail:{side:'left'}})")
   await page.get_by_role('button',name='Create',exact=True).click()
   await page.wait_for_function("document.querySelector('#browser-right option:checked')?.text==='Personal'")
   assert await page.locator('#browser-left').input_value()==extra
   await page.wait_for_function("document.querySelectorAll('#browser-left optgroup').length===2")
   results.append('new named account stays in the initiating split pane when focus moves')
   assert await page.locator('#browser-left optgroup').evaluate_all('(groups)=>groups.map(group=>[group.label,group.children.length])')==[['Work · ChatGPT',2],['Personal · Claude',1]]
   await page.locator('#browser-left').select_option(extra)
   await page.evaluate("window.__emit({type:'browser-focus',detail:{side:'left'}})")
   await tab_name.click()
   assert await page.get_by_label('Tab name',exact=True).input_value()=='<Review>'
   await page.get_by_label('Tab name',exact=True).fill('')
   await page.get_by_role('button',name='Save name',exact=True).click()
   await page.wait_for_function("document.querySelector('#browser-left option:checked')?.text==='Work / tab 2'")
   assert await page.locator('#browser-left option').first.text_content()=='Original ChatGPT'
   results.append('browser account groups and keyboard tab naming preserve exact tab on focus change; empty name resets')
   pane_caption=await page.locator('#browser-status').inner_text()
   assert pane_caption in ['Two tabs in this account','Two separate sign-ins']
   await page.evaluate("id=>{window.__browserRestoreNotices[id]='unsupported';window.__emit({type:'browser-restore-notice',detail:{id}});}",extra)
   await page.wait_for_function("document.getElementById('browser-status').textContent.includes('reopen after restart')")
   await page.evaluate("window.__emit({type:'browser-focus',detail:{side:'right'}})")
   await page.wait_for_function("caption=>document.getElementById('browser-status').textContent===caption",arg=pane_caption)
   await page.evaluate("window.__emit({type:'browser-focus',detail:{side:'left'}})")
   await page.wait_for_function("document.getElementById('browser-status').textContent.includes('reopen after restart')")
   await page.evaluate("id=>{delete window.__browserRestoreNotices[id];window.__emit({type:'browser-restore-notice',detail:{id}});}",extra)
   await page.wait_for_function("caption=>document.getElementById('browser-status').textContent===caption",arg=pane_caption)
   results.append('restart notices follow the focused named tab and clear when a supported page opens')
   other_id=await page.locator('#browser-right').input_value()
   await page.evaluate("id=>{window.__browserRestoreNotices[id]='load-failed';window.__emit({type:'browser-restore-notice',detail:{id}});}",other_id)
   await page.wait_for_function("caption=>document.getElementById('browser-status').textContent===caption",arg=pane_caption)
   await page.evaluate("""()=>{
     window.__holdNextSnapshot=true;
     window.__emit({type:'config-changed',detail:{}});
   }""")
   await page.wait_for_function("typeof window.__releaseHeldSnapshot==='function'")
   await page.evaluate("""()=>{
     window.__emit({type:'browser-focus',detail:{side:'right'}});
     window.addEventListener('commander-snapshot',()=>{window.__paneSnapshotRendered=true;},{once:true});
     window.__releaseHeldSnapshot();
   }""")
   await page.wait_for_function("window.__paneSnapshotRendered===true")
   assert 'could not load' in await page.locator('#browser-status').inner_text()
   await page.evaluate("window.__emit({type:'config-changed',detail:{}})")
   await page.wait_for_function("document.getElementById('browser-status').textContent.includes('could not load')")
   await page.evaluate("id=>{delete window.__browserRestoreNotices[id];window.__emit({type:'browser-restore-notice',detail:{id}});}",other_id)
   await page.wait_for_function("caption=>document.getElementById('browser-status').textContent===caption",arg=pane_caption)
   await page.evaluate("window.__emit({type:'browser-focus',detail:{side:'left'}})")
   results.append('load errors stay with the failed named pane through refresh and clear only on recovery')
   other=await page.locator('#browser-right').input_value()
   await page.evaluate("window.__holdNewTab=true")
   await page.click('#browser-new-tab')
   await page.wait_for_function("typeof window.__releaseNewTab==='function'")
   await page.evaluate("""()=>{
     window.__emit({type:'browser-focus',detail:{side:'right'}});
     window.__releaseNewTab();
   }""")
   await page.wait_for_function("document.querySelector('#browser-left option:checked')?.text==='Work / tab 3'")
   assert await page.locator('#browser-right').input_value()==other
   results.append('new tab stays in its initiating pane after the other pane gains focus')
   await page.evaluate("window.__emit({type:'browser-focus',detail:{side:'left'}})")
   await page.get_by_role('button',name='Close tab',exact=True).click()
   await page.wait_for_function("id=>document.querySelector('#browser-left').value===id",arg=extra)
   assert await page.locator('#browser-right').input_value()==other
   assert await page.locator('#browser-left optgroup').evaluate_all('(groups)=>groups.map(g=>g.children.length)')==[2,1]
   results.append('closing an extra tab returns to its surviving neighbor and preserves the other pane')
   await page.locator('.rail-button[data-view=workspace]').click();await page.wait_for_function("document.body.dataset.view==='workspace'")
   await page.click('#workspace-browse');await page.get_by_text('File: example.txt',exact=True).click();await page.wait_for_function("document.getElementById('workspace-editor').value==='original text\\n'")
   await page.fill('#workspace-editor','saved via real controls\n');await page.click('#workspace-save');await page.wait_for_function("document.getElementById('workspace-status').textContent==='Saved and verified.'")
   file=pathlib.Path(TEMP.name)/'workspace'/'example.txt';assert file.read_text()=='saved via real controls\n';results.append('real file browse/open/edit/save')
   file.write_text('external change\n');await page.fill('#workspace-editor','stale change');await page.click('#workspace-save');await page.wait_for_function("document.getElementById('workspace-status').textContent.includes('changed since')")
   assert file.read_text()=='external change\n';results.append('editor refuses concurrent external modification')
   await page.locator('.rail-button[data-view=terminal]').click()
   await page.fill('#terminal-command','printf "terminal control works"');await page.click('#terminal-run');await page.wait_for_function("document.getElementById('terminal-status').textContent.includes('finished')")
   assert 'terminal control works' in await page.locator('#terminal-output').inner_text();results.append('real terminal start and complete output')
   await page.fill('#terminal-command','sleep 30');await page.click('#terminal-run');await page.wait_for_function("!document.getElementById('terminal-stop').disabled")
   await page.click('#terminal-stop');await page.wait_for_function("document.getElementById('terminal-status').textContent.includes('terminated')");results.append('terminal Stop terminates actual managed process')
   assert await page.locator('#workspace-view').is_visible();results.append('wide workspace switches without discarding editor state')
   await page.screenshot(path=str(E/'workspace-controls.png'),full_page=True)
   await page.click('#workspace-toggle');assert await page.locator('#workspace-view').is_hidden()
   await page.locator('.rail-button[data-view=settings]').click()
   await page.select_option('#theme','light');await page.wait_for_function("document.documentElement.dataset.theme==='light'")
   results.append('light appearance applies through preferences API')
   await page.select_option('#theme','dark');await page.wait_for_function("document.documentElement.dataset.theme==='dark'")
   await page.select_option('#chat-zoom','1.25');await page.wait_for_function("window.__ui.chatZoom===1.25");results.append('chat zoom and appearance controls dispatch validated preferences')
   await page.click('#pin-window');await page.wait_for_function("window.__ui.alwaysOnTop===true");results.append('pin control reflects stored state')
   await page.keyboard.press('Control+Shift+P');await page.wait_for_function("document.getElementById('quick-actions').open")
   assert await page.evaluate('window.__overlay');await page.fill('#action-query','terminal');await page.keyboard.press('Enter');await page.wait_for_function("document.body.dataset.view==='terminal'")
   await page.wait_for_function('window.__overlay===false');results.append('palette keyboard navigation hides native view during modal and restores it')
   await page.fill('#terminal-command','cat');await page.click('#terminal-run');await page.wait_for_function("!document.getElementById('terminal-stop').disabled")
   await page.fill('#terminal-stdin','interactive input works');await page.click('#terminal-send');await page.wait_for_function("document.getElementById('terminal-output').textContent.includes('interactive input works')")
   await page.click('#terminal-stop');results.append('interactive terminal stdin returns real process output')
   await page.click('button[data-view=tools]');await page.select_option('#direct-tool','read_file')
   await page.wait_for_function("document.querySelector('#tool-fields [data-key=path]')!==null")
   await page.locator('#tool-fields [data-key=path]').fill(str(file));await page.click('#direct-run');await page.wait_for_function("document.getElementById('direct-result').textContent.includes('external change')")
   results.append('generated tool form calls the real file handler without hand-written JSON')
   await page.keyboard.press('Control+Shift+E');await page.wait_for_function("document.body.dataset.view==='workspace'")
   assert await page.locator('#workspace-editor').input_value()=='stale change';results.append('workspace survives navigation and retains unsaved draft')
   await page.click('#workspace-browse');await page.wait_for_function("document.getElementById('workspace-status').textContent.startsWith('1 entries')");await page.fill('#file-filter','not-a-matching-file');assert await page.locator('#workspace-list button:visible').count()==0
   await page.fill('#file-filter','');assert await page.locator('#workspace-list button:visible').count()>0;results.append('explorer filename filter retains complete folder listing')
   await page.screenshot(path=str(E/'workspace-dark.png'),full_page=True)
   for width in [1440,1100,950]:
    await page.set_viewport_size({'width':width,'height':1000})
    assert await page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert await page.evaluate('document.getElementById("workspace-view").scrollWidth <= document.getElementById("workspace-view").clientWidth')
   results.append('workspace remains usable at 1440, 1100 and 950 pixel widths')
   await page.click('#controls');await page.wait_for_function("document.body.dataset.view==='access'");assert await page.locator('.sidebar').is_visible()
   await page.keyboard.press('Escape');await page.wait_for_function("document.body.dataset.view==='chat'");results.append('narrow-window permissions open without native chat occlusion')
   await page.set_viewport_size({'width':1440,'height':1000});await page.locator('.rail-button[data-view=connections]').click();assert await page.locator('#relay-url').is_visible();results.append('remote MCP connection is explicit, not falsely labeled connected')
   await page.wait_for_function("document.getElementById('native-tools-status').getAttribute('aria-busy')==='false' && document.getElementById('native-tools-badge').textContent==='Unavailable'")
   assert await page.locator('#native-tools-open').is_disabled()
   assert await page.locator('#native-tools-test').is_enabled()
   await page.locator('#native-tools-test').evaluate("el=>{el.closest('details').open=true;}")
   await page.click('#native-tools-test');await page.wait_for_function("document.getElementById('native-tools-status').textContent.includes('handshake verified')")
   assert 'NOT CONNECTED' in await page.locator('#native-tools-diagnostic').text_content()
   assert await page.evaluate('window.__nativeOpens')==0
   results.append('actual Linux native MCP status handshake renders without owner activation; Windows-only tools remain unavailable')

   # Windows presentation/action responses below are explicit UI fixtures. Real
   # Windows owner/process acceptance is enforced separately on Windows CI.
   await page.evaluate("""async()=>{const actual=await window.__tool('native-status');window.__nativeFixture={...actual,platform:'win32',windowsSupported:true,available:true,owner:{available:true,running:false,pid:null},mcp:{...actual.mcp,available:true,command:'C:\\Program Files\\Project Constellation\\resources\\computer-link\\computer-link-mcp-session.exe'},capabilities:actual.capabilities.map(c=>({...c,available:true}))};window.__nativeAccess={enableGuiAutomation:true,localToolMode:'auto'};window.__emit({type:'config-changed',detail:{config:window.__nativeAccess}});}""")
   await page.click('#native-tools-refresh');await page.wait_for_function("document.getElementById('native-tools-badge').textContent==='Ready'")
   assert await page.locator('#native-tools-open').is_enabled()
   await page.wait_for_function("document.getElementById('gui-toggle').checked===true")
   await page.screenshot(path=str(E/'native-tools-desktop.png'),full_page=True)
   await page.click('#native-tools-open');await page.wait_for_function("document.getElementById('native-tools-badge').textContent==='Running'")
   assert await page.locator('#native-tools-stop').is_enabled()
   assert await page.locator('#native-tools-open').is_disabled()
   await page.evaluate('window.__nativeStopFailure=true');await page.click('#native-tools-stop');await page.wait_for_function("document.getElementById('native-tools-badge').textContent==='Close unconfirmed'")
   assert await page.locator('#native-tools-stop').is_enabled()
   await page.screenshot(path=str(E/'native-tools-close-unconfirmed.png'),full_page=True)
   await page.evaluate('window.__nativeStatusFailure=true');await page.click('#native-tools-refresh');await page.wait_for_function("document.getElementById('native-tools-badge').textContent==='Check failed'")
   assert await page.locator('#native-tools-stop').is_enabled()
   await page.evaluate("()=>{window.__nativeStatusFailure=false;window.__nativeStopFailure=false;window.__nativeFixture.owner.running=false;window.__emit({type:'computer-link-state',detail:{type:'exited'}});}")
   await page.wait_for_function("document.getElementById('native-tools-badge').textContent==='Ready' && document.getElementById('native-tools-status').textContent==='Native tools closed.'")
   results.append('UI fixtures: launch/running state, unconfirmed-close and discovery failures preserve Close; observed exit recovers')
   await page.evaluate("()=>{window.__nativeAccess.enableGuiAutomation=false;window.__emit({type:'config-changed',detail:{config:{enableGuiAutomation:false}}});window.__emit({type:'emergency-lock',detail:{enabled:true}});window.__emit({type:'emergency-lock',detail:{enabled:false}});}")
   assert await page.locator('#native-tools-open').is_disabled()
   assert await page.locator('#native-tools-badge').inner_text()=='Access disabled'
   # Delay an older disabled-access snapshot until after a newer refresh
   # confirms enabled access. A stale response must never undo that event.
   await page.evaluate("()=>{window.__holdNextSnapshot=true;window.__emit({type:'config-changed',detail:{config:{enableGuiAutomation:false}}});}")
   await page.wait_for_function("typeof window.__releaseHeldSnapshot==='function'")
   await page.evaluate("()=>{window.__nativeAccess.enableGuiAutomation=true;window.__emit({type:'config-changed',detail:{config:{enableGuiAutomation:true}}});}")
   await page.wait_for_function("document.getElementById('gui-toggle').checked && !document.getElementById('native-tools-open').disabled")
   await page.evaluate("async()=>{window.__releaseHeldSnapshot();await new Promise(resolve=>requestAnimationFrame(resolve));}")
   assert await page.locator('#native-tools-open').is_enabled()
   assert await page.locator('#gui-toggle').is_checked()
   await page.evaluate("()=>{window.__holdNextSnapshot=true;window.__emit({type:'outbox-changed'});}")
   await page.wait_for_function("typeof window.__releaseHeldSnapshot==='function'")
   await page.evaluate("()=>{window.__nativeAccess.emergencyLock=true;window.__emit({type:'emergency-lock',detail:{enabled:true}});}")
   await page.wait_for_function("document.getElementById('emergency').classList.contains('locked') && document.getElementById('native-tools-open').disabled")
   await page.evaluate("async()=>{window.__releaseHeldSnapshot();await new Promise(resolve=>requestAnimationFrame(resolve));}")
   assert await page.locator('#native-tools-open').is_disabled()
   assert await page.locator('#emergency.locked').count()==1
   await page.evaluate("()=>{window.__nativeAccess.emergencyLock=false;window.__emit({type:'emergency-lock',detail:{enabled:false}});}")
   await page.wait_for_function("!document.getElementById('emergency').classList.contains('locked') && !document.getElementById('native-tools-open').disabled")
   results.append('out-of-order shell snapshots cannot revert computer controls or clear Emergency Lock')
   await page.evaluate('window.__nativeProbeFailure=true');await page.click('#native-tools-test');await page.wait_for_function("document.getElementById('native-tools-badge').textContent==='Test failed'")
   assert 'timed out' in await page.locator('#native-tools-status').inner_text()
   await page.evaluate('window.__nativeProbeFailure=false');await page.click('#native-tools-test');await page.wait_for_function("document.getElementById('native-tools-status').textContent.includes('handshake verified')")
   results.append('UI fixtures: unlock respects disabled GUI access; failed MCP handshake stays failed until successful real retry')
   await page.locator('#native-tools-command').evaluate("el=>{el.closest('details').open=true;}")
   for width in [1440,950]:
    await page.set_viewport_size({'width':width,'height':1000})
    assert await page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert await page.locator('#native-tools-open').is_visible()
    assert await page.locator('#native-tools-stop').is_visible()
    assert await page.evaluate("document.getElementById('native-tools-command').scrollWidth <= document.getElementById('native-tools-command').clientWidth")
   await page.screenshot(path=str(E/'native-tools-narrow.png'),full_page=True)
   await page.evaluate("()=>{window.__nativeFixture.owner.available=false;window.__nativeFixture.mcp.available=false;}")
   await page.click('#native-tools-refresh');await page.wait_for_function("document.getElementById('native-tools-badge').textContent==='Unavailable'")
   assert await page.locator('#native-tools-open').is_disabled() and await page.locator('#native-tools-test').is_disabled()
   results.append('UI fixtures: desktop and narrow native controls fit, connector settings wrap, missing components show unavailable')
   await page.set_viewport_size({'width':1440,'height':1000})
   await page.locator('.rail-button[data-view=settings]').click();await page.select_option('#theme','light');await page.wait_for_timeout(200);await page.screenshot(path=str(E/'settings-light.png'),full_page=True)
   assert await page.evaluate('(()=>{const ids=[...document.querySelectorAll("[id]")].map(x=>x.id);return ids.length===new Set(ids).size})()');results.append('all production control IDs are unique')

   # Production Session History renderer with real files, SQLite index and tool handler.
   fixture=await rpc('session-fixtures')
   await page.locator('.rail-button[data-view=sessions]').click()
   await wait_for_history("document.querySelectorAll('#history-agents input:checked').length===24")
   await wait_for_history("document.querySelectorAll('.history-card').length===40")
   assert await page.locator('#history-consent').is_visible()
   assert 'UI fixture host' in await page.locator('.history-card').first.inner_text()
   results.append('Session History defaults to every provider and attributes real metadata to its host before indexing')
   await page.click('#history-enable')
   await wait_for_history("document.getElementById('history-consent').hidden && document.getElementById('history-status').textContent.includes('ready')",timeout=30000)
   await page.click('#history-more');await wait_for_history("document.querySelectorAll('.history-card').length===47")
   results.append('Session History lazy browse keeps all 47 real source sessions')
   await page.fill('#history-query','sessionbeacon')
   await wait_for_history("document.getElementById('history-status').textContent.startsWith('Search complete') && document.querySelectorAll('.history-card').length===40")
   assert await page.locator('.history-snippet mark').count()>0
   assert '[[' not in await page.locator('.history-snippet').first.inner_text()
   assert await page.locator('#history-results script').count()==0
   await page.locator('.history-card').first.click()
   await wait_for_history("document.querySelector('#history-transcript pre')?.textContent.includes('sessionbeacon first prompt')")
   assert '<script>not executable</script>' in await page.locator('#history-transcript pre').first.inner_text()
   assert await page.locator('#history-copy-prompt').is_enabled()
   assert await page.locator('#history-open-file').is_enabled()
   results.append('Indexed evidence highlights use planner markers; full first prompt and source actions render safely')
   await page.click('#history-preview-close')
   await page.locator('#history-agents-all').evaluate("el=>el.closest('details').open=true")
   await page.click('#history-agents-none');await wait_for_history("document.querySelectorAll('.history-card').length===0")
   await page.click('#history-agents-all');await wait_for_history("document.querySelectorAll('.history-card').length===40")
   await page.fill('#history-query','codexunique');await wait_for_history("document.querySelectorAll('.history-card').length===1 && document.querySelector('.history-card').textContent.includes('codex')")
   await page.click('#history-save')
   assert await page.locator('#history-saved option').count()==2
   await page.select_option('#history-group','agent')
   await page.locator('.history-group summary').click()
   await page.click('#history-form button[type=submit]')
   await wait_for_history("document.getElementById('history-status').textContent.startsWith('Search complete')")
   assert await page.locator('.history-group').evaluate('el=>el.open') is False
   route=await page.evaluate('location.hash');assert route.startswith('#sessions?') and 'codexunique' in route
   # A reload recreates scripts, preserves same-origin saved searches, and restores hash filters.
   page.on('dialog',lambda dialog:dialog.accept())
   await page.reload();await mount_shell_assets()
   await page.locator('.rail-button[data-view=sessions]').click()
   await wait_for_history("document.getElementById('history-query').value==='codexunique' && document.querySelectorAll('.history-card').length===1")
   assert await page.locator('#history-saved option').count()==2
   results.append('All/clear provider filters, saved searches, group folds and URL state survive real rerenders/reload')
   await page.locator('.history-card').first.click()
   await wait_for_history("document.querySelector('#history-transcript pre')?.textContent.includes('codexunique context')")
   await page.set_viewport_size({'width':1440,'height':1000})
   await page.screenshot(path=str(E/'session-history-search.png'),full_page=True)
   await page.set_viewport_size({'width':950,'height':1000})
   assert await page.evaluate('document.documentElement.scrollWidth<=innerWidth')
   await page.screenshot(path=str(E/'session-history-narrow.png'),full_page=True)
   await page.set_viewport_size({'width':1440,'height':1000})
   await rpc('sql-session-fixture')
   await page.fill('#history-query','quasar')
   await wait_for_history("document.querySelectorAll('.history-card').length===1 && document.querySelector('.history-card').textContent.includes('opencode2')")
   await page.locator('.history-card').first.click()
   await wait_for_history("document.querySelector('#history-transcript pre')?.textContent.includes('quasar sqlite search')")
   assert await page.locator('#history-open-file').is_disabled()
   assert await page.locator('#history-open-folder').is_enabled()
   results.append('Real shared-SQLite session exposes its containing folder without fabricating a standalone log file')
   # Use an actual OS pseudoterminal; only Electron IPC transport is substituted.
   terminal=await rpc('pty-fixture')
   assert terminal['terminal'] is True
   independently_read=''
   for _ in range(20):
    independent=await rpc('runTool',{'name':'read_process_output','args':{'session_id':terminal['session_id'],'wait_ms':100}})
    independently_read+=independent['result']['output']
    if 'PTY_UI_TTY:true:true' in independently_read:break
   assert 'PTY_UI_TTY:true:true' in independently_read
   await page.evaluate("async result=>{await window.commanderNavigate('terminal');window.dispatchEvent(new CustomEvent('commander-session-resumed',{detail:result}));}",terminal)
   await wait_for_history("document.getElementById('terminal-emulator').textContent.includes('PTY_UI_TTY:true:true')",timeout=15000)
   assert await page.locator('#terminal-emulator .xterm').is_visible()
   assert await page.locator('#terminal-output').is_hidden()
   await page.locator('#terminal-emulator .xterm-helper-textarea').focus()
   await page.keyboard.type('interactive-pty-input');await page.keyboard.press('Enter')
   await wait_for_history("document.getElementById('terminal-emulator').textContent.includes('PTY_ECHO:interactive-pty-input')")
   independent=await rpc('runTool',{'name':'interact_with_process','args':{'session_id':terminal['session_id'],'input':'interleaved-reader-probe','wait_ms':100}})
   independently_read=independent['result']['output']
   for _ in range(20):
    if 'PTY_ECHO:interleaved-reader-probe' in independently_read:break
    independent=await rpc('runTool',{'name':'read_process_output','args':{'session_id':terminal['session_id'],'wait_ms':100}})
    independently_read+=independent['result']['output']
   assert 'PTY_ECHO:interleaved-reader-probe' in independently_read
   await wait_for_history("document.getElementById('terminal-emulator').textContent.includes('PTY_ECHO:interleaved-reader-probe')")
   await page.click('#terminal-retained-log summary')
   await wait_for_history("document.getElementById('terminal-retained-output').textContent.includes('PTY_ECHO:interleaved-reader-probe')")
   retained=await page.locator('#terminal-retained-output').inner_text()
   assert 'PTY_UI_TTY:true:true' in retained
   assert retained.count('PTY_ECHO:interactive-pty-input')==1
   assert retained.count('PTY_ECHO:interleaved-reader-probe')==1
   await page.fill('#terminal-stdin','form-input-with-independent-cursor');await page.click('#terminal-send')
   await wait_for_history("document.getElementById('terminal-retained-output').textContent.includes('PTY_ECHO:form-input-with-independent-cursor')")
   assert (await page.locator('#terminal-retained-output').inner_text()).count('PTY_ECHO:form-input-with-independent-cursor')==1
   await page.screenshot(path=str(E/'session-history-resume-terminal.png'),full_page=True)
   await page.fill('#terminal-stdin','log-burst');await page.click('#terminal-send')
   await wait_for_history("document.getElementById('terminal-emulator').textContent.includes('FULL_LOG_LINE_10024')",timeout=15000)
   await page.click('#terminal-log-refresh')
   await wait_for_history("!document.getElementById('terminal-log-refresh').disabled")
   pages=[];expected_offset=0
   for _ in range(10):
    page_text=await page.locator('#terminal-retained-output').inner_text()
    assert len(page_text)<=262144
    assert int(await page.locator('#terminal-retained-output').get_attribute('data-offset'))==expected_offset
    pages.append(page_text)
    expected_offset=int(await page.locator('#terminal-retained-output').get_attribute('data-next-offset'))
    if await page.locator('#terminal-log-next').is_disabled():break
    await page.click('#terminal-log-next')
    await wait_for_history("offset=>Number(document.getElementById('terminal-retained-output').dataset.offset)===offset && !document.getElementById('terminal-log-refresh').disabled",arg=expected_offset)
   assert await page.locator('#terminal-log-next').is_disabled()
   assert len(pages)>1
   retained=''.join(pages)
   assert 'PTY_UI_TTY:true:true' in retained and retained.count('FULL_LOG_LINE_')==10025
   await page.click('#terminal-log-first')
   await wait_for_history("document.getElementById('terminal-retained-output').dataset.offset==='0' && !document.getElementById('terminal-log-refresh').disabled")
   assert 'PTY_UI_TTY:true:true' in await page.locator('#terminal-retained-output').inner_text()
   await page.click('#terminal-stop');await wait_for_history("document.getElementById('terminal-status').textContent.includes('terminated')")
   results.append('Real PTY reports TTY, renders ANSI, preserves independent readers/input paths, pages every byte of 10,025 lines with bounded DOM and confirms Stop')
   pipe=await rpc('pipe-fixture')
   assert pipe['terminal'] is False
   await page.evaluate("result=>window.dispatchEvent(new CustomEvent('commander-session-resumed',{detail:result}))",pipe)
   await wait_for_history("!document.getElementById('terminal-output').hidden && document.getElementById('terminal-output').textContent.includes('PTY_UI_TTY:')")
   await page.fill('#terminal-stdin','log-burst');await page.click('#terminal-send')
   await wait_for_history("document.getElementById('terminal-output').textContent.includes('FULL_LOG_LINE_10024')",timeout=15000)
   assert len(await page.locator('#terminal-output').inner_text())<=262144
   assert await page.locator('#terminal-preview-note').is_visible()
   await page.click('#terminal-log-refresh')
   await wait_for_history("!document.getElementById('terminal-log-refresh').disabled && document.getElementById('terminal-retained-output').textContent.includes('PTY_UI_TTY:')")
   assert await page.locator('#terminal-log-next').is_enabled()
   await page.click('#terminal-stop');await wait_for_history("document.getElementById('terminal-status').textContent.includes('terminated')")
   results.append('Ordinary process output preview stays bounded while its complete original log remains page-accessible')
   assert not ui_errors,ui_errors
   # Run the production preload in Chromium. Only the Electron IPC transport is substituted.
   chat=await browser.new_page(viewport={'width':1200,'height':800});await chat.expose_function('__ipc',rpc)
   await chat.add_init_script('''window.__listeners={};window.require=()=>({ipcRenderer:{invoke:(channel,args)=>window.__ipc(channel,args),on:(channel,fn)=>{window.__listeners[channel]=fn;}}});''')
   await chat.route('https://constellation.test/**',lambda route:route.fulfill(status=200,content_type='text/html',body=(BASE/'electron/fixture-chat.html').read_text()))
   await chat.goto('https://constellation.test/c/fixture');await chat.evaluate("window.__listeners={};window.require=()=>({ipcRenderer:{invoke:(channel,args)=>window.__ipc(channel,args),on:(channel,fn)=>{window.__listeners[channel]=fn;}}})")
   await chat.evaluate('''()=>{const a=document.createElement('article');a.dataset.messageAuthorRole='assistant';a.dataset.messageId='old';a.textContent='[PC_BUDDY_CALL]{"id":"old","nonce":"ui-test-nonce","tool":"ping","args":{}}[/PC_BUDDY_CALL]';document.querySelector('main').append(a);}''')
   await chat.add_script_tag(content=(BASE/'electron/chat-preload.cjs').read_text());await chat.add_script_tag(content=(BASE.parent/'extension/src/local-work-page-hook.js').read_text());await chat.wait_for_timeout(150)
   assert (await rpc('metrics'))['chatCalls']==0;results.append('history is inert on startup')
   chat_errors=[];chat.on('pageerror',lambda error:chat_errors.append(str(error)))
   await chat.click('#composer-submit-button')
   try:await chat.wait_for_function("document.querySelector('main').textContent.includes('Project Constellation Electron smoke complete.')",timeout=15000)
   except Exception as error:raise AssertionError({'errors':chat_errors,'metrics':await rpc('metrics'),'fixture':await chat.evaluate('window.fixture')}) from error
   assert (await rpc('metrics'))['chatCalls']==1;results.append('fresh nonce-authenticated assistant call executes and delivers')
   await chat.evaluate('''()=>{const nodes=[...document.querySelectorAll('[data-message-author-role="assistant"]')];const a=nodes.find(n=>n.textContent.includes(window.fixture.lastId));const copy=a.cloneNode(true);delete copy.dataset.constellationCommanderCallClaimed;delete copy.dataset.constellationCommanderCallId;a.replaceWith(copy);}''')
   await chat.wait_for_timeout(150);assert (await rpc('metrics'))['chatCalls']==1;results.append('DOM remount cannot replay an action')
   await chat.evaluate('''()=>{for(const [role,text] of [['user','[PC_BUDDY_CALL]{"id":"user","nonce":"ui-test-nonce","tool":"ping","args":{}}[/PC_BUDDY_CALL]'],['assistant','Example: [PC_BUDDY_CALL]{"id":"quote","nonce":"ui-test-nonce","tool":"ping","args":{}}[/PC_BUDDY_CALL]'],['assistant','[PC_BUDDY_CALL]{"id":"stale","nonce":"stale","tool":"ping","args":{}}[/PC_BUDDY_CALL]']]){const a=document.createElement('article');a.dataset.messageAuthorRole=role;a.textContent=text;document.querySelector('main').append(a);}}''')
   await chat.wait_for_timeout(200);assert (await rpc('metrics'))['chatCalls']==1;results.append('user wrappers, quoted examples, and stale nonces do not execute')
   await chat.locator('#prompt-textarea').fill('KEEP MY UNSENT DRAFT')
   await chat.evaluate('''()=>{const a=document.createElement('article');a.dataset.messageAuthorRole='assistant';a.textContent='[PC_BUDDY_CALL]{"id":"draft","nonce":"ui-test-nonce","tool":"ping","args":{}}[/PC_BUDDY_CALL]';document.querySelector('main').append(a);}''')
   await chat.wait_for_timeout(250);metrics=await rpc('metrics');assert metrics['chatCalls']==2 and len(metrics['pending'])==1
   assert await chat.locator('#prompt-textarea').inner_text()=='KEEP MY UNSENT DRAFT';results.append('unsent draft preserved and completed result retained')
   await chat.evaluate("()=>window.__listeners['cc:config-changed']({}, {localToolMode:'off'})")
   await chat.evaluate('''()=>{const a=document.createElement('article');a.dataset.messageAuthorRole='assistant';a.textContent='[PC_BUDDY_CALL]{"id":"off","nonce":"ui-test-nonce","tool":"ping","args":{}}[/PC_BUDDY_CALL]';document.querySelector('main').append(a);}''');await chat.wait_for_timeout(150)
   assert (await rpc('metrics'))['chatCalls']==2;results.append('Off mode prevents further execution')
   await browser.close()
  (E/'browser-regression.json').write_text(json.dumps({'passed':results,'failed':[],'transport':'Chromium with IPC test adapter; production tool handler executes real disk/process operations'},indent=2));print(json.dumps(results,indent=2))
 finally:
  if proc.returncode is None:
   proc.stdin.close()
   try:await asyncio.wait_for(proc.wait(),10)
   except asyncio.TimeoutError:proc.kill();await proc.wait()
  server.shutdown()
asyncio.run(main())
