'use strict';
// node-pty 1.1.0 is MIT licensed; its original copyright and license stay intact.
// Idle-close workarounds must not destroy deliberately paused readers. Preserve
// their native idle intervals and wait for resume/data under backpressure. The
// Windows patch also joins the exact owned input socket and conout worker before
// public exit. No natural-exit cleanup discovers or kills an exited process PID.
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {WINDOWS_PATCHES}=require('./node-pty-windows-patches.cjs');
const VERSION='1.1.0';
const ORIGINAL_SHA256='a62e3a60c3bc1b0e7261f58284856df748dcee6761a2bc7a5a5ba98b22660473';
const PATCHED_SHA256='a290a5c6965c6e08ebe321579cab2bda6b47ce2e8ce2834f6f57e230e5fbeb99';
const BEFORE=`                var timeout_1 = setTimeout(function () {
                    timeout_1 = null;
                    // Destroying the socket now will cause the close event to fire
                    _this._socket.destroy();
                }, DESTROY_SOCKET_TIMEOUT_MS);
                _this.once('close', function () {
                    if (timeout_1 !== null) {
                        clearTimeout(timeout_1);
                    }
                    _this.emit('exit', code, signal);
                });`;
const AFTER=`                // Constellation: preserve pending output across native backpressure.
                var timeout_1 = null;
                var scheduleClose_1 = function () {
                    if (timeout_1 !== null) clearTimeout(timeout_1);
                    timeout_1 = null;
                    if (!_this._socket.destroyed && !_this._socket.isPaused()) {
                        timeout_1 = setTimeout(function () {
                            timeout_1 = null;
                            if (!_this._socket.isPaused()) _this._socket.destroy();
                        }, DESTROY_SOCKET_TIMEOUT_MS);
                    }
                };
                _this._socket.on('pause', scheduleClose_1);
                _this._socket.on('resume', scheduleClose_1);
                _this._socket.on('data', scheduleClose_1);
                scheduleClose_1();
                _this.once('close', function () {
                    if (timeout_1 !== null) clearTimeout(timeout_1);
                    _this._socket.removeListener('pause', scheduleClose_1);
                    _this._socket.removeListener('resume', scheduleClose_1);
                    _this._socket.removeListener('data', scheduleClose_1);
                    _this.emit('exit', code, signal);
                });`;
const digest=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const PATCHES=[{file:'lib/unixTerminal.js',originalSha256:ORIGINAL_SHA256,patchedSha256:PATCHED_SHA256,replacements:[{before:BEFORE,after:AFTER}]},...WINDOWS_PATCHES];

function patchNodePtyOutput({packageRoot=path.dirname(require.resolve('node-pty/package.json')),check=false}={}){
  const metadata=JSON.parse(fs.readFileSync(path.join(packageRoot,'package.json'),'utf8'));
  if(metadata.name!=='node-pty'||metadata.version!==VERSION)throw new Error('Review the Constellation output-drain patch before changing node-pty. Expected node-pty '+VERSION+'.');
  // Check every input before changing any file. A partial/unknown dependency
  // installation must never silently mix reviewed and unreviewed lifecycles.
  const pending=PATCHES.flatMap(patch=>{
    const file=path.join(packageRoot,patch.file),source=fs.readFileSync(file),sha=digest(source);
    if(sha===patch.patchedSha256)return[];
    if(sha!==patch.originalSha256)throw new Error(`node-pty ${patch.file} source does not match the reviewed upstream or patched SHA256. Refusing to modify it.`);
    if(check)throw new Error('The node-pty lossless-output/owned-cleanup patch is missing. Run npm install in the desktop package before using terminals.');
    let text=source.toString('utf8');
    for(const{before,after}of patch.replacements){if(text.split(before).length!==2)throw new Error(`node-pty patch target is not unique: ${patch.file}`);text=text.replace(before,after);}
    const replacement=Buffer.from(text);if(digest(replacement)!==patch.patchedSha256)throw new Error(`node-pty output/cleanup patch failed its resulting SHA256 check: ${patch.file}`);
    return[{file,replacement}];
  });
  for(const{file,replacement}of pending){
    const temp=file+'.constellation-'+process.pid+'-'+crypto.randomBytes(6).toString('hex')+'.tmp';
    try{fs.writeFileSync(temp,replacement,{flag:'wx',mode:fs.statSync(file).mode});fs.renameSync(temp,file);}finally{fs.rmSync(temp,{force:true});}
  }
  return {version:VERSION,sha256:PATCHED_SHA256,files:Object.fromEntries(PATCHES.map(patch=>[patch.file,patch.patchedSha256])),patched:true,changed:pending.length>0};
}

module.exports={patchNodePtyOutput,VERSION,ORIGINAL_SHA256,PATCHED_SHA256,BEFORE,AFTER,PATCHES};
if(require.main===module){
  try{process.stdout.write(JSON.stringify(patchNodePtyOutput({check:process.argv.includes('--check')}))+'\n');}
  catch(error){process.stderr.write(error.message+'\n');process.exitCode=1;}
}
