import assert from 'node:assert/strict';
import test from 'node:test';
import {parsePlan,planMessages} from '../agent.js';

const base={theme:'T',question:'',scene:'The shop is quiet.',cast:[],world:[],plans:[{title:'The guild',opening:'The guild learns of the short weight',release:'',basis:''}],offstage:[],playing:'',approach:'initiative',pace:'space',channel:''};
const move={kind:'arrival',because:'He was told about the short weight.',changes:'The shop may lose its licence.'};
const told='Agnes told the guild clerk about the short weight this morning.';
const input={speakers:['The Shop'],persona:{name:'Robin Vale'},cards:[{name:'The Shop',description:'A shop by the harbour. Sailors come in every evening.'}],scene:[{id:1,name:'The Shop',text:'Nobody comes in. '+told}]};
const read=(evidence,o={},v={})=>parsePlan(JSON.stringify({...base,move,evidence,speaker:'The Shop',cue:'The guild clerk comes in and wants to see the scales.',...v}),{...input,...o});

test('An event needs words in the story that it rests on',()=>{
    const s=read(told);
    assert.match(s.cue,/guild clerk/);assert.equal(s.move.evidence,told);
    for (const made of ['The whole town has heard that the shop cheats.','','weight',undefined,42,null]) {
        const none=read(made);
        assert.equal(none.cue,'',String(made));assert.match(none.withheld,/Nothing in the story shows/);assert.equal(none.move,undefined);assert.equal(none.plans.length,1,'the plan can still wait for its cause');
    }
});
test('A quote may vary in punctuation and case, but words must be in order',()=>{
    assert.ok(read('“Agnes told the guild clerk about the short weight”').cue);
    assert.ok(read('agnes told the guild clerk about the short weight this morning').cue);
    assert.equal(read('agnes told the guild clerk of the short weight this morning').cue,'');
    assert.equal(read('Agnes told the harbour master about a stolen boat').cue,'');
    const two='Agnes told the guild clerk; Sailors come in every evening';
    assert.ok(read(two).cue,'two real quotes side by side');
    assert.equal(read('Sailors come in every evening; the whole town knows about the weights').cue,'','a real one does not carry an invented one');
});
test('Only source text or player guidance supports a new event. Previous guesses cannot prove themselves',()=>{
    const line='The clerk lost a brother at sea because of a false weight.';
    const none=read(line);assert.equal(none.cue,'');
    for (const [where,o] of Object.entries({book:{book:line},lorebook:{canon:{entries:[{title:'The clerk',text:line}],others:[]}},people:{people:[line]},guidance:{guidance:'scene · '+line}}))
        assert.ok(read(line,o).cue,where);
    for (const [where,o] of Object.entries({owed:{previous:{owed:[line]}},wants:{previous:{wants:{'The clerk':line}}},spine:{previous:{spine:{truth:line,believed:'',proof:[]}}},unseen:{previous:{parallel:{thread:'The guild',now:'',unseen:line,next:''}}},plans:{previous:{plans:[{title:'The clerk',opening:line,release:'',basis:line}]}},next:{previous:{parallel:{thread:'The guild',now:'',unseen:'',next:line}}},journey:{experience:'Rain',previous:{journey:{to:'x',unmet:line,now:line,next:line,way:1}}},experience:{experience:line},lastCue:{lastCue:line},moves:{previous:{moves:['event · '+line]}}}))
        assert.equal(read(line,o).cue,'',where);
    assert.ok(read('Sailors come in every evening.',{},{cue:'Two sailors come in, thirsty and loud.'}).cue,'what is ordinary here needs no special reason');
});
test('No event, no evidence asked. Any language can be quoted',()=>{
    const s=read('',{},{cue:'',speaker:''});assert.equal(s.cue,'');assert.equal(s.withheld,undefined);
    const zh='阿格尼丝今天早上告诉了行会的书记';
    assert.ok(read(zh,{scene:[{id:1,name:'The Shop',text:'店里没有人。'+zh+'。'}]}).cue);
});
test('The Director is told so before he writes a direction',()=>{
    const s=planMessages(input)[0].content;
    assert.equal(s.split('- evidence, before you write a cue').length,2);
    assert.match(s,/"playing":"","reason":"","approach":"listen\|initiative\|respond","evidence":"","speaker":"","cue":""/);
    assert.match(s,/Without evidence it has not happened, nobody knows of it/);
});
