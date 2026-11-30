import assert from 'node:assert/strict';
import fs from 'node:fs';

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
assert.ok(content.includes('!approvalSettings.enabled || !approvalSettings.acknowledged'),'approval automation must require explicit enablement and acknowledgement');
assert.match(content,/trustedApprovalConnector\(prompt\)/,'only recognized connectors may be auto-approved');
assert.ok(content.includes('allow for this (?:conversation|chat)'),'persistent consent must be scoped to the current conversation');
assert.ok(content.includes('allow once'),'one-time consent must remain a distinct fallback');
assert.match(content,/Unknown connector, broader permission or ambiguous scope/,'unknown or broader grants must remain manual');
assert.match(homeHtml,/approvalAutoApproveAcknowledged/,'the user must explicitly acknowledge the scoped approval policy');
assert.match(homeHtml,/liveHealthCapacityReserveTurns/,'the closeout reserve must be configurable in the dashboard');
assert.match(home,/capacityCloseoutReserveChars/,'the dashboard must persist the character reserve');
assert.match(home,/enabled&&acknowledged/,'the dashboard must gate trusted autopilot on both controls');
assert.match(home,/fallbackAllowOnce/,'one-time fallback must be configurable');
console.log('capacity-runway-checkpoint-static.test.mjs: PASS');
