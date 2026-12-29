import assert from 'node:assert/strict';
import test from 'node:test';
import {planMessages} from '../agent.js';
import {parsePlan} from './grounded.mjs';
import {experiencePrompt,scenePrompt} from '../story.js';
import {MOVES} from '../instructions.js';

const scene={theme:'The tasting spoon',question:'Who seasons the soup?',scene:'Rin holds the spoon.',plans:[],cast:[],world:[],offstage:[]};
const offer={cue:'Rin passes Bo the tasting spoon and waits for her verdict.',speaker:'Rin',pace:'space',approach:'initiative'};
const shift={kind:'event',because:'Only Rin was allowed to season the soup until now.',changes:'Bo finally gets a say in the family recipe.'};
const read=(value,opt={})=>parsePlan(JSON.stringify({...scene,...value}),{speakers:['Rin'],...opt});
const review=(change={},opt={})=>read({...offer,move:shift,...change},opt);
const instructions=opt=>planMessages(opt)[0].content;
const packet=opt=>JSON.parse(planMessages(opt)[1].content);
test('An ordinary gesture can be a concrete shift without a separate event',()=>{
 const s=review();assert.equal(s.cue,offer.cue);assert.deepEqual({...s.move,evidence:undefined},{...shift,evidence:undefined});
 const hint=scenePrompt(s.cue,'normal',s);
 assert.match(hint,/passes Bo/);assert.doesNotMatch(hint,/finally gets|Only Rin/);
});
test('A cue without an explanation cannot bypass the check by omitting move',()=>{
 for(const move of [undefined,null,{},[],{...shift,kind:'chore'},{...shift,because:'   '},{...shift,changes:null},{...shift,changes:3}]){
  const s=review({move});assert.equal(s.cue,'');assert.equal(s.speaker,'');
  assert.match(s.withheld,/Missing/);assert.equal(s.theme,scene.theme);
 }
});
test('A loud event with no consequence and an idle task fail the same check',()=>{
 for(const cue of ['The roof explodes.','Rin picks up the spoon.']){
  const s=review({cue,move:{...shift,kind:'event',changes:''}});
  assert.equal(s.cue,'');assert.equal(s.move,undefined);
 }
});
test('Watch and shared directions use the same test as foreground cues',()=>{
 for(const pace of ['watch','shared','space']){
  const extra={pace,channel:pace==='shared'?'sound':''};
  const s=review({...extra,move:undefined});assert.equal(s.cue,'');assert.equal(s.watch,undefined);
  const good=review(extra);assert.equal(good.watch?.cue||good.cue,offer.cue);
 }
 const reserve={speaker:'Rin',cue:'Rin yields the spoon.'};
 assert.equal(read({watch:reserve}).watch,undefined);
 assert.equal(read({watch:{...reserve,move:shift}}).watch.cue,reserve.cue);
});
test('Moves in a row are up to the story and never to a count, whatever their kind',()=>{
 for(const kind of MOVES){
  const s=review({move:{...shift,kind}},{previous:{moves:['event · a','clue · b']}});
  assert.equal(s.cue,offer.cue,kind);assert.equal(s.run,undefined);assert.equal(s.still,undefined);
 }
});
test('A reread cannot advance the clock, cadence or repeat a spent offer',()=>{
 const previous=review();
 const s=review({},{previous,rereading:true,lastCue:offer.cue});
 assert.equal(s.cue,'');
 assert.deepEqual(s.moves,previous.moves);
});
test('However long nothing new came, nobody asks for a move',()=>{
 const previous={still:7,run:0,moves:['event · x']},p=instructions({previous,experience:'Rain'}),packed=JSON.stringify(packet({previous,experience:'Rain'}));
 assert.doesNotMatch(p,/7 reviews|due by now|Rhythm|Direct now|run together/);assert.doesNotMatch(packed,/reviewsSinceMove|directNow/);
 assert.match(p,/Lean down when a cause is ready in the story/);
});
test('All five stages serve the chosen goal in either solo or group chat',()=>{
 for(const roster of [undefined,[{name:'Rin',role:'character'}]])for(const [way,keyword] of [[0,'nothing is earned yet'],[3,'Plan what stands in the way'],[5,'Plan the hardest part of the way'],[7,'earned it'],[9,'Pay off']]){
  const p=instructions({experience:'Build a radio observatory.',roster,previous:{journey:{to:'First light',way}}});
  assert.ok(p.includes('Present stage, '+way+' of 10'));assert.ok(p.includes(keyword));
  // A stage says how far the road is, never that it must hurt.
  assert.doesNotMatch(p.match(/Present stage[^\n]*/)[0],/fight|enemy|humiliat|cost|lose|loss|suffer|does not come back/i);
 }
});
test('An Experience switch starts a fresh plan even if the prior story had reached the payoff',()=>{
 const previous={journey:{to:'The old goal',way:9},spine:{truth:'A buried secret'},owed:['A favor'],arc:'Old arc'};
 const opt={previous,experience:'Watch the rain',experienceChanged:true};
 const p=packet(opt);assert.doesNotMatch(instructions(opt),/Present stage|two moves have/);
 assert.doesNotMatch(JSON.stringify(p),/old goal|buried secret|A favor|Old arc/);
 const s=review({},opt);assert.equal(s.arc,undefined);assert.equal(s.spine,undefined);
});
test('No destination or free play carries no fixed stage or artificial progress',()=>{
 const previous={journey:{to:'',start:'Home',now:'Tea',way:0,held:8}};
 const experience='A contented morning';
 const s=read({journey:{now:'Breakfast',to:'',turned:true}},{experience,previous});
 assert.equal(s.journey.way,0);
 assert.doesNotMatch(instructions({experience,previous:s}),/Present stage/);
 assert.doesNotMatch(instructions({previous:{journey:{to:'Something',way:4}}}),/Present stage|# Experience/);
 assert.equal(experiencePrompt(''),'');
});
test('Elapsed time caps progress and cannot substitute for anything played',()=>{
 const opt={experience:'Finish before 19:00'};
 const advance=(previous,storyTime,turned=true)=>read({journey:{start:'Open',now:'Work',ends:'19:00',to:'Complete',turned}}, {...opt,previous,storyTime});
 let p=advance(undefined,'09:00');
 for(let i=0;i<10;i++)p=advance(p,'09:15');
 assert.equal(p.journey.way,1);assert.equal(p.journey.clock,0);
 p=advance(p,'18:00',false);assert.equal(p.journey.way,1);
 p=advance(p,'18:05');assert.equal(p.journey.way,2);assert.equal(p.journey.clock,9);
});
test('Every existing move is still usable with a stated cause and effect',()=>{
 for(const kind of MOVES)assert.equal(review({move:{...shift,kind}}).move.kind,kind);
});
test('The speaker receives the chosen Experience without a built-in character arc',()=>{
 const p=experiencePrompt('Rebuild an observatory');assert.match(p,/Rebuild an observatory/);
 assert.doesNotMatch(p,/pride|grudges|decline|privilege|storyTime|journey|owed/i);
});
test('The combined card allowance and Experience limit are retained',()=>{
 const cards=Array.from({length:8},(_,i)=>({name:'Cast '+i,description:'B'.repeat(8000),scenario:'A'.repeat(3000),personality:'C'.repeat(3000)}));
 const p=packet({cards,experience:'x'.repeat(2700)});
 assert.equal(p.experience.length,2500);assert.equal(p.cards.length,8);
 assert.equal(p.cards.reduce((n,c)=>n+c.description.length+c.personality.length+c.scenario.length,0),10000);
});

test('A time-only deadline works with dated story tags and reaches the final approach in the current review',()=>{
 const opt={experience:'Get home before 08:04',storyTime:'512/4/18 08:00'};
 const journey={start:'Outbound',now:'Under way',to:'Home',ends:'08:04'};
 const previous=read({journey},opt);assert.equal(previous.journey.clock,0);
 const late={...opt,previous,storyTime:'512/4/18 08:03'};
 assert.match(instructions(late),/stated end is near/);
 // The deadline speaks instead of the stage, never beside it.
 assert.doesNotMatch(instructions(late),/Present stage/);
 const a=read({journey},late);assert.equal(a.journey.clock,7);assert.equal(a.journey.way,0);
});
test('No invented midnight rollover or deadline for an open story',()=>{
 for(const ends of ['','closing time','07:00']){
  const p=read({journey:{start:'Open',now:'Here',to:'Somewhere',ends}},{experience:'Goal',storyTime:'512/4/18 08:00'});
  assert.equal(p.journey.clock,-1);
 }
});

test('A peaceful scene needs no manufactured question to save an otherwise complete reading',()=>{
 const state=read({question:'',cue:'',move:{}});
 assert.equal(state.question,'');assert.equal(state.cue,'');
 // A side field in a wrong form is an empty one.
 assert.equal(read({question:{}}).question,'');
});
test('A four-digit deadline returned by the model resolves to the same clock as HH:MM',()=>{
 const input={experience:'The tow',storyTime:'512/4/18 08:00'};
 const initial=read({journey:{start:'Pinned',now:'On station',to:'Clear',ends:'0804'}},input);
 assert.equal(initial.journey.ends,'08:04');
 const current={...input,previous:initial,storyTime:'512/4/18 08:03'};
 assert.match(instructions(current),/stated end is near/);
 assert.equal(read({journey:{now:'Release',turned:true}},current).journey.clock,7);
});
test('At the deadline and after it, the Director can keep reading without insisting on a climax',()=>{
 const previous={journey:{start:'Open',now:'Fed',to:'Reconcile',began:'512/4/18 08:00',ends:'21:00',way:6,clock:9}};
 const opt={experience:'Family supper by closing',previous};
 for(const storyTime of ['512/4/18 21:00','512/4/18 21:15','512/4/18 22:30','512/4/19 08:00']){
  const input={...opt,storyTime},p=instructions(input);
  assert.match(p,/Follow the guest onward/);
  assert.doesNotMatch(p,/stated end is near|Present stage|Pay off an earned setup now/);
  assert.equal(packet(input).storyTime,storyTime);
  const s=review({journey:{now:'A conversation'}},input);
  assert.equal(s.sceneEnded,false);assert.equal(s.cue,offer.cue);
  assert.equal(s.journey.clock,10);assert.equal(s.journey.way,6);
 }
});
