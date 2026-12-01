"""Permission recovery keeps unknown/broad grants manual and tests scoped trusted autopilot."""
from playwright.sync_api import sync_playwright
import pathlib, os, json

root=pathlib.Path(os.environ.get('PROJECT_CONSTELLATION_ROOT',str(pathlib.Path(__file__).resolve().parents[2]/'extension')))
scripts=[(root/name).read_text() for name in ['src/core.js','src/brain-core.js','src/health-core.js','src/provider-health-core.js','src/approval-continuity-core.js','src/hidden-download-capture.js','src/content.js']]
mock=r'''(() => {
  window.__changes=[];window.__clicks=[];window.__brain=[];window.__approvalIntents={};
  window.ProjectConstellationProviders={detectProvider:()=>({id:'chatgpt',name:'ChatGPT',home:'https://chatgpt.com/'}),chatIdFromUrl:()=> 'chatgpt:approval-test',isLikelyChatUrl:()=>true,canonicalChatUrl:(u)=>u,classifyExternalUrl:()=>({kind:'external',provider:'',external:false}),hashString:(v)=>String(v||'').length.toString(36)};
  window.chrome={storage:{local:{get:async()=>({projectConstellationPerformanceSettings:{enabled:true,responsiveScrolling:true,adaptiveMotionRelief:false},projectConstellationBrainSettings:{approvalAutopilot:{enabled:false,acknowledged:false,alwaysAllow:true,fallbackAllowOnce:true,autoRecoverPaused:true},liveHealth:{enabled:false}}}),set:async()=>{}},onChanged:{addListener:(fn)=>__changes.push(fn)}},runtime:{sendMessage:async(msg)=>{if(msg.type==='PC_BRAIN_INGEST_BATCH')__brain.push(...msg.payload);if(msg.type==='PC_APPROVAL_CONTINUITY'){const key=ProjectConstellationApprovalContinuity.requestKey(msg);if(msg.action==='reserve'){if(__approvalIntents[key])return {ok:false,reason:'Already reserved'};__approvalIntents[key]={ticket:'ticket-'+Object.keys(__approvalIntents).length,state:'reserved'};return{ok:true,ticket:__approvalIntents[key].ticket};}if(msg.action==='authorize'){const prior=__approvalIntents[key];if(!prior||prior.ticket!==msg.ticket||prior.state!=='reserved')return{ok:false};prior.state='executing';return{ok:true};}return{ok:true};}if(msg.type==='PC_LIVE_HEALTH_CONTEXT')return {ok:true,settings:{enabled:false},network:{pending:0,observed:false},latestTurns:[],integrityFindings:[]};return {ok:true};},onMessage:{addListener:(fn)=>window.__listener=fn}}};
})();'''

def message(page,msg):
    return page.evaluate('(msg)=>new Promise(resolve=>window.__listener(msg,{},resolve))',msg)

