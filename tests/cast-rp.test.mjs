import test from 'node:test';
import assert from 'node:assert/strict';
import {direction, position} from '../story.js';
import {amend, applyUpdate, profiles, updateRequest, planningPeople} from '../profiles.js';

const name='Nora Vale';
function story() {
    const c={chatId:'bridge',name1:'Sam',chat:[],characterId:0,characters:[{name:'Bridge',avatar:'bridge'}],chatMetadata:{}};
    const data={profiles:[],frames:[]}, at=()=>position(c);
    const turn=(line,text)=>c.chat.push({name:'Sam',is_user:true,mes:line},{name:'Bridge',mes:text});
    turn('I start my watch.','Nora Vale is the steward.');
    amend(data,at(),{name,field:'ties',value:'master pilot'});
    const read=(memory,job={})=>JSON.parse(updateRequest(c,at(),data,[],memory,false,job)[1].content);
    const answer=(person={},job={})=>applyUpdate(c,at(),data,JSON.stringify({people:[{name,...person}]}),[],null,job);
    return {c,data,at,turn,read,answer,cast:()=>profiles(data,at()).get(name)};
}

test('Cast sees a reassignment omitted from a covering summary until the first successful update',()=>{
    const {turn,read,answer}=story();
    const memory={history:'The ship is at sea. '.repeat(1300),nodes:[{floorStart:0,floorEnd:7,text:'The crew changed watch.'}]};
    answer();
    turn('Nora, you keep the chart room from today.','Nora takes the key.');
    turn('I check the locks.','They hold.');
    turn('I return to the helm.','The watch changes.');
    const req=read(memory);
    assert.deepEqual(req.messages.map(m=>m.number),[2,3,4,5,6,7]);
    assert.match(req.messages[0].text,/chart room/);
    answer();
    const repeat=read(memory);
    assert.deepEqual(repeat.messages.map(m=>m.number),[6,7]);
    assert.ok(JSON.stringify(req).length<=JSON.stringify(repeat).length+100);
});

test('The cap is six played messages with Book, with the unassisted history unaffected',()=>{
    const {turn,read}=story();
    for(let i=0;i<9;i++)turn('I check the deck.','Nora Vale signals the bridge.');
    assert.deepEqual(read({history:'An earlier voyage.'}).messages.map(m=>m.number),[14,15,16,17,18,19]);
    assert.equal(read(null).messages.length,20);
});

test('Numbered quotations still have to match and pre-edit evidence cannot undo the correction',()=>{
    const {answer,turn,cast}=story();
    turn('I give Nora the keys.','Nora Vale takes charge of the chart room.');
    const fields={ties:'chart keeper'};
    assert.equal(answer({message:1,proof:'message 1: Nora Vale is the steward.',fields:{ties:'steward'}}),0);
    assert.equal(answer({message:3,proof:'[Message 3] Nora Vale takes charge of the mail room.',fields}),0);
    assert.equal(cast().ties.value,'master pilot');
    assert.equal(answer({message:3,proof:'Msg. #3 — Nora Vale takes charge of the chart room.',fields}),1);
    assert.equal(cast().ties.value,'chart keeper');
});

test('A slow update cannot mark subsequent events as read',()=>{
    const {turn,read,answer}=story(), memory={history:'They sail.'}, job={};
    read(memory,job);
    turn('I pass Nora the keys.','Nora takes the night watch.');
    turn('I head to the hold.','The bell rings.');
    answer({},job);
    assert.deepEqual(read(memory).messages.map(m=>m.number),[2,3,4,5]);
});
test('The Director can see the second duty on a recent assignment as well as the job title',()=>{
    const {c,data,at,turn,answer}=story();
    data.profiles=[];
    const proof='Nora Vale takes charge of the harbour and the night watch.';
    const ties='harbour master of the northern port, reports to the council, also assigns the night watch';
    turn('I sign the document.',proof);
    assert.equal(answer({message:3,proof,fields:{ties}}),1);
    assert.ok(planningPeople(c,at(),data,{}).people.join(' ').includes(ties));
});
test('Empty age labels drop out while a useful range remains provisional',()=>{
    for(const age of ['adult','an adult','grown woman','unknown','early thirties']) {
        const {answer,read,data,cast}=story(),job={};
        read(null,job);answer({guess:{age}},job);
        assert.equal(data.guesses.find(g=>g.field==='age')?.value,age==='early thirties'?age:'');
        assert.equal(cast().age,undefined);
    }
});

test('Coordinated names in a location or purpose do not hide the next independent action',()=>{
    const way=mes=>direction({name1:'Sam',chat:[{is_user:true,mes}]},['Mina','Tari','Hugo']);
    assert.equal(way('I put my chart where Mina, Tari and Hugo can see. "Here."'),'play');
    assert.equal(way('I speak quietly so that Mina and Tari cannot hear. "Stay."'),'play');
    assert.equal(way('I sit where Mina and Tari sit and Hugo tears the map. "Wait."'),'full');
    assert.equal(way('I kick the door, so Mina and Tari jump back.'),'full');
    assert.equal(way('I hold it up so Mina and Tari can see the marks.'),'play');
    assert.equal(way('I ask Mina to check the hatch while I record our cargo.'),'play');
    assert.equal(way('At midnight there are only two customers left, I politely close up.'),'partial');
    assert.equal(way('Then the evening service comes around, some customers come in groups and some alone.'),'full');
});
