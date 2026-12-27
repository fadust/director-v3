import assert from 'node:assert/strict';
import test from 'node:test';
import {planMessages,parsePlan} from '../agent.js';
import {scenePrompt} from '../story.js';

const experience='Recover the missing transmission with a quiet act of solidarity and a public correction before sunset.';
const journey={start:'Signal lost',to:experience,now:'The lights return.',unmet:'public correction; the last transmission',way:4,held:4,began:'08:00',ends:'18:00'};
const previous={journey,still:2,run:0};
const opts={experience,previous,speakers:['Jo'],storyTime:'13:00'};
const packet=(o={})=>JSON.parse(planMessages({...opts,...o})[1].content);
const read=(patch={},o={})=>parsePlan(JSON.stringify({theme:'Aerial',scene:'Jo turns the dial.',cast:[],world:[],offstage:[],plans:[],journey:{now:'Jo tries the dial.',turned:true,...patch}}),{...opts,...o});
test('The chosen means survive a terse review and are private to the planner',()=>{
 const state=read({to:'Recover transmission'});
 assert.equal(state.journey.to,experience);
 assert.equal(state.journey.unmet,journey.unmet);
 assert.equal(packet({previous:state}).previous.journey.unmet,journey.unmet);
 assert.doesNotMatch(scenePrompt('Jo turns the dial','normal',state),/public correction|unmet|directNow/);
});
test('Only one missing part is raised following space in solo and group play',()=>{
 for(const roster of [undefined,[{name:'Jo',role:'character'}]])assert.equal(packet({roster}).directNow,'public correction');
 for(const still of [0,1])assert.equal(packet({previous:{...previous,still}}).directNow,undefined);
 assert.equal(packet({previous:{...previous,journey:{...journey,unmet:''}}}).directNow,undefined);
});
test('Focus stays out of free play, changes, rereads, a mood, and closing time',()=>{
 for(const turn of [{experience:''},{experienceChanged:true},{rereading:true},{personaChanged:true},{previous:{...previous,journey:{...journey,to:''}}},{storyTime:'16:00'},{storyTime:'18:01'}]){
  assert.equal(packet(turn).directNow,undefined);
  assert.doesNotMatch(planMessages({...opts,...turn})[0].content,/Direct now:/);
 }
 assert.equal(packet({experienceChanged:true}).previous.journey,undefined);
 assert.equal(read({to:'A walk'},{experienceChanged:true}).journey.unmet,'');
});
test('An open objective blocks full credit until explicitly resolved',()=>{
 const o={previous:{...previous,journey:{...journey,way:9}},storyTime:'18:00'};
 assert.equal(read({},o).journey.way,9);
 assert.equal(read({unmet:''},o).journey.way,10);
 assert.equal(read({unmet:'',turned:false},o).journey.way,9);
});
test('A settled experience cannot call for an unearned late recovery',()=>{
 const text=planMessages({...opts,storyTime:'18:01'})[0].content;
 assert.match(text,/deadline has arrived or passed/);
 assert.doesNotMatch(text,/deadline is close/);
});
