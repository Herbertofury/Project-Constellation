#!/usr/bin/env node
/** Session CLI has no listening server and never prints MCP credentials. */
import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {loadConfig,saveConfig} from '../src/config.mjs';
import {SessionHistoryService} from '../src/session-history/service.mjs';
import {SessionHistoryFederation} from '../src/session-history/federation.mjs';
import {assertAllowedPath} from '../src/policy.mjs';
const HELP=`Project Constellation Session History

  project-constellation sessions [list|status|enable|disable|refresh|clear]
  project-constellation search "query" [--agent claude] [--path /project]
  project-constellation search --query "query" [--debug] [--json]
  project-constellation search --index-status [--host PEER_ID] [--json]
  project-constellation sessions details SESSION_ID [--host PEER_ID]
  project-constellation sessions resume SESSION_ID [--host PEER_ID]
  project-constellation sessions configure [--history-days all|N] [--roots-json FILE]
  project-constellation sessions peers
  project-constellation sessions peer [--id ID] --name NAME --endpoint HTTPS_URL --token-env ENV_NAME
  project-constellation sessions peer --id ID --remove

Search and list: --json --agent ID (repeatable) --host ID (repeatable)
  --path PATH (repeatable) --since ISO_DATE --sort relevance|newest|updated|created
  --scope all|conversation --fresh --cursor CURSOR --limit N --offset N --hide-empty

Indexing is disabled until explicitly enabled. Peer consent is controlled on that
computer. Resume prints a verified command/plan; the desktop opens an interactive
managed terminal. Credentials come from an environment variable, never argv.
`;
const BOOLEAN=new Set(['json','fresh','hide-empty','remove','help','debug','index-status']);
const VALUES=new Set(['query','agent','path','host','since','sort','scope','cursor','limit','offset','history-days','roots-json','id','name','endpoint','token-env','device-id']);
function parse(argv){const opts={},pos=[];for(let i=0;i<argv.length;i++){const arg=argv[i];if(arg==='--'){pos.push(...argv.slice(i+1));break;}if(!arg.startsWith('--')){pos.push(arg);continue;}const split=arg.indexOf('='),key=arg.slice(2,split<0?undefined:split);if(BOOLEAN.has(key)){if(split>=0)throw new Error(`--${key} does not accept a value`);opts[key]=true;continue;}if(!VALUES.has(key))throw new Error(`Unknown option: --${key}`);const value=split>=0?arg.slice(split+1):argv[++i];if(value===undefined||(split<0&&value.startsWith('--')))throw new Error(`--${key} requires a value`);if(['agent','path','host'].includes(key))(opts[key]??=[]).push(...value.split(',').filter(Boolean));else opts[key]=value;}return{opts,pos};}
function number(value,label){if(value===undefined)return undefined;const n=Number(value);if(!Number.isInteger(n)||n<0)throw new Error(`Invalid ${label}`);return n;}
function human(result,command){
 if(result.kind==='unavailable')return `Session search unavailable: ${result.reason}. Run "project-constellation sessions enable" on that computer.\n`;
 if(result.kind==='stale-cursor'||result.kind==='malformed-cursor')return `Search page ${result.kind}. Run the query again from its first page.\n`;
 if(command==='resume')return result.canResume?`${result.command}\n`:`Cannot resume: ${result.reason}\n`;
 if(command==='details')return `${result.session?.title||result.session?.sessionId||'Session'}\n${result.session?.agent||''} · ${result.session?.cwd||'Unknown folder'}\n\n${result.firstPrompt||'(No user prompt)'}\n`;
 if(result.hits||result.sessions){const rows=result.hits||result.sessions;const lines=rows.map(row=>`${row.id}  ${row.agent}  ${row.hostName||row.hostId}\n  ${row.title||row.sessionId}\n  ${row.cwd||'Unknown folder'}${row.evidence?.snippet?'\n  '+row.evidence.snippet.replaceAll('[[','').replaceAll(']]',''):''}`);if(!rows.length)lines.push('No matching sessions.');for(const host of result.hosts||[])if(host.error||!host.local&&!host.enabled)lines.push(`${host.name}: ${host.error||'indexing disabled on this computer'}`);const cursor=result.page?.cursor||result.cursor;if(cursor)lines.push(`More results: repeat with --cursor ${cursor}`);if(result.truncated?.candidates)lines.push('Search candidate limit reached; narrow the query or scope.');return lines.join('\n\n')+'\n';}
 if(result.peers)return result.peers.map(peer=>`${peer.id}  ${peer.name}  ${peer.endpoint}  token ${peer.tokenConfigured?'configured':'missing'}`).join('\n')+'\n';
 if('phase'in result){const lines=[`Session index: ${result.phase} (${result.enabled?'enabled':'disabled'})`,`${result.filesIndexed||0} source files · ${result.messagesIndexed||0} indexed messages`];for(const host of result.hosts||[])lines.push(`${host.name}: ${host.error||host.status}${host.enabled?'':' (indexing disabled)'}`);for(const issue of result.degradedRoots||[])lines.push(issue.reason||issue.message||String(issue));return lines.join('\n')+'\n';}
 return JSON.stringify(result,null,2)+'\n';
}
export async function runSessionHistoryCli(argv=process.argv.slice(2),io={stdout:process.stdout,stderr:process.stderr}){
 let service,federation;
 try{
  const{opts,pos}=parse(argv);if(opts.help||pos[0]==='help'){io.stdout.write(HELP);return 0;}
  let command=pos.shift()||'sessions';if(command==='sessions')command=pos.shift()||'list';
  if(!['list','search','status','enable','disable','refresh','clear','configure','peers','peer','details','resume'].includes(command))throw new Error(`Unknown session command: ${command}`);
  if(opts['index-status']){
   if(command!=='search')throw new Error('--index-status is a search command alias; use sessions status otherwise');
   const conflicts=['query','scope','fresh','limit','cursor','agent','path','since','sort','debug','offset','hide-empty'].filter(key=>opts[key]!==undefined);
   if(pos.length||conflicts.length)throw new Error('--index-status cannot be combined with a query or search filters');command='status';
  }
  if(opts.query!==undefined){if(!['search','list'].includes(command))throw new Error('--query applies to search or session browsing');if(pos.length)throw new Error('Provide the query positionally or with --query, not both');}
  if(opts.debug&&command!=='search')throw new Error('--debug applies to session search');
  const{config,configPath,dir}=await loadConfig(),persist=()=>saveConfig(configPath,config);service=new SessionHistoryService({baseDir:dir,config,saveConfig:persist});federation=new SessionHistoryFederation({local:service,config,saveConfig:persist});
  const args={query:opts.query??pos.join(' '),agents:opts.agent,scopePaths:opts.path,hosts:opts.host,since:opts.since,sort:opts.sort,scope:opts.scope,cursor:opts.cursor,limit:number(opts.limit,'limit'),offset:number(opts.offset,'offset'),fresh:opts.fresh,hideEmpty:opts['hide-empty']};
  let result;
  if(command==='list'||command==='search')result=await federation[command](args);
  else if(command==='status')result=await federation.status({hosts:opts.host});
  else if(command==='enable'||command==='disable')result=await service.configure({enabled:command==='enable'});
  else if(command==='refresh'||command==='clear')result=await service[command]();
  else if(command==='configure'){const patch={};if(opts['history-days']!==undefined)patch.historyDays=opts['history-days']==='all'?null:number(opts['history-days'],'history days');if(opts['roots-json'])patch.roots=JSON.parse(await fs.readFile(assertAllowedPath(opts['roots-json'],config),'utf8'));result=await service.configure(patch);}
  else if(command==='peers')result={peers:federation.peers()};
  else if(command==='peer'){const token=opts['token-env']?process.env[opts['token-env']]:undefined;if(opts['token-env']&&!token)throw new Error('The selected token environment variable is empty');result=await federation.configurePeer(Object.fromEntries(Object.entries({id:opts.id,name:opts.name,endpoint:opts.endpoint,bearerToken:token,deviceId:opts['device-id'],remove:opts.remove}).filter(([,value])=>value!==undefined)));}
  else{if(pos.length!==1)throw new Error(`${command} requires one exact Session History ID`);if(opts.host?.length>1)throw new Error(`${command} accepts one host`);result=await federation[command]({id:pos[0],hostId:opts.host?.[0],dryRun:true});}
  io.stdout.write(opts.json?JSON.stringify(result)+'\n':human(result,command)+(opts.debug?`\nPlanner debug:\n${result.debug?JSON.stringify(result.debug,null,2):'No planner report was returned by the selected hosts.'}\n`:''));return ['unavailable','stale-cursor','malformed-cursor'].includes(result.kind)||result.incomplete?2:0;
 }catch(error){io.stderr.write(`Session History: ${error.message}\n`);return 1;}
 finally{federation?.close();await service?.close();}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))process.exitCode=await runSessionHistoryCli();
