import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planMessages,consultation} from '../agent.js';
import {parsePlan} from './grounded.mjs';
import {castConfig,planningCast,sceneContext,readScene,openingIds} from '../cast.js';
import {KEY,position,record,playable,remember,add} from '../story.js';
import {selectTurns,rounds} from '../round.js';
function fixture(n=3) {
    const characters=Array.from({length:n},(_,i)=>({name:'Person'+i,avatar:i+'.png',description:('Private lore of '+i+' ').repeat(180),personality:'Shy',data:{extensions:{world:'Book '+i}}}));
    const group={id:'G',members:characters.map(c=>c.avatar),disabled_members:[]};
    const c={name1:'Visitor',characterId:0,chat:[],groupId:'G',groups:[group],characters,chatMetadata:{},chatId:'test'};
    const d=record(c); d.enabled=true;return {c,d,group};
}
test('50 residents, simultaneous setting and late direct address, capped 10k planning budget',()=>{
    const {c,d}=fixture(50);
    d.castConfig={roles:{'35.png':'world'}};
    c.chat.push({is_user:true,mes:'Person49, may I come in?'});
    const pos=position(c);
    const input=planningCast(c,pos);
    const packet=JSON.parse(planMessages(input)[1].content);
    assert.equal(packet.roster.length,50);
    assert.equal(packet.speakers.length,49);
    assert.ok(packet.cards.slice(0,2).some(ch=>ch.name==='Person49'));
    assert.ok(packet.cards.slice(0,2).some(ch=>ch.name==='Person35'));
    assert.ok(packet.cards.reduce((n,x)=>n+x.description.length+x.personality.length+x.scenario.length,0)<=10000);
    assert.deepEqual(selectTurns(c,pos,{nextSpeakers:['Person2']},'normal','2.png'),['49.png']);
    assert.doesNotMatch(sceneContext(c,pos),/Private lore of 10 /);
    assert.match(sceneContext(c,pos),/Private lore of 35 /);
});
test('world role is silent, muted observers keep profiles and a remote person can speak',()=>{
    const {c,d,group}=fixture();
    group.disabled_members=['1.png'];d.castConfig={roles:{'0.png':'world'}};
    const pos=position(c);
    const state={participants:[{id:'1.png',presence:'present'},{id:'2.png',presence:'remote'}]};
    assert.deepEqual(selectTurns(c,pos,state,'normal','0.png'),['2.png']);
    c.characterId=2;
    assert.match(sceneContext(c,pos,state),/Private lore of 1 /);
    assert.deepEqual(pos.speakers,['Person2']);
    const changed={};
    readScene({participants:[{name:'Person2',presence:'away',knowledge:'does not know A'}]},planningCast(c,pos,state),changed);
    assert.deepEqual(selectTurns(c,pos,changed,'normal','2.png'),[]);
    assert.doesNotMatch(sceneContext(c,pos,changed),/does not know A/);
});
test('overrides stay on their branch, narrator does not turn greetings into history',()=>{
    const {c,d}=fixture();d.castConfig={roles:{'1.png':'both'}};
    for(const ch of c.characters){ch.first_mes='Hello from '+ch.name;c.chat.push({original_avatar:ch.avatar,mes:ch.first_mes});}
    let pos=position(c);assert.deepEqual([...openingIds(c,pos)],[0,2]);
    add(d.presence??=[],pos,{avatar:'2.png',value:'away'});
    assert.equal(position(c).members[2].override,'away');
    c.chat[2].mes='another opening';
    assert.equal(position(c).members[2].override,'auto');
    assert.deepEqual(selectTurns(c,pos,{},'normal','0.png'),['1.png']);
});
test('round preserves cue until second speaker and retires it after the receipt',()=>{
    const {c,d}=fixture();
    const pos=position(c);
    const state={speaker:'Person1',cue:'keys due',nextSpeakers:['Person0','Person1']};
    remember(d,pos,{id:'x',basis:pos.basis,state});
    const r=rounds(()=>c,()=>position(c),assert.fail);
    r.start({type:'normal'});
    assert.equal(r.draft(c,pos,state,'normal',pos,assert.fail).anchor,pos.at);
    c.chat.push({name:'Person0',mes:'I leave the door open.'});
    const now=position(c);
    r.received(now,c.chat[0]);c.characterId=1;
    const {anchor}=r.draft(c,now,state,'normal',now,assert.fail);
    assert.equal(playable(c,now,d,'normal',anchor).state.cue,'keys due');
    add(d.receipts,now,{frame:'x'});
    assert.equal(playable(c,now,d,'normal',anchor),null);
});
test('camera stays on the current player choice and discarded secrets remain private',()=>{
    const {c,d}=fixture();
    const input=planningCast(c,position(c));
    const value={theme:'Quiet',question:'Why?',scene:'A meal',cast:[],world:[],plans:[],offstage:[],pace:'space',background:'quiet',approach:'listen',
        participants:[{name:'Person2',presence:'away',knowledge:'secret betrayal'}],nextSpeakers:['Invented','Person0','Person0']};
    const state=parsePlan(JSON.stringify(value),input);
    assert.deepEqual(state.nextSpeakers,['Person0']);
    assert.equal(state.cue,'');
    assert.doesNotMatch(sceneContext(c,position(c),state),/secret betrayal/);
});
