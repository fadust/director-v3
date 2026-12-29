// What the player can take out, keep out and bring back.
import test from 'node:test';
import assert from 'node:assert/strict';
import {start,pause} from './cast-host.mjs';
import {emptyLore,emptyBook,render,refuse,allow,refusals,isRefused,restart} from '../book.js';
import {advice,notices,decided,reopen} from '../feedback.js';
import {applyChronicle,applyMemory,chronicleRequest,memoryRequest,applyStarter} from '../chronicle.js';

const history='Bas mended the pump. The carter came.';
const bookOf=npcs=>{globalThis.STBaiBaiBook={getHistory:({before})=>({before,text:history,chat:{id:'chat'},coverage:{missingAiFloors:[]}}),getSnapshot:()=>({chat:{},state:{},npcs})};};
test('someone taken out of Cast is gone everywhere, and comes back whole',async()=>{
    const asked=[],s=await start({speak:()=>'Bas slams the hammer down. Agnes wipes the bar.\n\nBas: "Pay first."',update:q=>{asked.push(q);return {people:[{name:'Bas',proof:'Bas slams the hammer down',fields:{now:'angry'}}]};},
        review:()=>JSON.stringify({theme:'T',question:'',scene:'S',cast:[],world:[],offstage:[],plans:[],wants:{Bas:'money',Agnes:'peace'},reviewAfter:1})});
    try{
        await s.h.on();await s.say('a');await s.say('b');bookOf([{name:'Bas',title:'Smith'},{name:'Vera'}]);
        await s.h.action('amend',{name:'Bas',field:'ties',value:'owes Agnes'});
        assert.equal(s.who('Bas').profile.ties.value,'owes Agnes');
        const out=await s.h.action('person',{do:'remove',name:'Bas'});assert.equal(await s.h.action('person',{do:'remove',name:'Bas'}),false);
        assert.match(out.text,/Bas is out/);await out.undo();assert.ok(s.who('Bas'));await s.h.action('person',{do:'remove',name:'Bas'});
        assert.equal(s.who('Bas'),undefined);assert.deepEqual(s.h.view().gone,['Bas']);
        asked.length=0;await s.h.action('fillProfiles');
        assert.equal(asked[0].known.Bas,undefined);assert.ok(!asked[0].newPeople.includes('Bas'));assert.equal(s.who('Bas'),undefined,'neither the model nor the Book brings him back');
        s.log.review.length=0;await s.say('c');
        const sent=JSON.parse(s.log.review.at(-1)[1].content);
        assert.deepEqual(sent.unfollowed,['Bas']);assert.ok(!sent.people.some(p=>p.startsWith('Bas')));assert.match(s.log.review.at(-1)[0].content,/unfollowed people/);
        await s.h.action('person',{do:'back',name:'Bas'});
        assert.equal(s.who('Bas').profile.ties.value,'owes Agnes');assert.deepEqual(s.h.view().gone,[]);
    }finally{delete globalThis.STBaiBaiBook;}
});
test('someone can be added by hand, once, and never the player',async()=>{
    const s=await start();await s.h.on();await s.say('a');
    assert.equal(await s.h.action('person',{do:'add',name:' Widow Crane '}),'Widow Crane');assert.equal(s.who('Widow Crane').group,'story');
    assert.equal(await s.h.action('person',{do:'add',name:'Agnes'}),'Agnes Holt','a short name opens who is already there');
    assert.equal(s.people().filter(p=>/Agnes/.test(p.name)).length,1);
    for(const bad of ['','Guest','{{x}}'])assert.ok(!await s.h.action('person',{do:'add',name:bad}));
    await s.h.action('person',{do:'remove',name:'Widow Crane'});await s.h.action('person',{do:'add',name:'Widow Crane'});assert.ok(s.who('Widow Crane'));
});
test('personality comes from what someone did, twice, and never from a summary',async()=>{
    const asked=[];let give=[];
    const s=await start({speak:n=>'Bas slams hammer number '+n+' down.\n\nBas: "Pay first, talk later, round '+n+'."',update:q=>{asked.push(q);return {people:give};}});
    try{
        await s.h.on();for(const t of ['a','b','c'])await s.say(t);
        bookOf([{name:'Bas',title:'Smith',personality:'Smooth in his threats; spreads his hands'}]);
        assert.equal(s.who('Bas').profile.core,undefined);
        const line=i=>s.h.state.chat.filter(m=>!m.is_user)[i].mes.split('\n')[0].replace(/\.$/,'');
        give=[{name:'Bas',proof:'Bas mended the pump',earlier:'The carter came',fields:{core:'helpful',voice:'warm'}},{name:'Bas',proof:line(1),earlier:line(1),fields:{core:'once only'}}];
        await s.h.action('fillProfiles');
        assert.ok(asked[0].moments.Bas.length>=2);assert.match(asked[0].moments.Bas[0].text,/Pay first/);
        assert.equal(s.who('Bas').profile.core,undefined);assert.equal(s.who('Bas').profile.voice,undefined);
        give=[{name:'Bas',proof:line(2),earlier:line(1),fields:{core:'blunt, greedy',voice:'short commands'}}];await s.h.action('fillProfiles');
        assert.equal(s.who('Bas').profile.core.value,'blunt, greedy');assert.equal(s.who('Bas').profile.voice.value,'short commands');
    }finally{delete globalThis.STBaiBaiBook;}
});
function world(list) {
    const lore=emptyLore('B','t','o'), book=emptyBook(), chat=[{name:'K',mes:'The rope shop on Mill Lane closed. Rope is dear now.'}], keys=['0','1'], pos={keys,at:'1',cards:[],persona:{name:'Rowan'}};
    lore.changes=list.map(([title,text,key],i)=>({id:'a'+i,op:'add',by:'story',at:'0',uid:i+1,memory:true,entry:{comment:title,content:text,key,constant:false,disable:false}}));
    lore.next=list.length+1;let n=0;const id=()=>'n'+n++;
    render(book,lore,keys);
    return {lore,book,pos,c:{chat},id,titles:()=>{render(book,lore,keys);return Object.values(book.entries).map(e=>e.comment);}};
}
const add=(title,keys)=>({op:'add',kind:'place',title,keys,text:'A shop that sells rope and closed.',message:0,proof:'The rope shop on Mill Lane closed'});
test('a refused entry leaves, and its topic stays out under any title',()=>{
    const w=world([['Rope Shop','It sells rope.',['Rope Shop','Mill Lane']],['Inn','The inn.',['Inn']]]);
    assert.equal(refuse(w.book,w.lore,{uid:1},w.id),'Rope Shop');assert.deepEqual(w.titles(),['Inn']);assert.deepEqual(refusals(w.lore),['Rope Shop']);
    const o={id:w.id,people:[]},go=x=>applyChronicle(w.c,w.pos,w.lore,w.book,JSON.stringify({changes:[x]}),o).length;
    assert.equal(go(add('Rope Shop',['rope'])),0);assert.equal(go(add('The Closed Ropery',['Mill Lane','ropery'])),0);
    applyMemory(w.pos,w.lore,w.book,JSON.stringify({entries:[{from:[],title:'Rope shop',keys:['ropes'],text:'It sells rope to sailors.'}]}),{...o,memory:{length:1,missing:[]}});
    applyStarter(w.lore,w.book,JSON.stringify({entries:[{kind:'place',title:'Rope Shop',keys:['x'],text:'It sells rope to the sailors.'}]}),o);
    assert.deepEqual(w.titles(),['Inn']);
    for (const m of [chronicleRequest(w.c,w.pos,{lore:w.lore},w.book,{}),memoryRequest(w.c,w.pos,w.book,{memory:{history:'x',places:[],things:[]},people:[],lore:w.lore})]) {assert.deepEqual(JSON.parse(m[1].content).refused,['Rope Shop']);assert.match(m[0].content,/refused: topics/);}
    assert.equal(go(add('Fish Market',['fish market'])),1,'other topics are free');
    allow(w.book,w.lore,w.lore.refused[0].id,w.id);assert.ok(w.titles().includes('Rope Shop'));assert.equal(w.book.entries[1].content,'It sells rope.');assert.deepEqual(refusals(w.lore),[]);
});
test('a topic can be kept out before there is an entry, and an undone entry stays undone',()=>{
    const w=world([['Inn','The inn.',['Inn']]]),o={id:w.id,people:[]},go=x=>applyChronicle(w.c,w.pos,w.lore,w.book,JSON.stringify({changes:[x]}),o);
    refuse(w.book,w.lore,{title:'rope'},w.id);refuse(w.book,w.lore,{title:'Rope'},w.id);assert.equal(w.lore.refused.length,1);assert.equal(refuse(w.book,w.lore,{title:' . '},w.id),'');
    assert.equal(go(add('The Rope Shop',['shop'])).length,0);assert.equal(isRefused(w.lore,'European Trade',['trade']),false,'whole words only');
    allow(w.book,w.lore,w.lore.refused[0].id,w.id);
    const [ch]=go(add('The Rope Shop',['shop']));ch.undone=true;w.titles();
    assert.equal(go({...add('The Rope Shop',['shop']),proof:'Rope is dear now'}).length,0,'also from another line');
});
test('a reset keeps refused entries out, and they can still come back',()=>{
    const w=world([['Rope Shop','It sells rope.',['Rope Shop']]]);
    w.book.entries[9]={uid:9,comment:'Old Tower',content:'A tower.',key:['tower'],keysecondary:[],constant:false,disable:false,sticky:null,dv3:{base:{comment:'Old Tower',content:'A tower.',key:['tower'],keysecondary:[],constant:false,disable:false,sticky:null}}};
    w.lore.from[9]=[['World',4]];w.lore.sources=[{name:'World',owners:['chat'],marks:{}}];w.titles();
    const original={name:'World',owners:['chat'],entries:{4:{uid:4,comment:'Old Tower',content:'A tower.',key:['tower']}}};
    refuse(w.book,w.lore,{uid:1},w.id);refuse(w.book,w.lore,{uid:9},w.id);assert.deepEqual(w.titles(),[]);
    restart(w.book,w.lore,[original],[]);assert.deepEqual(w.titles(),[]);
    for (const x of [...w.lore.refused]) allow(w.book,w.lore,x.id,w.id);
    assert.deepEqual(w.titles(),['Rope Shop','Old Tower']);
});
test('a plan, a background thread, a decision and a private exchange can go',async()=>{
    const s=await start({review:()=>JSON.stringify({theme:'T',question:'',scene:'S',cast:[],world:[],offstage:[],plans:[{title:'The debt',opening:'x',release:'y',basis:'z'},{title:'The fair',opening:'x',release:'y',basis:'z'}],parallel:{thread:'The spy',now:'waits',unseen:'',next:''},wants:{Agnes:'peace'},reviewAfter:1})});
    await s.h.on();await s.say('a');
    const out=await s.h.action('drop',{what:'plan',title:'The debt'});assert.equal(s.h.view().state.plans.length,1);out.undo();assert.deepEqual(s.h.view().state.plans.map(p=>p.title),['The debt','The fair']);assert.equal(s.h.data().corrections.length,0);
    await s.h.action('drop',{what:'plan',title:'The debt'});await s.h.action('drop',{what:'thread'});
    assert.deepEqual(s.h.view().state.plans.map(p=>p.title),['The fair']);assert.equal(s.h.view().state.parallel,undefined);
    s.log.review.length=0;await s.say('b');
    assert.match(JSON.parse(s.log.review.at(-1)[1].content).corrected.join(' '),/The debt.*The spy/);
    const {at,who}=s.h.data().frames.at(-1);s.h.data().messages=[{id:'m1',user:'a',answer:'b',at,who},{id:'m2',user:'c',answer:'d',at,who}];s.h.data().decisions=['Now true: x'];
    const gone=await s.h.action('unsay','m1');assert.equal(s.h.view().messages.length,1);gone.undo();assert.equal(s.h.view().messages.length,2);
    await s.h.action('unsettle','Now true: x');assert.deepEqual(s.h.view().decisions,[]);
});
test('genre and experience can be chosen before the Director is on',async()=>{
    const s=await start();
    await s.h.action('genre','Quiet mystery');await s.h.action('experience','A slow feud');assert.equal(s.log.review.length,0,'without any request');
    await s.h.on();await s.say('a');const q=JSON.parse(s.log.review[0][1].content);assert.equal(q.genre,'Quiet mystery');assert.equal(q.experience,'A slow feud');
});
test('what is taken out leaves the present plan, and a stubborn model cannot bring it back',async()=>{
    let title='The harbour debt';
    const move={kind:'opening',because:'He is owed',changes:'The price'};
    const s=await start({speak:()=>'Bas slams the hammer down. Agnes wipes the bar.\n\nBas: "Pay first."',
        review:()=>JSON.stringify({theme:'T',question:'',scene:'S',cast:[],world:[],offstage:[],plans:[{title,opening:'The harbourmaster lays the ledger open',release:'',basis:''},{title:'The fair',opening:'Drums on the hill',release:'',basis:''}],
            parallel:{thread:'The spy',now:'waits',unseen:'',next:''},wants:{Bas:'money',Agnes:'peace'},owed:['Bas lent a hammer'],cue:'Bas lays the harbour ledger open',speaker:'Bas',move,approach:'initiative',pace:'space',reviewAfter:1})});
    await s.h.on();await s.say('a');
    const state=()=>s.h.data().frames.at(-1).state;
    // The cue is set by hand, so the test does not hang on how often the Director may move.
    Object.assign(state(),{cue:'Bas lays the harbour ledger open',speaker:s.h.view().state.speaker||'The Copper Kettle',actor:'Bas',move});
    const out=await s.h.action('person',{do:'remove',name:'Bas'});
    assert.deepEqual(state().wants,{Agnes:'peace'});assert.equal(state().cue,'','nor is his cue played');
    await out.undo();assert.equal(state().wants.Bas,'money');assert.match(state().cue,/ledger/);
    const drop=await s.h.action('drop',{what:'plan',title:'The harbour debt'});
    assert.equal(state().cue,'','the next move goes with its plan');await drop.undo();
    assert.match(state().cue,/ledger/);assert.equal(state().retired,undefined);
    await s.h.action('drop',{what:'plan',title:'The harbour debt'});await s.h.action('drop',{what:'thread'});await s.h.action('person',{do:'remove',name:'Bas'});
    title='A debt at the harbour';s.log.review.length=0;
    await s.say('b');await s.say('c');
    assert.ok(JSON.parse(s.log.review.at(-1)[1].content).passedPlans.includes('The harbour debt'));
    assert.deepEqual(state().plans.map(p=>p.title),['The fair']);assert.equal(state().parallel,undefined);
    assert.deepEqual(Object.keys(state().wants),['Agnes']);assert.notEqual(state().actor,'Bas');
    for (const m of s.log.review.slice(1)) assert.ok(!JSON.stringify(JSON.parse(m[1].content).previous.wants).includes('Bas'));
    await s.say('I ask about the harbour debt.');await s.say('d');
    assert.ok(state().plans.some(p=>/harbour/.test(p.title)),'the player can raise it again');
});
test('a settled question that is forgotten can be answered again',async()=>{
    const d={},pos={who:'you',keys:['1'],at:'1'};
    advice(d,pos,'slip','The gate was shut, now it is open.');const [q]=notices(d,pos);
    decided(d,q.key,'Now true: '+q.content);assert.equal(notices(d,pos).length,0);
    const back=reopen(d,d.decisions[0]);assert.deepEqual(d.decisions,[]);assert.equal(notices(d,pos)[0].key,q.key);
    back();assert.equal(notices(d,pos).length,0);assert.equal(d.decisions.length,1);
});
test('the next move can be changed, dropped or written by the player, and that is what the reply gets',async()=>{
    const cues=['Agnes tells everyone the inn sells nothing but soup.','Agnes tells everyone the inn sells nothing but soup.','Agnes puts the price list on the table.'];
    let n=0;
    const s=await start({review:()=>JSON.stringify({theme:'T',question:'',scene:'S',cast:[],world:[],offstage:[],plans:[],wants:{Agnes:'peace'},approach:'initiative',pace:'space',evidence:'Agnes laughs and wipes the bar',speaker:'The Copper Kettle',cue:cues[Math.min(n++,2)],move:{kind:'shift',because:'the question about prices',changes:'everyone knows the house rule'},reviewAfter:1})});
    const cue=()=>s.h.view().state.cue, asked=()=>JSON.parse(s.log.review.at(-1)[1].content);
    await s.h.on();await s.say('Hello.');
    assert.equal(cue(),cues[0]);
    const gone=await s.h.action('drop',{what:'cue'});assert.equal(cue(),'');gone.undo();assert.equal(cue(),cues[0]);assert.equal(s.h.view().state.move.kind,'event','a label from an older version loses no move');
    const reviews=s.log.review.length;
    await s.h.action('drop',{what:'another'});await pause();await pause();
    assert.equal(s.log.review.length,reviews+1);assert.deepEqual(asked().turnedDown,[{move:cues[0],asked:'another'}]);assert.equal(asked().corrected,undefined);
    assert.match(s.log.review.at(-1)[0].content,/same subject, done differently.*Neither refuses its subject/);
    assert.equal(cue(),'','the same move again is not taken');
    await s.h.action('drop',{what:'cue'});await s.h.action('prepare');await pause();
    assert.equal(cue(),cues[2]);
    const mine='Agnes names her price {and} waits for an answer.';
    const said=await s.h.action('recue',mine);
    assert.equal(cue(),'Agnes names her price and waits for an answer.');assert.equal(s.h.view().state.move,undefined);
    said.undo();assert.equal(cue(),cues[2]);await s.h.action('recue',mine);
    await s.say('Well?');
    assert.ok(s.h.log.prompts.some(p=>JSON.stringify(p).includes('Agnes names her price and waits for an answer')),'the reply was given the player’s move');
});
