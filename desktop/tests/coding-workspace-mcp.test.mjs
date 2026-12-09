import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createCommanderServer } from '../src/server.mjs';

const fixture = await fsp.mkdtemp(path.join(os.tmpdir(), 'cc-coding-workspace-'));
const originalHome=process.env.CONSTELLATION_COMMANDER_HOME;
process.env.CONSTELLATION_COMMANDER_HOME=path.join(fixture,'state');
let app;
try {
  const chosen=path.join(fixture,'project');
  const neighbor=path.join(fixture,'other.txt');
  const file=path.join(chosen,'fixture.txt');
  await fsp.mkdir(chosen);
  await fsp.writeFile(neighbor,'outside');
  await fsp.writeFile(file,'first\r\nsecond\r\n');
  app=await createCommanderServer({config:{
    host:'127.0.0.1',port:0,requireBearer:true,endpointToken:'coding-workspace-fixture',
    bearerToken:'synthetic-token',allowedRoots:[chosen],enableShell:false,enableGuiAutomation:false
  }});
  const {port}=await app.listen();
  let id=0,session;
  async function rpc(method,params,{authenticated=true}={}){
    const headers={'content-type':'application/json','accept':'application/json, text/event-stream'};
    if(authenticated)headers.authorization='Bearer synthetic-token';
    if(session)headers['mcp-session-id']=session;
    const response=await fetch('http://127.0.0.1:'+port+app.mcpPath,{method:'POST',headers,
      body:JSON.stringify({jsonrpc:'2.0',id:++id,method,params})});
    if(response.status!==200)return {status:response.status};
    session=response.headers.get('mcp-session-id')??session;
    const body=await response.json();
    assert.ok(body.result,JSON.stringify(body));
    return body.result;
  }
  const call=(name,args)=>rpc('tools/call',{name,arguments:args});
  const initialization={protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'fixture',version:'1'}};
  assert.equal((await rpc('initialize',initialization,{authenticated:false})).status,401);
  await rpc('initialize',initialization);
  assert.ok(session);
  assert.ok(!(await rpc('tools/list',{})).tools.some(tool=>tool.name==='set_config_value'));
  assert.ok((await call('set_config_value',{key:'allowedRoots',value:[]})).isError);
  const read=await call('read_file',{path:file,preserve_line_endings:true});
  assert.equal(read.isError,false);
  assert.equal(read.structuredContent.content,'first\r\nsecond\r\n');
  const edit=await call('edit_block',{path:file,old_string:'second',new_string:'updated',expected_sha256:read.structuredContent.sha256});
  assert.equal(edit.isError,false);
  assert.equal(await fsp.readFile(file,'utf8'),'first\r\nupdated\r\n');
  assert.ok((await call('edit_block',{path:file,old_string:'first',new_string:'unexpected',expected_sha256:read.structuredContent.sha256})).isError);
  assert.ok((await call('read_file',{path:neighbor})).isError);
  assert.equal(await fsp.readFile(file,'utf8'),'first\r\nupdated\r\n');
  assert.equal(await fsp.readFile(neighbor,'utf8'),'outside');
  console.log('Scoped coding MCP: bearer enforced; exact Windows text read and edit; stale edit and out-of-scope read denied.');
}finally{
  await app?.close();
  if(originalHome===undefined)delete process.env.CONSTELLATION_COMMANDER_HOME;
  else process.env.CONSTELLATION_COMMANDER_HOME=originalHome;
  await fsp.rm(fixture,{recursive:true,force:true});
}
