import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';import path from 'node:path';import {createRequire} from 'node:module';import {fileURLToPath} from 'node:url';
const filename=fileURLToPath(new URL('../electron/main.cjs',import.meta.url));const nativeRequire=createRequire(filename);const handlers=new Map();
const frame={url:'https://chatgpt.com/c/test'},shellFrame={url:new URL('../electron/shell.html',import.meta.url).href};
const chat={mainFrame:frame,isDestroyed:()=>false,send:()=>{},getURL:()=>frame.url},shell={mainFrame:shellFrame,send:()=>{},isDestroyed:()=>false};
let calls=0;const runtime={dir:'/fixture',configPath:'/fixture/config.json',config:{allowedRoots:['/chosen/project'],localToolMode:'auto',enableShell:true},state:{processes:new Map(),searches:new Map()},saveConfig:async()=>{},toolDefinitions:()=>[{name:'ping',inputSchema:{}},{name:'set_config_value',inputSchema:{}}],callTool:async()=>{calls++;return {pong:true};}};
const electron={dialog:{showOpenDialog:async()=>({canceled:true})},app:{setAppUserModelId:()=>{},quit:()=>{},commandLine:{appendSwitch:()=>{}},requestSingleInstanceLock:()=>true,on:()=>{},whenReady:()=>new Promise(()=>{}),isPackaged:false,hasSingleInstanceLock:()=>true},ipcMain:{handle:(name,fn)=>handlers.set(name,fn)}};
const context=vm.createContext({require:name=>name==='electron'?electron:nativeRequire(name),process,console,Buffer,URL,__dirname:path.dirname(filename),setTimeout,clearTimeout});
vm.runInContext(fs.readFileSync(filename,'utf8')+'\nglobalThis.initialize=(r,w,c)=>{runtime=r;win=w;chatView=c;installIpc();installShellIpc();};globalThis.testChatCall=executeChatCall;globalThis.testBrowserViews=browserViews;',context,{filename});
context.initialize(runtime,{webContents:shell,isDestroyed:()=>false},{webContents:chat});
await test('IPC rejects foreign frame even when webContents matches',async()=>{await assert.rejects(handlers.get('cc:bootstrap')({sender:chat,senderFrame:{...frame}},{chatId:'test'}),/Untrusted/);});
await test('IPC rejects login/foreign origins for local calls',async()=>{frame.url='https://accounts.google.com/';await assert.rejects(handlers.get('cc:bootstrap')({sender:chat,senderFrame:frame},{chatId:'test'}),/origin/);frame.url='https://chatgpt.com/c/test';});
await test('chat manifest cannot offer permission escalation',async()=>{const bootstrap=await handlers.get('cc:bootstrap')({sender:chat,senderFrame:frame},{chatId:'test'});assert.equal(bootstrap.tools.some(t=>t.name==='set_config_value'),false);});
await test('Home awaits only the focused account and reports load failure without a raw URL',async()=>{
 const action=handlers.get('cc-shell:go-home');
 const event={sender:shell,senderFrame:shellFrame};
 const id='11111111-1111-4111-8111-111111111111';
 const saved=runtime.config.browserWorkspace;
 const opened=[];
 let finish,reject,done=false;
 const isolated={isDestroyed:()=>false,loadURL:url=>{opened.push(url);return new Promise((r,j)=>{finish=r;reject=j;});}};
 chat.loadURL=()=>{throw new Error('Original account must not navigate');};
 context.testBrowserViews.set(id,{webContents:isolated});
 runtime.config.browserWorkspace={profiles:[{id,name:'Work',provider:'claude'}],left:id,right:'original',focus:'left'};
 try{
   const pending=action(event).then(result=>{done=true;return result;});
   await Promise.resolve();
   assert.equal(done,false);
   assert.deepEqual(opened,['https://claude.ai/']);
   reject(Object.assign(new Error('failed: https://claude.ai/private'),{code:'ERR_INTERNET_DISCONNECTED'}));
   assert.equal(JSON.stringify(await pending),'{"ok":false,"code":"load-failed"}');
   const canceled=action(event);
   reject(Object.assign(new Error('superseded'),{code:'ERR_ABORTED'}));
   assert.equal(JSON.stringify(await canceled),'{"ok":false,"code":"canceled"}');
   const success=action(event); finish();
   assert.equal(JSON.stringify(await success),'{"ok":true}');
   assert.deepEqual(opened,['https://claude.ai/','https://claude.ai/','https://claude.ai/']);
 }finally{
   delete chat.loadURL;
   if(saved===undefined)delete runtime.config.browserWorkspace;else runtime.config.browserWorkspace=saved;
   context.testBrowserViews.delete(id);
 }
});
await test('main IPC and sandboxed chat context report the packaged release version',async()=>{
 const expected=nativeRequire('../package.json').version;
 const event={sender:chat,senderFrame:frame};
 const bootstrap=await handlers.get('cc:bootstrap')(event,{chatId:'version'});
 const status=await handlers.get('cc:status')(event);
 assert.equal(bootstrap.version,expected);assert.equal(status.version,expected);
 const preloadFile=fileURLToPath(new URL('../electron/chat-preload.cjs',import.meta.url));
 const preloadSource=fs.readFileSync(preloadFile,'utf8');
 const preload=vm.createContext({
  require:name=>{assert.equal(name,'electron','Sandboxed preload must not require Node or package files');return{ipcRenderer:{on(){},invoke:async()=>({ok:true})}};},
  location:new URL(frame.url),document:{readyState:'loading',documentElement:null,addEventListener(){}},window:{addEventListener(){}},
  MutationObserver:class{observe(){}},URL,setTimeout,clearTimeout,
 });
 assert.match(preloadSource,/\}\)\(\);\s*$/);
 vm.runInContext(preloadSource.replace(/\}\)\(\);\s*$/,'globalThis.renderContext=contextText;})();'),preload,{filename:preloadFile});
 for(const version of [bootstrap.version,'1.2.3-test']){
  const message=preload.renderContext({...bootstrap,version});
  const data=JSON.parse(message.split('\n')[1]);
  assert.equal(data.companionVersion,version,'Chat context must retain the version supplied by trusted main IPC');
  assert.equal(data.nonce,bootstrap.nonce);assert.deepEqual(data.tools,JSON.parse(JSON.stringify(bootstrap.tools)));
 }
});
await test('production main ledger suppresses concurrent identical execution',async()=>{const bootstrap=await handlers.get('cc:bootstrap')({sender:chat,senderFrame:frame},{chatId:'test'});const call={id:'main-fixture',nonce:bootstrap.nonce,tool:'ping',args:{}};const before=calls;await Promise.all(Array.from({length:10},()=>context.testChatCall('test',call)));assert.equal(calls-before,1);});
await test('Off is enforced in main, not only renderer',async()=>{runtime.config.localToolMode='off';await assert.rejects(context.testChatCall('test',{id:'off',tool:'ping'}),/Off/);runtime.config.localToolMode='auto';});
await test('removing final selected root leaves no roots',async()=>{const response=await handlers.get('cc-shell:remove-root')({sender:shell,senderFrame:shellFrame},{root:'/chosen/project'});assert.equal(response.allowedRoots.length,0);});
await test('choosing a coding folder grants only the approved native picker result',async()=>{
 const event={sender:shell,senderFrame:shellFrame},choose=handlers.get('cc-shell:add-root');
 const previous=runtime.config.allowedRoots;
 const chosen=path.join(process.cwd(),'coding-fixture');
 let answer={canceled:true,filePaths:[]};
 const originalDialog=electron.dialog.showOpenDialog;electron.dialog.showOpenDialog=async()=>answer;
 runtime.config.allowedRoots=[];
 try{
   await assert.rejects(choose({sender:chat,senderFrame:frame}),/Untrusted/);
   assert.equal((await choose(event)).canceled,true);
   assert.equal(runtime.config.allowedRoots.length,0);
   answer={canceled:false,filePaths:[chosen]};
   assert.equal((await choose(event)).root,chosen);
   assert.deepEqual([...runtime.config.allowedRoots],[chosen]);
 }finally{electron.dialog.showOpenDialog=originalDialog;runtime.config.allowedRoots=previous;}
});
await test('Full PC switch restores prior chosen roots',async()=>{runtime.config.allowedRoots=['/chosen/only'];const event={sender:shell,senderFrame:shellFrame};await handlers.get('cc-shell:set-full-access')(event,{enabled:true});assert.equal(runtime.config.allowedRoots[0],'*');await handlers.get('cc-shell:set-full-access')(event,{enabled:false});assert.equal(runtime.config.allowedRoots[0],'/chosen/only');});
await test('shell preferences enforce validation and never grant permission',async()=>{
 const event={sender:shell,senderFrame:shellFrame};
 await assert.rejects(handlers.get('cc-shell:set-preferences')(event,{enableShell:true}),/Unsupported preference/);
 await assert.rejects(handlers.get('cc-shell:set-preferences')({sender:shell,senderFrame:{...shellFrame}},{theme:'light'}),/Untrusted/);
 await Promise.all([handlers.get('cc-shell:set-preferences')(event,{theme:'light'}),handlers.get('cc-shell:set-preferences')(event,{chatZoom:1.25}),handlers.get('cc-shell:set-preferences')(event,{alwaysOnTop:true})]);
 assert.equal(runtime.config.uiPreferences.theme,'light');assert.equal(runtime.config.uiPreferences.chatZoom,1.25);assert.equal(runtime.config.uiPreferences.alwaysOnTop,true);
});
await test('native chat view survives all local views and respects palette visibility',async()=>{
 const visibility=[],view={webContents:chat,setVisible:value=>visibility.push(value)};
 context.initialize(runtime,{webContents:shell,isDestroyed:()=>false},view);
 const event={sender:shell,senderFrame:shellFrame};
 for(const name of ['workspace','terminal','desktop','activity','connections','settings','tools']){handlers.get('cc-shell:set-view')(event,{view:name});assert.equal(visibility.at(-1),false);}
 handlers.get('cc-shell:set-view')(event,{view:'chat'});assert.equal(visibility.at(-1),true);
 handlers.get('cc-shell:overlay-visible')(event,{visible:true});assert.equal(visibility.at(-1),false);
 handlers.get('cc-shell:set-view')(event,{view:'chat'});assert.equal(visibility.at(-1),false);
 handlers.get('cc-shell:overlay-visible')(event,{visible:false});assert.equal(visibility.at(-1),true);
 assert.throws(()=>handlers.get('cc-shell:set-view')(event,{view:'https://untrusted.test'}),/Unknown workspace/);
});
await test('failed settings save keeps prior runtime state intact',async()=>{
 const save=runtime.saveConfig,before=runtime.config.uiPreferences.theme;
 runtime.saveConfig=async()=>{throw new Error('disk full');};
 try{await assert.rejects(handlers.get('cc-shell:set-preferences')({sender:shell,senderFrame:shellFrame},{theme:'dark'}),/disk full/);assert.equal(runtime.config.uiPreferences.theme,before);}finally{runtime.saveConfig=save;}
});
await test('each explicitly renewed user task gets a fresh nonce and old task cannot execute',async()=>{
 const event={sender:chat,senderFrame:frame};
 const a=await handlers.get('cc:bootstrap')(event,{chatId:'rotate',renew:true});
 const b=await handlers.get('cc:bootstrap')(event,{chatId:'rotate',renew:true});
 assert.notEqual(a.nonce,b.nonce);
 await assert.rejects(context.testChatCall('rotate',{id:'stale-call',nonce:a.nonce,tool:'ping',args:{}}),/stale/);
});
await test('Session History fragment keeps the exact trusted shell control usable',()=>{
 const view={webContents:chat,setBounds(){},setVisible(){}};
 context.initialize(runtime,{webContents:shell,isDestroyed:()=>false,getContentSize:()=>[1400,900]},view);
 const bound=new URL('../electron/shell.html',import.meta.url).href;
 const event={sender:shell,senderFrame:shellFrame};
 try {
  shellFrame.url=bound+'#sessions?q=%7B%22text%22%3A%22history%22%7D';
  assert.equal(handlers.get('cc-shell:set-sidebar-collapsed')(event,{collapsed:true}).collapsed,true);
  for(const suffix of ['?alternate=1#sessions','/other#sessions']){
   shellFrame.url=bound+suffix;
   assert.throws(()=>handlers.get('cc-shell:set-sidebar-collapsed')(event,{collapsed:false}),/Untrusted/);
  }
  shellFrame.url=bound+'#sessions';
  assert.throws(()=>handlers.get('cc-shell:set-sidebar-collapsed')({sender:shell,senderFrame:{...shellFrame}},{collapsed:false}),/Untrusted/);
  assert.throws(()=>handlers.get('cc-shell:set-sidebar-collapsed')({sender:chat,senderFrame:shellFrame},{collapsed:false}),/Untrusted/);
 } finally {shellFrame.url=bound;}
});
