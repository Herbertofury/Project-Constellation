"""Active scheduled recovery respects permission/draft holds and persists action intent.

The retired approval supervisor is deliberately not loaded. This fixture executes
its canonical replacement with mocked browser APIs, then its real DOM action guard.
"""
from playwright.sync_api import sync_playwright
import pathlib, os, json, re
root=pathlib.Path(os.environ.get('PROJECT_CONSTELLATION_ROOT',str(pathlib.Path(__file__).resolve().parents[2]/'extension')))
entry=(root/'background-entry.js').read_text()
assert "import './src/scheduled-task-recovery-controller.js'" in entry
assert "import './src/approval-supervisor-background.js'" not in entry
policy=re.sub(r'^export\s+','',(root/'src/scheduled-task-recovery-policy.js').read_text(),flags=re.M)
controller=re.sub(r'^import[^\n]*\n','',(root/'src/scheduled-task-recovery-controller.js').read_text(),flags=re.M)
page_source=(root/'src/scheduled-task-recovery-page.js').read_text()
mock=r'''(() => {
  const configKey='pcx.scheduleRecovery.v2.config',stateKey='pcx.scheduleRecovery.v2';
  window.__bag={[configKey]:{enabled:false}};window.__tabs=[];window.__created=[];window.__actions=[];window.__alarms=[];window.__listeners=[];window.__mode='task';
  const event=()=>({addListener:()=>{}});
  window.chrome={runtime:{id:'fixture',onStartup:event(),onInstalled:event(),onMessage:{addListener:fn=>__listeners.push(fn)}},
    storage:{local:{get:async(keys)=>Object.fromEntries((Array.isArray(keys)?keys:[keys]).map(key=>[key,structuredClone(__bag[key])])),set:async(values)=>Object.assign(__bag,structuredClone(values))}},
    alarms:{get:async()=>null,create:async(name,options)=>__alarms.push({name,options}),clear:async()=>true,onAlarm:event()},
    scripting:{executeScript:async()=>{throw new Error('Unexpected reinjection');}},
    tabs:{get:async(id)=>{const tab=__tabs.find(row=>row.id===id);if(!tab)throw new Error('Missing tab');return tab;},
      create:async(options)=>{__created.push(options);const tab={id:41,status:'complete',...options};__tabs.push(tab);return tab;},
      sendMessage:async(id,message)=>{
        if(message.type==='PC_SCHEDULE_RECOVERY_ACT'){
          const intents=Object.values(__bag[stateKey]?.incidents||{}).flatMap(row=>Object.values(row.actions||{}));
          __actions.push({id,action:message.action,intentPersisted:intents.some(row=>row.status==='INTENT_PERSISTED')});
          if(message.action.kind==='open-followup')__mode='approval';
          return {ok:true,status:'CLICK_DISPATCHED_NOT_VERIFIED'};
        }
        if(message.type!=='PC_SCHEDULE_RECOVERY_INSPECT')throw new Error('Unexpected message');
        if(__mode==='task')return {tasks:[{id:'task1',runId:'run1',title:'Fixture task',attention:true,openAction:{kind:'open-followup',token:'open'}}]};
        if(__mode==='approval')return {approval:true,action:{kind:'resume',token:'unsafe'}};
        if(__mode==='draft')return {draft:true,action:{kind:'resume',token:'unsafe'}};
        if(__mode==='resume')return {bound:true,url:'https://chatgpt.com/schedules',progressFingerprint:'output-1',action:{kind:'resume',token:'resume'},fingerprint:'pause-1'};
        if(__mode==='running')return {bound:true,running:true,progressFingerprint:'output-2'};
        return {bound:true,completed:true,tasks:[]};
      }}
  };
  window.__send=message=>new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error('Scheduled controller did not answer')),6000);
    for(const listener of __listeners)listener(message,{id:'fixture'},value=>{clearTimeout(timer);resolve(value);});
  });
})();'''
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True,args=['--no-sandbox'],executable_path=os.environ.get('PROJECT_CONSTELLATION_CHROMIUM') or None)
    page=browser.new_page();errors=[];page.on('pageerror',lambda error:errors.append(str(error)))
    page.set_content('<!doctype html><html><body></body></html>');page.evaluate(mock)
    page.add_script_tag(content=policy);page.add_script_tag(content=controller);page.wait_for_timeout(100)
    assert page.evaluate('__created.length')==0 and page.evaluate('__actions.length')==0,'Disabled recovery cannot launch or act.'
    page.evaluate('__send({type:"PC_SCHEDULE_RECOVERY_CONFIG",config:{enabled:true}})')
    page.wait_for_function('__bag["pcx.scheduleRecovery.v2"]?.sessions?.[41]?.status==="WAITING_FOR_RUN_EVIDENCE" && __alarms.length>0')
    assert page.evaluate('__created')==[{'url':'https://chatgpt.com/schedules','active':False}]
    assert page.evaluate('__actions.length')==1
    holds=[]
    for mode,expected in [('approval','SECURITY_APPROVAL_REQUIRED'),('draft','USER_DRAFT_PRESENT')]:
        state=page.evaluate('(mode)=>{__mode=mode;return __send({type:"PC_SCHEDULE_RECOVERY_CHECK"});}',mode)
        assert state['sessions']['41']['status']==expected,state
        assert page.evaluate('__actions.length')==1,'A hold blocks Resume even if an action candidate is supplied.'
        holds.append(expected)
    state=page.evaluate('__mode="resume";__send({type:"PC_SCHEDULE_RECOVERY_CHECK"})')
    assert state['sessions']['41']['status']=='WAITING_FOR_RUN_EVIDENCE',state
    assert page.evaluate('__actions.length')==2
    page.evaluate('__send({type:"PC_SCHEDULE_RECOVERY_CHECK"})');assert page.evaluate('__actions.length')==2,'Same incident/action is not dispatched twice.'
    state=page.evaluate('__mode="running";__send({type:"PC_SCHEDULE_RECOVERY_CHECK"})')
    assert state['sessions']['41']['status']=='RUNNING_OBSERVED',state
    state=page.evaluate('__mode="completed";__send({type:"PC_SCHEDULE_RECOVERY_CHECK"})')
    assert not state['sessions'],state
    actions=page.evaluate('__actions');alarms=page.evaluate('__alarms')
    assert all(row['intentPersisted'] for row in actions)
    assert all('periodInMinutes' not in row['options'] and row['options']['delayInMinutes']>=2 for row in alarms),'Fallback remains adaptive and one-shot.'

    # Run actual scheduled-page controls. Consent, drafts and state changes between
    # inspection and dispatch all block action; stale tokens cannot be replayed.
    dom=browser.new_page();dom.on('pageerror',lambda error:errors.append(str(error)))
    fixture='''<!doctype html><html><head><title>Fixture task</title></head><body><main>
      <article data-task-id="task1" data-run-id="run1"><h3>Fixture task</h3><p>This task needs your attention.</p><button id="followup">Follow-up</button></article><div id="detail"></div>
      </main><script>window.__clicks=[];document.querySelector('#followup').onclick=()=>{__clicks.push('followup');document.querySelector('#detail').innerHTML='<div role="dialog"><h2>Fixture task</h2><p>Resume the task after an interrupted response.</p><div id="permission">Permission required <button id="allow">Allow for this conversation</button></div><textarea id="draft"></textarea><button id="resume">Resume</button></div>';document.querySelector('#allow').onclick=()=>__clicks.push('allow');document.querySelector('#resume').onclick=()=>__clicks.push('resume');};</script></body></html>'''
    dom.route('https://chatgpt.com/**',lambda route:route.fulfill(status=200,content_type='text/html',body=fixture))
    dom.goto('https://chatgpt.com/schedules');dom.evaluate('window.chrome={runtime:{id:"fixture",sendMessage:async()=>({ok:true}),onMessage:{addListener:()=>{}}}}')
    dom.add_script_tag(content=page_source)
    active={'id':'task1','title':'Fixture task','runId':'run1'}
    opened=dom.evaluate('async()=>{const x=PCXScheduleRecoveryPage.inspect();return PCXScheduleRecoveryPage.act(x.tasks[0].openAction);}');assert opened['ok'] is True
    inspection=dom.evaluate('(active)=>PCXScheduleRecoveryPage.inspect(active)',active);assert inspection['approval'] is True and inspection['action'] is None
    dom.evaluate('document.querySelector("#permission").remove();document.querySelector("#draft").value="Keep my draft"')
    inspection=dom.evaluate('(active)=>PCXScheduleRecoveryPage.inspect(active)',active);assert inspection['draft'] is True and inspection['action'] is None
    dom.evaluate('document.querySelector("#draft").value=""')
    action=dom.evaluate('(active)=>PCXScheduleRecoveryPage.inspect(active).action',active);assert action['kind']=='resume'
    dom.evaluate('document.querySelector("[role=dialog]").insertAdjacentHTML("afterbegin","<div id=permission>Permission required <button>Allow</button></div>")')
    rejected=dom.evaluate('([action,active])=>PCXScheduleRecoveryPage.act(action,active)',[action,active]);assert rejected['ok'] is False and rejected['reason']=='STATE_CHANGED_OR_APPROVAL',rejected
    assert dom.evaluate('__clicks')==['followup']
    dom.evaluate('document.querySelector("#permission").remove()')
    action=dom.evaluate('(active)=>PCXScheduleRecoveryPage.inspect(active).action',active)
    resumed=dom.evaluate('([action,active])=>PCXScheduleRecoveryPage.act(action,active)',[action,active]);assert resumed['status']=='CLICK_DISPATCHED_NOT_VERIFIED'
    replay=dom.evaluate('([action,active])=>PCXScheduleRecoveryPage.act(action,active)',[action,active]);assert replay['ok'] is False and replay['reason']=='STALE_CONTROL'
    assert dom.evaluate('__clicks')==['followup','resume']

    # Real current-turn output must wake verification even when the Stop control
    # and the surrounding page chrome stay unchanged throughout a streaming run.
    output=browser.new_page();output.on('pageerror',lambda error:errors.append(str(error)))
    output_fixture='''<!doctype html><html><head><title>Scheduled output</title></head><body><main>
      <div data-message-author-role="user" data-message-id="user-1">Run the fixture.</div>
      <div data-message-author-role="assistant" data-message-id="assistant-1" id="assistant"><p id="body">First output.</p><span role="status" id="spinner">Working 1</span><div role="toolbar"><button>Copy</button></div></div>
      <button id="stop">Stop generating</button><textarea id="composer"></textarea>
      </main></body></html>'''
    output.route('https://chatgpt.com/**',lambda route:route.fulfill(status=200,content_type='text/html',body=output_fixture))
    output.goto('https://chatgpt.com/c/scheduled-output')
    output.evaluate('window.__notices=[];window.chrome={runtime:{id:"fixture",sendMessage:async message=>{__notices.push(message);return {ok:true};},onMessage:{addListener:()=>{}}}}')
    output.add_script_tag(content=page_source)
    output.wait_for_function('__notices.length===1')
    binding={'title':'Scheduled output','conversationUrl':'https://chatgpt.com/c/scheduled-output'}
    first=output.evaluate('(active)=>PCXScheduleRecoveryPage.inspect(active)',binding)
    signature=output.evaluate('PCXScheduleRecoveryPage.recoveryDomSignature()')
    assert first['bound'] is True and first['running'] is True and first['progressFingerprint']
    output.evaluate('document.querySelector("#spinner").textContent="Working 2"')
    output.wait_for_timeout(1050)
    assert output.evaluate('PCXScheduleRecoveryPage.recoveryDomSignature()')==signature,'A spinner is not provider output.'
    assert output.evaluate('__notices.length')==1,'Unchanged evidence produces no redundant wake.'
    output.evaluate('document.querySelector("#body").textContent="First output. More real output."')
    output.wait_for_function('__notices.length===2')
    progressed=output.evaluate('(active)=>PCXScheduleRecoveryPage.inspect(active)',binding)
    assert progressed['running'] is True and progressed['progressFingerprint']!=first['progressFingerprint'],'Real output changes despite an identical Stop button.'

    output.evaluate('''window.__streaming=true;window.__streamCount=0;window.__beforeStream=__notices.length;
      window.__streamTimer=setInterval(()=>{document.querySelector('#body').textContent+=' token'+(++__streamCount);if(__streamCount===40){clearInterval(__streamTimer);__streaming=false;}},80);''')
    output.wait_for_function('__streaming && __notices.length>__beforeStream',timeout=2500)
    output.evaluate('clearInterval(__streamTimer);__streaming=false')
    stream_notices=output.evaluate('__notices.length-__beforeStream')
    assert stream_notices>=1,'Continuous output cannot defer the first wake until streaming stops.'

    # Attribute-only completion and accessible control changes are observable.
    output.evaluate('window.__beforeAccessible=__notices.length;document.querySelector("#stop").setAttribute("aria-label","Stop response")')
    output.wait_for_function('__notices.length>__beforeAccessible')
    assert output.evaluate('(active)=>PCXScheduleRecoveryPage.inspect(active).running',binding) is True
    output.evaluate('window.__beforeAttribute=__notices.length;document.querySelector("#assistant").setAttribute("data-task-status","completed")')
    output.wait_for_function('__notices.length>__beforeAttribute')
    output.evaluate('document.querySelector("#stop").remove()')
    finished=output.evaluate('(active)=>PCXScheduleRecoveryPage.inspect(active)',binding)
    assert finished['completed'] is True and finished['running'] is False
    output.evaluate('document.querySelector("main").insertAdjacentHTML("beforeend","<div data-message-author-role=user data-message-id=user-2>Start a different turn.</div><button>Stop generating</button>")')
    new_turn=output.evaluate('(active)=>PCXScheduleRecoveryPage.inspect(active)',binding)
    assert new_turn['progressFingerprint']=='' and new_turn['completed'] is False and new_turn['running'] is False,'Prior output/completion and a stale Stop cannot prove the new turn is running.'
    output.wait_for_timeout(1050)
    output.evaluate('window.__beforeDraft=__notices.length;document.querySelector("#composer").value="Private draft";document.querySelector("#composer").dispatchEvent(new Event("input",{bubbles:true}))')
    output.wait_for_function('__notices.length>__beforeDraft')
    assert output.evaluate('(active)=>PCXScheduleRecoveryPage.inspect(active).draft',binding) is True

    # Signature inventory includes later cards and the full meaningful card text.
    # A bound task after row 40 must be as observable as the first task.
    inventory=browser.new_page();inventory.on('pageerror',lambda error:errors.append(str(error)))
    inventory.route('https://chatgpt.com/**',lambda route:route.fulfill(status=200,content_type='text/html',body='<!doctype html><main id="tasks"></main>'))
    inventory.goto('https://chatgpt.com/schedules')
    inventory.evaluate('''document.querySelector('#tasks').innerHTML=Array.from({length:50},(_,i)=>`<article data-task-id="task-${i}" data-run-id="run-${i}"><h3>Task ${i}</h3><p>${'description '.repeat(90)}</p><span class="status">Scheduled</span><button>View details</button></article>`).join('');
      window.__notices=[];window.chrome={runtime:{id:'fixture',sendMessage:async message=>{__notices.push(message);return {ok:true};},onMessage:{addListener:()=>{}}}};''')
    inventory.add_script_tag(content=page_source);inventory.wait_for_function('__notices.length===1')
    assert inventory.evaluate('PCXScheduleRecoveryPage.inspect().tasks.length')==50
    inventory.evaluate('document.querySelector("[data-task-id=task-49] .status").textContent="Task needs your attention"')
    inventory.wait_for_function('__notices.length===2')
    assert inventory.evaluate('PCXScheduleRecoveryPage.inspect().tasks.find(row=>row.id==="task-49").attention') is True
    inventory.evaluate('window.__beforeIdentity=__notices.length;document.querySelector("[data-task-id=task-49]").setAttribute("data-run-id","replacement-run")')
    inventory.wait_for_function('__notices.length>__beforeIdentity')
    assert not errors,errors
    print(json.dumps({'implementation':'active scheduled recovery v2','holds':holds,'actions':actions,'one_shot_alarms':len(alarms),'dom_clicks':dom.evaluate('__clicks'),'permission_clicks':0,'stale_token_rejected':True,'real_output_wakes':True,'streaming_wakes_before_completion':stream_notices,'all_task_cards_observed':50,'latest_turn_only':True,'errors':errors},sort_keys=True))
    browser.close()
