/** Rebuild the auditable Orca boundary; normal app builds consume checked-in bundles. */
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
const here=path.dirname(fileURLToPath(import.meta.url)),repo=path.resolve(here,'../..');
const option=name=>{const i=process.argv.indexOf(name);return i>=0?process.argv[i+1]:undefined;};
const reference=path.resolve(repo,option('--reference')||'build/references/orca');
const dependencies=path.resolve(repo,option('--dependencies')||'tools/session-history/node_modules');
const pinned='d02f63665294434d86853308bdff93e484b43ca2',tag='v1.4.284';
const commit=execFileSync('git',['rev-parse','HEAD'],{cwd:reference,encoding:'utf8'}).trim();
if(commit!==pinned)throw new Error(`Expected Orca ${pinned}, got ${commit}`);
if(execFileSync('git',['status','--porcelain','--untracked-files=no'],{cwd:reference,encoding:'utf8'}).trim())throw new Error('The Orca reference contains tracked modifications');
const{build}=await import(path.join(dependencies,'esbuild/lib/main.js'));
const checksum=value=>crypto.createHash('sha256').update(value).digest('hex');
const patches=[];
function replaceExact(source,needle,replacement,expected,file){const count=source.split(needle).length-1;if(count!==expected)throw new Error(`${file}: adapter expected ${expected} occurrences, got ${count}`);patches.push({file:path.relative(reference,file).replaceAll('\\','/'),matchSha256:checksum(needle),occurrences:count});return source.replaceAll(needle,replacement);}
const scopedReaders=/(?:\/shared\/(?:open-directory\.ts|file-content\/node-bounded-file-reader\.ts|hermes\/hermes-active-profile-home\.ts|agent-hook-listener\/providers\/(?:codex|grok|muse)\/)|\/main\/(?:claude-accounts\/profiles\/claude-profile-homes\.ts|ai-vault\/scanners\/omp\/omp-session-root\.ts|opencode-usage\/opencode-database-discovery\.ts))/;
const plugin={name:'constellation-host-adapters',setup(b){
 b.onResolve({filter:/^orca-source\//},args=>({path:path.join(reference,'src',args.path.slice('orca-source/'.length)+'.ts')}));
 b.onResolve({filter:/^@orca\/process-host(?:\/.*)?$/},args=>({path:path.join(reference,'src/packages/process-host/src',args.path==='@orca/process-host'?'run-process.ts':args.path.slice('@orca/process-host/'.length)+'.ts')}));
 b.onResolve({filter:/^node:fs(?:\/promises)?$/},args=>{if(args.importer.startsWith(reference)&&scopedReaders.test(args.importer.replaceAll('\\','/')))return{path:path.join(here,'adapters',args.path.endsWith('/promises')?'scoped-fs-promises.ts':'scoped-fs.ts')};});
 b.onLoad({filter:/wsl-transcript-fs-access\.ts$/},async args=>{let contents=await fs.readFile(args.path,'utf8');contents=`import {checkSessionPath} from ${JSON.stringify(path.join(here,'adapters/path-policy.ts'))};\n`+contents;contents=replaceExact(contents,'  abort.throwIfSignalAborted(signal)\n  const pending = isWslUncPath(request.path)','  checkSessionPath(request.path)\n  abort.throwIfSignalAborted(signal)\n  const pending = isWslUncPath(request.path)',1,args.path);contents=replaceExact(contents,'  const ssh = parseSshTranscriptPath(path)','  checkSessionPath(path)\n  const ssh = parseSshTranscriptPath(path)',2,args.path);contents=replaceExact(contents,'  if (!isWslUncPath(path) && !parseSshTranscriptPath(path)) {','  checkSessionPath(path)\n  if (!isWslUncPath(path) && !parseSshTranscriptPath(path)) {',1,args.path);return{contents,loader:'ts'};});
 b.onLoad({filter:/session-scanner-opencode-sqlite-open\.ts$/},async args=>{let contents=await fs.readFile(args.path,'utf8');contents=`import {checkSessionPath} from ${JSON.stringify(path.join(here,'adapters/path-policy.ts'))};\n`+contents;contents=replaceExact(contents,'  const db = new SyncDatabase(dbPath, {','  checkSessionPath(dbPath)\n  const db = new SyncDatabase(dbPath, {',1,args.path);return{contents,loader:'ts'};});
 b.onLoad({filter:/foreign-sqlite-reader-entry-path\.ts$/},()=>({contents:"import {join} from 'node:path';export async function locateForeignSqliteReaderEntry(){return join(__dirname,'foreign-sqlite-reader-entry.cjs')}",loader:'ts'}));
}};
const common={absWorkingDir:repo,bundle:true,format:'cjs',platform:'node',target:'node24',metafile:true,write:false,nodePaths:[dependencies],external:['electron'],plugins:[plugin],logLevel:'warning',banner:{js:`/* Orca session search, MIT Copyright (c) 2026 Lovecast Inc. Pinned ${tag}. See LICENSE.orca and provenance.json. */`}};
const output='desktop/src/session-history/upstream';
const engine=await build({...common,entryPoints:{engine:'tools/session-history/upstream-exports.ts','foreign-sqlite-reader-entry':'tools/session-history/reader-entry.ts'},outdir:output,outExtension:{'.js':'.cjs'}});
const fixtures=await build({...common,entryPoints:['tools/session-history/fixtures-entry.ts'],outfile:'desktop/tests/fixtures/orca-upstream.cjs'});
const files=new Map([...engine.outputFiles,...fixtures.outputFiles].map(file=>[path.relative(repo,file.path).replaceAll('\\','/'),file.contents]));
files.set(`${output}/LICENSE.orca`,await fs.readFile(path.join(reference,'LICENSE')));
const dependencyNames=['@noble/hashes','stream-chain','stream-json','zod'],licenses=[];
for(const name of dependencyNames){const pkg=JSON.parse(await fs.readFile(path.join(dependencies,name,'package.json'),'utf8')),licenseFile=`${output}/licenses/${name.replaceAll('/','-').replace('@','')}.txt`;files.set(licenseFile,await fs.readFile(path.join(dependencies,name,'LICENSE')));licenses.push({name,version:pkg.version,license:pkg.license,notice:licenseFile});}
const inputs={...engine.metafile.inputs,...fixtures.metafile.inputs},sourceFiles=[];
for(const input of Object.keys(inputs).sort()){const absolute=path.resolve(repo,input);if(absolute.startsWith(reference+path.sep))sourceFiles.push({path:path.relative(reference,absolute).replaceAll('\\','/'),sha256:checksum(await fs.readFile(absolute))});}
const adapterFiles=['upstream-exports.ts','reader-entry.ts','fixtures-entry.ts','adapters/path-policy.ts','adapters/scoped-fs.ts','adapters/scoped-fs-promises.ts','build.mjs'];
const adapters=[];for(const file of adapterFiles)adapters.push({path:`tools/session-history/${file}`,sha256:checksum(await fs.readFile(path.join(here,file)))});
const provenance={repository:'https://github.com/stablyai/orca',release:tag,commit,sourceLicense:'MIT; Copyright (c) 2026 Lovecast Inc.',build:{esbuild:JSON.parse(await fs.readFile(path.join(dependencies,'esbuild/package.json'),'utf8')).version,target:'node24',runtimeDependencies:'Node built-ins only; Electron is optional and detected by upstream'},boundary:['Complete released Session History discovery/parsers, query engine, SQLite store/index pass, prompt/subagent readers and shell-specific resume builders','Host-owned background worker replaces Orca RPC/settings/daemon lifecycle','Filesystem policy guards transcript and metadata reads, including SQLite worker inheritance','Foreign SQLite reader is located next to bundled engine and only dispatches session-reader operations','Filesystem notifications and explicit refresh replace the upstream fixed index timer; no idle recurring scan'],dependencies:licenses,adapters,sourceFiles,patches:[...new Map(patches.map(p=>[JSON.stringify(p),p])).values()].sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))),outputs:[...files].map(([file,bytes])=>({path:file,sha256:checksum(bytes),bytes:bytes.length})).sort((a,b)=>a.path.localeCompare(b.path))};
files.set(`${output}/provenance.json`,Buffer.from(JSON.stringify(provenance,null,2)+'\n'));
let changed=0;for(const[file,bytes]of files){const absolute=path.join(repo,file);if(process.argv.includes('--check')){const existing=await fs.readFile(absolute).catch(()=>null);if(!existing||!existing.equals(Buffer.from(bytes))){changed++;process.stderr.write(`Out of date: ${file}\n`);}}else{await fs.mkdir(path.dirname(absolute),{recursive:true});await fs.writeFile(absolute,bytes);}}
if(changed)process.exitCode=1;else process.stdout.write(`${process.argv.includes('--check')?'Verified':'Built'} ${files.size} files from Orca ${tag} (${sourceFiles.length} source inputs)\n`);
