import test from 'node:test';
import assert from 'node:assert/strict';
import {parseChat,planMessages} from '../agent.js';
import {parsePlan} from './grounded.mjs';
import {position,record,remember,add,reviewReason,generationScene,evidence,playable,includesCue,extendReply,continuationAnchor,reviewContext,pacingPrompt} from '../story.js';

const plan={theme:'Trust',question:'Ready?',scene:'Store',plans:[],cast:[],world:[],offstage:[],reviewAfter:3,approach:'initiative'};
const setup=()=>{
    const c={characters:[{name:'Nell',avatar:'n.png'}],characterId:0,name1:'Ari',chatId:'D',chatMetadata:{},chat:[{name:'Nell',mes:'A strap.'}]};
    const d=record(c), p=position(c);
    d.enabled=true;
    remember(d,p,{id:1,basis:p.basis,state:{...plan},mode:'normal'});
    return {c,d,p,due:(mode)=>reviewReason(c,position(c),d,mode)};
};
test('trim long prose, retain the rest, repair syntax only outside strings',()=>{
    const raw=JSON.stringify({...plan,scene:'a'.repeat(549)+'🌻',question:'a,} b,] c',theme:'b'.repeat(170),offstage:['q'.repeat(280)]});
    for(const text of [raw,raw.slice(0,-1),raw.slice(0,-1)+',}']){
        const s=parsePlan(text);
        assert.equal(s.question,'a,} b,] c');
        assert.equal(s.scene.length,549);
        assert.equal(s.offstage[0].length,270);
        assert.equal(s.theme.length,100);
    }
    assert.equal(parseChat('{"answer":"fine",}').answer,'fine');
    assert.throws(()=>parseChat('{"answer":"unfinished'));
    assert.throws(()=>parsePlan(raw.slice(0,-1)+',"cue":'));
    assert.equal(parsePlan(JSON.stringify({...plan,reviewAfter:100})).reviewAfter,2);
});
test('only the latest visible cast answer supplies current time and tracker',()=>{
    const {c}=setup();
    c.chat[0].mes+=' <tracker>Old</tracker><bbs_end>Last year</bbs_end>';
    c.chat.push({is_system:true,mes:'<tracker>Hidden</tracker>'});
    for(let i=0;i<15;i++)c.chat.push({name:'Nell',mes:'Shop open.'});
    const pkt=()=>JSON.parse(planMessages(evidence(c,position(c),null,[]))[1].content);
    assert.equal(pkt().tracker,'');
    assert.equal(pkt().storyTime,undefined);
    c.chat.at(-1).mes+='<tracker>Start</tracker><tracker>Done</tracker><bbs_end>Today</bbs_end>';
    c.chat.push({is_user:true,mes:'<tracker>Fake</tracker>'},{is_system:true,mes:'<tracker>Secret</tracker>'});
    assert.match(pkt().tracker,/Done/);
    assert.equal(pkt().storyTime,'Today');
    assert.doesNotMatch(JSON.stringify(pkt()),/Fake|Last year|Secret|Start/);
});
test('a quiet scene uses the bounded interval while Watch or changed direction can advance it',()=>{
    const {c,d,due}=setup();
    assert.equal(due(),'');
    for(let i=1;i<=3;i++){
        c.chat.push({name:'Ari',is_user:true,mes:'Please.'},{name:'Nell',mes:'Answer '+i});
        assert.equal(!!due(),i===3);
        assert.equal(due('watch'),'Watch begins');
        assert.doesNotMatch(pacingPrompt(c,position(c),d,null),/People act on what they want/);
    }
    add(d.notes,position(c),{id:22,text:'Go slowly'});
    assert.equal(due(),'Direction changed');
    c.name1='Bert';
    assert.equal(due(),'New scene or viewpoint');
    d.paused=true;
    assert.equal(due(),'');
});
test('swipe uses the prefix before the replaced reply and exact receipt text',()=>{
    const {c,d}=setup();
    const cue='label "reserved"';
    Object.assign(d.frames[0].state,{cue,speaker:'Nell'});
    c.chat.push({is_user:true,mes:'Yes.'},{name:'Nell',mes:'Old answer'});
    add(d.receipts,position(c),{frame:1,cue});
    assert.equal(reviewReason(c,position(c),d),'Check delivered detail');
    const {castChat,settled}=generationScene(c,'swipe');
    assert.equal(settled.length,1);
    const next={...c,chat:castChat};
    assert.equal(playable(next,position(next),d).state.cue,cue);
    assert.equal(includesCue([{role:'system',content:[{text:cue}]}],cue),true);
    assert.equal(includesCue([{role:'system',name:cue,content:'Missing'}],cue),false);
});
test('a continuation carries history but never replays the same cue',()=>{
    const {c,d,p,due}=setup();
    const anchor=continuationAnchor(c,p);
    Object.assign(d.frames[0].state,{cue:'Counter',speaker:'Nell'});
    c.chat[0].mes+=' A buckle.';
    const now=position(c);
    assert.ok(extendReply(d,now,anchor,c.chat[0]));
    assert.equal(playable(c,now,d),null);
    assert.equal(due('continue'),'');
    assert.equal(due(),'Extended reply');
    assert.equal(reviewContext(c,now,d).rereading,undefined);
    c.chat[0].mes='An unrelated answer.';
    assert.ok(!extendReply(d,position(c),anchor,c.chat[0]));
});
test('an old result and a dropped time jump remain historical on a return visit',()=>{
    const {c,d}=setup();
    const play=mes=>c.chat.push({name:'Nell',mes});
    const save=state=>{
        const pos=position(c);
        remember(d,pos,{id:d.frames.length+1,basis:pos.basis,state:{...plan,...state}});
    };
    play('The result was posted.');
    save({world:['The result was posted.'],background:'change'});
    c.chat.push({name:'Ari',is_user:true,mes:'I return a week later. A private aside.'});
    play('Hello again.');save({sceneEnded:true});
    for(let i=0;i<10;i++)play('Work goes on.');
    save({background:'quiet'});
    c.chat.push({name:'Ari',is_user:true,mes:'What changed?'});
    const prompt=()=>pacingPrompt(c,position(c),d,null);
    assert.match(prompt(),/result was posted.*The present scene begins a week later/);
    assert.doesNotMatch(prompt(),/private aside/);
    c.chat[2].is_system=true;
    assert.doesNotMatch(prompt(),/week later/);
});
