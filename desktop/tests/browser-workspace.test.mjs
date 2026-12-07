import test from 'node:test';
import assert from 'node:assert/strict';
import workspace from '../electron/browser-workspace.cjs';
const { ORIGINAL, normalize, mutation, partition, paneBounds, allowNavigation }=workspace;
const create=(name,provider='chatgpt')=>({action:'create',name,provider});

test('default upgrade does not replace the existing session',()=>{
 assert.deepEqual(normalize(),{profiles:[],left:ORIGINAL,right:null,focus:'left'});
 assert.throws(()=>partition(ORIGINAL), /Unknown isolated/);
});

test('two named accounts for the same site retain different permanent partitions',()=>{
 const a=mutation(undefined,create('Personal'));
 const b=mutation(a,create('Work'));
 const [personal,work]=b.profiles;
 assert.notEqual(partition(personal.id),partition(work.id));
 assert.match(partition(work.id),/^persist:constellation-browser-/);
 const split=mutation(b,{action:'select',side:'right',id:personal.id});
 assert.deepEqual([split.left,split.right,split.focus],[work.id,personal.id,'right']);
 const swapped=mutation(split,{action:'swap'});
 assert.deepEqual([swapped.left,swapped.right,swapped.focus],[personal.id,work.id,'left']);
 assert.deepEqual(normalize(JSON.parse(JSON.stringify(swapped))),swapped);
 const renamed=mutation(swapped,{action:'rename',id:work.id,name:'Studio'});
 assert.equal(partition(renamed.profiles[1].id),partition(work.id));
 assert.equal(renamed.profiles[1].name,'Studio');
 assert.equal(mutation(swapped,{action:'single'}).left,personal.id);
});

test('only known profile IDs may move into panes; duplicate IDs swap rather than alias',()=>{
 const a=mutation(undefined,create('Studio','claude'));
 const split=mutation(a,{action:'select',side:'right',id:ORIGINAL});
 const swapped=mutation(split,{action:'select',side:'left',id:ORIGINAL});
 assert.deepEqual([swapped.left,swapped.right],[ORIGINAL,a.profiles[0].id]);
 assert.throws(()=>mutation(a,{action:'select',side:'left',id:'persist:constellation-chatgpt'}),/Unknown/);
 assert.throws(()=>mutation(a,create('Unknown','constructor')),/supported/);
 assert.deepEqual(normalize({profiles:[{id:ORIGINAL,name:'spoof',provider:'chatgpt'}],right:ORIGINAL}),
  {profiles:[],left:ORIGINAL,right:null,focus:'left'});
});

test('panes never overlap; local and non-HTTPS navigation is rejected',()=>{
 const box={x:72,y:56,width:740,height:600};
 const bounds=paneBounds(box,true);
 assert.equal(bounds.left.y,104);
 assert.equal(bounds.right.x,bounds.left.x+bounds.left.width+8);
 assert.equal(bounds.right.x+bounds.right.width,box.x+box.width);
 assert.equal(paneBounds(box,false).right,null);
 for(const url of ['file:///C:/private','javascript:alert(1)','data:text/html,no','http://127.0.0.1:47721','https://user:pass@example.test/'])
  assert.equal(allowNavigation(url),false);
 assert.equal(allowNavigation('https://accounts.google.com/'),true);
});
