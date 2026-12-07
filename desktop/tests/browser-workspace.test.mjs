import test from 'node:test';
import assert from 'node:assert/strict';
import workspace from '../electron/browser-workspace.cjs';
const { ORIGINAL, normalize, mutation, partition, paneBounds, allowNavigation }=workspace;
const create=(name,provider='chatgpt')=>({action:'create',name,provider});

test('default upgrade does not replace the existing session',()=>{
 assert.deepEqual(normalize(),{profiles:[],left:ORIGINAL,right:null,focus:'left',splitSize:'equal'});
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
  {profiles:[],left:ORIGINAL,right:null,focus:'left',splitSize:'equal'});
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

test('split size persists independently from accounts, focus and swapping',()=>{
 const saved=mutation(undefined,create('Studio'));
 const split=mutation(saved,{action:'select',side:'right',id:ORIGINAL});
 const wide=mutation(split,{action:'resize',size:'right'});
 assert.deepEqual(wide,{...split,splitSize:'right'});
 assert.equal(normalize(JSON.parse(JSON.stringify(wide))).splitSize,'right');
 assert.equal(mutation(wide,{action:'swap'}).splitSize,'right');
 assert.equal(mutation(wide,{action:'single'}).splitSize,'right');
 assert.equal(normalize({...wide,splitSize:'constructor'}).splitSize,'equal');
 for (const size of ['constructor', {}, NaN]) assert.throws(()=>mutation(split,{action:'resize',size}),/split size/);
 assert.throws(()=>mutation(saved,{action:'resize',size:'right'}),/split size/);
});

test('each layout fits the host pixel bounds without overlap or clipping',()=>{
 for (const width of [1,2,9,519,520,700,827,920,1301,3440]) {
  const box={x:72,y:56,width,height:600};
  const bounds=['left','equal','right'].map(size=>paneBounds(box,true,size));
  for (const {left,right} of bounds) {
   assert.equal(left.x,box.x);
   assert.ok(left.x+left.width <= right.x);
   assert.equal(right.x+right.width,box.x+width);
   if (width >= 528) assert.ok(left.width>=260 && right.width>=260);
  }
  if (width>=827) {
   assert.ok(bounds[0].left.width>bounds[1].left.width);
   assert.ok(bounds[2].right.width>bounds[1].right.width);
  }
 }
});
