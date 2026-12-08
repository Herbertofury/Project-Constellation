import test from 'node:test';
import assert from 'node:assert/strict';
import workspace from '../electron/browser-workspace.cjs';
const { ORIGINAL, normalize, mutation, observe, viewState, restoreObservation, partition, paneBounds, allowNavigation }=workspace;
const create=(name,provider='chatgpt')=>({action:'create',name,provider});

test('default upgrade does not replace the existing session',()=>{
 assert.deepEqual(normalize(),{profiles:[],tabs:[],left:ORIGINAL,right:null,focus:'left',splitSize:'equal'});
 assert.throws(()=>partition(ORIGINAL), /Unknown isolated/);
});

test('two named accounts for the same site retain different permanent partitions',()=>{
 const a=mutation(undefined,create('Personal'));
 const b=mutation(a,create('Work'));
 const [personal,work]=b.profiles;
 assert.notEqual(partition(personal.id),partition(work.id));
 assert.match(partition(work.id),/^persist:constellation-browser-/);
 const split=mutation(b,{action:'select',side:'right',id:personal.id});
 assert.deepEqual([split.left,split.right,split.focus],[work.id,personal.id,'right']);
 const swapped=mutation(split,{action:'swap'});
 assert.deepEqual([swapped.left,swapped.right,swapped.focus],[personal.id,work.id,'left']);
 assert.deepEqual(normalize(JSON.parse(JSON.stringify(swapped))),swapped);
 const renamed=mutation(swapped,{action:'rename',id:work.id,name:'Studio'});
 assert.equal(partition(renamed.profiles[1].id),partition(work.id));
 assert.equal(renamed.profiles[1].name,'Studio');
 assert.equal(mutation(swapped,{action:'single'}).left,personal.id);
});

test('only known profile IDs may move into panes; duplicate IDs swap rather than alias',()=>{
 const a=mutation(undefined,create('Studio','claude'));
 const split=mutation(a,{action:'select',side:'right',id:ORIGINAL});
 const swapped=mutation(split,{action:'select',side:'left',id:ORIGINAL});
 assert.deepEqual([swapped.left,swapped.right],[ORIGINAL,a.profiles[0].id]);
 assert.throws(()=>mutation(a,{action:'select',side:'left',id:'persist:constellation-chatgpt'}),/Unknown/);
 assert.throws(()=>mutation(a,create('Unknown','constructor')),/supported/);
 assert.deepEqual(normalize({profiles:[{id:ORIGINAL,name:'spoof',provider:'chatgpt'}],right:ORIGINAL}),
  {profiles:[],tabs:[],left:ORIGINAL,right:null,focus:'left',splitSize:'equal'});
});

test('a new named tab stays in its requested pane even after focus changes',()=>{
 const work=mutation(undefined,create('Work'));
 const split=mutation(work,{action:'select',side:'right',id:ORIGINAL});
 const command={action:'new-tab',openerId:work.left,side:'left'};
 const result=mutation(split,command);
 assert.equal(result.right,ORIGINAL);
 assert.equal(result.focus,'right');
 assert.notEqual(result.left,work.left);
 assert.equal(result.tabs.find(t=>t.id===result.left).profileId,work.left);
 assert.throws(()=>mutation(mutation(split,{action:'swap'}),command),/pane changed/i);
 assert.throws(()=>mutation(split,{...command,side:'stale'}),/pane changed/i);
});

test('a new account targets the pane from which the form opened',()=>{
 const originalLeft=mutation(undefined,create('Work'));
 const split=mutation(originalLeft,{action:'select',side:'right',id:ORIGINAL});
 const command={...create('Personal','claude'),side:'right',expectedTabId:ORIGINAL};
 const result=mutation({...split,focus:'left'},command);
 assert.equal(result.left,split.left);
 assert.equal(result.focus,'left');
 assert.equal(result.right,result.profiles.at(-1).id);
 assert.notEqual(partition(result.right),partition(result.left));
 assert.throws(()=>mutation(mutation(split,{action:'swap'}),command),/pane changed/i);
 assert.throws(()=>mutation(originalLeft,{...command,expectedTabId:null}),/pane changed/i);
 assert.throws(()=>mutation(split,{...command,side:'bogus'}),/pane changed/i);
});

test('panes never overlap; local and non-HTTPS navigation is rejected',()=>{
 const box={x:72,y:56,width:740,height:600};
 const bounds=paneBounds(box,true);
 assert.equal(bounds.left.y,104);
 assert.equal(bounds.right.x,bounds.left.x+bounds.left.width+8);
 assert.equal(bounds.right.x+bounds.right.width,box.x+box.width);
 assert.equal(paneBounds(box,false).right,null);
 for(const url of ['file:///C:/private','javascript:alert(1)','data:text/html,no','http://127.0.0.1:47721','https://user:pass@example.test/'])
  assert.equal(allowNavigation(url),false);
 assert.equal(allowNavigation('https://accounts.google.com/'),true);
});

