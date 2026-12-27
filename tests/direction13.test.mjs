import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {planMessages,parsePlan} from '../agent.js';
import {position,record,remember,reading,scenePrompt,turnBoundary,wantsQuiet,playable} from '../story.js';
import {selectTurns} from '../round.js';
import {planningCast} from '../cast.js';
const cast=()=>{
    const characters=['Riverside','Nell','Kit'].map(name=>({name,avatar:name+'.png'}));
    const c={characters,chatId:'Print',groupId:'town',name1:'Rowan',characterId:0,groups:[{id:'town',members:characters.map(x=>x.avatar)}],chat:[],chatMetadata:{}};
    const d=record(c);d.enabled=true;d.castConfig={roles:{'Riverside.png':'both'}};
    return {c,d};
};
const base={move:{kind:'challenge',because:'The ferry is leaving.',changes:'Kit may miss the contract.'},theme:'Work',question:'When?',scene:'Tea',world:[],cast:[],plans:[],offstage:[],pace:'shared',channel:'effect',speaker:'Kit',cue:'sealed proofs / ferry deadline'};
test('Riverside receives Kit’s cue while the actor stays identifiable',()=>{
    const {c,d}=cast(),pos=position(c);
    const input=planningCast(c,pos);
    const state=parsePlan(JSON.stringify(base),input);
    assert.equal(state.actor,'Kit');assert.equal(state.speaker,'Riverside');
    remember(d,pos,{id:1,state,basis:pos.basis});
    const offered=playable(c,pos,d);
    assert.match(scenePrompt(offered.state.cue,'normal',offered.state),/Kit · sealed proofs/);
    const watch=parsePlan(JSON.stringify({...base,pace:'watch'}),input);
    assert.match(turnBoundary(c,'watch',false,watch.watch.actor),/Follow Kit acting/);
    assert.equal(watch.watch.actor,'Kit');assert.equal(watch.watch.speaker,'Riverside');
    const away=planningCast(c,pos,{participants:[{id:'Kit.png',presence:'away'}]});
    assert.equal(parsePlan(JSON.stringify(base),away).cue,'');
    assert.equal(parsePlan(JSON.stringify({...base,speaker:'Ghost'}),input).cue,'');
    assert.equal(parsePlan(JSON.stringify(base),{...input,unified:false}).cue,'');
});
test('quiet works between reviews and does not suppress ordinary questions about quiet objects',()=>{
    const {c,d}=cast();d.castConfig.roles['Riverside.png']='world';
    c.chat.push({is_user:true,mes:'I’d like a little quiet for a minute.'});
    const pos=position(c);
    assert.equal(wantsQuiet(c),true);
    const state={pace:'shared',nextSpeakers:['Kit','Nell']};
    assert.deepEqual(selectTurns(c,pos,state,'normal','Kit.png'),['Kit.png']);
    assert.match(turnBoundary(c,'normal',true),/silent response/);
    c.chat[0].mes='Can we use the quiet room?';
    assert.equal(wantsQuiet(c),false);
    assert.equal(selectTurns(c,pos,state,'normal','Kit.png').length,2);
    assert.equal(selectTurns(c,pos,{...state,pace:'space',approach:'listen'},'normal','Kit.png').length,1);
});
test('a quoted call after an action outranks the previous speaker',()=>{
    const {c,d}=cast();d.castConfig.roles['Riverside.png']='world';
    for(const mes of ['I stumble. “Nell! Get us moving!”','I stumble. "Nell, help!"']){
        c.chat=[{is_user:true,mes}];
        assert.deepEqual(selectTurns(c,position(c),{nextSpeakers:['Kit']},'normal','Kit.png'),['Nell.png']);
    }
    c.chat=[{is_user:true,mes:'I ask Kit, “Nell is still here, right?”'}];
    assert.deepEqual(selectTurns(c,position(c),{},'normal','Nell.png'),['Kit.png']);
});
test('intent stays out of played evidence, branch-specific review expires when edited',()=>{
    const {c,d}=cast();const playerIntent='I try to open the drawer';
    const input={scene:[{name:'Nell',text:'The drawer is locked.'}],playerIntent};
    const pkt=JSON.parse(planMessages(input)[1].content);
    assert.equal(pkt.playerIntent,playerIntent);
    assert.doesNotMatch(JSON.stringify(pkt.scene),/try to open/);
    c.chat.push({name:c.name1,is_user:true,mes:playerIntent});
    const pos=position(c);
    remember(d,pos,{id:1,basis:pos.basis,state:{...base}});
    c.chat[0].mes='I leave.';
    assert.equal(reading(d,position(c)).frame,null);
    assert.match(turnBoundary(c,'watch',false),/Rowan has supplied no action/);
    assert.match(turnBoundary(c,'watch',false),/Follow one NPC doing something they can do alone/);
    assert.equal(turnBoundary(c,'normal',false),'');
});
