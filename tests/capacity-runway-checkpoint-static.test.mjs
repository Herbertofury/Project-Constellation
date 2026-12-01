import assert from 'node:assert/strict';
import fs from 'node:fs';
await import('../extension/src/approval-continuity-core.js');
const approval=globalThis.ProjectConstellationApprovalContinuity;

const health=fs.readFileSync(new URL('../extension/src/health-core.js',import.meta.url),'utf8');
const content=fs.readFileSync(new URL('../extension/src/content.js',import.meta.url),'utf8');
const background=fs.readFileSync(new URL('../extension/background.js',import.meta.url),'utf8');
const home=fs.readFileSync(new URL('../extension/home.js',import.meta.url),'utf8');
const homeHtml=fs.readFileSync(new URL('../extension/home.html',import.meta.url),'utf8');

for(const token of ['capacityCloseoutReserveTurns','capacityCloseoutReserveChars','effectiveHandoffTurns','closeout reserve protected']) assert.ok(health.includes(token),`missing runway reserve behavior: ${token}`);
assert.match(content,/maybeCheckpointCapacity\(snapshot\)/,'live health must schedule a checkpoint when runway escalates');
assert.match(content,/PC_CHECKPOINT_CHAT_RUNWAY/,'the content monitor must call the local checkpoint route');
assert.match(background,/case 'PC_CHECKPOINT_CHAT_RUNWAY'/,'the background router must expose the local checkpoint route');
assert.match(background,/capacityRunwayCheckpointInFlight/,'concurrent checkpoint attempts must be coalesced per chat');
assert.match(background,/localOnly:true/,'automatic checkpoints must not block on Drive synchronization');
assert.match(background,/no-material-capacity-growth/,'unchanged capacity evidence must not create duplicate checkpoints');
assert.match(home,/runwayCheckpointId/,'chat health details must surface the saved closeout checkpoint');
assert.match(home,/Local closeout checkpoint saved/,'users must see that the checkpoint is local-only, with freshness and capacity stage, in chat details');
assert.ok(content.includes('!approvalSettings.enabled || !approvalSettings.acknowledged'),'approval automation must require explicit enablement and acknowledgement');
assert.match(content,/trustedApprovalConnector\(prompt\)/,'only recognized connectors may be auto-approved');
assert.match(content,/approvalContinuity\??\.classify\(/,'the live executor must use the exact-scope classifier');
assert.match(content,/approvalContinuity\.permitted\(approvalSettings/,'the live executor must apply the acknowledged policy');
for(const [connector,name] of [['github','GitHub'],['google-drive','Google Drive']]){
  const prompt=`${name} requests permission to access this conversation.`;
  for(const label of ['Allow for this conversation','Allow for this chat',`Allow ${name} for this conversation`]){
    const grant=approval.classify({connector,prompt,label});
    assert.equal(grant?.scope,'conversation',`${label} must remain scoped to the current conversation`);
    assert.equal(approval.permitted({enabled:true,acknowledged:true},grant),true);
    for(const policy of [{enabled:false,acknowledged:true},{enabled:true,acknowledged:false},{enabled:true},{acknowledged:true}])assert.equal(approval.permitted(policy,grant),false,'both explicit settings are required');
  }
  const once=approval.classify({connector,prompt,label:'Allow once'});
  assert.equal(once?.scope,'once','one-time consent remains distinct');
  assert.equal(approval.permitted({enabled:true,acknowledged:true},once),false,'one-time fallback is off unless separately chosen');
  assert.equal(approval.permitted({enabled:true,acknowledged:true,fallbackAllowOnce:true},once),true);
  for(const label of ['Allow','Always allow','Allow all','Allow for all conversations','Allow for this conversation and future chats'])assert.equal(approval.classify({connector,prompt,label}),null,'broader or ambiguous buttons stay manual');
  for(const broader of ['all repositories','every repository','all files','all data','entire account','administrator access','write access'])assert.equal(approval.classify({connector,prompt:`${prompt} Grant ${broader}.`,label:'Allow for this conversation'}),null,`broader ${broader} stays manual`);
  const mismatched=connector==='github'?'Google Drive':'GitHub';
  assert.equal(approval.classify({connector,prompt,label:`Allow ${mismatched} for this conversation`}),null,'a named control cannot grant a different connector');
}
assert.equal(approval.classify({connector:'unknown',prompt:'Unknown requests permission',label:'Allow for this conversation'}),null);
const approvalStart=content.indexOf('function maybeRunApprovalAutopilot');
const approvalEnd=content.indexOf('function approvalMutationHint',approvalStart);
assert.ok(approvalStart>=0&&approvalEnd>approvalStart&&!content.slice(approvalStart,approvalEnd).includes("provider.id !== 'chatgpt'"),'approval monitoring is not hardcoded to ChatGPT alone');
assert.match(content,/Unknown connector, broader permission or ambiguous scope/,'unknown or broader grants must remain manual');
assert.match(content,/approval-click-unconfirmed/,'an uncertain permission click must stop for manual review instead of retrying');
assert.match(content,/providerDialogClosed:true/,'the provider dialog must close before a scoped approval is reported accepted');
assert.match(homeHtml,/approvalAutoApproveAcknowledged/,'the user must explicitly acknowledge the scoped approval policy');
assert.match(homeHtml,/liveHealthCapacityReserveTurns/,'the closeout reserve must be configurable in the dashboard');
assert.match(home,/capacityCloseoutReserveChars/,'the dashboard must persist the character reserve');
assert.match(home,/enabled&&acknowledged/,'the dashboard must gate trusted autopilot on both controls');
assert.match(home,/fallbackAllowOnce/,'one-time fallback must be configurable');
console.log('capacity-runway-checkpoint-static.test.mjs: PASS');
