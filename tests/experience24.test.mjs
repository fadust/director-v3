import test from 'node:test';
import assert from 'node:assert/strict';
import {planMessages,parsePlan,chatMessages} from '../agent.js';
import {record,position,remember,playable,reviewReason,pacingPrompt,reading} from '../story.js';

const state={theme:'Bread',question:'Whose loaf?',scene:'The oven is full.',cast:[],world:[],plans:[],offstage:[],
    approach:'initiative',cue:'Mara defends her price',speaker:'Mara',pace:'space'};
test('only the first or requested review proposes options, and no pitch selects itself',()=>{
    const answer=JSON.stringify({...state,themeChoices:[' Family comedy ','Family comedy',null,{},'<script>','Terms of sale','A new start','extra']});
    const choices=parsePlan(answer,{suggestThemes:true}).themeChoices;
    assert.deepEqual(choices,['Family comedy','Terms of sale','A new start']);
    assert.equal(parsePlan(answer).themeChoices,undefined);
    assert.doesNotMatch(planMessages()[0].content,/themeChoices/);
    const [sys,packet]=planMessages({suggestThemes:true});
    assert.match(sys.content,/themeChoices/);
    assert.equal(JSON.parse(packet.content).experience,undefined);
});
test('chosen experience and temporary guidance coexist in single-card and group planning',()=>{
    const experience='Family comedy',guidance='scene · Keep this scene quiet.';
    const solo=planMessages({experience,guidance,afterReply:true,cards:[{name:'Mara and Theo'}]});
    const group=planMessages({experience,guidance,roster:[{name:'Mara'},{name:'Theo'}]});
    assert.ok(group[0].content.length>solo[0].content.length);
    assert.doesNotMatch(solo[0].content,/Group direction/);
    assert.match(group[0].content,/Group direction/);
    for(const [sys,packet] of [solo,group]){
        assert.match(sys.content,/set terms, challenge, compete/);
        assert.match(sys.content,/private thought/);
        assert.equal(JSON.parse(packet.content).experience,experience);
        assert.equal(JSON.parse(packet.content).guidance,guidance);
    }
    assert.equal(JSON.parse(chatMessages({experience})[1].content).experience,experience);
});
test('redirection retains played facts while retiring the old opening, cue and skill',()=>{
    const c={characters:[{name:'Mara',avatar:'m.png'}],characterId:0,chatId:'Bread',chatMetadata:{},chat:[{name:'Mara',mes:'Prices are up.'}]};
    const d=record(c),pos=position(c);
    d.enabled=true;
    remember(d,pos,{id:'old',basis:pos.basis,state:{...state,specialist:'social'}});
    assert.equal(playable(c,pos,d).state.cue,state.cue);
    d.experience={id:'new',theme:'Family comedy'};
    assert.equal(playable(c,pos,d),null);
    assert.equal(pacingPrompt(c,pos,d,null,{}),'');
    assert.equal(reviewReason(c,pos,d),'Experience changed');
    const prior={...state,plans:[{title:'Old deal'}],offstage:['Hidden debt'],movement:'Mara raised prices.'};
    const next=JSON.parse(planMessages({previous:prior,experienceChanged:true,experience:d.experience.theme})[1].content).previous;
    assert.equal(next.sceneAtReview,state.scene);
    assert.equal(next.movement,prior.movement);
    assert.deepEqual(next.offstage,prior.offstage);
    assert.deepEqual(next.plans,[]);
    assert.equal(next.theme,undefined);
    remember(d,pos,{id:'fresh',basis:pos.basis,state:{...state,sceneEnded:true}});
    assert.equal(reading(JSON.parse(JSON.stringify(d)),pos).frame.id,'fresh');
    assert.equal(d.experience.theme,'Family comedy');
});
