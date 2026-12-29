// The rest of the bug hunt on Alpha 32.35: what the player sees, what the Director hears and what stays.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {host} from './host.mjs';
import {plan,pause} from './cast-host.mjs';
import {includesCue,holdPreview,position,GUIDE_MAX,GENRE_MAX} from '../story.js';
import {planMessages,parseChat,chatMessages} from '../agent.js';
import {parsePlan} from './grounded.mjs';
import {extractJson} from '../json.js';
import {selectSpecialist} from '../specialists.js';
import {selectTurns} from '../round.js';
import {conflictsDue,conflictRequest,applyConflicts} from '../conflicts.js';
import {amendKnown} from '../known.js';
import {rethink} from '../profiles.js';

async function start({review=()=>plan(),lore=()=>({entries:[],changes:[]}),chat=()=>({answer:'ok',idea:'',action:'discuss',entries:[],taste:''}),ideas=()=>({ideas:[]}),members,books,characters=[{name:'Agnes',description:'Agnes runs the inn.'}]}={}) {
    const log={plan:[],lore:[],chat:[],ideas:[]};let n=0;
    const h=await host({characters,members,books,speaker:()=>'Agnes wipes the bar '+(++n)+'.',
        chat:[{name:characters[0].name,original_avatar:'c0.png',mes:'Agnes looks up.',swipes:['Agnes looks up.'],swipe_id:0}],director:async m=>{
        const s=m[0].content, kind=/^DIRECTOR_V3_(PLAN|CHAT|LOREBOOK|IDEAS)/.exec(s)?.[1];
        if(kind==='PLAN'){log.plan.push(m);return review(log.plan.length);}
        if(kind==='CHAT'){log.chat.push(m);return JSON.stringify(await chat(log.chat.length));}
        if(kind==='LOREBOOK'){log.lore.push(m);return JSON.stringify(await lore(m));}
        if(kind==='IDEAS'){log.ideas.push(m);return JSON.stringify(await ideas());}
        if(/^DIRECTOR_V3_PROFILES/.test(s))return JSON.stringify({people:[],notes:[]});
        return '{}';
    }});
    await h.on();await pause();
    return {h,log,packet:(kind='plan',i=-1)=>JSON.parse(log[kind].at(i)[1].content)};
}
const made=(over={})=>JSON.stringify({...JSON.parse(plan()),...over});
const say=(mes,frame={afterReply:true,state:{}})=>holdPreview({chat:[{is_user:true,mes}]},frame);

test('8: a settled slip says which side won, whole, to the Director and to the lorebook',async()=>{
    const reply='The gate stands wide open and the three carts of the salt traders roll through it in the middle of the night, with the bells ringing for them.';
    const before='The gate was bricked up on the first day by the whole village, and the old warden has kept the only plan of the hidden way around it since then.';
    for(const choice of ['mistake','truth']) {
        const {h,log,packet}=await start({review:()=>made({feedback:{reply,before}})});
        await h.action('prepare');await h.settle();await pause();
        const it=h.view().items.find(i=>i.kind==='slip');
        assert.ok(it.content.includes(reply)&&it.content.includes(before));
        await h.action('decide',{key:it.key,choice});await pause();
        const [said]=h.data().decisions;
        if(choice==='mistake') {
            assert.ok(said.startsWith('True: '+before)&&said.endsWith(reply));
            assert.ok(h.view().guidance.includes(before)&&h.view().guidance.endsWith(reply));
            await h.say('go on');await pause();
            assert.ok(packet().guidance.includes(before));assert.ok(packet().decisions[0].includes(reply));
        } else {
            assert.equal(said,'True now: '+reply);
            assert.equal(JSON.parse(log.lore.at(-1)[1].content).truth,reply);
        }
    }
});

test('9: saving an entry changes only the fields the player touched',async()=>{
    const {h}=await start();
    const text='x'.repeat(6500)+' END', keys=['cellar','/salt,? mine/',...Array.from({length:22},(_,i)=>'word'+i)];
    await h.action('lorebook',{do:'add',fields:{title:'Cellar',text,keys:keys.join(', '),level:'named'}});
    const entry=()=>h.view().lorebook().entries.find(e=>e.text.startsWith('xxx'));
    assert.deepEqual(entry().keys,keys);
    await h.action('lorebook',{do:'edit',uid:entry().uid,fields:{title:'The cellar',text,keys:keys.join(', '),level:'named'}});
    assert.equal(entry().title,'The cellar');assert.ok(entry().text.endsWith('END'));assert.deepEqual(entry().keys,keys);
});

