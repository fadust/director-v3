import {test} from 'node:test';
import assert from 'node:assert/strict';
import {narratorNudge,sceneContext} from '../cast.js';
import {position,record} from '../story.js';
import {selectSpecialist,specialists} from '../specialists.js';

test('a truce is no fight, and what anyone does with it is not written for them',()=>{
    const scene=[{text:'She lays her sword on the table.'},{text:'Truce. Explain yourself.'}];
    assert.equal(selectSpecialist(scene),'');
    assert.match(specialists.mystery.hint,/witness testimony/);
});

test('only the default final system request to embody the active narrator is changed',()=>{
    const nudge={role:'system',content:'[Write the next reply only as Wharf.]'};
    const original={...nudge};
    const messages=[nudge,{role:'user',content:'Inez, check the lock.'},nudge];
    narratorNudge(messages,'Wharf');
    assert.match(messages.at(-1).content,/Only the cast/);
    assert.match(messages.at(-1).content,/narration label "Wharf:" once/);
    assert.match(messages.at(-1).content,/no other speaker labels/);
    assert.deepEqual(nudge,original);
    assert.equal(messages[0],nudge);
    for(const [name,msg] of [['Wharf',{...nudge,role:'user'}],['Wharf',{...nudge,content:nudge.content+' Use third person.'}],['Inez',nudge],[null,nudge]]){
        const list=[msg];
        narratorNudge(list,name);
        assert.equal(list[0],msg);
    }
    assert.doesNotThrow(()=>narratorNudge('plain text','Wharf'));
});

test('only a unified narrator receives the label and both group formats keep recent state',()=>{
    const characters=['Wharf','Inez','Pell'].map(name=>({name,avatar:name+'.png'}));
    const c={characters,chatId:'Door',groupId:'town',name1:'Rowan',characterId:0,groups:[{id:'town',members:characters.map(x=>x.avatar)}],chat:[],chatMetadata:{}};
    const d=record(c);
    for(const role of ['both','narrator']){
        d.castConfig={roles:{'Wharf.png':role}};
        c.characterId=0;
        const narrator=sceneContext(c,position(c));
        assert.match(narrator,/"Wharf" is the narration label only/);
        assert.match(narrator,/Positions, injuries, clothing, objects/);
        c.characterId=1;
        const actor=sceneContext(c,position(c));
        assert.doesNotMatch(actor,/narration label/);
        assert.match(actor,/Write only the selected speaker/);
        c.characterId=0;
        d.castConfig.mode='individual';
        assert.doesNotMatch(sceneContext(c,position(c)),/narration label/);
    }
});