with sync_playwright() as p:
    browser=p.chromium.launch(headless=True,args=['--no-sandbox'],executable_path=os.environ.get('PROJECT_CONSTELLATION_CHROMIUM') or None)
    page=browser.new_page(viewport={'width':1200,'height':800});errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.route('https://chatgpt.com/**',lambda route:route.fulfill(status=200,content_type='text/html',body='<html><body></body></html>'))
    page.goto('https://chatgpt.com/c/approval-test')
    page.set_content('<!doctype html><html><body><main id="main"></main><textarea id="draft">A draft the user is writing</textarea></body></html>')
    page.evaluate(mock)
    for script in scripts:page.add_script_tag(content=script)
    page.wait_for_timeout(100)
    fixtures=[
      '<section><h2>Allow ChatGPT to use GitHub?</h2><button>Allow</button><button>Deny</button><button aria-haspopup="menu">More options</button></section>',
      '<div role="dialog"><h2>Allow Example Connector to access this chat?</h2><label><input type="checkbox">Always allow for this conversation</label><button>Allow</button><button>Deny</button></div>',
      '<section><h2>Allow access to drive.google.com</h2><button>Deny</button><button>Allow</button><button><svg></svg></button></section>',
      '<section><h2>Allow access to github.com</h2><button>Deny</button><button>Allow</button><button aria-haspopup="menu"><svg></svg></button></section>',
      '<div role="dialog"><h2>Permission required for GitHub</h2><button>Allow for this conversation</button><button>Deny</button></div>',
      '<div role="dialog" data-request-id="drive-once"><h2>Allow ChatGPT to use Google Drive?</h2><button>Allow once</button><button>Deny</button></div>',
    ]
    results=[]
    for fixture in fixtures:
      page.evaluate('''(html)=>{__clicks=[];document.querySelector('#main').innerHTML=html;for(const node of document.querySelectorAll('#main button,#main input'))node.addEventListener('click',()=>__clicks.push(node.textContent||'checkbox'));}''',fixture)
      response=message(page,{'type':'PC_APPROVAL_RECOVERY_SCAN','options':{'alwaysAllow':False,'fallbackAllowOnce':False,'recoverPaused':True}})
      assert response['ok'] and response['action']=='manual-review',response
      assert response['automaticRetryForbidden'] is True
      page.wait_for_timeout(250)
      assert page.evaluate('__clicks')==[], 'Manual scans must never grant permission.'
      assert page.input_value('#draft')=='A draft the user is writing'
      assert page.locator('#main button').count()>0
      reveal=message(page,{'type':'PC_ATTENTION_REVEAL_PERMISSION'})
      assert reveal['ok'] and reveal['action']=='review-in-provider'
      assert page.evaluate('__clicks')==[]
      results.append({'action':response['action'],'connector':response.get('connector','')})

    page.evaluate('''()=>{document.querySelector('#main').innerHTML='';const change={projectConstellationBrainSettings:{newValue:{approvalAutopilot:{enabled:true,acknowledged:true,alwaysAllow:true,fallbackAllowOnce:true,autoRecoverPaused:true}}}};for(const listener of __changes)listener(change,'local');}''')
    page.wait_for_timeout(80)
    trusted_results=[]
    trusted_fixtures=[
      ('<div role="dialog" data-request-id="github-generic"><h2>Allow ChatGPT to use GitHub?</h2><button>Allow for this conversation</button><button>Deny</button></div>','always-allow','Allow for this conversation'),
      ('<div role="dialog" data-request-id="github-named"><h2>Allow GitHub for this conversation</h2><button aria-label="Allow GitHub for this conversation">Allow GitHub for this conversation</button><button>Deny</button></div>','always-allow','Allow GitHub for this conversation'),
      ('<div role="dialog" data-request-id="drive-named"><h2>Allow Google Drive for this conversation</h2><button>Allow Google Drive for this conversation</button><button>Deny</button></div>','always-allow','Allow Google Drive for this conversation'),
      ('<div role="dialog" data-request-id="drive-once"><h2>Allow ChatGPT to use Google Drive?</h2><button>Allow once</button><button>Deny</button></div>','allow-once','Allow once'),
    ]
    for fixture,expected,label in trusted_fixtures:
      page.evaluate('''(html)=>{__clicks=[];document.querySelector('#main').innerHTML=html;const button=[...document.querySelectorAll('#main button')].find(node=>node.textContent===%s);button.addEventListener('click',()=>{__clicks.push(button.textContent);document.querySelector('#main').innerHTML='';});}''' % json.dumps(label),fixture)
      response=message(page,{'type':'PC_APPROVAL_RECOVERY_SCAN','options':{'alwaysAllow':True,'fallbackAllowOnce':True,'recoverPaused':True}})
      assert response['ok'] and response['action'] in [expected,'busy','no-approval'],response
      page.wait_for_timeout(450)
      assert page.evaluate('__clicks')==[label], 'Acknowledged trusted autopilot must approve exactly the scoped control.'
      assert page.locator('#main button').count()==0, 'The provider dialog must close after the scoped approval.'
      trusted_results.append({'action':expected,'scope':'conversation' if expected=='always-allow' else 'once','button':label})

    # An unchanged uncertain provider request cannot be replayed by wording or
    # scope mutation, even after an earlier observer-triggered scan.
    page.evaluate("""()=>{__clicks=[];document.querySelector('#main').innerHTML='<div role="dialog" data-request-id="uncertain"><h2>Allow GitHub for this conversation</h2><button>Allow GitHub for this conversation</button><button>Deny</button></div>';document.querySelector('#main button').onclick=()=>__clicks.push('once');}""")
    message(page,{'type':'PC_APPROVAL_RECOVERY_SCAN','options':{'alwaysAllow':True,'fallbackAllowOnce':True}})
    page.wait_for_timeout(400)
    assert page.evaluate('__clicks')==['once']
    page.evaluate("""()=>{document.querySelector('#main h2').textContent='GitHub permission still requires a decision';document.querySelector('#main button').textContent='Allow once';}""")
    message(page,{'type':'PC_APPROVAL_RECOVERY_SCAN','options':{'alwaysAllow':True,'fallbackAllowOnce':True}})
    page.wait_for_timeout(150)
    assert page.evaluate('__clicks')==['once'], 'Uncertain actions cannot repeat after wording/scope changes'

    broad='<div role="dialog"><h2>Allow GitHub to access all repositories in your account?</h2><button>Allow for this conversation</button><button>Deny</button></div>'
    page.evaluate('''(html)=>{__clicks=[];document.querySelector('#main').innerHTML=html;for(const node of document.querySelectorAll('#main button'))node.addEventListener('click',()=>__clicks.push(node.textContent));}''',broad)
    response=message(page,{'type':'PC_APPROVAL_RECOVERY_SCAN','options':{'alwaysAllow':True,'fallbackAllowOnce':True}})
    assert response['action']=='manual-review' and response['ok'],response
    assert page.evaluate('__clicks')==[], 'broader account/repository grants must remain manual'

    for copy,expected in [('Message delivery timed out. Please try again.','delivery-timeout'),('Too many requests. Try again in 2 minutes.','rate-limited')]:
      page.evaluate('''(copy)=>{__clicks=[];document.querySelector('#main').innerHTML='<div role="alert"><strong></strong><button>Retry</button></div>';document.querySelector('strong').textContent=copy;document.querySelector('#main button').onclick=()=>__clicks.push('retry');}''',copy)
      result=message(page,{'type':'PC_APPROVAL_RECOVERY_SCAN','options':{'alwaysAllow':True,'fallbackAllowOnce':True}})
      assert result['action']==expected,result
      assert page.evaluate('__clicks')==[]
    assert not errors,errors
    print(json.dumps({'manual_permission_variants':results,'trusted_approvals':trusted_results,'manual_clicks':0,'draft_preserved':True,'errors':errors}))
    browser.close()
