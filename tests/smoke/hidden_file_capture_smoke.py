"""Actual inactive-tab visibility plus the production hidden metadata collector."""
from playwright.sync_api import sync_playwright
import os, pathlib, json, tempfile
from isolated_browser import isolated_browser
root=pathlib.Path(os.environ.get('PROJECT_CONSTELLATION_ROOT',pathlib.Path(__file__).resolve().parents[2]/'extension'))
scripts=[(root/name).read_text() for name in ['src/core.js','src/brain-core.js','src/provider-core.js','src/health-core.js','src/provider-health-core.js','src/approval-continuity-core.js','src/hidden-download-capture.js','src/content.js']]
mock=r'''(()=>{window.__saved=[];window.__attempts=0;window.__reject=2;window.__changes=[];window.chrome={storage:{local:{get:async()=>({projectConstellationBrainSettings:{captureEnabled:true,liveHealth:{enabled:false}}}),set:async()=>{}},onChanged:{addListener:f=>__changes.push(f)}},runtime:{onMessage:{addListener:f=>window.__listener=f},sendMessage:async m=>{if(m.type==='PC_BRAIN_INGEST_BATCH'){const files=m.payload.filter(x=>x.type==='FILE_UPSERT');if(files.length){__attempts++;if(__reject-->0)throw Error('Temporary worker unavailable');__saved.push(...files.map(x=>x.data));}return{ok:true};}if(m.type==='PC_LIVE_HEALTH_CONTEXT')return{ok:true,settings:{enabled:false},network:{},latestTurns:[],integrityFindings:[]};return{ok:true};}}};})();'''
with tempfile.TemporaryDirectory(prefix='pc-hidden-files-') as profile, sync_playwright() as p, isolated_browser(p,profile) as context:
    context.route('https://chatgpt.com/**',lambda route:route.fulfill(status=200,content_type='text/html',body='<html><body><main></main></body></html>'))
    target=context.new_page();target.goto('https://chatgpt.com/c/hidden-files')
    errors=[];target.on('pageerror',lambda error:errors.append(str(error)))
    target.evaluate(mock)
    for script in scripts:target.add_script_tag(content=script)
    front=context.new_page();front.goto('https://chatgpt.com/c/foreground');front.bring_to_front()
    target.wait_for_function('document.hidden === true',polling=100,timeout=10000)
    target.evaluate('''()=>{const main=document.querySelector('main');for(let i=0;i<241;i++){const wrap=document.createElement('div');wrap.dataset.testid='attachment';const a=document.createElement('a');a.href='https://chatgpt.com/download/report-'+i+'.pdf';a.download='report-'+i+'.pdf';a.textContent=a.download;wrap.append(a);main.append(wrap);}}''')
    target.wait_for_function('new Set(__saved.map(x=>x.id)).size === 241',polling=100,timeout=15000)
    assert target.evaluate('__saved.every(x=>x.source==="hidden-dom-metadata")')
    assert target.evaluate('__saved.every(x=>!x.embeddedDataUrl&&!x.text)')
    before=target.evaluate('__saved.length');target.wait_for_timeout(700)
    assert target.evaluate('__saved.length')==before==241
    # Bare download attributes supply metadata even without text, a wrapper or
    # a filename extension. Later URLs must promote the same artifact IDs.
    target.evaluate('''()=>{for(const [i,name] of ['final.txt','README'].entries()){const a=document.createElement('a');a.id='promotion-'+i;a.download=name;document.querySelector('main').append(a);}}''')
    target.wait_for_function('["final.txt","README"].every(name=>__saved.some(x=>x.name===name && !x.href))',polling=100)
    prior=target.evaluate('Object.fromEntries(__saved.filter(x=>["final.txt","README"].includes(x.name)).map(x=>[x.name,x.id]))')
    target.evaluate("for(const [i,name] of ['final.txt','README'].entries())document.querySelector('#promotion-'+i).href='https://chatgpt.com/download/'+name")
    target.wait_for_function('["final.txt","README"].every(name=>__saved.some(x=>x.name===name && x.href.endsWith("/"+name)))',polling=100)
    for name in ['final.txt','README']:
        assert target.evaluate('name=>__saved.filter(x=>x.name===name).map(x=>x.id)',name)==[prior[name],prior[name]]
    settled=target.evaluate('__saved.length');target.wait_for_timeout(700)
    assert target.evaluate('__saved.length')==settled==245
    # No capture while disabled; reenabling drains newly mounted metadata.
    target.evaluate("for(const fn of __changes)fn({projectConstellationBrainSettings:{newValue:{captureEnabled:false,liveHealth:{enabled:false}}}},'local')")
    count=target.evaluate('__saved.length')
    target.evaluate("document.querySelector('main').insertAdjacentHTML('beforeend','<a href=\"https://chatgpt.com/download/later.zip\" download=\"later.zip\">later.zip</a>')")
    target.wait_for_timeout(400);assert target.evaluate('__saved.length')==count
    target.evaluate("for(const fn of __changes)fn({projectConstellationBrainSettings:{newValue:{captureEnabled:true,liveHealth:{enabled:false}}}},'local')")
    target.wait_for_function('__saved.some(x=>x.name==="later.zip")',polling=100)
    assert target.evaluate('document.hidden') is True
    assert not errors,errors
    print(json.dumps({'actual_hidden_tab':True,'backlog':241,'unique_metadata_records':target.evaluate('new Set(__saved.map(x=>x.id)).size'),'attempts':target.evaluate('__attempts'),'promotion_identity_preserved':True,'errors':errors}))
