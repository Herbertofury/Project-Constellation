import test from 'node:test';
import assert from 'node:assert/strict';
import '../extension/src/approval-continuity-core.js';
const core = globalThis.ProjectConstellationApprovalContinuity;
const policy = {enabled:true,acknowledged:true,alwaysAllow:true,fallbackAllowOnce:true};
const intent = {route:'https://chatgpt.com/c/task',connector:'github',epoch:'user-1',requestId:'call-1'};
for (const label of ['Allow for this conversation','Allow GitHub for this conversation','Allow GitHub for this chat']) test(`exact conversation label: ${label}`, () => {
  const grant = core.classify({prompt:'Allow ChatGPT to use GitHub?',label,connector:'github'});
  assert.equal(grant.scope,'conversation'); assert.equal(core.permitted(policy,grant),true);
});
for (const label of ['Allow Google Drive for this conversation','Allow Drive for this chat']) test(`exact Drive label: ${label}`, () => assert.equal(core.classify({prompt:'Permission required to access Google Drive',label,connector:'google-drive'}).scope,'conversation'));
for (const label of ['Always allow','Allow all','Allow GitHub for this conversation and all other chats','Allow Google Drive for this conversation','Allow']) test(`refuse unscoped/mismatched label ${label}`, () => assert.equal(core.classify({prompt:'Allow ChatGPT to use GitHub?',label,connector:'github'}),null));
test('broader grant and unknown connector refused', () => {
  assert.equal(core.classify({prompt:'Allow GitHub full access to all repositories',label:'Allow GitHub for this conversation',connector:'github'}),null);
  assert.equal(core.classify({prompt:'Allow Example',label:'Allow for this conversation',connector:'example'}),null);
});
test('policy requires both settings and separately enabled once', () => {
  const grant={connector:'github',scope:'conversation'};
  assert.equal(core.permitted({...policy,enabled:false},grant),false);
  assert.equal(core.permitted({...policy,acknowledged:false},grant),false);
  assert.equal(core.permitted({...policy,alwaysAllow:false},grant),false);
  assert.equal(core.permitted({enabled:true,acknowledged:true},{scope:'once'}),false);
});
for (const route of ['http://chatgpt.com/c/task','https://evil.test/c/task','https://chatgpt.com:444/c/task','https://u:p@chatgpt.com/c/task','https://chatgpt.com/schedules','https://chatgpt.com/backend-api/c/task']) test(`refuse route ${route}`, () => assert.equal(core.route(route),''));
test('dedup identity survives wording, scope, query and fragment changes', () => {
  assert.equal(core.requestKey(intent),core.requestKey({...intent,route:`${intent.route}?model=other#tail`,prompt:'changed',label:'Allow once',scope:'once'}));
  assert.notEqual(core.requestKey(intent),core.requestKey({...intent,epoch:'user-2'}));
  assert.equal(core.requestKey({...intent,epoch:''}),'');
});
