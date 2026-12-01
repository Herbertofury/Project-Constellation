"""Real installed-extension fixture test. No live account or security-policy changes."""
import asyncio, json, os, pathlib, tempfile
from playwright.async_api import async_playwright, TimeoutError as PlaywrightTimeout
ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = ROOT.parents[1] / 'logs' / 'task-recovery-companion'
FIXTURE = '''<!doctype html><html data-pcx-fixture="task-recovery"><head><title>Scheduled tasks</title></head><body><main><h1>Scheduled</h1><article data-task-id="task1" data-run-id="run1"><h2>Minecraft Mod Catalogue Updater</h2><p id="state">This task needs your attention</p><button id="follow">Follow-up</button></article></main><script>window.__PCX_FIXTURE_LOADED=true;window.clicks={follow:0,resume:0};document.querySelector('#follow').onclick=()=>{clicks.follow++;setTimeout(()=>{const d=document.createElement('div');d.setAttribute('role','dialog');d.innerHTML='<h2>Minecraft Mod Catalogue Updater</h2><p>This run was interrupted. Resume this run.</p><button id="resume">Resume</button>';document.body.append(d);document.querySelector('#resume').onclick=()=>{clicks.resume++;document.querySelector('#state').textContent='Running';document.querySelector('#follow').remove();d.remove();};},350);};</script></body></html>'''
async def main():
 OUT.mkdir(parents=True,exist_ok=True)
 async with async_playwright() as p:
  with tempfile.TemporaryDirectory(prefix='pcx-native-smoke-',dir=OUT) as profile:
   options = dict(headless=os.getenv('PCX_HEADLESS')=='1', channel='chromium', ignore_default_args=['--disable-extensions'], args=['--host-resolver-rules=MAP chatgpt.com ~NOTFOUND', '--no-proxy-server', f'--disable-extensions-except={ROOT / "browser-companion"}', f'--load-extension={ROOT / "browser-companion"}'])
   if os.getenv('CHROMIUM_EXECUTABLE'):
    options.pop('channel'); options['executable_path'] = os.environ['CHROMIUM_EXECUTABLE']
   ctx = await p.chromium.launch_persistent_context(profile, **options)
   popup = None
   fixture_requests = []
   fixture_navigation_before_actions = False
   try:
    async def fixture_route(route):
     fixture_requests.append({'url':route.request.url,'type':route.request.resource_type})
     await route.fulfill(status=200, content_type='text/html', body=FIXTURE)
    await ctx.route('https://chatgpt.com/**', fixture_route)
    worker = ctx.service_workers[0] if ctx.service_workers else await ctx.wait_for_event('serviceworker', timeout=15000)
    extension_id = worker.url.split('/')[2]
    popup = await ctx.new_page(); await popup.goto(f'chrome-extension://{extension_id}/popup.html')
    # New installs must remain paused until the user enables this controller.
    state = await popup.evaluate("chrome.runtime.sendMessage({type:'PCX_RECOVERY_STATE'})")
    assert state['config']['enabled'] is False, state
    assert not [page for page in ctx.pages if page.url.startswith('https://chatgpt.com')], 'Paused installation opened a task page'
    existing_pages = set(ctx.pages)
    await popup.evaluate("chrome.runtime.sendMessage({type:'PCX_RECOVERY_CONFIG',config:{enabled:true,allowContinuation:false}})")
    deadline = asyncio.get_running_loop().time() + 10
    pages = []
    while asyncio.get_running_loop().time() < deadline:
     pages = [candidate for candidate in ctx.pages if candidate not in existing_pages]
     if pages: break
     await asyncio.sleep(.1)
    assert pages, 'Controller did not create its task page'
    page = pages[0]
    try:
     await page.locator('html[data-pcx-fixture="task-recovery"]').wait_for(state='attached', timeout=3000)
    except PlaywrightTimeout:
     # The fixture hostname cannot resolve in this isolated test profile. An
     # extension-created target can navigate before CDP attaches its network
     # interception. Set up that synthetic fixture only while the actual
     # controller is paused and only before it has recorded any action intent.
     # Never reset a journal or reload a page after a possible effect.
     await popup.evaluate("chrome.runtime.sendMessage({type:'PCX_RECOVERY_CONFIG',config:{enabled:false}})")
     before_fixture = await popup.evaluate("chrome.runtime.sendMessage({type:'PCX_RECOVERY_STATE'})")
     assert before_fixture['config']['enabled'] is False, before_fixture
     assert not any(item['event']=='ACTION_INTENT' for item in before_fixture['history']), before_fixture
     await page.goto('https://chatgpt.com/schedules')
     await page.locator('html[data-pcx-fixture="task-recovery"]').wait_for(state='attached', timeout=5000)
     fixture_navigation_before_actions = True
     await popup.evaluate("chrome.runtime.sendMessage({type:'PCX_RECOVERY_CONFIG',config:{enabled:true,allowContinuation:false}})")
    assert any(request['type']=='document' and request['url']=='https://chatgpt.com/schedules' for request in fixture_requests), fixture_requests
    await page.locator('[data-task-id="task1"] > h2').wait_for()
    assert await page.locator('[data-task-id="task1"] > h2').inner_text() == 'Minecraft Mod Catalogue Updater'
    await popup.evaluate("chrome.runtime.sendMessage({type:'PCX_RECOVERY_CHECK'})")
    deadline = asyncio.get_running_loop().time() + 25
    while asyncio.get_running_loop().time() < deadline:
     state = await popup.evaluate("chrome.runtime.sendMessage({type:'PCX_RECOVERY_STATE'})")
     if any(i.get('status') == 'RUNNING_OBSERVED' for i in state['incidents'].values()): break
     await asyncio.sleep(.25)
    else:
     diagnostics = {'state':state,'pages':[]}
     for page in ctx.pages:
      diagnostics['pages'].append({'url':page.url,'text':(await page.locator('body').inner_text())[:5000]})
     (OUT / 'native-extension-failure.json').write_text(json.dumps(diagnostics,indent=2))
     raise AssertionError('No positive Running evidence: ' + json.dumps(diagnostics))
    intents = [x for x in state['history'] if x['event'] == 'ACTION_INTENT']
    assert sum(x['kind'] == 'open-followup' for x in intents) == 1, intents
    assert sum(x['kind'] == 'resume' for x in intents) == 1, intents
    clicks = await page.evaluate('window.clicks')
    assert clicks == {'follow':1,'resume':1}, clicks
    await popup.evaluate("chrome.runtime.sendMessage({type:'PCX_RECOVERY_CONFIG',config:{enabled:false}})")
    paused = await popup.evaluate("chrome.runtime.sendMessage({type:'PCX_RECOVERY_STATE'})")
    assert not paused['config']['enabled']
    await popup.screenshot(path=str(OUT / 'native-extension.png'), full_page=True)
    result = {'native_extension_fixture':'PASS', 'extension_id':extension_id, 'live_user_account':False, 'fixture_navigation_before_actions':fixture_navigation_before_actions, 'observed_clicks':clicks, 'checks':['Paused installation opened no task page','Explicit enablement persisted','Follow-up dispatched exactly once','Delayed dialog mounted','Resume dispatched exactly once','Positive Running UI observed','Pause persisted']}
    (OUT / 'native-extension.json').write_text(json.dumps(result, indent=2) + '\n')
    print(json.dumps(result))
   except Exception as error:
    diagnostics = {'error':repr(error),'fixture_requests':fixture_requests,'fixture_navigation_before_actions':fixture_navigation_before_actions,'pages':[]}
    if popup and not popup.is_closed():
     try: diagnostics['state'] = await popup.evaluate("chrome.runtime.sendMessage({type:'PCX_RECOVERY_STATE'})")
     except Exception as read_error: diagnostics['state_error'] = repr(read_error)
    for index, observed_page in enumerate(ctx.pages):
     row = {'url':observed_page.url}
     try:
      row['text'] = (await observed_page.locator('body').inner_text(timeout=2000))[:5000]
      row['fixture_loaded'] = await observed_page.evaluate('window.__PCX_FIXTURE_LOADED === true')
      await observed_page.screenshot(path=str(OUT / f'native-extension-failure-{index}.png'))
     except Exception as read_error: row['read_error'] = repr(read_error)
     diagnostics['pages'].append(row)
    (OUT / 'native-extension-failure.json').write_text(json.dumps(diagnostics,indent=2)+'\n')
    print(json.dumps(diagnostics))
    raise
   finally: await ctx.close()
asyncio.run(main())