test('split size persists independently from accounts, focus and swapping',()=>{
 const saved=mutation(undefined,create('Studio'));
 const split=mutation(saved,{action:'select',side:'right',id:ORIGINAL});
 const wide=mutation(split,{action:'resize',size:'right'});
 assert.deepEqual(wide,{...split,splitSize:'right'});
 assert.equal(normalize(JSON.parse(JSON.stringify(wide))).splitSize,'right');
 assert.equal(mutation(wide,{action:'swap'}).splitSize,'right');
 assert.equal(mutation(wide,{action:'single'}).splitSize,'right');
 assert.equal(normalize({...wide,splitSize:'constructor'}).splitSize,'equal');
 for (const size of ['constructor', {}, NaN]) assert.throws(()=>mutation(split,{action:'resize',size}),/split size/);
 assert.throws(()=>mutation(saved,{action:'resize',size:'right'}),/split size/);
});

test('each layout fits the host pixel bounds without overlap or clipping',()=>{
 for (const width of [1,2,9,519,520,700,827,920,1301,3440]) {
  const box={x:72,y:56,width,height:600};
  const bounds=['left','equal','right'].map(size=>paneBounds(box,true,size));
  for (const {left,right} of bounds) {
   assert.equal(left.x,box.x);
   assert.ok(left.x+left.width <= right.x);
   assert.equal(right.x+right.width,box.x+width);
   if (width >= 528) assert.ok(left.width>=260 && right.width>=260);
  }
  if (width>=827) {
   assert.ok(bounds[0].left.width>bounds[1].left.width);
   assert.ok(bounds[2].right.width>bounds[1].right.width);
  }
 }
});

test('same-account tabs keep separate pages while another account stays isolated',()=>{
 let s=mutation(undefined,create('Work'));
 const work=s.left;
 s=mutation(s,{action:'new-tab',openerId:work});
 const second=s.left;
 assert.notEqual(work,second);
 assert.equal(s.tabs.find(t=>t.id===second).profileId,work);
 s=observe(s,work,'https://chatgpt.com/c/first?x=remove#remove');
 s=observe(s,second,'https://chatgpt.com/c/second');
 s=mutation(s,{action:'select',side:'right',id:work});
 assert.deepEqual([s.left,s.right],[second,work]);
 s=mutation(s,create('Personal'));
 const personal=s.right;
 s=observe(s,personal,'https://chatgpt.com/c/third');
 s=mutation(s,{action:'swap'});
 assert.deepEqual([s.left,s.right,s.focus],[personal,second,'left']);
 assert.deepEqual(normalize(JSON.parse(JSON.stringify(s))),s);
 assert.deepEqual(s.tabs.map(x=>x.url),[
  'https://chatgpt.com/c/first','https://chatgpt.com/c/third','https://chatgpt.com/c/second'
 ]);
 assert.ok(viewState(s).tabs.every(t=>!Object.hasOwn(t,'url')));
 assert.equal(observe(s,ORIGINAL,'https://chatgpt.com/c/never'),null);
 assert.equal(observe(s,second,'https://chatgpt.com/c/second?tracking=yes'),null);
 assert.equal(observe(s,second,'https://accounts.google.com/oauth?code=no'),null);
 assert.equal(observe(s,second,'https://chatgpt.com:444/c/no'),null);
 s=mutation(s,{action:'close-tab',id:second});
 assert.deepEqual([s.left,s.right],[personal,work]);
 assert.equal(observe(s,second,'https://chatgpt.com/c/late'),null);
 assert.throws(()=>mutation(s,{action:'close-tab',id:work}),/additional/);
 assert.throws(()=>mutation(s,{action:'new-tab',openerId:ORIGINAL}),/named account/);
});

