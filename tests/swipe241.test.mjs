import assert from 'node:assert/strict';
import test from 'node:test';
import {add, generationScene, playable, position, reading, record, remember, swipeAnchor} from '../story.js';

function round(){
    const characters=[{name:'Mara',avatar:'m.png'},{name:'Theo',avatar:'t.png'}];
    const c={characters,characterId:0,name1:'Guest',chatId:'Day',groupId:1,groups:[{id:1,members:['m.png','t.png']}],
        chatMetadata:{},chat:[{name:'Theo',mes:'Ready.'}]};
    const d=record(c),start=position(c);
    d.enabled=true;
    const cue='Mara guards the last loaf';
    remember(d,start,{id:'round',basis:start.basis,afterReply:true,state:{cue,speaker:'Mara',pace:'space',approach:'initiative'}});
    const reply={name:'Mara',original_avatar:'m.png',mes:'Only one left.',swipe_id:0,swipes:['Only one left.']};
    c.chat.push({is_user:true,name:'Guest',mes:'I enter.'},{name:'Theo',original_avatar:'t.png',mes:'Come in.'},reply);
    add(d.receipts,position(c),{frame:'round',cue});
    function retry(){
        const before={...c,chat:generationScene(c,'swipe').castChat};
        const pos=position(before);
        const anchor=swipeAnchor(pos,d,reading(d,pos).frame,reply);
        return playable(before,pos,d,'normal',anchor);
    }
    return {c,d,reply,retry,cue};
}
test('group swipe restores a cue issued to this reply even after a missed alternative',()=>{
    const {c,d,reply,retry,cue}=round();
    reply.swipes.push('The last loaf.');
    reply.swipe_id=2;
    reply.mes=reply.swipes[1];
    assert.equal(retry()?.state.cue,cue);
    assert.equal(playable(c,position(c),d),null);
    c.characterId=1;
    assert.equal(retry(),null);
    c.characterId=0;
    d.experience={id:'new',theme:'A truce'};
    assert.equal(retry(),null);
});
test('no second-speaker replay without the same prefix, saved reply and receipt',()=>{
    const {c,d,reply,retry}=round();
    c.chat[2].mes='Changed first response.';
    assert.equal(retry(),null);
    c.chat[2].mes='Come in.';
    reply.swipes=['Different words.'];
    assert.equal(retry(),null);
    reply.swipes=[reply.mes];
    assert.ok(retry());
    d.receipts.length=0;
    assert.equal(retry(),null);
});
