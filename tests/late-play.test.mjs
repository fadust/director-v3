import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readReply,position,KEY} from '../story.js';
import {applyUpdate,updateRequest,profiles,planningPeople,samePerson} from '../profiles.js';
import {recent} from '../chronicle.js';
import {yard} from './yard.mjs';
import {planMessages, parsePlan} from '../agent.js';

test('the first handoff has room, later reviews check for a change before holding again',()=>{
    const lastCue='A passenger wants a cabin.';
    const brief=opt=>planMessages({speakers:['Harbour'],experience:'Sail safely',afterReply:true,lastCue,...opt})[0].content;
    const previous={playing:'Passenger waits for the fare.'};
    const first=brief({delivery:{sent:true,cue:lastCue}});
    assert.match(first,/cue and move stay empty this once/);
    assert.doesNotMatch(first,/Compare the newest reply/);
    assert.match(brief({previous,delivery:{sent:false}}),/Compare the newest reply/);
    assert.doesNotMatch(brief({previous:{ended:previous.playing}}),/Compare the newest reply/);
});

test('two plots follow their own plans across a change of approach, with no automatic scene cue',()=>{
    const opts={experience:'Rescue the harbour and keep the sisters together.',speakers:['Harbour']};
    const a={title:'The pier',plot:'A takeover could put fishing families out of work.',opening:'Mira asks the bank to delay the sale.'};
    const b={title:'Tess abroad',plot:'Tess could leave her sister to keep the family solvent.',opening:'Tess asks the captain about wages.'};
    const read=(plans,previous,extra={})=>parsePlan(JSON.stringify({theme:'Low tide',scene:'The crew eats.',plans}),{...opts,previous,...extra});
    const previous=read([a,b]);
    const current=read([b,{title:a.title,opening:'Mira offers the crews a share.'}],previous);
    assert.deepEqual(current.plans.map(p=>p.plot),[b.plot,a.plot]);
    const packet=JSON.parse(planMessages({...opts,previous:current})[1].content);
    assert.equal(packet.previous.plans[1].opening,'Mira offers the crews a share.');
    assert.equal(packet.previous.plans[1].plot,a.plot);
    assert.equal(current.cue,'');
    assert.equal(read([{title:a.title,opening:'New purpose.'}],current,{experienceChanged:true}).plans[0].plot,undefined);
    assert.equal(JSON.parse(planMessages({...opts,previous:current,experienceChanged:true})[1].content).previous.plans.length,0);
});