test('closing visible tabs restores a neighboring tab in the same account',()=>{
 let s=mutation(undefined,create('Work'));
 const work=s.left;
 s=mutation(s,{action:'new-tab',openerId:work});
 const first=s.left;
 s=mutation(s,{action:'new-tab',openerId:work});
 const second=s.left;
 s=mutation(s,{action:'new-tab',openerId:work});
 const third=s.left;
 s=observe(s,second,'https://chatgpt.com/c/synthetic-second');
 s=mutation(s,{action:'select',side:'right',id:first});
 s=mutation(s,{action:'select',side:'left',id:first});
 s=mutation(s,{action:'resize',size:'right'});
 s=mutation(s,{action:'close-tab',id:first});
 assert.deepEqual([s.left,s.right,s.focus,s.splitSize],[second,third,'left','right']);
 assert.equal(s.tabs.find(t=>t.id===second).url,'https://chatgpt.com/c/synthetic-second');
 assert.equal(observe(s,first,'https://chatgpt.com/c/late'),null);
 s=mutation(s,{action:'close-tab',id:third});
 assert.deepEqual([s.left,s.right,s.focus],[second,work,'left']);
 s=mutation(s,{action:'close-tab',id:second});
 assert.deepEqual([s.left,s.right,s.focus],[work,null,'left']);
});

test('closing a hidden tab does not change visible panes or reopen another account',()=>{
 let s=mutation(undefined,create('Work'));
 const work=s.left;
 s=mutation(s,{action:'new-tab',openerId:work});
 const hidden=s.left;
 s=mutation(s,{action:'select',side:'right',id:ORIGINAL});
 s=mutation(s,{action:'select',side:'left',id:work});
 s=mutation(s,{action:'close-tab',id:hidden});
 assert.deepEqual([s.left,s.right,s.focus],[work,ORIGINAL,'left']);
 assert.equal(s.tabs.length,1);
});

test('legacy panes and protected account assignments survive migration',()=>{
 const a='11111111-1111-4111-8111-111111111111', b='22222222-2222-4222-8222-222222222222';
 const profiles=[{id:a,name:'A',provider:'chatgpt'},{id:b,name:'B',provider:'claude'}];
 const state=normalize({profiles,left:a,right:b,focus:'right'});
 assert.deepEqual(state.tabs.map(t=>[t.id,t.profileId]),[[a,a],[b,b]]);
 const restored=normalize({...state,tabs:[{id:a,profileId:b,url:'https://claude.ai/chat/forged'}, {id:b,profileId:b,url:'https://claude.ai/chat/legit'}]});
 assert.deepEqual(restored.tabs.map(t=>t.url),[null,'https://claude.ai/chat/legit']);
 assert.equal(restored.focus,'right');
});

test('restart feedback is scoped to an existing named tab and does not expose a page or URL',()=>{
 const s=mutation(undefined,create('Work'));
 const tab=s.left;
 const observed=observe(s,tab,'https://chatgpt.com/c/last-supported');
 assert.equal(observe(observed,tab,'https://example.invalid/login?token=fixture'),null);
 const notices=new Map([[tab,'unsupported'],[ORIGINAL,'save-failed'],['closed','unsupported']]);
 const projected=viewState(observed,notices);
 assert.deepEqual(projected.restoreNotices,{[tab]:'unsupported'});
 assert.ok(!JSON.stringify(projected).includes('last-supported'));
 assert.ok(!JSON.stringify(projected).includes('fixture'));
 assert.deepEqual(viewState(observed,new Map([[tab,'https://example.invalid/login']])).restoreNotices,{});
});

test('an account start page is restorable even when its chat routes are not supported',()=>{
 assert.equal(restoreObservation('grok','https://grok.com/'),null);
 assert.equal(restoreObservation('grok','https://grok.com/c/private-chat'),undefined);
 assert.equal(restoreObservation('unknown','https://example.invalid/'),undefined);
});

test('returning to provider home clears the last chat without saving callback URLs',()=>{
 const s=mutation(undefined,create('Work'));
 const page=observe(s,s.left,'https://chatgpt.com/c/chat-to-forget');
 assert.equal(observe(page,s.left,'https://chatgpt.com/?code=synthetic'),null);
 assert.equal(observe(page,s.left,'https://chatgpt.com/#synthetic'),null);
 assert.equal(observe(page,s.left,'https://chatgpt.com/settings'),null);
 const home=observe(page,s.left,'https://chatgpt.com/');
 assert.equal(normalize(JSON.parse(JSON.stringify(home))).tabs[0].url,null);
 assert.equal(observe(home,s.left,'https://chatgpt.com/'),null);
});