test('10: a proposal for an entry that exists replaces or adds, as chosen, and obeys Always active',async()=>{
    const chat=()=>({answer:'ok',idea:'',action:'entry',entries:[{title:'Curfew',text:'The curfew is lifted.',keys:['curfew'],always:false}]});
    const {h}=await start({chat});
    await h.action('lorebook',{do:'add',fields:{title:'Curfew',text:'The curfew is in force.',keys:'curfew',level:'named'}});
    const entry=()=>h.view().lorebook().entries.find(e=>e.title==='Curfew');
    const give=async fields=>{await h.action('ask',{text:'x'});return h.action('apply',{id:h.data().messages.at(-1).id,index:0,fields:{title:'Curfew',text:'The curfew is lifted.',keys:'curfew',...fields}});};
    await give({put:'replace',always:true});
    assert.equal(entry().text,'The curfew is lifted.');assert.equal(entry().level,'always');
    const back=await give({put:'add',text:'Bells mark it.',always:false});
    assert.equal(entry().text,'The curfew is lifted. Bells mark it.');assert.equal(entry().level,'named');
    await back.undo();assert.equal(entry().text,'The curfew is lifted.');
});

test('12, 13, 16: a question comes back, Undo returns one message, and an edited suggestion is kept as edited',async()=>{
    let fail=true;
    const {h,packet}=await start({chat:n=>{if(fail)throw Error('down');return {answer:'A '.repeat(600)+'MIDDLE '+'B '.repeat(600),idea:'First wording',action:'adopt',entries:[],taste:''};}});
    assert.equal(await h.action('ask',{text:'why?'}),false);
    fail=false;assert.equal(await h.action('ask',{text:'one'}),true);
    const first=h.view().messages[0];
    await h.action('apply',{id:first.id,text:'My wording'});
    const undo=await h.action('unsay',first.id);
    await h.action('ask',{text:'two'});await undo.undo();
    assert.deepEqual(h.view().messages.map(m=>m.user),['one','two']);
    await h.action('ask',{text:'three'});
    const {conversation}=packet('chat');
    assert.equal(conversation[0].idea,'My wording');assert.equal(conversation[0].applied,true);
    assert.match(conversation.at(-1).answer,/MIDDLE/,'the last answer is whole');
});

test('13: forgetting a settled question and taking that back keeps what was settled since',async()=>{
    const {h}=await start();
    const d=h.data();d.decisions=['a','b'];d.settledBy={a:'ka'};d.decided=['ka'];
    const back=await h.action('unsettle','a');
    d.decisions=[...d.decisions,'c'];d.decided=['kc'];
    back.undo();
    assert.deepEqual(d.decisions,['a','b','c']);assert.deepEqual(d.decided,['kc','ka']);
});

test('14: the player’s own move goes to whoever it names and is not dropped for a brisk line',async()=>{
    const review=()=>made({cue:'Mara slams the door',speaker:'Mara',pace:'watch',approach:'initiative',nextSpeakers:['Mara','Selma'],move:{kind:'clash',because:'x',changes:'y'}});
    const {h}=await start({review,members:true,characters:['Mara','Theo','Selma'].map(name=>({name,description:name}))});
    await h.action('prepare');await h.settle();
    await h.action('recue','Theo storms in with the ledger');
    const state=h.view().state;
    assert.equal(state.speaker,'Theo');assert.equal(state.watch,undefined);assert.equal(state.yours,true);
    const c=SillyTavern.getContext(),pos=position(c,'guest.png');
    assert.deepEqual(selectTurns(c,pos,state,'normal','c0.png'),['c1.png','c0.png']);
    for(const line of ["Don't move.",'Please be quiet.','I leave.'])assert.equal(say(line,{afterReply:true,state}),false,line);
    const one=await start({characters:[{name:'Anna',description:'Anna and Annabel'}]});
    await one.h.action('prepare');await one.h.settle();await one.h.action('person',{do:'add',name:'Annabel'});
    await one.h.action('recue','Annabel locks the door');
    assert.equal(one.h.view().state.actor,'Annabel');assert.equal(one.h.view().state.speaker,'Anna');
});
test('an objection plays out in the scene, only going somewhere else holds a prepared move back',()=>{
    for(const line of ["I'm sorry I'm late, love.","Don't touch her!","Forget it, I'm not paying.","I don't want to go with you.","Let's fight instead.",'Be quiet, you old fool!',"I'm sorry, I can't."])assert.equal(say(line),false,line);
    for(const line of ['We leave the inn.','The next morning I open the shop.','(OOC: can we slow down?)','Three hours later I wake up.'])assert.equal(say(line),true,line);
});

