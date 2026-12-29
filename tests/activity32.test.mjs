// Always read, or only when named: the Director keeps this up to date, and a reset
// goes through every entry instead of copying it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {start} from './cast-host.mjs';
import {emptyLore,emptyBook,render,lingers,ALWAYS} from '../book.js';
import {applyChronicle,applyMemory,chronicleRequest,memoryRequest} from '../chronicle.js';

const people=['Agnes Holt','Rowan'];
function world(list,replies=['Agnes wipes the bar of the inn.','The inn is quiet.']) {
    const lore=emptyLore('B','t','o'), book=emptyBook();
    lore.changes=list.map(([title,text,o={}],i)=>({id:'a'+i,op:'add',by:'story',at:'0',uid:i+1,entry:{comment:title,content:text,key:o.key??[title.toLowerCase()],constant:!!o.always,disable:!!o.off}}));
    lore.next=list.length+1;
    const chat=replies.map(mes=>({name:'Kettle',mes})), keys=['0',...chat.map((_,i)=>String(i+1))], pos={keys,at:keys.at(-1),cards:[],persona:{name:'Rowan'}}, c={chat};
    render(book,lore,keys);
    let n=0;const o={id:()=>'n'+n++,people};
    const view=()=>{render(book,lore,keys);return Object.fromEntries(Object.values(book.entries).map(e=>[e.comment,(e.disable?'off':e.constant?'always':'named')+' · '+e.content]));};
    return {lore,book,c,pos,view,update:changes=>applyChronicle(c,pos,lore,book,JSON.stringify({changes}),o),
        rewrite:answer=>applyMemory(pos,lore,book,JSON.stringify(answer),{...o,memory:{length:chat.length,missing:[]}})};
}
test('an update can make an entry always read, or take that back, without a quote',()=>{
    const w=world([['Inn','The inn.'],['Toll','The toll.',{always:true}],['Agnes Holt','She runs it.'],['Law','The law.',{always:true}]]);
    w.lore.locks=[4];
    const done=w.update([{op:'always',entry:1},{op:'named',entry:2},{op:'always',entry:3},{op:'named',entry:4},{op:'always',entry:99}]);
    assert.deepEqual(w.view(),{Inn:'always · The inn.',Toll:'named · The toll.','Agnes Holt':'named · She runs it.',Law:'always · The law.'},'no person, and nothing the player locked');
    assert.equal(done.length,2);
    done[0].undone=true;assert.equal(w.view().Toll,'always · The toll.');
    assert.equal(w.update([{op:'named',entry:2}]).length,0,'what the player took back stays so');
});
test('four at most are always read, and one taken back makes room at once',()=>{
    const w=world([...Array.from({length:ALWAYS},(_,i)=>['W'+i,'World '+i,{always:true}]),['Inn','The inn.'],['Bare','No word.',{always:true,key:[]}]]);
    w.update([{op:'always',entry:5}]);assert.match(w.view().Inn,/^named/);
    w.update([{op:'always',entry:5},{op:'named',entry:1},{op:'named',entry:2},{op:'named',entry:6}]);
    assert.match(w.view().Inn,/^always/);assert.match(w.view().Bare,/^always/,'nothing could call it up otherwise');
});
test('the model sees how alive each entry is',()=>{
    const w=world([['Inn','The inn.'],['Toll','The toll.',{always:true}]]), d={lore:w.lore};
    for(const m of [chronicleRequest(w.c,w.pos,d,w.book,{}),memoryRequest(w.c,w.pos,w.book,{memory:{history:'x',places:[],things:[]},people})]){
        const q=JSON.parse(m[1].content).entries;
        assert.deepEqual(q.map(e=>[e.title,e.always,e.named]).sort(),[['Inn',false,'2 of 2'],['Toll',true,'0 of 2']]);
    }
});
test('a rewrite replaces, joins, keeps, adds and sets the activity, and each step can be undone',()=>{
    const w=world([['Inn','Run-down.'],['Toll','The toll doubled.',{always:true}],['Cellar','Salt is hidden. She does not know.'],['Salt','Untaxed.',{key:['salt']}],['Agnes Holt','Runs the inn.',{key:['Agnes']}],['Fair','In three days.'],['Quiet','Forgotten by the model.'],['Old','Back again soon.',{off:true}]]);
    const sum=w.rewrite({entries:[{from:[1],title:'The Kettle Inn',keys:['kettle'],always:true,text:'The roof is mended and the sign hangs.'},
        {from:[3,4],title:'The salt',keys:['cellar'],always:false,text:'Untaxed salt is in the cellar. Everyone in the house knows.'},
        {from:['5'],title:'Agnes, owner',keys:['Agnes'],always:true,text:'Agnes Holt runs the inn and pays no toll.'},
        {from:[],kind:'group',title:'Corvin’s men',keys:['Corvin'],always:false,text:'Three men who hunt debtors in the lane.'},
        {from:[],kind:'person',title:'Rowan',keys:['Rowan'],text:'He is the player character here.'},{from:[1],title:'Again',text:'A second try at the same entry.'},{from:[8],title:'Old',text:'It is open again since spring.'},{from:[2],text:'x'}],
        same:[{entry:2,always:false}],off:[6]});
    assert.deepEqual(w.view(),{'The Kettle Inn':'always · The roof is mended and the sign hangs.',Toll:'named · The toll doubled.','The salt':'named · Untaxed salt is in the cellar. Everyone in the house knows.',
        Salt:'off · Untaxed.','Agnes Holt':'named · Agnes Holt runs the inn and pays no toll.',Fair:'off · In three days.',Quiet:'named · Forgotten by the model.',Old:'named · It is open again since spring.','Corvin’s men':'named · Three men who hunt debtors in the lane.'});
    assert.deepEqual(sum,{rewritten:4,added:1,off:2,levels:2});
    const salt=w.book.entries[3].key;assert.ok(salt.includes('cellar')&&salt.includes('salt'));assert.deepEqual(w.book.entries[5].key,['Agnes']);
    w.lore.changes.filter(ch=>ch.memory).forEach(ch=>{ch.undone=true;});
    assert.equal(w.view().Inn,'named · Run-down.');assert.equal(w.view().Toll,'always · The toll doubled.');assert.equal(w.view().Salt,'named · Untaxed.');
});
test('an answer without a lorebook changes nothing',()=>{
    const w=world([['Inn','The inn.']]), before=JSON.stringify(w.lore);
    for(const a of [{},{changes:[]},{entries:'x'}])assert.throws(()=>w.rewrite(a));
    assert.equal(JSON.stringify(w.lore),before);
    w.rewrite({entries:[null,{from:[1],text:'{{char}} breaks it all.'}],same:null,off:'x'});assert.equal(w.view().Inn,'named · The inn.');
});
test('what the player chose stays, and takes none of the Director’s four places',()=>{
    const w=world([...Array.from({length:ALWAYS},(_,i)=>['W'+i,'World '+i,{always:true}]),['Inn','The inn.'],['Toll','The toll.']]);
    w.lore.changes.push({id:'y',at:'0',by:'you',op:'set',uid:1,fields:{constant:true,sticky:null}},{id:'z',at:'0',by:'you',op:'set',uid:6,fields:{constant:false,sticky:4}});w.view();
    w.update([{op:'named',entry:1},{op:'always',entry:6},{op:'always',entry:5}]);
    assert.match(w.view().W0,/^always/);assert.match(w.view().Toll,/^named/);assert.match(w.view().Inn,/^always/);
});
test('every way an entry can be active is one choice, and can be undone',async()=>{
    const s=await start();await s.h.on();await s.say('a');
    const entry=()=>s.h.view().lorebook().entries.find(e=>e.title==='Pump'), pick=level=>s.h.action('lorebook',{do:'level',uid:entry().uid,level});
    await s.h.action('lorebook',{do:'add',fields:{title:'Pump',text:'The pump is dry.',keys:'pump',level:'stays'}});
    assert.equal(entry().level,'stays');assert.equal(entry().stay,4);
    for(const level of ['always','named','off','stays','off','always'])  {await pick(level);assert.equal(entry().level,level);}
    const n=s.h.data().lore.changes.length;await pick('always');assert.equal(s.h.data().lore.changes.length,n,'the same choice changes nothing');
    const last=s.h.data().lore.changes.at(-1);await s.h.action('lorebook',{do:'undo',id:last.id});assert.equal(entry().level,'stays');
    await pick('always');await s.h.action('lorebook',{do:'edit',uid:entry().uid,fields:{keys:''}});
    await pick('named');assert.equal(entry().level,'always');assert.match(s.h.view().error,/trigger word/);
});
test('an entry that stays does so through messages the Book hides, and then rests',()=>{
    const line=(mes,hidden)=>({name:'K',mes,...(hidden?{is_system:true,extra:{bbs_hidden:true}}:{})});
    const after=n=>[line('The Pump creaks.',true),...Array.from({length:n},(_,i)=>line('Rain falls.',i<n-2))], e={key:['pump'],sticky:4};
    assert.deepEqual([0,3,5,6].map(n=>lingers(e,after(n))),[true,true,true,false]);
    assert.equal(lingers({...e,sticky:null},after(1)),false);assert.equal(lingers({...e,constant:true},after(1)),false);
    assert.equal(lingers({...e,matchWholeWords:true},[line('A pumpkin rolls by.')]),false);assert.equal(lingers({...e,key:['/pu(m|n)p/i','(']},after(1)),true);
    assert.equal(lingers({...e,key:['','(']},after(1)),false);assert.equal(lingers({...e,keysecondary:['water']},after(1)),false,'only what is simple to judge');
});
test('an update reads hidden messages from the Book’s memory, and may quote it',()=>{
    const w=world([['Bridge','The bridge stands.']],Array.from({length:14},(_,i)=>'Reply '+i+(i===2?'. The bridge fell in the night.':'.')));
    w.c.chat.slice(0,-3).forEach(m=>{m.is_system=true;m.extra={bbs_hidden:true};});
    const history='The bridge collapsed into the river.\nA ferryman took over.', d={lore:w.lore};
    const [sys,user]=chronicleRequest(w.c,w.pos,d,w.book,{history}), q=JSON.parse(user.content);
    assert.deepEqual(q.messages.map(m=>m.number),[11,12,13]);assert.equal(q.earlier,history);assert.match(sys.content,/earlier is what is remembered/);
    assert.equal(q.entries[0].title,'Bridge','memory calls entries up too');
    assert.equal(JSON.parse(chronicleRequest(w.c,w.pos,d,w.book,{})[1].content).messages.length,14,'without a memory the messages themselves are read');
    const go=(proof,history)=>applyChronicle(w.c,w.pos,w.lore,w.book,JSON.stringify({changes:[{op:'edit',entry:1,find:'stands',put:'is gone',proof}]}),{id:()=>'q'+proof.length,people:[],history});
    assert.equal(go('The bridge collapsed into the sea',history).length,0);assert.equal(go('The bridge collapsed into the river').length,0);
    const [ch]=go('The bridge collapsed into the river',history);assert.equal(ch.memory,true);assert.equal(ch.at,w.pos.keys.at(-2));assert.equal(w.view().Bridge,'named · The bridge is gone.');
});
