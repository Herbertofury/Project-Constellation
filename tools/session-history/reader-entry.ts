import {parentPort} from 'node:worker_threads';
import {handleOpenCodeSqliteRequest} from 'orca-source/main/ai-vault/scanners/opencode/reader-transport/session-scanner-opencode-sqlite-dispatch';
if(!parentPort) throw new Error('Session reader requires a parent port');
parentPort.on('message', async request=>{const response=await handleOpenCodeSqliteRequest(request);try{parentPort!.postMessage(response)}catch{parentPort!.postMessage({id:request.id,ok:false,error:'Session reader serialization failed'})}});