test('15: the private chat sees the entries it proposed',()=>{
    const {conversation}=JSON.parse(chatMessages({text:'make it shorter',messages:[{private:false,user:'u',answer:'a',idea:'',entries:[{title:'Salt law',text:'A tenth goes to the warden.',keys:['salt'],done:'added'}]}]})[1].content);
    assert.deepEqual(conversation[0].entries,[{title:'Salt law',text:'A tenth goes to the warden.',keys:['salt'],applied:true}]);
});

test('17: Try again belongs to the error on screen',async()=>{
    const {h,log}=await start({ideas:()=>{throw Error('down');},chat:()=>{throw Error('down');}});
    await h.action('themes');await pause();
    await h.action('ask',{text:'why?'});
    assert.ok(h.view().error);assert.equal(h.view().canRetry,false);
    const n=log.ideas.length;await h.action('unstick');await pause();
    assert.equal(log.ideas.length,n);
});

test('19: a cue that ends in dots counts as sent',()=>{
    assert.equal(includesCue([{content:'through behavior: Agnes hides the key. Use the latest'}],'Agnes hides the key...'),true);
    assert.equal(includesCue('anything','...'),false);
});

test('20, 21: texts are kept whole, or end with a sentence',()=>{
    assert.equal(parseChat(JSON.stringify({answer:'a',idea:'g'.repeat(700),action:'adopt'})).idea.length,GUIDE_MAX);
    assert.equal(parseChat(JSON.stringify({answer:'a',idea:'g'.repeat(700),action:'genre'})).idea.length,GENRE_MAX);
    const d={},line='k'.repeat(300);
    amendKnown({chat:[],getCurrentChatId:()=>1},{persona:{name:'P'}},d,['Agnes'],{name:'Agnes',field:'knows',value:line});
    assert.equal(d.known.Agnes.added[0],line);
    assert.equal(rethink({name:'Agnes',threads:[]},{field:'threads',value:'t'.repeat(190)}).swaps[0][1].length,190);
    const post='Start. '+'word '.repeat(300)+'MIDDLE '+'word '.repeat(300);
    const sent=JSON.stringify(planMessages({scene:[{id:1,name:'P',user:true,text:post}],cards:[],speakers:[]})[1].content);
    assert.match(sent,/MIDDLE/);
    const long=Array.from({length:14},(_,i)=>'Fact number '+i+' about the bricked up gate stands here.').join(' ');
    const {spine}=parsePlan(made({spine:{truth:long,believed:'',proof:[]}}),{speakers:['Agnes']});
    assert.ok(long.startsWith(spine.truth)&&spine.truth.endsWith('.'),spine.truth);
});

test('22, 23: hidden entries stay hidden in the log and in a chat without spoilers',async()=>{
    const {h,packet}=await start();
    const d=h.data();
    d.lore.from[40]=[['Card book',0]];
    const at=position(SillyTavern.getContext(),'guest.png').at;
    d.lore.changes.push({id:'s',at,by:'story',op:'set',uid:40,title:'Crown',memory:true,fields:{content:'SECRET the king is dead'}},{id:'o',at,by:'story',op:'add',uid:41,title:'Gate',entry:{comment:'Gate',content:'The gate fell.',key:['gate']}});
    const {changes}=h.view().lorebook();
    assert.deepEqual(changes.map(x=>[x.id,x.secret]).sort(),[['o',false],['s',true]]);
    await h.action('ask',{text:'what changed?'});
    assert.doesNotMatch(JSON.stringify(packet('chat')),/SECRET/);assert.match(JSON.stringify(packet('chat').world),/gate fell/i);
    await h.action('ask',{text:'what changed?',spoilers:true});
    assert.match(JSON.stringify(packet('chat').world),/SECRET/);
});

