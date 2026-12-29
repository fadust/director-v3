import {test} from 'node:test';
import assert from 'node:assert/strict';
import {planMessages,chatMessages} from '../agent.js';
import {parsePlan} from './grounded.mjs';
const group=scenarios=>({cards:scenarios.map((scenario,i)=>({name:'Actor'+i,scenario,description:'separate '+i})),roster:[]});
const packet=input=>JSON.parse(planMessages(input)[1].content);
test('planning shares an exact scenario across nonadjacent cards without mutating the originals',()=>{
    const input=group(['Same place','Elsewhere','Same place','','']);
    const before=structuredClone(input);
    const {cards}=packet(input);
    assert.deepEqual(cards.map(c=>c.scenario),['Same place','Elsewhere','','','']);
    assert.equal(cards[2].scenarioRef,0);
    assert.equal(cards[2].description,'separate 2');
    assert.equal(cards[4].scenarioRef,undefined);
    assert.deepEqual(input,before);
    assert.equal(JSON.parse(chatMessages({...input,spoilers:true})[1].content).cards[2].scenario,'Same place');
});
test('compare full originals, keep the longest allocated scenario, respect 10k total',()=>{
    const repeat='a'.repeat(3000);
    const input=group([repeat+'Y'+repeat,repeat+'X'+repeat,repeat+'Y'+repeat]);
    input.cards[2].priority=true;
    const cards=packet(input).cards;
    assert.equal(cards[2].scenarioRef,0);
    assert.equal(cards[1].scenarioRef,undefined);
    assert.ok(cards[0].scenario.length>cards[1].scenario.length);
    assert.ok(cards.reduce((s,c)=>s+c.description.length+c.personality.length+c.scenario.length,0)<=10000);
});
test('opening reminder applies only before a player line or prior reading',()=>{
    const prompt=x=>planMessages(x)[0].content;
    const scene=[{user:false,name:'Kit',text:'Are you coming?'}];
    assert.match(prompt({scene}),/No player line appears/);
    assert.match(prompt({scene,playerIntent:'I try to open it'}),/BEFORE that line/);
    assert.doesNotMatch(prompt({scene,watching:true}),/BEFORE that line/);
    for(const extra of [{playerIntent:'No thanks'},{previous:{theme:'Trust'}},{scene:[{user:true,text:'Yes'}]}])
        assert.doesNotMatch(prompt({scene,...extra}),/No player line appears/);
});
test('evidence still requires a real passage even when the same fact appears on a card',()=>{
    const input={scene:[{id:0,name:'Kit',text:'Kit lifts his mug.'}],cards:[{name:'Kit',scenario:'The shop opens at nine.'}]};
    const plan={theme:'Trust',question:'Who?',scene:'Shop',plans:[],cast:['Kit lifts his mug.'],world:['The shop opens at nine.'],offstage:[]};
    const result=parsePlan(JSON.stringify(plan),input);
    assert.deepEqual(result.cast,plan.cast);
    assert.deepEqual(result.world,[]);
    assert.deepEqual(result.unverified,plan.world);
});
test('reviewAfter in the response shape accepts 3, with the existing safe default',()=>{
    const sys=planMessages(group(['a','a']))[0].content;
    const sample=JSON.parse(sys.split('Use this shape:\n')[1].split('\n')[0]);
    assert.equal(sample.reviewAfter,2);
    const state={theme:'Trust',question:'Who?',scene:'Shop',plans:[],cast:[],world:[],offstage:[]};
    assert.equal(parsePlan(JSON.stringify({...state,reviewAfter:3})).reviewAfter,3);
    assert.equal(parsePlan(JSON.stringify(state)).reviewAfter,2);
});