test('per-tab names survive restoration without changing provider, seat or address',()=>{
 let s=mutation(undefined,create('Work'));
 const work=s.left;
 s=mutation(s,{action:'new-tab',openerId:work});
 const additional=s.left;
 s=observe(s,additional,'https://chatgpt.com/c/private-chat');
 s=mutation(s,create('Work'));
 const other=s.left;
 s=mutation(s,{action:'rename-tab',id:work,name:'  Planning  '});
 s=mutation(s,{action:'rename-tab',id:additional,name:'<Draft>\u202e\u0000 📌'});
 s=mutation(s,{action:'rename-tab',id:other,name:'Separate'});
 const restored=normalize(JSON.parse(JSON.stringify(s)));
 assert.deepEqual(restored,s);
 assert.deepEqual(restored.profiles.map(t=>t.name),['Work','Work']);
 const expected=[
  {id:work,profileId:work,name:'Planning'},
  {id:other,profileId:other,name:'Separate'},
  {id:additional,profileId:work,name:'<Draft> 📌'}
 ];
 assert.deepEqual(viewState(restored).tabs,expected);
 assert.equal(restored.tabs.find(t=>t.id===additional).url,'https://chatgpt.com/c/private-chat');
 assert.ok(!JSON.stringify(viewState(s)).includes('private-chat'));
 assert.deepEqual([s.left,s.right,s.focus],[other,null,'left']);
 assert.throws(()=>mutation(s,{action:'rename-tab',id:ORIGINAL,name:'Forbidden'}),/named|tab/);
 assert.throws(()=>mutation(s,{action:'rename-tab',id:'missing',name:'Stale'}),/named|tab/);
 assert.throws(()=>mutation(s,{action:'rename-tab',id:additional,name:{name:'Wrong'}}),/name/);
 s=mutation(s,{action:'rename-tab',id:additional,name:''});
 assert.equal(s.tabs.find(t=>t.id===additional).name,'');
 assert.equal(s.tabs.find(t=>t.id===additional).url,'https://chatgpt.com/c/private-chat');
 s=mutation(s,{action:'close-tab',id:additional});
 assert.equal(s.tabs.find(t=>t.id===work).name,'Planning');
 assert.throws(()=>mutation(s,{action:'rename-tab',id:additional,name:'Stale'}),/named|tab/);
});

test('old workspace tabs remain unnamed and length limits do not bisect a surrogate pair',()=>{
 const s=mutation(undefined,create('Account'));
 const legacy=normalize({...s,tabs:[{id:s.left,profileId:s.left}]});
 assert.equal(legacy.tabs[0].name,'');
 const named=mutation(legacy,{action:'rename-tab',id:s.left,name:'x'.repeat(59)+'😀'});
 assert.equal(named.tabs[0].name,'x'.repeat(59));
});

test('a failed main document never replaces a named tab’s last successful conversation',async()=>{
 const initial=mutation(undefined,create('Work'));
 const id=initial.left;
 let state=initial, notice=null;
 const recorder=workspace.restoreRecorder('chatgpt',{
   notice:value=>{notice=value;},
   remember:url=>{state=observe(state,id,url)??state;}
 });
 await recorder.commit('https://chatgpt.com/c/last-good',200);
 assert.equal(state.tabs[0].url,'https://chatgpt.com/c/last-good');
 await recorder.commit('https://chatgpt.com/c/unavailable',404);
 assert.equal(notice,'load-failed');
 await recorder.inPage('https://chatgpt.com/c/error-document-route',true);
 assert.equal(notice,'load-failed');
 assert.equal(state.tabs[0].url,'https://chatgpt.com/c/last-good');
 await recorder.inPage('https://chatgpt.com/c/frame',false);
 assert.equal(state.tabs[0].url,'https://chatgpt.com/c/last-good');
 assert.deepEqual(viewState(state,new Map([[id,notice],[ORIGINAL,'load-failed']])).restoreNotices,{[id]:'load-failed'});
 assert.doesNotMatch(JSON.stringify(viewState(state,new Map([[id,notice]]))),/error-document-route|last-good/);
 await recorder.commit('https://chatgpt.com/c/recovered',200);
 assert.equal(notice,null);
 await recorder.inPage('https://chatgpt.com/c/next',true);
 assert.equal(state.tabs[0].url,'https://chatgpt.com/c/next');
});

test('stale navigation errors and canceled transitions do not overwrite a newer successful pane',async()=>{
 let notice=null, reject;
 const slow=new Promise((_,fail)=>{reject=fail;});
 const recorder=workspace.restoreRecorder('chatgpt',{
   notice:value=>{notice=value;},
   remember:url=>url.endsWith('/slow')?slow:undefined
 });
 const initial=recorder.revision();
 const stalled=recorder.commit('https://chatgpt.com/c/slow',200);
 await recorder.commit('https://chatgpt.com/c/current',200);
 await recorder.failed(-3,true);
 await recorder.failed(-105,false);
 await recorder.failed(-105,true,initial);
 reject(new Error('old write'));
 await stalled;
 assert.equal(notice,null);
 await recorder.failed(-105,true);
 assert.equal(notice,'load-failed');
});
