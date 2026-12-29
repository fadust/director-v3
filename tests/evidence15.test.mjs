import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planMessages,chatMessages} from '../agent.js';
import {parsePlan} from './grounded.mjs';

const scene=[
    {id:3,name:'Ada',text:'Ada already opened the door.'},
    {id:4,name:'Nell',text:'Hold on. The pin is stuck.'},
    {id:5,name:'Kit',text:'The pin is stuck.'},
    {id:6,name:'Hidden',text:'The pin is loose.',visible:false},
];
const input={scene,viewFrom:4,cards:[{name:'Kit',scenario:'The ferry departs at noon.'}],playerIntent:'I try to release it.'};
const read=(cast,world,extra={},options=input)=>parsePlan(JSON.stringify({
    theme:'Trust',question:'Who?',scene:'Gangway',plans:[],offstage:[],cast,world,...extra
}),options);
const packet=input=>JSON.parse(planMessages(input)[1].content);

test('only the current viewpoint gets selectable keys and displayed sources use the selected speaker',()=>{
    const messages=packet(input).scene;
    assert.deepEqual(messages.map(m=>m.id),[4,5]);
    assert.deepEqual(messages.map(m=>Object.values(m.passages).join('')),scene.slice(1,3).map(m=>m.text));
    const state=read(['P1'],['P2']);
    assert.deepEqual(state.cast,['Hold on.']);
    assert.deepEqual(state.world,['The pin is stuck.']);
    assert.deepEqual(state.sources,{cast1:'Nell · 5',world1:'Nell · 5'});
    assert.equal(read([],['P3']).sources.world1,'Kit · 6');
    assert.equal(JSON.parse(chatMessages(input)[1].content).scene[0].text,scene[1].text);
});

test('invented keys, a hidden reply, prior viewpoint, card facts and pending actions remain unverified',()=>{
    const bad=['P0','P4','The pin is loose.','Ada already opened the door.','The ferry departs at noon.'];
    const state=read(bad,[input.playerIntent]);
    assert.deepEqual(state.unverified,[...bad,input.playerIntent]);
    assert.deepEqual(state.sources,{});
    assert.deepEqual(state.world,[]);
});

test('numbered excerpts retain non-English text and do not authorize trace or hidden information',()=>{
    const sample={...input,scene:[{id:8,name:'Yue',text:'她停下了。门还没关。'}],delivery:{sent:true,pace:'shared',frame:5,replyIndex:8}};
    const state=read(['P1'],['P2'],{trace:'P1'},sample);
    assert.deepEqual(state.cast,['她停下了。']);
    assert.deepEqual(state.world,['门还没关。']);
    assert.equal(state.sharedReview.trace,'');
    assert.equal(read([],[],{trace:'门还没关。'},sample).sharedReview.trace,'门还没关。');
});

test('numbered passages are reproducible across a private lookup and a new input changes them',()=>{
    assert.deepEqual(packet({...input,recalled:{matches:[]}}).scene,packet(input).scene);
    const state=read(['P1'],[],{},{scene:[{id:13,name:'Rowan',text:'I let go.'}]});
    assert.deepEqual(state.cast,['I let go.']);
    assert.equal(state.sources.cast1,'Rowan · 14');
});

test('short selections include context from the same message and stop at speaker boundaries',()=>{
    const sample={scene:[{id:4,name:'Kit',text:'"Rowan. Are you sure?"'},{id:5,name:'Nell',text:'No.'},{id:6,name:'Kit',text:'It is getting late.'}]};
    const result=read(['P1','P3'],[],{},sample);
    assert.deepEqual(result.cast,['"Rowan. Are you sure?"']);
    assert.deepEqual(result.unverified,['P3']);
    assert.equal(result.sources.cast1,'Kit · 5');
});

test('separately selected adjacent sentences are displayed once',()=>{
    const sample={scene:[{id:4,name:'Riverside',text:'Nell nods. Kit wraps his hands around his mug. The three of you sit.'}]};
    const result=read(['P1','P2'],['P3'],{},sample);
    assert.deepEqual(result.cast,['Nell nods.','Kit wraps his hands around his mug.']);
    assert.deepEqual(result.world,['The three of you sit.']);
});
