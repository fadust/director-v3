// Starting over in one chat: what goes, what stays, and that nothing old creeps back.
import test from 'node:test';
import assert from 'node:assert/strict';
import {host} from './host.mjs';

const pause=()=>new Promise(r=>setTimeout(r,40));
const plan=(o={})=>JSON.stringify({theme:'Tides',question:'',scene:'The steps.',cast:[],world:[],offstage:[],plans:[],participants:[],wants:{},reviewAfter:9,...o});
const entry=(uid,comment,content)=>({uid,comment,content,key:[comment],keysecondary:[],constant:false,disable:false,order:70,position:0});
const START={genre:'',entries:[{kind:'world',title:'The coast',keys:['coast'],every_scene:true,text:'A cold coast that lives from ships. People trust the tide tables more than the council.'}]};
async function begin({card={name:'Mira',description:'Keeps the light.',data:{extensions:{world:'Harbour'}}},metadata={},books={},update=()=>[]}={}) {
    globalThis.toastr={info(){}};
    const seen=[];let hold;
    const h=await host({characters:[card],speaker:()=>'She nods. The bell cracks in two.',
        books:{Harbour:{entries:{0:entry(0,'Inn','The inn stands.'),1:entry(1,'Bell','The bell rings.')}},...books},director:m=>{
        const s=m[0].content;
        if(/LOREBOOK_START/.test(s))return JSON.stringify(START);
        if(/LOREBOOK_UPDATE/.test(s)){const a=()=>JSON.stringify({changes:update(JSON.parse(m[1].content))});return hold?new Promise(r=>{hold=()=>r(a());}):a();}
        if(/PROFILES|CONFLICTS/.test(s))return '{"people":[],"conflicts":[]}';
        if(/_CHAT/.test(s))return JSON.stringify({answer:'Well.',idea:'',action:'discuss'});
        seen.push(JSON.parse(m[1].content));return plan({theme:'Reading '+seen.length});
    }});
    Object.assign(h.state.chatMetadata,metadata);
    await h.on();await h.say('Hi.');await pause();await pause();
    const file=()=>h.books[h.data().lore.name];
    return {h,seen,file,texts:()=>Object.values(file().entries).map(e=>e.content),slow(){hold=()=>{};return ()=>hold();}};
}
test('starting the Director over clears its mind and reads the scene again',async()=>{
    const {h,seen,texts}=await begin();
    await h.action('experience','A quiet harbour');await h.action('genre','sea tale');
    await h.action('guide',{text:'Bring the ferry in.'});await h.action('ask',{text:'How is it?'});
    const d=h.data();
    d.feedback=[{at:h.data().frames.at(-1).at,who:h.data().frames.at(-1).who,kind:'slip',key:'k',content:'x'}];d.decisions=['Now true: x'];d.decided=['essentials'];
    d.profiles=[{at:'0',who:'x',name:'Mira'}];
    const chat=structuredClone(h.state.chat), book=texts(), n=seen.length, old=d.frames.at(-1).id;
    assert.ok(d.messages.length&&d.notes.length);
    await h.action('startOver','director');await h.settle();
    assert.equal(seen.length,n+1,'one new reading');
    assert.ok(!seen.at(-1).previous);assert.ok(!seen.at(-1).guidance);assert.ok(!seen.at(-1).decisions?.length);
    assert.deepEqual([d.notes,d.messages,d.receipts,d.feedback,d.decisions],[[],[],[],[],[]]);
    assert.ok(d.frames.length&&d.frames.every(f=>f.id!==old));
    assert.deepEqual([d.experience.theme,d.genre.text,d.profiles.length,d.decided,h.state.chat,texts()],['A quiet harbour','sea tale',1,['essentials'],chat,book]);
    await h.action('enable',false);
    const m=seen.length;await h.action('startOver','director');
    assert.equal(seen.length,m,'nothing is asked while it is off');assert.deepEqual(d.frames,[]);
});
test('resetting the lorebook brings back what the chat started with',async()=>{
    const {h,file,texts}=await begin({update:q=>[{op:'edit',entry:q.entries.find(e=>e.title==='Bell').entry,find:'rings',put:'is broken',message:1,proof:'The bell cracks in two',sure:true}]});
    const original=structuredClone(h.books.Harbour);
    await h.action('lorebook',{do:'update'});
    await h.action('lorebook',{do:'add',fields:{title:'Boat',text:'A leaking boat.'}});
    assert.deepEqual(texts(),['The inn stands.','The bell is broken.','A leaking boat.']);
    // The inn is deleted in World Info, and its original changes afterwards for the bell.
    delete file().entries[0];dv3Stub.cache.clear();
    await h.emit(h.events.CHAT_CHANGED);await pause();
    assert.deepEqual(texts(),['The bell is broken.','A leaking boat.']);
    const frames=h.data().frames.length;
    await h.action('startOver','lorebook');
    assert.deepEqual(texts(),['The inn stands.','The bell rings.']);
    assert.equal(file().entries[0].order,70);
    assert.deepEqual([h.data().lore.changes,h.data().lore.locks,h.data().lore.asks],[[],[],[]]);
    assert.deepEqual(h.books.Harbour,original);
    assert.equal(h.data().frames.length,frames,'the Director keeps its reading');
    await h.action('lorebook',{do:'update'});
    assert.deepEqual(texts(),['The inn stands.','The bell is broken.'],'the story can be read again');
});
test('entries from an old campaign copy are part of the start, and a bare card gets a new starter world',async()=>{
    const old='V3 Campaign 4f520951-c36f-4c04-b579-28eb787f63f4';
    const a=await begin({card:{name:'Mira',description:'x'},books:{[old]:{entries:{1:entry(1,'Pier','A long pier.')}}},
        metadata:{world_info:old,story_director_v3:{enabled:false,frames:[],notes:[],messages:[],receipts:[],imageKeys:{},campaign:{name:old,token:'1'}}}});
    await a.h.action('lorebook',{do:'edit',uid:1,fields:{text:'A short pier.'}});
    await a.h.action('startOver','lorebook');
    assert.deepEqual(a.texts(),['A long pier.']);
    const b=await begin({card:{name:'Mira',description:'x'}});
    assert.equal(b.texts().length,1);
    await b.h.action('startOver','lorebook');
    assert.deepEqual(b.texts(),[]);
    await b.h.say('And now?');await pause();
    assert.deepEqual(b.texts(),[START.entries[0].text]);
});
test('an update still running cannot write into a lorebook that was just reset',async()=>{
    const {h,texts,slow}=await begin({update:q=>[{op:'edit',entry:q.entries.find(e=>e.title==='Bell').entry,find:'rings',put:'is broken',message:1,proof:'The bell cracks in two',sure:true}]});
    const release=slow(), running=h.action('lorebook',{do:'update'});await pause();
    await h.action('startOver','lorebook');release();await running;await pause();
    assert.deepEqual(texts(),['The inn stands.','The bell rings.']);
    assert.equal(h.view().updating,false);assert.equal(h.view().error,'');
});
/** BaiBai Book with a memory of its own. */
function remember(h,{text='The harbour froze over. The bell cracked and was sold.',missing=[],scenes=[{name:'Pier',path:['Harbour','Pier'],desc:'Iced in'}],items=[{name:'Rope',desc:''},{name:'Tide table',desc:'Everyone swears by it'}]}={}) {
    globalThis.STBaiBaiBook={getHistory:({before})=>({before,text,chat:{id:'chat'},coverage:{missingAiFloors:missing}}),getSnapshot:()=>({scenes,items,npcs:[{name:'NPCSECRET'}]})};
}
async function withMemory(o={},answer) {
    const asked=[];let fail=false;
    const s=await begin(o);
    const get=SillyTavern.getContext, service=get().ConnectionManagerRequestService;
    globalThis.SillyTavern={getContext:()=>({...get(),ConnectionManagerRequestService:{sendRequest:async(...a)=>{
        if(!/LOREBOOK_MEMORY/.test(a[1][0].content.slice(0,40)))return service.sendRequest(...a);
        asked.push(JSON.parse(a[1][1].content));if(fail)throw Error('offline');
        return {content:JSON.stringify(answer(asked.at(-1)))};}}})};
    return {...s,asked,offline(on){fail=on;}};
}
const written=q=>({entries:[{from:[q.entries.find(e=>e.title==='Bell')?.entry],title:'Bell',keys:['bell'],always:false,text:'The bell cracked and was sold.'},
    {from:[],kind:'situation',title:'The freeze',keys:['ice','freeze'],always:true,text:'The harbour is frozen over and no ship leaves.'},{from:[],kind:'group',title:'Mira',keys:['Mira'],text:'She keeps the light at night.'}],same:[],off:[]});
