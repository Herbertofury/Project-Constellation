import {normalize as normalizeBrowser, mutation as browserMutation, viewState as browserViewState} from '../electron/browser-workspace.cjs';
import readline from 'node:readline';import fs from 'node:fs/promises';import path from 'node:path';
import {createToolHandler} from '../src/tools.mjs';
import {createRuntimeState} from '../src/state.mjs';
import {toolDefinitions} from '../src/tool-definitions.mjs';
import {getComputerLinkStatus,getComputerLinkMcpStatus} from '../src/computer-link.mjs';
import {startManagedProcess,stopManagedProcess} from '../src/process-manager.mjs';
import {isolatedRoots,claude,codex,opencode2} from './fixtures/session-history.mjs';
const dir=process.env.COMMANDER_UI_TEST_HOME,root=path.join(dir,'workspace');await fs.mkdir(root,{recursive:true});await fs.mkdir(path.join(dir,'searches'),{recursive:true});
await fs.writeFile(path.join(root,'example.txt'),'original text\n');
const state=createRuntimeState(dir),config={allowedRoots:[root],enableShell:true,enableGuiAutomation:false,blockedCommands:[],searchIgnore:[],localToolMode:'auto',deviceName:'UI fixture host',defaultShell:process.platform==='win32'?'powershell':'bash'};
const call=createToolHandler({config,configPath:path.join(dir,'config.json'),state});let browserFixture=normalizeBrowser();let chatCalls=0;const pending=new Map(),diagnostics=[];
for await(const line of readline.createInterface({input:process.stdin})){
 const request=JSON.parse(line);try{let result;const {op,args={}}=request;
 if(op==='snapshot')result={ok:true,version:'0.27.11',config,chat:{phase:'error',lastError:'Offline fixture',pageHookReady:false},recentCalls:[],stats:{totalCalls:0},toolCount:toolDefinitions().length,pendingResults:[...pending.values()]};
 else if(op==='browser-workspace-fixture'){
   const {fixtureFocus,...command}=args;
   const focused=['left','right'].includes(fixtureFocus)&&browserFixture[fixtureFocus]?{...browserFixture,focus:fixtureFocus}:browserFixture;
   if(command.action)browserFixture=browserMutation(focused,command);
   result=browserViewState(command.action?browserFixture:focused);
 }
 else if(op==='session-fixtures'){
   const fixtureRoot=path.join(dir,'session-fixtures');await fs.mkdir(fixtureRoot,{recursive:true});const roots=isolatedRoots(fixtureRoot);config.allowedRoots=[root,fixtureRoot];config.sessionHistory={enabled:false,historyDays:null,roots};
   await Promise.all(Array.from({length:46},(_,i)=>claude(roots,{id:'ui-session-'+i,cwd:root,turns:[`sessionbeacon first prompt ${i}: <script>not executable</script>`,...Array.from({length:5},(_,j)=>`follow-up ${i}-${j}`)],timestamp:`2026-11-${String(1+i%25).padStart(2,'0')}T10:00:00Z`})));
   await codex(roots,{id:'ui-codex',cwd:root,text:'codexunique context'});result={count:47,root,fixtureRoot};
 }
 else if(op==='pty-fixture'||op==='pipe-fixture'){
   const script=path.join(root,'pty-ui-fixture.mjs');await fs.writeFile(script,`process.stdout.write('\\x1b[32mPTY_UI_TTY:'+process.stdin.isTTY+':'+process.stdout.isTTY+'\\x1b[0m\\r\\n');process.stdin.on('data',data=>{process.stdout.write('PTY_ECHO:'+data);if(String(data).includes('log-burst'))process.stdout.write(Array.from({length:10025},(_,i)=>'FULL_LOG_LINE_'+i+' '+'.'.repeat(40)+'\\r\\n').join(''));if(String(data).includes('quit'))process.exit(0)});`);
   const quoted=value=>process.platform==='win32'?"'"+value.replaceAll("'","''")+"'":"'"+value.replaceAll("'", "'\\''")+"'";
   result=await startManagedProcess({command:(process.platform==='win32'?'& ':'')+quoted(process.execPath)+' '+quoted(script),cwd:root},config,state,undefined,{pty:op==='pty-fixture'});
 }
 else if(op==='sql-session-fixture'){
   const file=await opencode2(path.join(dir,'session-fixtures'),root);
   result=await call('session_history_configure',{roots:{...config.sessionHistory.roots,opencodeDbPaths:[file]}});
 }
 else if(op==='listTools')result={ok:true,tools:toolDefinitions()};
 else if(op==='native-status')result=await getComputerLinkStatus();
 else if(op==='native-session')result=await getComputerLinkMcpStatus();
 else if(op==='runTool')result={ok:true,result:await call(args.name,args.args||{})};
 else if(op==='cc:bootstrap')result={ok:true,nonce:'ui-test-nonce',expiresAt:new Date(Date.now()+60000).toISOString(),tools:toolDefinitions(),contract:'fixture'};
 else if(op==='cc:call'){chatCalls++;result={ok:true,id:args.call.id,tool:args.call.tool,result:await call(args.call.tool,args.call.args||{})};}
 else if(op==='cc:save-result'){pending.set(args.id,args);result={ok:true};}
 else if(op==='cc:ack-result'){pending.delete(args.id);result={ok:true};}
 else if(op==='cc:diagnostic'){diagnostics.push(args);result={ok:true};}
 else if(op==='metrics')result={chatCalls,pending:[...pending.values()],diagnostics};
 else if(op==='cc:status')result={ok:true,localToolMode:'auto',version:'0.27.11'};
 else result={ok:true};
 console.log(JSON.stringify({id:request.id,result}));
 }catch(e){console.log(JSON.stringify({id:request.id,error:String(e.message)}));}
}
await Promise.all([...state.processes.values()].filter(session=>session.child).map(session=>stopManagedProcess(session).catch(error=>console.error(error.message))));

await state.sessionHistoryReady?.then(service=>service.close());
await state.sessionHistoryFederationReady?.then(service=>service.close());
