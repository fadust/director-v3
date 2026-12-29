import assert from 'node:assert/strict';
import test from 'node:test';
import {add,mark,playable,position,reading,record,remember} from '../story.js';
import {parsePlan} from './grounded.mjs';

const speaker='Mara & Theo',cue='Mara names her price';
function scene(){
    const c={chatMetadata:{},characters:[{name:speaker,avatar:'card'}],characterId:0,name1:'Guest',chatId:'Shop',
        chat:[{name:speaker,mes:'Fresh bread.\n\nTwo left.',swipe_id:0}]};
    record(c).enabled=true;
    return c;
}
const tag='\n<bbi_image>art\nmetadata</bbi_image>';
const plan={move:{kind:'challenge',because:'Only two loaves remain.',changes:'The last buyer must outbid the regular.'},theme:'Shop',scene:'Bread',question:'Trade?',plans:[],world:[],cast:[],offstage:[],cue,speaker,pace:'space',approach:'initiative'};
test('review and receipt survive a late image, while edits, swipes and time changes invalidate them',()=>{
    const c=scene(),d=record(c),reply=c.chat[0],p=position(c);
    reply.mes=reply.mes.replace('Fresh bread.','Fresh bread.'+tag);
    assert.equal(position(c).at,p.at);
    remember(d,p,{id:'read',basis:p.basis,state:plan,afterReply:true});
    assert.equal(playable(c,position(c),d).state.cue,cue);
    add(d.receipts,p,{frame:'read',cue});
    reply.mes=reply.mes.replace('art','redrawn');
    assert.equal(playable(c,position(c),d),null);
    assert.equal(reading(d,position(c)).receipt.frame,'read');
    reply.swipe_id=1;
    assert.equal(reading(d,position(c)).frame,null);
    reply.swipe_id=0;
    reply.mes+='<bbs_end>8:30</bbs_end>';
    assert.equal(reading(d,position(c)).frame,null);
    reply.mes='Fresh bread.'+tag+'\n\nOne left.';
    assert.equal(reading(d,position(c)).frame,null);
});
test('pre-upgrade image checkpoints still match after save and reload, including later text',()=>{
    const c=scene(),d=record(c);
    c.chat[0].mes+=tag;
    c.chat.push({name:'Guest',is_user:true,mes:'One please.'});
    let h;
    for(const m of c.chat)h=mark(JSON.stringify([m.name,!!m.is_user,m.original_avatar,m.mes,m.swipe_id??0]),h);
    const p=position(c);
    delete d.imageKeys;
    remember(d,{...p,at:'2.'+h.toString(36)},{id:'prior',basis:p.basis,state:plan});
    assert.equal(reading(d,position(c)).frame.id,'prior');
    const copy=structuredClone(c);
    copy.chat[0].mes=copy.chat[0].mes.replace(tag,'');
    assert.equal(reading(record(copy),position(copy)).frame.id,'prior');
    copy.chat[0].mes='Different text.';
    assert.equal(reading(record(copy),position(copy)).frame,null);
});
test('single combined card accepts a printed actor name without opening up group speaker routing',()=>{
    const parse=(name,options={})=>parsePlan(JSON.stringify({...plan,speaker:name}),{speakers:[speaker],...options});
    for(const actor of ['Mara','Theo']){
        const state=parse(actor);
        assert.equal(state.speaker,speaker);assert.equal(state.actor,actor);
    }
    assert.equal(parse('Mara',{roster:[{name:'Mara',role:'character',presence:'away'}]}).cue,'');
    assert.equal(parse('Guest').cue,'');
    assert.equal(parse('Mar').cue,'');
    assert.equal(parse('Theo',{speakers:[speaker,'Pat']}).cue,'');
    assert.equal(parse(speaker).speaker,speaker);
});
