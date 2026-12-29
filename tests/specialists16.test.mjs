import test from 'node:test';
import assert from 'node:assert/strict';
import {selectSpecialist,specialists} from '../specialists.js';
import {record,position,remember,add,reviewReason,timeline,pacingPrompt,trimBranch,reviewContext} from '../story.js';
import {scenarios} from './scenarios16.mjs';

const choose=(...text)=>selectSpecialist(text.map(text=>({text})));
const positive=[
    ['combat','I parry the slash with my dagger.'],
    ['combat','She blocks his blade with the rim of her shield.'],
    ['combat','He throws a punch at my ribs.'],
    ['combat','I sidestep the sword and try to shoulder him into the rail.'],
    ['combat','I knock the grip loose with the flat of my sword.'],
    ['tactics','I order covering fire while our scout flanks the sniper.'],
    ['tactics','I feint toward his shield and draw him away from the gate.'],
];
// What these moments are about, the Director says. No word list decides it.
const directors=[
    'I almost forgot the punishment.',
    'Why you cry, is the bread stale?',
    'You are not a noble anymore.',
    'Try to also bow to each other.',
    'I sit beside her and return her tentative affection.',
    'I inspect the broken lock for signs of forced entry.',
    'I compare the fingerprints to the marks on the glass.',
    'I question the witness about her alibi.',
    'May I kiss you?',
    'I tell you I’m falling in love with you.',
    'I ask her out on a date.',
    'I bargain with the minister for a treaty.',
    'We offer the coalition two seats for their votes.',
    'I return to settle our old debt.',
    'After ten years I finally honor my oath.',
];
const negatives=[
    'We discuss the fight we saw last night.',
    'I admire the sword in the museum.',
    'He is armed. I offer him tea.',
    'We watch a film about a murder.',
    'The married couple eat breakfast.',
    'I kiss my daughter goodnight.',
    'I kiss her forehead goodnight.',
    'I never said I would kiss you.',
    'Can we talk about sex education?',
    'I promise to return the book tomorrow.',
    'I return the library book.',
    'The council meets on Thursdays.',
    'I offer the minister a cup of tea.',
    'I check my watch beside the witness.',
    'I check the tire tracks on my toy train.',
    'I dust off an old art print.',
    'I open the jam jar with a butter knife.',
    'I grapple with a math problem.',
    'I parry a question about the weather.',
    'I put the shield down and open the jar of jam.',
    'I take a photo of a duck beside a statue with a sword.',
    'I play a game of cards with the guard.',
    'His sword hangs at his side as he strokes the horse’s flank.',
    'I set my sword down and shake hands.',
    'I hand back the book I borrowed.',
    'I refuse to strike him with the blade.',
    'OOC: Can you describe how I parry?',
    'I read the line “Will you marry me?” aloud from the script.',
    'Vera, stop. I don’t want to kiss you.',
    'I put my sword away. The fight is over. What happened?',
    'I am not going to attack you. Please put the gun away.',
    'The print deadline is tomorrow. I inspect the proofs.',
];
test('specialists choose a single short hint for both group formats',()=>{
    for(const {setting,line,expected,id} of scenarios){
        const opening=setting.cast.map(c=>c[2]);
        const seen=['combat','tactics'].includes(expected)?expected:'';
        assert.equal(choose(...opening,line),seen,id);
        assert.equal(choose(opening.join(' '),line),seen,id+' world');
    }
    assert.equal(Object.keys(specialists).length,8);
    for(const {hint} of Object.values(specialists))assert.ok(hint.split(/\s+/).length<=60);
});
test('only a fight is read from the words',()=>{
    assert.deepEqual(positive.filter(([key,line])=>choose(line)!==key),[]);
    assert.deepEqual(directors.filter(line=>choose(line)),[]);
});
test('mentions, harmless actions, refusal and historical references do not activate a specialist',()=>{
    assert.deepEqual(negatives.filter(line=>choose(line)),[]);
});
test('earlier events can clarify the immediate action but cannot force a new one',()=>{
    assert.equal(choose('He raises his blade.','I duck under his swing.'),'combat');
    assert.equal(choose('I kissed her yesterday.','I ask for the time.'),'');
    assert.equal(choose('I fought a duel with my sword.','The fight is over.','I nod and listen.'),'');
    assert.equal(choose('They found a body.','I check my phone.'),'');
    assert.equal(choose('The minister steps in.','I offer coffee.'),'');
    assert.equal(choose('I parry with my sword.','I want a moment of quiet.'),'');
});
function create(){
    const c={characters:[{name:'Mara',avatar:'m.png',description:'I swing my sword.'}],characterId:0,name1:'Rowan',chatId:'Day',
        chatMetadata:{integrity:'root'},chat:[{name:'Mara',mes:'I take a seat.'}]};
    const d=record(c);
    d.enabled=true;
    const pos=position(c);trimBranch(d,pos,'root');
    remember(d,pos,{id:'one',basis:pos.basis,state:{pace:'space',approach:'respond',reviewAfter:3,parallel:{unseen:'I examine the bloody fingerprints.'}}});
    const prompt=()=>{
        const delivery={};
        const text=pacingPrompt(c,position(c),d,null,delivery);
        return {text,skill:delivery.skill?.name};
    };
    return {c,d,prompt};
}
test('between reviews, hidden tags, card, viewpoint and silence stay out of the selector',()=>{
    const {c,d,prompt}=create();
    c.chat.push({is_user:true,mes:'Hello <think>I parry.</think><tracker>I kiss you.</tracker>'});
    assert.equal(prompt().skill,undefined);
    c.chat.push({is_system:true,mes:'I bargain with the minister.'});
    assert.equal(prompt().skill,undefined);
    c.chat.push({name:'Mara',mes:'She raises her sword.'},{is_user:true,mes:'I dodge the attack.'});
    assert.equal(prompt().skill,'Combat choreography');
    d.frames[0].viewFrom=c.chat.length-1;
    assert.equal(prompt().skill,undefined);
    c.chat.push({is_user:true,mes:'I parry the sword.'});
    assert.match(prompt().text,/This is a fight/);
    d.paused=true;assert.equal(prompt().text,'');
});
test('a specialist label is branch-local and never counts as a shared story cue',()=>{
    const {c,d}=create();
    c.chat.push({name:'Mara',mes:'I parry.'});
    const p=position(c),before=reviewContext(c,p,d);
    add(d.specialists=[],p,{frame:'one',name:'Combat choreography'});
    assert.deepEqual(timeline(d,p)[0].skills,[{index:2,name:'Combat choreography'}]);
    assert.equal(timeline(d,p)[0].sent,false);
    assert.equal(reviewReason(c,p,d),'');
    assert.deepEqual(reviewContext(c,p,d),before);
    c.chat[1].swipe_id=1;
    assert.deepEqual(timeline(d,position(c))[0].skills,[]);
    trimBranch(d,position(c),'fork');assert.deepEqual(d.specialists,[]);
});
test('private plans, visual data and proposed actions are not played evidence',async()=>{
    const {evidence}=await import('../story.js');
    const {c}=create();
    c.chat.push({name:'Mara',mes:'[PLAN]hide[/PLAN]I wait.<svt>hide</svt><trk>hide</trk><bbi_image>hide</bbi_image>**Suggested actions:** I swing my sword.'});
    assert.equal(evidence(c,position(c),null,[]).scene.at(-1).text,'I wait.');
});
test('Only a delivered clue in initiative gets fallback investigation help',()=>{
 const {c,d}=create();
 const frame=d.frames[0];frame.afterReply=true;
 Object.assign(frame.state,{cue:'Mara notices the missing dial.',approach:'initiative',move:{kind:'clue'}});
 c.chat.push({name:'Rowan',is_user:true,mes:'I sit down beside her.'});
 const skill=offered=>{const delivery={};pacingPrompt(c,position(c),d,offered,delivery);return delivery.skill?.name};
 assert.equal(skill(null),undefined);
 assert.equal(skill(frame),'Mystery and investigation');
 frame.state.approach='listen';assert.equal(skill(frame),undefined);
 frame.state.approach='initiative';frame.state.move.kind='payoff';assert.equal(skill(frame),undefined);
 frame.state.move.kind='clue';frame.state.specialist='psychology';
 assert.equal(skill(frame),'Emotional disclosure');delete frame.state.specialist;
 c.chat.at(-1).mes='I parry the slash with my dagger.';assert.equal(skill(frame),'Combat choreography');
});
test('current scene overrides a provisional skill',()=>{
 const {c,d,prompt}=create();
 Object.assign(d.frames[0],{afterReply:true});
 d.frames[0].state.specialist='psychology';
 c.chat.push({name:'Rowan',is_user:true,mes:'How am I doing?'});
 assert.equal(prompt().skill,undefined);
 d.frames[0].state.playing='An unfinished exchange';
 assert.equal(prompt().skill,'Emotional disclosure');
 c.chat[c.chat.length-1]={name:'Rowan',is_user:true,mes:'I parry the slash with my dagger.'};
 assert.equal(prompt().skill,'Combat choreography');
 // The Director chose for this scene. Somewhere else it no longer holds.
 c.chat[c.chat.length-1]={name:'Rowan',is_user:true,mes:'We leave the house.'};
 assert.equal(prompt().skill,undefined);
});
test('a hint names the moment and what is fixed, the people and the genre decide the rest',()=>{
    for(const [key,{hint}] of Object.entries(specialists)) {
        assert.match(hint,/Who they are, what they want and this genre decide how it goes\.$/,key);
        assert.doesNotMatch(hint,/consent|boundar|adults|respect|avoid|without|unless|gentl|preserve/i,key);
    }
});