test('24: Pause stops background work, and what the player decided is done after Resume',async()=>{
    let go;
    const lore=m=>JSON.parse(m[1].content).truth ? new Promise(r=>{go=()=>r({changes:[{op:'add',kind:'place',title:'Gate',keys:['gate'],text:'The gate stands open again.',message:0,proof:''}]});}) : {entries:[],changes:[]};
    const {h}=await start({lore,review:()=>made({feedback:{reply:'The gate is open.',before:'The gate was bricked up.'}})});
    await h.action('prepare');await h.settle();await pause();
    await h.action('decide',{key:h.view().items.find(i=>i.kind==='slip').key,choice:'truth'});await pause();
    assert.equal(h.view().updating,true);
    await h.action('pause',true);go();await pause();
    const gate=()=>h.view().lorebook().entries.some(e=>e.title==='Gate');
    assert.equal(h.view().updating,false);assert.equal(gate(),false);
    await h.action('pause',false);await pause();go();await pause();await pause();
    assert.equal(gate(),true);assert.equal(h.data().owedTruth,undefined);
});

test('25: going back to the original lorebooks is not undone by a running save',async()=>{
    const {h}=await start();
    const quick=globalThis.fetch;let release;
    globalThis.fetch=async(url,o)=>{if(url.endsWith('/edit'))await new Promise(r=>{release=r;});return quick(url,o);};
    const save=h.action('lorebook',{do:'add',fields:{title:'Gate',text:'Shut.',keys:'gate',level:'named'}});
    while(!release)await pause();
    const leave=h.action('lorebook',{do:'leave'});
    await pause();release();globalThis.fetch=quick;await Promise.all([save,leave]);
    assert.equal(h.data().lore.left,true);assert.equal(h.state.chatMetadata.world_info,undefined);
});

test('27: with an experience every plan tells how long the player left it alone',()=>{
    let previous;
    const options=()=>({experience:'Trade.',speakers:['Agnes'],previous,scene:[],cards:[]});
    ['Buyers wait','Riders arrive early','Sacks go missing','Prices jump'].forEach(opening=>{previous=parsePlan(made({plans:[{title:'Smuggled salt',opening,release:'',basis:''}]}),options());});
    assert.equal(JSON.parse(planMessages(options())[1].content).previous.plans[0].reviewsWithoutThePlayer,3);
});

test('29, 30: the open reading reaches the private chat, and a correction corrects instead of ordering',async()=>{
    const chat=()=>({answer:'ok',idea:'I am not heading for the crown',action:'correct',entries:[],taste:''});
    const {h,packet}=await start({chat,review:()=>made({guest:'seeks calm',heading:{to:'the crown',sign:''}})});
    await h.action('guide',{text:'Keep Agnes cold.',mode:'adopt'});await h.action('guide',{text:'A secret order.',mode:'scene',private:true});
    await h.action('prepare');await h.settle();
    await h.action('ask',{text:'how do you read me?'});
    const sent=packet('chat');
    assert.equal(sent.guest,'seeks calm');assert.equal(sent.heading.to,'the crown');assert.equal(sent.guidance,'standing · Keep Agnes cold.');
    const m=h.view().messages.at(-1), done=await h.action('apply',{id:m.id,text:m.idea});
    assert.match(done.text,/before the next reply/);assert.match(h.view().guidance,/Keep Agnes cold/);
    assert.equal(h.view().due,'Reading corrected');
    await h.say('go on');await pause();
    const {corrected,guidance}=JSON.parse(h.log.director.filter(x=>/^DIRECTOR_V3_PLAN/.test(x[0].content)).at(-2)[1].content);
    assert.deepEqual(corrected,['I am not heading for the crown']);assert.doesNotMatch(guidance,/crown/);
});

