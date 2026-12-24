import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root=path.resolve(fileURLToPath(new URL('..',import.meta.url)));
const read=(rel)=>fs.readFileSync(path.join(root,rel),'utf8');
const manifest=JSON.parse(read('extension/manifest.json'));
const organizer=read('extension/src/chat-organizer.js');
const background=read('extension/background.js');
const vaultHtml=read('extension/chat-vault.html');
const vaultJs=read('extension/chat-vault.js');
const sideHtml=read('extension/sidepanel.html');
const sideJs=read('extension/sidepanel.js');

const script=manifest.content_scripts.find((entry)=>entry.js?.includes('src/chat-organizer.js'));
assert.ok(script,'ChatGPT organizer registration is required');
assert.deepEqual(script.js.slice(-3),['src/project-identity-core.js','src/chat-vault-core.js','src/chat-organizer.js']);
for(const token of ['PC_CHAT_ORGANIZER_CONTEXT','PC_CHAT_ORGANIZER_PROJECT_SET','PC_ORG_CHAT_PATCH','contextmenu','role','menuitem','iconMode','showProjectBadges','sameFamily','Open in Command Center','Favorite in Constellation','Pin in Constellation','Smart project matching']) assert.ok(organizer.includes(token),`organizer missing ${token}`);
assert.doesNotMatch(organizer,/\bfetch\s*\(/,'sidebar project QOL must not fetch provider data itself');
assert.doesNotMatch(organizer,/setInterval\s*\(/,'sidebar project QOL must remain event/queue driven');
for(const token of ['chatOrganizerContext','chatOrganizerProjectSet','PC_CHAT_ORGANIZER_PROJECT_SET','PC_CHAT_VAULT_OPEN']) assert.ok(background.includes(token),`background missing ${token}`);
for(const token of ['projectIdentityPreview','projectVectorPalette','projectIconInput','project-identity-core.js']) assert.ok(vaultHtml.includes(token),`Command Center project settings missing ${token}`);
for(const token of ['paintProjectIcon','projectDisplayIcon','projectIdentity.semanticIcon','project.icon = icon']) assert.ok(vaultJs.includes(token),`Command Center identity behavior missing ${token}`);
for(const token of ['quickProjectVectorIcon','quickProjectVectorPalette']) assert.ok(sideHtml.includes(token),`side panel project creator missing ${token}`);
for(const token of ['projectIdentity.VECTOR_KEYS','quickProjectIconManual','paintProjectIcon']) assert.ok(sideJs.includes(token),`side panel vector project identity missing ${token}`);

// Exercise the actual pure choice renderer without registering the provider-page listeners.
const sandbox={};
vm.createContext(sandbox);
vm.runInContext(read('extension/src/project-identity-core.js'),sandbox);
const renderer=organizer.match(/  function projectChoiceMarkup\(context, currentId\) \{[\s\S]*?\n  \}/)?.[0];
assert.ok(renderer,'project choice renderer must be present');
const renderChoices=vm.runInContext(`const projectIdentity=globalThis.ProjectConstellationProjectIdentity; ${renderer}; projectChoiceMarkup;`,sandbox);
const project={id:'p&quot;&',name:'A <tag> & B',icon:'<tag>&',color:'#45bd8c'};
const choices=renderChoices({projects:[project],suggestions:[{project,fingerprint:'f&quot;&',score:.75,reason:'A <tag> & B'}]},project.id);
assert.ok(!choices.suggestions.includes('<tag>'),'custom icon text must never become markup');
assert.ok(choices.options.includes('value="p&amp;quot;&amp;" selected'));
assert.ok(choices.options.includes('A &lt;tag&gt; &amp; B'));
assert.ok(choices.suggestions.includes('data-assign-project="p&amp;quot;&amp;"'));
assert.ok(choices.suggestions.includes('data-fingerprint="f&amp;quot;&amp;"'));
assert.ok(choices.suggestions.includes('<span class="pc-suggestion-icon">&lt;tag&gt;&amp;</span>'));
assert.ok(choices.suggestions.includes('75% match - A &lt;tag&gt; &amp; B'));
const vector=renderChoices({suggestions:[{project:{id:'vector',name:'Vector',icon:'pc:folder'},score:1}]},'');
assert.ok(vector.suggestions.includes('<svg'),'built-in vector icon rendering is preserved');
const glyph=renderChoices({suggestions:[{project:{id:'glyph',name:'Glyph',icon:'⭐'},score:1}]},'');
assert.ok(glyph.suggestions.includes('<span class="pc-suggestion-icon">⭐</span>'),'ordinary custom glyph rendering is preserved');

console.log('chat-organizer-project-qol.test.mjs: PASS');
