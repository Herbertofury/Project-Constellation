/** Federated Session History over explicitly configured, authenticated MCP hosts.
 * Credentials stay in the main process. Each peer owns consent and its index.
 */
import crypto from 'node:crypto';
const PREFIX='federated_';
const MAX_PEERS=32,MAX_CURSORS=128,CURSOR_TTL=15*60*1000,MAX_RESPONSE=32*1024*1024;
const TOOL='session_history_';
const MANAGED_STATUSES=new Set(['starting','running','stopping','finished','failed','terminated','timed_out','interrupted']);
function endpoint(value){
  if(typeof value!=='string'||value.length>4096)throw new Error('A peer MCP endpoint is required');
  let url;try{url=new URL(value);}catch{throw new Error('Invalid peer MCP endpoint');}
  const loopback=url.hostname==='localhost'||url.hostname==='[::1]'||/^127(?:\.\d{1,3}){3}$/.test(url.hostname);
  if(url.protocol!=='https:'&&!(url.protocol==='http:'&&loopback))throw new Error('Peer endpoints require HTTPS, or HTTP on loopback');
  if(url.username||url.password||url.hash||url.search)throw new Error('Put peer credentials in the token field; endpoint credentials, queries and fragments are not supported');
  return url.href;
}
function shortText(value,name,max=256){if(typeof value!=='string'||!value.trim()||value.length>max||/[\u0000-\u001f]/.test(value))throw new Error(`Invalid peer ${name}`);return value.trim();}
function hash(value){return crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');}
function sortRows(rows,sort){return rows.sort((a,b)=>{if(sort==='relevance'){const score=(Number(b.score)||0)-(Number(a.score)||0);if(score)return score;}const field=sort==='created'?'createdAt':'updatedAt';return (Date.parse(b[field])||0)-(Date.parse(a[field])||0)||String(a.hostId).localeCompare(String(b.hostId))||String(a.id).localeCompare(String(b.id));});}
// Released Orca merges relevance in host-ID round-robin order: BM25 scores from
// separate host corpora are not comparable. Each source retains its own ranking.
function relevanceRows(sources,limit){
  const walks=[...sources].sort((a,b)=>a.id.localeCompare(b.id)).map(source=>({source,offset:0})),rows=[];let turn=0;
  while(rows.length<limit){let found=false;for(let step=0;step<walks.length;step++){const index=(turn+step)%walks.length,walk=walks[index];if(walk.offset<walk.source.buffer.length){rows.push(walk.source.buffer[walk.offset++]);turn=index+1;found=true;break;}}if(!found)break;}
  return rows;
}
function queryKey(kind,args,hosts){const{cursor,limit,offset,...rest}=args;return hash([kind,rest,hosts]);}
function redactError(error,peer){let message=String(error?.message||error);if(peer?.bearerToken)message=message.split(peer.bearerToken).join('[redacted]');return message.slice(0,600);}
function pageLimit(value){if(value!==undefined&&(!Number.isInteger(value)||value<1))throw new Error('limit must be a positive integer');return Math.min(500,value||100);}

export class SessionHistoryFederation {
  constructor({local,config,saveConfig=async()=>{},requestTimeoutMs=150000}){this.local=local;this.config=config;this.saveConfig=saveConfig;this.requestTimeoutMs=requestTimeoutMs;this.connections=new Map();this.cursors=new Map();this.requests=new Map();this.transition=Promise.resolve();this.closed=false;}
  assertOpen(){if(this.closed)throw new Error('Session History federation is closed');}
  peers(){this.assertOpen();return (this.config.sessionHistoryPeers||[]).map(({id,name,endpoint,deviceId,bearerToken})=>({id,name,endpoint,deviceId:deviceId||null,tokenConfigured:!!bearerToken,local:false}));}
  async configurePeer(patch){
    this.assertOpen();
    if(!patch||typeof patch!=='object'||Array.isArray(patch))throw new Error('Peer settings must be an object');
    for(const key of Object.keys(patch))if(!['id','name','endpoint','bearerToken','deviceId','remove'].includes(key))throw new Error(`Unknown peer setting: ${key}`);
    const id=patch.id||`peer-${crypto.randomUUID()}`;
    if(typeof id!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(id)||id==='local'||id===this.local.hostId)throw new Error('Invalid peer ID');
    const operation=this.transition.then(async()=>{
      this.assertOpen();
      const previous=this.config.sessionHistoryPeers,peers=[...(previous||[])],index=peers.findIndex(p=>p.id===id);
      if(patch.remove===true){if(index>=0)peers.splice(index,1);}
      else{
        const next={...(index>=0?peers[index]:{}),...patch,id};delete next.remove;
        next.name=shortText(next.name,'name',100);next.endpoint=endpoint(next.endpoint);
        next.bearerToken=shortText(next.bearerToken,'bearer token',8192);
        if(next.deviceId!=null&&next.deviceId!=='')next.deviceId=shortText(next.deviceId,'device ID',256);else delete next.deviceId;
        if(index>=0)peers[index]=next;else{if(peers.length>=MAX_PEERS)throw new Error(`At most ${MAX_PEERS} peers can be configured`);peers.push(next);}
      }
      this.config.sessionHistoryPeers=peers;
      try{await this.saveConfig();}catch(error){this.config.sessionHistoryPeers=previous;throw error;}
      for(const[controller,peerId]of this.requests)if(peerId===id)controller.abort(new Error('Session History peer configuration changed'));
      this.connections.delete(id);this.cursors.clear();
    });this.transition=operation.catch(()=>{});await operation;return {peers:this.peers()};
  }
  selection(hosts){
    this.assertOpen();
    const available=[{id:this.local.hostId,name:this.config.deviceName||'This computer',local:true},...(this.config.sessionHistoryPeers||[])];
    if(hosts===undefined)return [available[0]];
    if(!Array.isArray(hosts)||hosts.length>MAX_PEERS+1||hosts.some(id=>typeof id!=='string'))throw new Error('hosts must be a list of configured host IDs');
    const wanted=[...new Set(hosts.map(id=>id==='local'?this.local.hostId:id))];
    return wanted.map(id=>{const host=available.find(p=>p.id===id);if(!host)throw new Error('Unknown Session History host');return host;});
  }
  async rpc(peer,method,params,session,notification=false){
    this.assertOpen();const configured=(this.config.sessionHistoryPeers||[]).find(item=>item.id===peer.id);
    if(!configured||hash([configured.endpoint,configured.bearerToken,configured.deviceId||null])!==hash([peer.endpoint,peer.bearerToken,peer.deviceId||null]))throw new Error('Session History peer configuration changed');
    const controller=new AbortController();this.requests.set(controller,peer.id);
    try{
    const response=await fetch(endpoint(peer.endpoint),{method:'POST',redirect:'error',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(method==='tools/call'&&params.name!==TOOL+'status'?this.requestTimeoutMs:Math.min(this.requestTimeoutMs,15000))]),headers:{'Content-Type':'application/json','Accept':'application/json, text/event-stream','Authorization':`Bearer ${peer.bearerToken}`,'MCP-Protocol-Version':'2025-06-18',...(session?{'Mcp-Session-Id':session}:{})},body:JSON.stringify({jsonrpc:'2.0',...(notification?{}:{id:crypto.randomUUID()}),method,params})});
    this.assertOpen();
    if(!response.ok){await response.body?.cancel();throw new Error(`Peer MCP returned HTTP ${response.status}`);}
    if(notification){await response.body?.cancel();return {session:response.headers.get('mcp-session-id')||session};}
    const reader=response.body?.getReader();if(!reader)throw new Error('Peer MCP returned an empty response');
    const chunks=[];let size=0;for(;;){const{done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_RESPONSE){await reader.cancel();throw new Error('Peer MCP response exceeds the supported response size');}chunks.push(value);}
    const text=Buffer.concat(chunks).toString('utf8');let envelope;
    try{if(response.headers.get('content-type')?.includes('text/event-stream')){const messages=text.split(/\r?\n\r?\n/).map(event=>event.split(/\r?\n/).filter(line=>line.startsWith('data:')).map(line=>line.slice(5).trimStart()).join('\n')).filter(Boolean).map(value=>JSON.parse(value));envelope=messages.findLast(value=>'result'in value||'error'in value);}else envelope=JSON.parse(text);}catch{throw new Error('Peer MCP returned an invalid response');}
    if(!envelope||envelope.error)throw new Error(envelope?.error?.message||'Peer MCP request failed');
    this.assertOpen();return {value:envelope.result,session:response.headers.get('mcp-session-id')||session};
    }finally{this.requests.delete(controller);}
  }
  async remote(peer,method,args={},control={}){
    this.assertOpen();
    const key=hash([peer.endpoint,peer.bearerToken,peer.deviceId||null]);let connection=this.connections.get(peer.id);
    if(!connection||connection.key!==key){
      const pending=this.rpc(peer,'initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'constellation-session-history',version:'1'}}).then(async result=>{await this.rpc(peer,'notifications/initialized',{},result.session,true);return {key,session:result.session};});
      connection={key,pending};this.connections.set(peer.id,connection);
      try{connection=await pending;this.assertOpen();this.connections.set(peer.id,connection);}catch(error){if(this.connections.get(peer.id)?.key===key)this.connections.delete(peer.id);throw error;}
    }else if(connection.pending)connection=await connection.pending;
    // An action may have awaited peer status/initialization. Its caller's current
    // ownership and permission must still hold immediately before dispatch.
    await control.canContinue?.();this.assertOpen();
    const {value}=await this.rpc(peer,'tools/call',{name:TOOL+method,arguments:{...args,...(peer.deviceId?{deviceId:peer.deviceId}:{}),...(method==='status'||method==='search'||method==='list'?{hosts:['local']}:{hostId:'local'})}},connection.session);
    if(value?.isError)throw new Error(value.content?.find(c=>c.type==='text')?.text||'Peer Session History request failed');
    if(value?.structuredContent!==undefined)return value.structuredContent;
    const text=value?.content?.find(c=>c.type==='text')?.text;try{return JSON.parse(text);}catch{throw new Error('Peer did not return structured Session History data');}
  }
  async hostStatus(host){
    try{const status=host.local?await this.local.status():await this.remote(host,'status');return {id:host.id,name:host.name,local:host.local===true,enabled:status.enabled===true,status:status.phase||'unknown',generation:status.generation,details:status};}
    catch(error){return {id:host.id,name:host.name,local:host.local===true,enabled:false,status:'unavailable',error:redactError(error,host)};}
  }
  async status({hosts}={}){await this.transition;this.assertOpen();const selected=this.selection(hosts===undefined?[this.local.hostId,...this.peers().map(p=>p.id)]:hosts);const statuses=await Promise.all(selected.map(host=>this.hostStatus(host)));this.assertOpen();const local=await this.local.status();this.assertOpen();return {...local,hosts:statuses,incomplete:statuses.some(h=>h.error)};}
  attribute(row,host){return {...row,hostId:host.id,hostName:host.name};}
  remember(state){const now=Date.now();for(const[id,item]of this.cursors)if(now-item.at>CURSOR_TTL)this.cursors.delete(id);while(this.cursors.size>=MAX_CURSORS)this.cursors.delete(this.cursors.keys().next().value);const cursor=PREFIX+crypto.randomUUID();this.cursors.set(cursor,{at:now,state:structuredClone(state)});return cursor;}
  async aggregate(kind,input={}){
    await this.transition;if(this.closed)throw new Error('Session History federation is closed');
    const {hosts,...args}=input,selected=this.selection(hosts),limit=pageLimit(args.limit),key=queryKey(kind,args,selected.map(h=>h.id));
    // A single local source retains its native, generation-bound cursor/API.
    if(selected.length===1&&selected[0].local&&!String(args.cursor||'').startsWith(PREFIX)){
      const result=await this.local[kind](args),status=await this.hostStatus(selected[0]);this.assertOpen();const field=kind==='search'?'hits':'sessions';return {...result,[field]:(result[field]||[]).map(row=>this.attribute(row,selected[0])),hosts:[status],incomplete:!!status.error};
    }
    const statuses=await Promise.all(selected.map(host=>this.hostStatus(host))),statusById=new Map(statuses.map(s=>[s.id,s]));
    this.assertOpen();let state;
    if(args.cursor){const saved=this.cursors.get(args.cursor);if(!saved||Date.now()-saved.at>CURSOR_TTL)return {kind:'stale-cursor',hosts:statuses,reason:'The aggregate result expired; run the search again'};if(saved.state.key!==key)return {kind:'malformed-cursor',hosts:statuses};state=structuredClone(saved.state);const eligible=statuses.filter(status=>!status.error&&(status.local||status.enabled)).map(status=>status.id).sort();if(hash(eligible)!==hash(state.sources.map(source=>source.id).sort())||state.sources.some(source=>source.failed))return {kind:'stale-cursor',hosts:statuses,reason:'The selected host coverage changed; run the search again'};for(const source of state.sources){const current=statusById.get(source.id);if(!current||current.error||!current.local&&!current.enabled||current.generation!==source.generation)return {kind:'stale-cursor',hosts:statuses,reason:'A selected host changed; run the search again'};}}
    else state={key,kind,args:{...args,cursor:undefined,offset:undefined,fresh:args.fresh===true},sources:selected.filter(host=>{const status=statusById.get(host.id);return !status.error&&(host.local||status.enabled);}).map(host=>({id:host.id,buffer:[],cursor:null,offset:0,done:false,generation:statusById.get(host.id).generation,total:0})),emitted:0,truncated:{candidates:false,query:false,snippets:0,freshness:false}};
    let stale=null;
    await Promise.all(state.sources.map(async source=>{
      if(source.done)return;
      const host=selected.find(h=>h.id===source.id);
      try{
       while(!source.done&&source.buffer.length<limit){
        const request={...state.args,limit,cursor:source.cursor||undefined,offset:kind==='list'?source.offset:undefined,fresh:!args.cursor&&!source.cursor&&!source.offset&&state.args.fresh};
        const result=host.local?await this.local[kind](request):await this.remote(host,kind,request);
        if(result.kind==='stale-cursor'||result.kind==='malformed-cursor'){stale=result.kind;return;}
        if(result.kind==='unavailable')throw new Error(`Session search unavailable: ${result.reason||'unknown'}`);
        const rows=result[kind==='search'?'hits':'sessions'];if(!Array.isArray(rows))throw new Error('Peer returned an invalid session page');
        source.buffer.push(...rows.map(row=>this.attribute(row,host)));source.cursor=result.page?.cursor||null;source.offset=result.nextOffset??source.offset+rows.length;source.done=kind==='search'?!result.page?.hasMore:!result.hasMore;source.total=result.total||0;
        if(result.generation!==undefined)source.generation=result.generation;
        for(const field of ['candidates','query','freshness'])state.truncated[field]||=!!result.truncated?.[field];state.truncated.snippets+=Number(result.truncated?.snippets)||0;
        if(!rows.length&&!source.done){source.done=true;throw new Error('Peer pagination made no progress');}
       }
      }catch(error){source.done=true;source.failed=true;const status=statusById.get(source.id);status.error=redactError(error,host);status.status='unavailable';}
    }));
    this.assertOpen();if(stale)return {kind:stale,hosts:statuses};
    // Retain unconsumed rows and each host's own cursor. Never drop a host's tail.
    const sort=args.sort||(kind==='search'?'relevance':'updated');
    const ordered=kind==='search'&&sort==='relevance'?relevanceRows(state.sources,limit):sortRows(state.sources.flatMap(s=>s.buffer),sort);
    const skip=!args.cursor&&kind==='list'?Math.max(0,args.offset||0):0;
    if(skip)throw new Error('Federated browsing uses its returned cursor; offset is supported for one local host');
    const rows=ordered.slice(0,limit),used=new Set(rows.map(row=>row.hostId+'\0'+row.id));for(const source of state.sources)source.buffer=source.buffer.filter(row=>!used.has(row.hostId+'\0'+row.id));
    state.emitted+=rows.length;const hasMore=state.sources.some(source=>source.buffer.length||!source.done),cursor=hasMore?this.remember(state):null;
    const incomplete=statuses.some(status=>status.error||!status.local&&!status.enabled);const common={hosts:statuses,incomplete,hostId:'federated',page:{hasMore,cursor},generation:Object.fromEntries(state.sources.map(s=>[s.id,s.generation]))};
    return kind==='search'?{...common,kind:'results',hits:rows,truncated:{...state.truncated,freshness:state.truncated.freshness||incomplete}}:{...common,sessions:rows,total:state.sources.reduce((sum,s)=>sum+s.total,0),offset:state.emitted-rows.length,nextOffset:state.emitted,hasMore,cursor,issues:statuses.filter(s=>s.error).map(s=>({hostId:s.id,message:s.error}))};
  }
  list(args){return this.aggregate('list',args);}
  search(args){return this.aggregate('search',args);}
  async target(args){await this.transition;this.assertOpen();const host=this.selection([args.hostId||this.local.hostId])[0];if(!host.local){const status=await this.hostStatus(host);this.assertOpen();if(status.error||!status.enabled)throw new Error(status.error||'Session indexing is disabled on this host; enable it on that computer first');}return host;}
  async details(args){const host=await this.target(args);const result=host.local?await this.local.details(args):await this.remote(host,'details',{id:args.id});this.assertOpen();return {...result,hostId:host.id,session:result.session?this.attribute(result.session,host):null,subagents:(result.subagents||[]).map(row=>this.attribute(row,host))};}
  async resume(args,control={}){
    const host=await this.target(args);const result=host.local?await this.local.resume(args):await this.remote(host,'resume',{id:args.id,dryRun:args.dryRun!==false},control);this.assertOpen();if(host.local)return result;
    const receipt=typeof result?.session_id==='string'&&result.session_id.length>0&&result.session_id.length<=512&&MANAGED_STATUSES.has(result.status),refused=result?.canResume===false||result?.kind==='unavailable',uncertain=args.dryRun===false&&!refused&&!receipt;
    return {...result,hostId:host.id,remote:true,executed:args.dryRun===false&&!refused&&receipt,...(uncertain?{uncertain:true,reason:'The source host returned no managed-session launch receipt. Check its terminal before trying again; this computer did not execute or retry the command.'}:{})};
  }
  async open(args,control={}){const host=await this.target(args);const result=host.local?await this.local.open(args):await this.remote(host,'open',{id:args.id,target:args.target},control);this.assertOpen();return host.local?result:{...result,hostId:host.id,remote:true};}
  close(){this.closed=true;for(const controller of this.requests.keys())controller.abort(new Error('Session History federation is closed'));this.requests.clear();this.connections.clear();this.cursors.clear();}
}