test('31, 32: an instruction names nothing the model does not get',async()=>{
    const {h,log}=await start();
    await h.say('one');await h.say('two');await h.action('lorebook',{do:'update'});await pause();
    const update=log.lore.filter(m=>/_UPDATE/.test(m[0].content));
    assert.ok(update.length);for(const m of update)assert.doesNotMatch(m[0].content,/experience/i);
    const system=planMessages({experience:'Trade.',scene:[],cards:[],speakers:[],people:['Agnes · lately: tired']})[0].content;
    assert.match(system,/lately is a mood/);
});

test('34, 35, 36: a wrong form is named, a side field costs nothing, prose with braces is skipped',async()=>{
    const {h}=await start({review:()=>'{"theme":"x"}'});
    await h.action('prepare');await h.settle();
    assert.match(h.view().error,/invalid "scene"/);assert.doesNotMatch(h.view().error,/Check the Director connection/);
    assert.equal(parseChat('{"answer":"Fine.","taste":false,"idea":[]}').answer,'Fine.');
    assert.deepEqual(extractJson('Plan for {scene}: {"theme":"x"}').value,{theme:'x'});
    assert.deepEqual(extractJson('{"theme":"x","plans":["a"').value,{theme:'x',plans:['a']});
    assert.equal(extractJson('{"theme":"x","scene":"cut of').ok,false,'an inner piece is never the whole answer');
});

test('37: an everyday verb beside a weapon on the wall is no fight',()=>{
    const skill=text=>selectSpecialist([{text}]);
    assert.equal(skill('I strike a match and light the lamp. My sword hangs on the wall.'),'');
    assert.equal(skill('I strike at him with my sword.'),'combat');assert.equal(skill('I parry with the blade and step back.'),'combat');
});

test('38: someone in many entries is compared in parts until all are done',()=>{
    const pos={people:[{avatar:'a.png',name:'Agnes'}],cards:[{name:'Agnes',description:'Agnes'}],keys:['0'],persona:{name:'P'},who:'w'};
    const d={profiles:[{id:'1',at:'0',name:'Agnes',field:'age',value:'40',by:'you'}]};
    const entries=Array.from({length:15},(_,i)=>({title:'E'+i,keys:[],content:'Agnes '+i+' '+'x'.repeat(1490),book:'b'}));
    const seen=new Set();let rounds=0;
    for(let due;(due=conflictsDue(d,pos,entries)).length && rounds<5;rounds++) {
        const batch=conflictRequest(due);batch.entries.forEach(e=>seen.add(e.title));
        applyConflicts(d,batch,JSON.stringify({conflicts:rounds?[]:[{name:'Agnes',field:'age',entry:1,quote:'Agnes 0',lore:'zero',problem:'p',fixed:'f'}]}));
    }
    assert.equal(seen.size,15);assert.equal(rounds,2);assert.equal(d.conflicts.length,1,'the first part keeps its finding');
});

test('40: the README names the button that exists',()=>{
    const [readme,ui]=['README.md','ui.js'].map(f=>readFileSync(new URL('../'+f,import.meta.url),'utf8'));
    assert.match(readme,/More → Use the original lorebooks/);assert.match(ui,/>Use the original lorebooks</);
});

test('a threat the player ignored may come back, an invitation they declined may not',()=>{
    const cue='Mr Pell lays the unpaid note between the tulips';
    const read=(kind,uptake)=>parsePlan(made({cue,speaker:'Pell',approach:'initiative',pace:'space',channel:'',move:{kind,because:'x',changes:'y'}}),
        {speakers:['Pell'],offers:[{cue:'Mr Pell lays the unpaid note between the tulips and waits',uptake}]}).cue;
    for(const uptake of ['ignored','declined'])assert.equal(read('challenge',uptake),cue);
    assert.equal(read('opportunity','ignored'),cue);assert.equal(read('opportunity','declined'),'');
});
test('a complete move with its pacing left empty still plays',()=>{
    for(const pace of ['',null]){
        const state=parsePlan(made({cue:'Mr Pell folds the unpaid note into the apron pocket',speaker:'Pell',approach:'initiative',pace,channel:'',move:{kind:'challenge',because:'x',changes:'y'}}),{speakers:['Pell']});
        assert.ok(state.cue);assert.equal(state.pace,'space');assert.equal(state.withheld,undefined);
    }
});
