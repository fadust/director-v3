// The chat's own lorebook: made, swapped in, changed by the story, and never lost.
import test from 'node:test';
import assert from 'node:assert/strict';
import {host} from './host.mjs';
import {cleanKeys,newEntry,emptyLore,emptyBook,render,compile,once,canon,ALWAYS} from '../book.js';

const pause=()=>new Promise(r=>setTimeout(r,40));
const plan=(o={})=>JSON.stringify({theme:'Tides',question:'',scene:'The steps.',cast:[],world:[],offstage:[],plans:[],participants:[],wants:{},reviewAfter:2,...o});
const entry=(uid,comment,content,o={})=>({uid,comment,content,key:[comment],keysecondary:[],constant:false,disable:false,order:100,position:0,...o});
const books=()=>({Harbour:{entries:{0:entry(0,'The inn','The inn stands by the river. {{char}} sleeps upstairs.'),1:entry(1,'Personality','{{char}} is shy.',{constant:true})}},
    Pilots:{entries:{0:entry(0,'Personality','{{char}} is loud.',{constant:true}),7:entry(7,'Skiff','A leaking boat.',{probability:40})}},
    Global:{entries:{0:entry(0,'Moon','Two moons.')}}});
const cards=[{name:'Mira',description:'Keeps the light.',data:{extensions:{world:'Harbour'}}},{name:'Tomas',description:'A pilot.',data:{extensions:{world:'Pilots'}}}];
const START={genre:'harbour drama',entries:[{kind:'place',title:'The steps',keys:['steps'],text:'Worn steps lead to the water. Nobody agrees who should mend the third one, and it costs people their footing.'},
    {kind:'world',title:'The coast',keys:['coast'],every_scene:true,text:'A cold coast that lives from ships. People trust the tide tables more than the council, and gossip travels faster than either.'},
    {kind:'mechanic',title:'Fees',keys:['fee','the'],text:'Guest pays a mooring fee every week to the harbour office and hates it with a passion.'}]};