const A='<bbs_start>2026/5/9 08:00</bbs_start>',B='<bbs_end>2026/5/9 12:50</bbs_end>',C='<bbs_start>2026/5/9 12:55</bbs_start>';
const line='Mira will use Vale in the shop. The deed still says Holt.';
const extra='<details><summary>RIDE BOOKER</summary>False claim.</details>';
const row=s=>({mes:s,name:'Harbour',swipe_id:0});
function harbour(mes) {
    const data={profiles:[{name:'Mira Holt',at:'0',field:'ties',value:"Tess’s sister",by:'story'}],frames:[]};
    const c={name1:'Sam',chatId:'pier',characterId:0,chat:[row(mes)],characters:[{name:'Harbour',avatar:'port.png',description:'The family shop.'}],chatMetadata:{[KEY]:data}};
    return {c,data,pos:position(c)};
}
test('A late decision counts as evidence on the selected swipe, never the discarded swipe or afterword',()=>{
    const text=A+'Mira and Tess finish lunch.'+B+'\n'+line+'\n'+C+'\n*Closing commentary.*'+extra;
    const {c,data,pos}=harbour(text);
    const {time,text:scene}=readReply(text);
    assert.equal(time,'2026/5/9 12:55');assert.ok(scene.endsWith(line));assert.doesNotMatch(scene,/False claim|Closing commentary/);
    const put=proof=>applyUpdate(c,pos,data,JSON.stringify({people:[{name:'Mira Holt',message:0,proof,fields:{ties:'Shop name Mira Vale. Tess’s sister.'}}]}));
    assert.equal(put("Mira calls herself Mira Ash"),0);
    assert.equal(put('False claim.'),0);
    assert.equal(put(line),1);assert.match(profiles(data,pos).get('Mira Holt').ties.value,/Vale/);
    c.chat[0]={...row(A+'Mira calls herself Mira Ash.'+B),swipe_id:1};
    assert.equal(profiles(data,position(c)).get('Mira Holt').ties.value,"Tess’s sister");
});
test('Ordinary close and restart keep their text boundaries',()=>{
    assert.equal(readReply(A+'Lunch.'+B+'Commentary.'+extra).text,'Lunch.');
    assert.equal(readReply(A+'Lunch.'+B+'\n'+C+line+extra).text,'Lunch.\n'+line);
    assert.equal(readReply(A+'Lunch.'+B+C+line+B+extra).text,'Lunch.'+line);
});
for (const size of [2580,5480]) test('Keep the first exchange and last decision in both Cast and world at '+size+' characters',()=>{
    const text=A+'Mira opens the shop. '+'a'.repeat(size)+' '+line+B;
    const {c,pos,data}=harbour(text);
    for(const m of [JSON.parse(updateRequest(c,pos,data)[1].content).messages[0],recent(c,pos,0,2,17000)[0]]){
        assert.ok(m.text.startsWith('Mira opens'));assert.ok(m.text.endsWith(line));assert.ok(m.text.length<=4000);
        if(size<3000)assert.equal(m.text,readReply(text).text);
    }
});
test('A shared public surname cannot select both people as one',()=>{
    assert.equal(samePerson('Vale',['Mira Vale','Tess Vale']),undefined);
    assert.equal(samePerson('Mira',['Mira Vale','Tess Vale']),'Mira Vale');
});
for(const delivered of [true,false]) test('Book-only work reaches both prompts, temporary until confirmed, World Info '+(delivered?'fits':'does not fit'),async()=>{
    const x=await yard({older:false,worldInfo:rows=>delivered?rows:[]});
    const title='Dock surveyor';
    globalThis.STBaiBaiBook={getSnapshot:()=>({npcs:[{name:'Mira',title}]}),getHistory:()=>({text:'Harbour',nodes:[]})};
    const director=()=>{const c=globalThis.SillyTavern.getContext();return planningPeople(c,position(c),x.h.data(),{}).people.join('\n')};
    await x.write('ties','Tess’s sister');
    await x.say('I wave at Mira.','Mira smiles.');
    for(const s of [x.sent(),director()]) {assert.equal(s.split(title).length,2);assert.match(s,/Tess’s sister/)}
    assert.ok(!x.row().includes(title));
    await x.write('role','');
    await x.say('I wave at Mira.','Mira walks over.');
    for(const s of [x.sent(),director()]) assert.ok(!s.includes(title));
    delete globalThis.STBaiBaiBook;
});
test('A normal ten-review interval keeps the earlier appointment and the middle of the previous reply without another request',()=>{
    globalThis.STBaiBaiBook=undefined;
    const {c,data}=harbour('Mira works at the dock.');
    const memory={nodes:[],history:'The ferry crosses daily. '.repeat(1100)};
    data.profileRuns=[{at:position(c).at}];
    const decree='Mira, you run the ferry office from today.';
    const deed='Mira and Tess sign the warehouse lease.';
    for (let turn=1;turn<=10;turn++){
        c.chat.push({name:'Sam',is_user:true,mes:turn===5?decree:'I check the berth.'});
        c.chat.push(row(A+'Mira returns. '+'The boat comes in. '.repeat(74)+(turn===9?deed:'')+'The ferry departs. '.repeat(74)+B));
    }
    const pos=position(c);
    const ask=updateRequest(c,pos,data,[],memory);
    const packet=JSON.parse(ask[1].content);
    assert.equal(ask.length,2);
    assert.equal(packet.messages.length,20);
    assert.equal(packet.messages.find(m=>m.number===9).text,decree);
    assert.ok(packet.messages.find(m=>m.number===18).text.includes(deed));
    assert.ok(recent(c,pos,1,26,17000).find(m=>m.number===18).text.includes(deed));
    assert.ok(packet.messages.reduce((n,m)=>n+m.text.length,0)<=18000);
    const answer=JSON.stringify({people:[{message:9,name:'Mira Holt',proof:decree,fields:{role:'Ferry office manager'}}]});
    assert.equal(applyUpdate(c,pos,data,answer,[],memory),1);
    assert.equal(profiles(data,pos).get('Mira Holt').role.value,'Ferry office manager');
    assert.equal(profiles(data,pos).get('Mira Holt').ties.value,'Tess’s sister');
    const repeated=JSON.parse(updateRequest(c,pos,data,[],memory)[1].content);
    assert.deepEqual(repeated.messages.map(m=>m.number),[19,20]);
});
