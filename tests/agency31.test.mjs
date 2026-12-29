import {test} from 'node:test';
import assert from 'node:assert/strict';
import {playerReminder,turnBoundary,pacingPrompt,position,record,remember} from '../story.js';
import {specialists} from '../specialists.js';
import {instructions} from '../instructions.js';

const chat=line=>({name1:'Guest',chat:[{name:'Bakery',mes:'Two men block the door.'},{name:'Guest',is_user:true,mes:line}]});
const line='I stand in front of Ada. "Touch her and you will regret it."';

test('the prompt decides how the player moves. Words, mind and decisions stay protected',()=>{
    const note=playerReminder(chat(line),'normal');
    assert.match(note,/follows the main prompt’s rules for the player’s character/);
    assert.match(note,/If it has none, show only what they stated/);
    assert.match(note,/Their words, thoughts and decisions are theirs alone/);
    assert.match(note,/The player’s line stands as written/);
    assert.doesNotMatch(note,/reaction|movement/);
    assert.equal(playerReminder(chat(line),'normal',false),'');
    assert.equal(playerReminder(chat(line),'watch'),'');
});
test('Watch outranks a prompt that carries the player forward',()=>{
    const note=turnBoundary(chat(line),'watch','Ada');
    assert.match(note,/Guest does, says and decides nothing in this reply/);
    assert.match(note,/Ada acts/);
    assert.match(note,/outranks any rule about carrying their actions forward/);
});
test('fight hints finish one act before the next and stop at a choice',()=>{
    for(const key of ['combat','tactics']){
        assert.match(specialists[key].hint,/Each act has its result before the next/);
        assert.match(specialists[key].hint,/next real choice/);
        assert.doesNotMatch(specialists[key].hint,/Leave the counter open|open to a response/);
    }
});
test('movement a reply narrates is a fact, never a sign of what the player wants',()=>{
    assert.match(instructions({}),/carrying out what they said is no sign of what they want/);
});
