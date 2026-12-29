// The player's own way past the Director: they direct, it steps aside for that reply.
import test from 'node:test';
import assert from 'node:assert/strict';
import {directs,DIRECTED} from '../story.js';
import {instructions} from '../instructions.js';
import {host} from './host.mjs';
import {plan,pause} from './cast-host.mjs';

const names=['Tilda Marsh','Old Joss','Mr Pell','Rowan'];
const own=(mes,before='"Good morning," I say.')=>directs({name1:'Rowan',chat:[{is_user:true,mes:before},{name:'Inn',mes:'He waits.'},{is_user:true,mes}]},names);

test('a tag always directs, alone or beside the player’s own line',()=>{
    for(const line of ['[Director: the roof gives way]','[director: skip to evening] i open the door','(OOC: she is braver than that)','"Come in." (ooc: slower please)','OOC: no more rain','[OOC the shop is closed]'])
        assert.equal(own(line),true,line);
});
test('telling what others do, or how a place is, directs in plain words',()=>{
    for(const line of ['Tilda drops the tray and runs into the yard.','i lock the till. then joss walks in, soaking wet','I pour the ale while Tilda hides behind the stairs.','"Out," I say. Mr Pell laughs and sits down.',
        'The market is packed this morning, carts everywhere, and nobody notices the smoke yet.','Outside the wind turns, and one after another the lamps along the quay go out.','*Tilda drops the tray*'])
        assert.equal(own(line),true,line);
});
test('the player’s own acts, speech, orders and glances are play, and the Director stays',()=>{
    for(const line of ['I grab Tilda by the arm.','"Tilda runs the house now," I say.','I look at Tilda, Joss and the door.','Ask Joss to bring wood.','i tell mr pell that the money is in the post','I throw the coin to Tilda and wink.',
        '"Forget it, I am not paying!"','Tilda, come here.','I wait for Joss to answer.','Rowan steps back and lifts both hands.','The knife is cold.','*I nod to Joss*','What is Tilda doing over there with the big ledger?'])
        assert.equal(own(line),false,line);
});
test('someone who never uses quotes may be speaking',()=>{
    for(const line of ['Tilda is a liar.','The whole town knows that he never pays his debts on time.'])assert.equal(own(line,'good morning'),false,line);
    assert.equal(own('Tilda drops the tray.','good morning'),true);
});
test('only the player’s line can direct',()=>{
    assert.equal(directs({name1:'Rowan',chat:[{name:'Inn',mes:'[Director: x] Tilda runs.'}]},names),false);
    assert.equal(directs({name1:'Rowan',chat:[]},names),false);
});
test('the reply hears that the player directs, and the Director learns from it',()=>{
    assert.match(DIRECTED,/happens as they wrote it/);assert.match(DIRECTED,/their words alone/);
    assert.match(instructions({}),/When the player narrates the scene, or writes OOC or \[Director: \], it happened as they wrote it, and it is their plainest word/);
});
async function play(members) {
    const h=await host({characters:['Agnes','Marlow'].slice(0,members?2:1).map(name=>({name,description:name+' keeps the inn.'})),members,speaker:(_,who)=>who.name+' nods.',
        chat:[{name:'Agnes',original_avatar:'c0.png',mes:'Agnes looks up.',swipes:['Agnes looks up.'],swipe_id:0}],
        director:async m=>/^DIRECTOR_V3_PLAN/.test(m[0].content)?JSON.stringify({...JSON.parse(plan()),cue:'Agnes bars the door',speaker:'Agnes',approach:'initiative',pace:'space',channel:'',nextSpeakers:['Agnes','Marlow'],specialist:'social',move:{kind:'clash',because:'x',changes:'y'}}):
            /^DIRECTOR_V3_PROFILES/.test(m[0].content)?JSON.stringify({people:[],notes:[]}):'{}'});
    await h.on();await pause();h.data().genre={text:'Comedy of errors'};h.data().experience={id:'e',theme:'Losing the inn'};
    return h;
}
const sent=(h,i=-1)=>h.log.prompts.at(i).filter(m=>m.role==='system').map(m=>m.content).join('\n');
test('while the player directs, nothing of the Director stands beside their words, and afterwards all of it is back',async()=>{
    const h=await play();
    await h.say('"Good evening," I say.');await pause();
    assert.match(sent(h),/Comedy of errors/);assert.match(sent(h),/Losing the inn/);
    for(const line of ['[Director: the lights go out]','"Hm." (OOC: she is braver than that)','then Agnes drops the lamp and runs']){
        const reviews=h.log.director.length;
        await h.say(line);
        const text=sent(h);
        assert.ok(text.includes(DIRECTED),line);
        assert.doesNotMatch(text,/Comedy of errors|Losing the inn|bars the door|This moment is about|People act on|stands as written/,line);
        assert.match(h.view().status,/You direct this reply|Reviewing/);
        await pause();
        assert.ok(h.log.director.length>=reviews);
    }
    await h.say('"And now?" I ask.');await pause();
    assert.match(sent(h),/Losing the inn/);assert.ok(!sent(h).includes(DIRECTED));
});
test('in a group every speaker of that round hears it, and it holds while the Director is paused',async()=>{
    const h=await play(true), from=h.log.prompts.length;
    await h.say('[Director: the lights go out]');await pause();
    const round=h.log.prompts.slice(from);
    assert.ok(round.length>=1);
    for(const p of round){const text=p.filter(m=>m.role==='system').map(m=>m.content).join('\n');assert.ok(text.includes(DIRECTED));assert.doesNotMatch(text,/bars the door|Losing the inn/);}
    await h.action('pause',true);
    await h.say('[Director: the lights come back]');
    assert.ok(sent(h).includes(DIRECTED));assert.doesNotMatch(sent(h),/Losing the inn/);
});
