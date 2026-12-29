// The lorebook and the Cast tab disagree: notices, choices, and what never changes by itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import {host} from './host.mjs';
import {conflictsDue,conflictRequest,applyConflicts} from '../conflicts.js';

const pause=()=>new Promise(r=>setTimeout(r,30));
const plan=JSON.stringify({theme:'Tides',question:'',scene:'The steps.',cast:[],world:[],offstage:[],plans:[],participants:[],wants:{},reviewAfter:2});
const people=[{name:'Mira',description:'Mira is 23.',data:{extensions:{world:'Harbour'}}},{name:'Tomas',description:'Tomas is 21.',data:{extensions:{world:'Pilots'}}}];
const book=()=>({Harbour:{entries:{0:{uid:0,key:['harbour'],comment:'Harbour',content:'A cold place with nine boats.'},1:{uid:1,key:['Mira'],comment:'Mira',content:'{{char}} keeps the light.'}}},
    Pilots:{entries:{4:{uid:4,key:['Tomas','pilot'],comment:'Tomas',content:'The youngest pilot, 21 years old. He rows well. SECRET debt.'},5:{uid:5,key:['old'],comment:'Off',content:'Tomas is 12.',disable:true}}}});
const claim={name:'Tomas',field:'age',entry:1,quote:'The youngest pilot, 21 years old.',lore:'21',problem:'Cast says 40, the entry says 21.',fixed:'A seasoned pilot, 40 years old.'};
async function start({answer=q=>q.profiles.some(p=>p.name==='Tomas'&&p.age==='40')?[{...claim,entry:q.entries.find(e=>/youngest pilot/.test(e.text))?.entry}]:[],books=book(),...o}={}) {
    const asked=[],told=[];
    globalThis.toastr={info:text=>told.push(text)};
    const h=await host({characters:structuredClone(people),members:true,books,director:m=>{
        const s=m[0].content,q=()=>JSON.parse(m[1].content);
        if(/^DIRECTOR_V3_PROFILES\nRead/.test(s))return JSON.stringify({people:q().cards.map(c=>({card:c.card,name:c.name,age:c.name==='Mira'?'23':'21',core:'calm'}))});
        if(/^DIRECTOR_V3_PROFILES/.test(s))return JSON.stringify({people:[]});
        if(/^DIRECTOR_V3_CONFLICTS/.test(s)){asked.push(q());const a=answer(q());if(a instanceof Error)throw a;return JSON.stringify({conflicts:a});}
        if(/^DIRECTOR_V3_LOREBOOK/.test(s))return '{"entries":[],"changes":[]}';
        return plan;
    },speaker:(p,who)=>who.name+' nods.',...o});
    const say=async t=>{await h.say(t);await pause();await pause();};
    const open=()=>h.view().items.filter(x=>x.kind==='conflict').flatMap(x=>x.parts);
    const age=async v=>{await h.action('amend',{name:'Tomas',field:'age',value:v});};
    return {h,asked,told,say,open,age};
}
test('a changed age is compared with the entry about that person, once, and the player is told',async()=>{
    const {h,asked,told,say,open,age}=await start();
    await h.on();await say('Hello.');
    assert.equal(asked.length,1,'both people have an entry, so they are compared after the first reading');
    assert.ok(!JSON.stringify(asked[0]).includes('nine boats'),'entries about nobody stay out');
    assert.ok(!JSON.stringify(asked[0]).includes('is 12'),'so do disabled ones');
    assert.match(JSON.stringify(asked[0]),/Mira keeps the light/);
    await say('I wait.');assert.equal(asked.length,1,'nothing changed');
    await age('40');await say('I sit.');
    assert.equal(asked.length,2);
    assert.deepEqual(asked[1].profiles.map(p=>p.name),['Tomas']);
    assert.deepEqual(open().map(x=>[x.title,x.cast,x.quote,x.lore,x.editable]),[['Tomas · Age','40',claim.quote,'21',true]]);
    assert.equal(told.length,1);assert.match(told[0],/disagree about Tomas/);assert.doesNotMatch(told[0],/SECRET|21/);
    await say('I look.');await say('I nod.');
    assert.equal(asked.length,2);assert.equal(told.length,1);
    assert.equal(h.books.Pilots.entries[4].content,book().Pilots.entries[4].content,'the book is untouched');
});
test('until then Cast wins for both models',async()=>{
    const {h,say,age}=await start();
    await h.on();await say('Hello.');await age('40');await say('Tomas, come here!');
    assert.match(h.direction(),/Where a card or lorebook says otherwise, this is right.*Tomas · age 40/s);
    assert.ok(h.log.director.some(m=>/outrank cards and the lorebook/.test(m[0].content)));
});
test('keeping Cast changes only the copy, only the quoted words, and can be undone',async()=>{
    const {h,say,open,age}=await start();
    await h.on();await say('Hello.');
    await age('40');await say('I sit.');
    const [item]=open();assert.equal(item.editable,true);
    await h.action('decide',{key:item.key,choice:'cast',text:'A grey pilot of 40.'});
    const copy=()=>Object.values(Object.entries(h.books).find(([n])=>/^Director · /.test(n))[1].entries).find(e=>/rows well/.test(e.content)).content;
    assert.equal(copy(),'A grey pilot of 40. He rows well. SECRET debt.');
    assert.equal(h.books.Pilots.entries[4].content,book().Pilots.entries[4].content);
    assert.deepEqual(open(),[]);
    await h.swipe();await pause();
    assert.match(copy(),/^A grey pilot/,'another swipe keeps what holds for the whole chat');
    await h.action('lorebook',{do:'undo',id:h.view().lorebook().changes[0].id});
    assert.match(copy(),/^The youngest pilot/);
    await say('I wait.');
    assert.equal(open().length,1,'the difference is back, and so is the notice');
});
test('the lorebook can win, both can stand, and a settled difference goes away by itself',async()=>{
    const {h,asked,say,open,age}=await start();
    await h.on();await say('Hello.');await age('40');await say('I sit.');
    await h.action('decide',{key:open()[0].key,choice:'lore'});
    assert.equal(h.view().people().find(p=>p.name==='Tomas').profile.age.value,'21');
    assert.deepEqual(open(),[]);
    await age('40');await say('I stand.');
    assert.equal(open().length,1);
    await h.action('decide',{key:open()[0].key,choice:'fine'});
    assert.deepEqual(open(),[]);
    await h.action('compareLore');
    assert.deepEqual(open(),[],'a decision about the same words stands');
    const n=asked.length;
    await age('39');await age('40');await say('I look.');
    assert.equal(asked.length,n,'back to what was compared');
    const b=await start();
    await b.h.on();await b.say('Hello.');await b.age('40');await b.say('I sit.');
    assert.equal(b.open().length,1);
    await b.age('21');
    assert.deepEqual(b.open(),[]);
});
test('invented quotes, strangers and macros are dropped. A failure changes nothing',async()=>{
    const bad=[{...claim,quote:'He is a child of 12.'},{...claim,name:'Bram'},{...claim,entry:9},{...claim,field:'voice'},{...claim,fixed:'{{setvar::x}}'}];
    const {h,say,open,age}=await start({answer:q=>q.profiles.length===1?bad:[]});
    await h.on();await say('Hello.');await age('40');await say('I sit.');
    assert.deepEqual(open().map(x=>x.fixed),['']);
    const f=await start({answer:()=>Error('offline')});
    await f.h.on();await f.say('Hello.');await f.say('I wait.');
    assert.deepEqual(f.open(),[]);assert.equal(f.h.view().error,'');assert.deepEqual(f.told,[]);
});
test('two people with a tie are asked about directly, and an echo of Cast is no lorebook version',()=>{
    const pos={keys:['0'],cards:[],people:[],persona:{name:'Guest'},members:[]};
    const d={profiles:[['Tomas','ties',"Mira's teacher"],['Mira','age','23']].map(([name,field,value])=>({at:'0',name,field,value,by:'you'}))};
    const entries=[{title:'Mira',keys:[],content:'Mira keeps the light.'},{title:'School',keys:[],content:'Tomas and Mira never met before.'}];
    const batch=conflictRequest(conflictsDue(d,pos,entries)),sent=JSON.parse(batch.messages[1].content);
    assert.equal(sent.pairs.length,1);
    assert.deepEqual([sent.pairs[0].name,sent.pairs[0].with,sent.pairs[0].entries.map(i=>sent.entries[i-1].title)],['Tomas','Mira',['School']]);
    const [found]=applyConflicts(d,batch,JSON.stringify({conflicts:[{name:'Tomas',field:'ties',entry:sent.pairs[0].entries[0],quote:'never met before',lore:"Mira's teacher",problem:'p',fixed:'have known each other for years'}]}));
    assert.equal(found.lore,'');assert.equal(found.fixed,'have known each other for years');
    d.profiles.shift();
    assert.equal(JSON.parse(conflictRequest(conflictsDue(d,pos,entries,true)).messages[1].content).pairs,undefined);
});
test('a large lorebook is compared in parts and a long entry near the name',()=>{
    const names=Array.from({length:20},(_,i)=>'Person'+String.fromCharCode(65+i));
    const pos={keys:['0'],cards:[],people:[],persona:{name:'Guest'},members:[]};
    const d={profiles:names.map(name=>({at:'0',name,field:'age',value:'30',by:'you'}))};
    const entries=names.map((n,i)=>({uid:i,title:n,keys:[],content:'x '.repeat(3000)+n+' is 20. '+'y '.repeat(3000)}));
    let due=conflictsDue(d,pos,entries), rounds=0;
    assert.equal(due.length,20);
    while(due.length){
        const batch=conflictRequest(due),sent=JSON.parse(batch.messages[1].content);
        assert.ok(batch.messages[1].content.length<21000);
        assert.ok(sent.entries.every(e=>/ is 20\. /.test(e.text)));
        applyConflicts(d,batch,'{"conflicts":[]}');
        due=conflictsDue(d,pos,entries);rounds++;
    }
    assert.equal(rounds,2);
});