test('a reset writes the lorebook anew from memory and only the newest reply',async()=>{
    try{
        const s=await withMemory({},written), {h,texts,asked}=s;
        await h.say('Second line.');await h.say('Third line.');remember(h);
        await h.action('lorebook',{do:'add',fields:{title:'Boat',text:'A leaking boat.'}});
        await h.action('startOver','lorebook');
        assert.deepEqual(texts(),['The inn stands.','The bell cracked and was sold.','The harbour is frozen over and no ship leaves.'],'no entry about a person');
        assert.equal(asked.length,1);const [q]=asked;
        assert.deepEqual(q.entries.map(e=>e.text),['The inn stands.','The bell rings.'],'your old edits are gone before it reads');
        assert.match(q.memory.history,/harbour froze/);assert.deepEqual(q.memory.places,['Harbour › Pier · Iced in']);assert.deepEqual(q.memory.things,['Tide table · Everyone swears by it']);
        assert.equal(q.latest.length,1);assert.ok(!JSON.stringify(q).includes('Third line')&&!JSON.stringify(q).includes('NPCSECRET'));
        assert.match(h.view().loreNews,/Written from memory · 1 rewritten, 1 new$/);
        // The newest reply is swiped. What memory holds stays, and it can be undone like any change.
        await h.swipe();await pause();
        assert.equal(texts().length,3);
        const freeze=h.view().lorebook().changes.find(x=>x.title==='The freeze');
        await h.action('lorebook',{do:'undo',id:freeze.id});assert.equal(texts().length,2);
        await h.action('startOver','lorebook');assert.equal(texts().length,3,'a second reset starts from the same place');
    }finally{delete globalThis.STBaiBaiBook;}
});
test('the regular updates go on from there, with replies the memory lacks',async()=>{
    try{
        const {h}=await withMemory({},()=>({entries:[]}));
        for(const x of ['a','b','c'])await h.say(x);
        remember(h);await h.action('startOver','lorebook');
        const n=h.state.chat.length;
        assert.equal(parseInt(h.data().lore.runs.at(-1).at),n-1);
        remember(h,{missing:[3,n-1]});await h.action('startOver','lorebook');
        assert.equal(parseInt(h.data().lore.runs.at(-1).at),3);
    }finally{delete globalThis.STBaiBaiBook;}
});
test('a failed writing is tried again, and nothing is asked while the Director is off',async()=>{
    try{
        const s=await withMemory({},written), {h,texts,asked}=s;remember(h);
        s.offline(true);await h.action('startOver','lorebook');
        assert.deepEqual(texts(),['The inn stands.','The bell rings.']);assert.match(h.view().error,/did not work/);
        s.offline(false);
        await h.action('lorebook',{do:'update'});assert.equal(texts().length,3);
        await h.action('enable',false);const n=asked.length;
        await h.action('startOver','lorebook');assert.equal(asked.length,n);assert.equal(texts().length,2);
        await h.on();await h.say('Go on.');await pause();
        assert.equal(asked.length,n+1);assert.equal(texts().length,3);
    }finally{delete globalThis.STBaiBaiBook;}
});