async function start({changes=()=>[],starter=START,review=()=>plan(),speak=()=>'She nods.',...o}={}) {
    const log={starter:[],update:[],review:[],chat:[]};
    globalThis.toastr={info(){}};
    let n=0;
    const h=await host({characters:structuredClone(cards.slice(0,1)),books:books(),director:m=>{
        const s=m[0].content, q=()=>JSON.parse(m[1].content);
        if(/^DIRECTOR_V3_LOREBOOK_START/.test(s)){log.starter.push(q());if(starter instanceof Error)throw starter;return JSON.stringify(starter);}
        if(/^DIRECTOR_V3_LOREBOOK_UPDATE/.test(s)){log.update.push(q());const a=changes(q(),log.update.length);if(a instanceof Error)throw a;return JSON.stringify({changes:a});}
        if(/^DIRECTOR_V3_(PROFILES|CONFLICTS)/.test(s))return '{"people":[],"conflicts":[]}';
        if(/^DIRECTOR_V3_CHAT/.test(s)){log.chat.push(q());return JSON.stringify(o.chatReply??{answer:'Good night.',idea:'',action:'discuss'});}
        log.review.push(m);return review(log.review.length);
    },speaker:(p,who)=>speak(++n,who),...o});
    const say=async t=>{await h.say(t);await pause();await pause();};
    const file=()=>h.books[h.data().lore.name], texts=()=>Object.values(file().entries).map(e=>e.content);
    /** What SillyTavern would hand to the prompt for the card that speaks. */
    const lists=async(names,chat=h.state.chatMetadata.world_info)=>{
        const load=list=>list.filter(Boolean).flatMap(w=>Object.values(h.books[w]?.entries??{}).map(e=>({...structuredClone(e),world:w})));
        const l={globalLore:load(['Global']),chatLore:load([chat]),characterLore:load(names),personaLore:[]};
        await h.emit(h.events.WORLDINFO_ENTRIES_LOADED,l);return l;
    };
    return {h,log,say,file,texts,lists,book:()=>h.view().lorebook()};
}
test('turning on gives the chat a lorebook of its own, bound to it, and leaves the original alone',async()=>{
    const {h,file,texts,log,say,lists}=await start();
    await h.on();
    assert.match(h.data().lore.name,/^Director · Mira · /);
    assert.equal(h.state.chatMetadata.world_info,h.data().lore.name);
    assert.deepEqual(texts(),['The inn stands by the river. Mira sleeps upstairs.','Mira is shy.']);
    assert.deepEqual(h.books.Harbour,books().Harbour);
    const l=await lists(['Harbour']);
    assert.deepEqual(l.characterLore,[],'the original is out');
    assert.deepEqual(l.globalLore.map(e=>e.content),['Two moons.'],'unrelated books stay');
    assert.deepEqual(l.chatLore.map(e=>e.content),texts());
    assert.ok(l.chatLore.every(e=>!e.dv3 && e.world===h.data().lore.name));
    await say('Hello.');
    assert.equal(log.starter.length,0,'an author’s book is not added to');
    assert.equal(h.view().items.find(x=>x.kind==='essentials')?.kind,'essentials','but offered');
    assert.equal(file().entries[0].order,100);
});
test('a group gets every card’s book. Two people keep two entries, and those who left take theirs along',async()=>{
    const {h,texts,lists,book}=await start({characters:structuredClone(cards),members:true});
    await h.on();
    assert.equal(texts().length,4);
    assert.deepEqual(book().entries.filter(e=>/Personality/.test(e.title)).map(e=>[e.title,e.text]),[['Mira · Personality','Mira is shy.'],['Tomas · Personality','Tomas is loud.']]);
    h.state.characterId=0;
    let l=await lists(['Harbour']);
    assert.ok(l.chatLore.some(e=>e.content==='A leaking boat.' && e.probability===40),'SillyTavern alone would leave this out');
    h.state.groups[0].members.pop();
    l=await lists(['Harbour']);
    assert.ok(!l.chatLore.some(e=>/leaking|loud/.test(e.content)));
    h.state.groups[0].members.push('c1.png');
    l=await lists(['Harbour']);
    assert.ok(l.chatLore.some(e=>/leaking/.test(e.content)));
});
test('a book embedded in the card counts, also when the card names a file that is not there',async()=>{
    const card={name:'Mira',description:'x',data:{extensions:{world:'Never imported'},character_book:{entries:[{keys:['lamp'],name:'Lamp',content:'It never goes out.'}]}}};
    const {h,texts}=await start({characters:[card]});
    await h.on();
    assert.deepEqual(texts(),['It never goes out.']);
});
test('a bare card gets the essentials once, at the first message, without the player in them',async()=>{
    const {h,log,say,book,lists}=await start({characters:[{name:'Mira',description:'Keeps the light.'}]});
    await h.on();
    assert.equal(log.starter.length,0,'first the player sets the scene');
    await h.action('genre','Harbour drama');
    await say('I climb the steps.');
    assert.equal(log.starter.length,1);
    assert.equal(log.starter[0].genre,'Harbour drama');
    assert.deepEqual(book().entries.map(e=>[e.title,e.always,e.origin,e.keys]),[['The coast',true,'start',['coast']],['The steps',false,'start',['steps']]]);
    const l=await lists([]);
    assert.deepEqual(book().entries.map(e=>e.level),['always','stays']);
    assert.deepEqual(l.chatLore.map(e=>[e.constant,e.preventRecursion]),[[true,true],[true,true]],'the steps were just named, so they stay');
    await say('I wait.');await say('I look.');
    assert.equal(log.starter.length,1);
    assert.equal(h.data().genre.text,'Harbour drama');
});
test('without a genre the reading of the card is used until the player writes one',async()=>{
    const {h,say,log}=await start({characters:[{name:'Mira',description:'x'}]});
    await h.on();await say('Hi.');await say('Hm.');
    assert.match(h.direction(),/\[Genre of this story: harbour drama ·/);
    await h.action('genre','Slow comedy');await say('Ha.');
    assert.match(h.direction(),/Genre of this story: Slow comedy/);
    assert.equal(JSON.parse(log.review.at(-1)[1].content).genre,'Slow comedy');
});
const burn=q=>q.messages.some(m=>/burned to the ground/.test(m.text))?[{op:'edit',entry:0,find:'stands by the river',put:'is a black ruin by the river',message:q.messages.find(m=>/burned/.test(m.text)).number,proof:'burned to the ground',sure:true}]:[];
test('the story changes the copy with proof, a swipe takes it back, Undo too',async()=>{
    const {h,log,say,texts,book}=await start({changes:burn,review:n=>plan({sceneEnded:true}),speak:n=>n===2?'By dawn the inn had burned to the ground.':'She nods.'});
    await h.on();await say('Hello.');await say('I run inside.');await say('I sit down.');
    assert.ok(log.update.length>=1);
    assert.match(texts()[0],/^The inn is a black ruin by the river\. Mira sleeps upstairs/);
    assert.equal(h.books.Harbour.entries[0].content,books().Harbour.entries[0].content);
    const [change]=book().changes;
    assert.deepEqual([change.title,change.proof,change.message],['The inn','burned to the ground',3]);
    await h.action('lorebook',{do:'undo',id:change.id});
    assert.match(texts()[0],/^The inn stands/);
    await h.action('lorebook',{do:'undo',id:change.id});
    assert.match(texts()[0],/black ruin/);
    h.state.chat.splice(3);
    await h.emit(h.events.MESSAGE_DELETED,3);await pause();
    assert.match(texts()[0],/^The inn stands/,'without the fire there is no ruin');
});
test('invented quotes, the player’s own words, thoughts and people are no facts about the world',async()=>{
    const bad=[{op:'edit',entry:0,find:'stands',put:'floats',message:1,proof:'the inn floats away',sure:true},{op:'add',kind:'place',title:'Palace',keys:['palace'],text:'A palace the visitor owns.',message:0,proof:'I own a palace',sure:true},
        {op:'add',kind:'object',title:'Knife',keys:['knife'],text:'She hides a knife here.',message:1,proof:'where I hid the knife',sure:true},{op:'add',kind:'object',title:'Mira',keys:['Mira'],text:'Mira is brave and tall.',message:1,proof:'She nods slowly',sure:true}];
    const {h,say,texts,log}=await start({changes:()=>bad,review:()=>plan({sceneEnded:true}),speak:()=>'She nods slowly. `He must not see where I hid the knife.`'});
    await h.on();for(const t of ['I own a palace.','Hm.','Well.'])await say(t);
    assert.ok(log.update.length);
    assert.deepEqual(texts(),['The inn stands by the river. Mira sleeps upstairs.','Mira is shy.']);
});
test('a locked entry and a doubtful change wait for the player, and a no is final',async()=>{
    const {h,say,texts}=await start({changes:q=>[...burn(q),{op:'add',kind:'event',title:'The pirate',keys:['pirate'],text:'A pirate is said to own the light.',message:3,proof:'burned to the ground',sure:false}],
        review:()=>plan({sceneEnded:true}),speak:n=>n===2?'By dawn the inn had burned to the ground.':'She nods.'});
    await h.on();await h.action('lorebook',{do:'edit',uid:0,fields:{text:'The inn stands by the river, painted green.'}});
    await say('Hello.');await say('I run.');await say('I sit.');
    assert.equal(texts()[0],'The inn stands by the river, painted green.');
    const asks=()=>h.view().items.filter(x=>x.kind==='ask');
    assert.deepEqual(asks().map(x=>x.title),['Your entry · The inn','Not sure · The pirate']);
    await h.action('decide',{key:asks()[1].key,choice:'fine'});
    await h.action('decide',{key:asks()[0].key,choice:'allow'});
    assert.match(texts()[0],/black ruin by the river, painted green/);
    assert.deepEqual(asks(),[]);
    for(let i=0;i<4;i++)await say('I wait '+i);
    assert.deepEqual(asks(),[]);
    assert.ok(!texts().some(t=>/pirate/.test(t)));
});
test('edits made in World Info are kept, locked and survive a lost file',async()=>{
    const {h,say,texts,book}=await start({changes:burn,review:()=>plan({sceneEnded:true}),speak:n=>n===2?'By dawn the inn had burned to the ground.':'She nods.'});
    await h.on();
    const name=h.data().lore.name;
    h.books[name].entries[1].content='Mira is shy, except at night.';
    h.books[name].entries[9]=entry(9,'Gull','A gull that steals.');
    await say('Hello.');await say('I run.');await say('I sit.');
    assert.deepEqual(book().entries.map(e=>[e.title,e.locked,e.origin]),[['The inn',false,'card'],['Personality',true,'card'],['Gull',true,'you']]);
    const whole=texts();
    assert.match(whole[0],/black ruin/);
    delete h.books[name];
    await say('I wait.');
    assert.deepEqual(texts(),whole);
    h.books[name].entries={0:h.books[name].entries[0],1:h.books[name].entries[1]};
    await say('I wait.');
    assert.equal(texts().length,2,'a deleted entry stays deleted');
});
test('the Director off, the book and the people stay as they are',async()=>{
    const {h,say,texts,lists,log}=await start({changes:burn,review:()=>plan({sceneEnded:true}),speak:n=>n===2?'By dawn the inn had burned to the ground.':'Mira nods.'});
    await h.on();await say('Hello.');await say('I run.');await say('I sit.');
    await h.action('amend',{name:'Mira',field:'age',value:'40'});
    await h.action('enable',false);
    const reviews=log.review.length, updates=log.update.length;
    await say('I walk.');
    assert.match(h.direction(),/\[Cast baseline.*Mira · age 40/s);
    assert.doesNotMatch(h.direction(),/Respect the latest player line/);
    const l=await lists(['Harbour']);
    assert.deepEqual(l.characterLore,[]);assert.match(l.chatLore[0].content,/black ruin/);
    assert.deepEqual([log.review.length,log.update.length],[reviews,updates]);
    await h.action('lorebook',{do:'leave'});
    assert.equal(h.state.chatMetadata.world_info,undefined);
    assert.equal((await lists(['Harbour'])).characterLore.length,2,'only the player goes back to the originals');
    await h.action('lorebook',{do:'use'});
    assert.match(texts()[0],/black ruin/);
});
test('a branch gets its own copy, and another chat lorebook is taken in',async()=>{
    const {h,say,texts}=await start();
    await h.on();await say('Hello.');
    const first=h.data().lore.name, whole=texts();
    h.state.chatMetadata=structuredClone(h.state.chatMetadata);h.state.chatMetadata.integrity='branch';
    await h.emit(h.events.CHAT_CHANGED);await pause();await pause();
    assert.notEqual(h.data().lore.name,first);
    assert.equal(h.state.chatMetadata.world_info,h.data().lore.name);
    assert.ok(h.books[first]);
    assert.deepEqual(texts(),whole,'nothing comes in twice');
    assert.ok(!h.data().lore.sources.some(s=>s.name===first));
    h.state.chatMetadata.world_info='Global';
    await say('I look up.');
    assert.equal(h.state.chatMetadata.world_info,h.data().lore.name);
    assert.ok(texts().includes('Two moons.'));
});
test('a changed original is offered, not taken',async()=>{
    const {h,say,texts}=await start();
    await h.on();await say('Hello.');
    h.books.Harbour.entries[0].content='The inn stands on stilts.';
    h.state.characters=undefined;
    await h.emit(h.events.CHAT_CHANGED);
    // A new page looks at the originals again.
    const again=await start({books:h.books,chat:h.state.chat});
    again.h.state.chatMetadata=h.state.chatMetadata;
    await again.h.emit(again.h.events.CHAT_CHANGED);await pause();
    const item=()=>again.h.view().items.find(x=>x.kind==='source');
    assert.match(item().content,/Harbour was edited.*The inn/);
    assert.match(texts()[0],/by the river/);
    await again.h.action('decide',{key:item().key,choice:'take'});
    assert.match(again.texts()[0],/on stilts/);
    assert.equal(item(),undefined);
});
test('an old campaign copy moves in with what it learned',async()=>{
    const old='V3 Campaign 1', b=books();
    b[old]={dv3:{token:'1',sources:[{name:'Harbour',owners:['c0.png']}],revisions:[],active:[]},entries:{0:{...entry(0,'The inn','The inn is closed.'),dv3:[{name:'Harbour',uid:0}]},3:{...entry(3,'Bell','It cracked.'),dv3:[]}}};
    const {h,texts}=await start({books:b});
    h.state.chatMetadata.story_director_v3={enabled:false,frames:[],notes:[],messages:[],receipts:[],imageKeys:{},campaign:{name:old,token:'1'}};
    await h.on();
    assert.deepEqual(texts(),['The inn is closed.','It cracked.']);
    assert.equal(h.data().campaign,undefined);
    assert.ok(h.books[old]);
});
test('a campaign copy that was bound to the chat moves in once',async()=>{
    const old='V3 Campaign 4f520951-c36f-4c04-b579-28eb787f63f4', b=books();
    // One with recorded origins, one written before origins were recorded.
    b[old]={dv3:{token:'1',sources:[{name:'Harbour',owners:['c0.png']}]},entries:{1:{...entry(1,'The inn','The inn is closed.'),dv3:[{name:'Harbour',uid:0}]},2:entry(2,'Bell','It cracked.')}};
    const {h,texts,book}=await start({books:b});
    h.state.chatMetadata.world_info=old;
    h.state.chatMetadata.story_director_v3={enabled:false,frames:[],notes:[],messages:[],receipts:[],imageKeys:{},campaign:{name:old,token:'1'}};
    await h.on();
    assert.deepEqual(texts(),['The inn is closed.','It cracked.']);
    assert.deepEqual(h.data().lore.sources.map(s=>s.name),['Harbour']);
    // Back to how it was before, and in use again.
    await h.action('lorebook',{do:'leave'});
    assert.equal(h.state.chatMetadata.world_info,old);
    await h.action('lorebook',{do:'use'});
    assert.equal(h.state.chatMetadata.world_info,h.data().lore.name);
    assert.equal(book().entries.length,2);
});
test('a chat whose campaign copy moved in twice loses the second set and keeps every change',()=>{
    const old='V3 Campaign 4f520951-c36f-4c04-b579-28eb787f63f4', names=['Inn','Bell','Pier','Mill'], lore=emptyLore('n','t','o'), book=emptyBook();
    names.forEach((n,i)=>lore.changes.push({id:'a'+i,at:'0',op:'add',uid:i+1,by:'story',entry:{comment:n,content:n+' stands.',key:[n]}}));
    lore.next=5;lore.before=old;render(book,lore,['0']);
    compile(book,lore,[{name:old,owners:['chat'],entries:Object.fromEntries(names.map((n,i)=>[i+1,entry(i+1,n,n+' stands.')]))}],[]);
    render(book,lore,['0']);
    assert.equal(Object.keys(book.entries).length,8);
    // An update went to a copy, the first Bell and the second Pier were deleted by hand, and both Mills.
    lore.changes.push({id:'e',at:'0',op:'edit',uid:5,by:'story',find:'stands',put:'burned'},...[2,7,4,8].map(uid=>({id:'d'+uid,at:'0',op:'drop',uid,by:'you'})));
    lore.locks=[5,6];render(book,lore,['0']);
    once(book,lore);render(book,lore,['0']);
    assert.deepEqual(Object.values(book.entries).map(e=>[e.uid,e.content]),[[1,'Inn burned.'],[2,'Bell stands.'],[3,'Pier stands.']]);
    assert.deepEqual([lore.locks,lore.sources,lore.from,lore.old],[[1,2],[],{},old]);
    const after=structuredClone([book,lore]);once(book,lore);render(book,lore,['0']);
    assert.deepEqual([book,lore],after,'and only once');
});
test('no reply waits for lorebook work, and a failure costs nothing',async()=>{
    let release;
    const {h,say}=await start({characters:[{name:'Mira',description:'x'}],starter:Error('offline')});
    await h.on();await say('Hi.');
    assert.equal(h.view().error,'');
    const slow=await start({characters:[{name:'Mira',description:'x'}],director:m=>/LOREBOOK_START/.test(m[0].content)?new Promise(r=>{release=()=>r(JSON.stringify(START));}):/PROFILES|CONFLICTS|UPDATE/.test(m[0].content)?'{"people":[],"changes":[],"conflicts":[]}':plan()});
    await slow.h.on();
    assert.equal(await slow.h.say('Hi.'),'She nods.');
    assert.equal(slow.h.view().founding,true);
    release();await pause();
    assert.equal(slow.book().entries.length,2);
});
test('lorebook and profile work can use a connection of its own',async()=>{
    const used=[];
    const {h,say}=await start({changes:()=>[],review:()=>plan({sceneEnded:true})});
    const c=SillyTavern.getContext, service={sendRequest:async(p,m)=>{used.push([p,m[0].content.slice(0,28)]);return {content:/UPDATE|PROFILES|CONFLICTS/.test(m[0].content.slice(0,40))?'{"people":[],"changes":[],"conflicts":[]}':plan({sceneEnded:true})};}};
    globalThis.SillyTavern={getContext:()=>{const x=c();x.extensionSettings.connectionManager={profiles:[{id:'big',name:'b'},{id:'small',name:'s'}]};return {...x,ConnectionManagerRequestService:service};}};
    await h.action('profile','big');await h.action('background','small');
    await h.on();for(const t of ['Hi.','Hm.','So.'])await say(t);
    assert.ok(used.some(([p,s])=>p==='big'&&/PLAN/.test(s)));
    assert.ok(used.some(([p,s])=>p==='small'&&/LOREBOOK_UPDATE/.test(s)));
    assert.ok(used.every(([p,s])=>(p==='small')===/UPDATE|PROFILES|CONFLICTS/.test(s)));
});
test('what is always active stays small, and trigger words that fire on everything are refused',()=>{
    assert.deepEqual(cleanKeys(['the','House','ruin','Mira','Old Wing','ruin','lamp'],Array(10).fill('a lamp glows'),['Mira Holt']),['ruin','Old Wing']);
    const lore=emptyLore('n','t','o'), book=emptyBook();
    for(let i=0;i<6;i++){
        const e=newEntry(book,lore,{kind:'situation',title:'Siege '+i,text:'x'.repeat(200),keys:['siege'+i],always:true});
        lore.changes.push({id:String(i),at:'0',op:'add',uid:lore.next++,by:'story',entry:e});
        render(book,lore,['0']);
    }
    assert.equal(Object.values(book.entries).filter(e=>e.constant).length,ALWAYS);
    assert.ok(Object.values(book.entries).filter(e=>!e.constant).every(e=>e.key.length));
    assert.equal(newEntry(book,lore,{kind:'place',title:'The house',text:'y',keys:[],always:false}),null);
});
test('Feedback: a slip can be steered back or become true, and never returns once settled',async()=>{
    const {h,say,log}=await start({review:n=>plan(n<=3?{feedback:'The inn burned down, but here it is open.'}:{})});
    await h.on();await say('Hello.');
    const slip=()=>h.view().items.find(x=>x.kind==='slip');
    assert.match(slip().content,/burned down/);
    await h.action('decide',{key:slip().key,choice:'mistake'});
    assert.match(h.view().guidance,/^Bring the story back to what was true/);
    await h.swipe();await pause();await say('Hm.');
    assert.equal(slip(),undefined);
    assert.ok(log.review.some(m=>/A mistake, not true: The inn burned/.test(m[1].content)));
    const b=await start({review:n=>plan(n<=2?{feedback:'The inn is open again.'}:{}),changes:q=>q.truth?[{op:'edit',entry:0,find:'stands by the river',put:'was rebuilt by the river'}]:[]});
    await b.h.on();await b.say('Hello.');
    await b.h.action('decide',{key:b.h.view().items.find(x=>x.kind==='slip').key,choice:'truth'});await pause();await pause();
    assert.match(b.texts()[0],/was rebuilt by the river/);
});
test('the private chat changes nothing by itself, looks back on the run and remembers taste',async()=>{
    const {h,say,log}=await start({changes:burn,review:()=>plan({sceneEnded:true}),speak:n=>n===2?'By dawn the inn had burned to the ground.':'She nods.',chatReply:{answer:'The fire was the best part.',idea:'Harbour noir',action:'genre',taste:'likes ruins'}});
    await h.on();await say('Hello.');await say('I run.');await say('I sit.');
    await h.action('ask',{text:'How is the run so far?',spoilers:false});
    assert.ok(log.chat[0].world.some(t=>/black ruin/.test(t)));
    assert.equal(log.chat[0].lorebook,undefined,'entries can hold secrets');
    assert.equal(h.data().genre?.text,undefined);
    const m=h.view().messages.at(-1);
    await h.action('apply',{id:m.id,text:m.idea});
    assert.equal(h.data().genre.text,'Harbour noir');
    assert.deepEqual(h.view().tastes,['likes ruins']);
    await say('Next.');
    assert.deepEqual(JSON.parse(log.review.at(-1)[1].content).enjoys,['likes ruins']);
    await h.action('forget','likes ruins');assert.deepEqual(h.view().tastes,[]);
});
test('the private chat proposes lorebook entries, and only the player puts them in',async()=>{
    const chatReply={answer:'Here is the harbour law.',idea:'',action:'entry',entries:[{title:'Harbour law',text:'Every boat pays a tenth of its catch to the warden.',keys:['harbour law','warden'],always:false},{title:'',text:'no title'}]};
    const {h,log,say,book,texts}=await start({chatReply});
    await h.on();await say('Hello.');
    const before=texts().length;
    await h.action('ask',{text:'add an entry on the harbour law'});
    const m=()=>h.data().messages.at(-1);
    assert.equal(m().action,'entry');assert.equal(m().entries.length,1);assert.equal(texts().length,before,'talking changes nothing');
    const undo=await h.action('apply',{id:m().id,index:0,fields:{title:'Harbour law',text:'Every boat pays a tenth of its catch.',keys:'harbour law, warden'}});
    const entry=()=>book().entries.find(e=>e.title==='Harbour law');
    assert.equal(entry().text,'Every boat pays a tenth of its catch.');assert.deepEqual(entry().keys,['harbour law','warden']);assert.equal(entry().locked,false);assert.equal(m().applied,true);
    await h.action('apply',{id:m().id,index:0,fields:{title:'Harbour law',text:'twice'}});assert.equal(texts().length,before+1,'once only');
    await undo.undo();assert.equal(entry(),undefined);assert.equal(m().applied,undefined);
    await h.action('apply',{id:m().id,index:0,fields:{title:'Harbour law',text:'Every boat pays a tenth of its catch.',keys:''}});
    // Asked without spoilers, the same title adds to what is there instead of replacing it unseen.
    await h.action('ask',{text:'add who collects it'});
    await h.action('apply',{id:m().id,index:0,fields:{title:'harbour LAW',text:'The warden collects it at dusk.',keys:'warden'}});
    assert.equal(entry().text,'Every boat pays a tenth of its catch. The warden collects it at dusk.');assert.equal(m().entries[0].done,'changed');
});
test('the private chat can start the essentials, also in a lorebook that has entries',async()=>{
    const {h,log,say,book}=await start({chatReply:{answer:'I can write the basics.',idea:'',action:'essentials'}});
    await h.on();await say('Hello.');
    const before=log.starter.length;
    await h.action('ask',{text:'add the essentials of the world'});
    assert.equal(log.starter.length,before,'talking changes nothing');
    await h.action('apply',{id:h.data().messages.at(-1).id,text:''});
    assert.equal(log.starter.length,before+1);assert.ok(book().entries.some(e=>e.origin==='start'));assert.equal(h.data().messages.at(-1).applied,true);
});
test('the Director reads the terms a story rests on before anyone names them, and people last',()=>{
    const e=(uid,comment,key,size,constant=false)=>({uid,comment,key,content:comment+' '+'x'.repeat(size),constant});
    const book={entries:{1:e(1,'Mira Holt',['mira'],780),2:e(2,'Tom — the cook',['tom'],780),3:e(3,'Ada Holt',['ada'],780),4:e(4,'Bram',['bram'],780),5:e(5,'The Inn',['inn'],780,true),6:e(6,'What the smugglers may do',['smugglers','the deal'],700),7:e(7,'Ada\'s old crime',['forgery'],700),8:e(8,'The Lake',['lake'],700)}};
    const lore={...emptyLore(),changes:Object.keys(book.entries).map(uid=>({id:'c'+uid,at:'0',op:'add',uid:Number(uid),by:'story'}))}, who={active:new Set(['chat']),present:new Set(['chat']),people:['Mira Holt','Tom','Ada Holt','Bram','Ada']};
    const scene=[{text:'Mira, Tom, Ada and Bram stand at the bar of the inn.'}];
    const read=x=>canon(book,lore,scene,x).entries.map(x=>x.title);
    assert.ok(!read({...who,people:[]}).includes('What the smugglers may do'));
    const now=read({...who,theme:'An inn that lives off smugglers'});
    assert.deepEqual(now.slice(0,2),['The Inn','What the smugglers may do']);
    assert.ok(now.includes('Mira Holt'),'people still fill what room is left');
    assert.ok(!now.includes('The Lake'));
    assert.deepEqual(canon(book,lore,[{text:'forgery'}],who).entries.map(x=>x.title),['Ada\'s old crime','The Inn'].sort((a,b)=>a==='The Inn'?1:-1));
});
