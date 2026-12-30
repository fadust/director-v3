import test from 'node:test';
import assert from 'node:assert/strict';
import {yard,at} from './yard.mjs';
import {planningPeople,playerSet,profiles,castBaseline,applySeed,applyUpdate,amend,updateRequest,castEntries,seedUnits,readSeed,unread,undo} from '../profiles.js';
import {position,KEY} from '../story.js';

function book(title='Sail maker'){
    globalThis.STBaiBaiBook={getHistory:()=>({text:'A ship in port.',nodes:[]}),getSnapshot:()=>({npcs:[{name:'Mira',title}]})};
}
function current(x){
    const c=globalThis.SillyTavern.getContext();
    return planningPeople(c,position(c),x.h.data(),{}).people.find(line=>line.startsWith('Mira '));
}
function once(text,value) {
    assert.equal(text.split(value).length,2,value+' must occur once in '+text.slice(0,360));
}
test('An edited occupation replaces a Book title without changing a relationship',async()=>{
    const x=await yard(); book();
    assert.equal(await x.cast('role'),'Sail maker');
    await x.write('role','Storekeeper');
    await x.write('ties','Sam’s older sister');
    await x.pass();
    await x.say('I wave to Mira.','Mira returns the wave.');
    assert.equal(await x.cast('role'),'Storekeeper');
    assert.equal(x.asked.at(-1).known.Mira.role,'Storekeeper');
    for (const text of [current(x),x.row(),x.sent()]) {
        once(text,'Storekeeper'); once(text,'Sam’s older sister');
        assert.doesNotMatch(text,/Sail maker/);
    }
});
test('Neither a family edit nor a later marriage cancels an occupation supplied by Book',async()=>{
    const x=await yard(); book();
    await x.write('ties','Sam’s older sister');
    once(current(x),'Sail maker');
    assert.match(current(x),/ties set by the player: Sam’s older sister/);
    await x.say('I attend the ceremony.','Mira and Tove are now married.');
    await x.pass({message:at(x,'Mira and Tove'),proof:'Mira and Tove are now married',fields:{ties:'Sam’s older sister, married to Tove'}});
    const line=current(x);
    once(line,'Sail maker'); once(line,'married to Tove');
    assert.doesNotMatch(line,/ties set by the player/);
    await x.swipe('Mira and Tove postpone the ceremony.');
    once(current(x),'Sail maker');
    assert.match(current(x),/ties set by the player: Sam’s older sister/);
});
test('A Book-only title can be cleared. Refresh and relationship changes leave it blank',async()=>{
    const x=await yard(); book();
    await x.write('role',''); await x.write('ties','Sam’s cousin'); await x.pass();
    assert.equal(await x.cast('role'),'');
    assert.doesNotMatch(current(x),/Sail maker/);
    assert.equal(x.asked.at(-1).known.Mira.role,undefined);
    assert.match(current(x),/Sam’s cousin/);
});
test('A later duty and a replacement swipe keep the same relationship and restore the edited job',async()=>{
    const x=await yard(); book();
    await x.write('role','Storekeeper');
    await x.write('ties','Tove’s aunt');
    await x.say('I watch the vote.','Mira becomes harbour master tonight.');
    await x.pass({message:at(x,'Mira becomes'),proof:'Mira becomes harbour master',fields:{role:'Harbour master'}});
    for(const s of [x.row(),current(x)]){once(s,'Harbour master');once(s,'Tove’s aunt');assert.doesNotMatch(s,/Storekeeper|Sail maker/);}
    await x.swipe('Mira asks for another vote.');
    assert.equal(await x.cast('role'),'Storekeeper');
    once(current(x),'Storekeeper'); once(current(x),'Tove’s aunt');
});

function lighthouse(group=false){
    delete globalThis.STBaiBaiBook;
    const name='Joy Vale', avatar='joy.png';
    const data={profiles:[],frames:[],castConfig:{roles:{'isle.png':'both'}}};
    const c={name1:'Sam',chatId:'pier',characterId:0,chat:[],characters:[{name,avatar,description:'Joy Vale keeps the lighthouse.'}],chatMetadata:{[KEY]:data}};
    if(group){
        c.characters.push({name:'Ivo',avatar:'ivo.png'},{name:'Isle',avatar:'isle.png'});
        c.groupId='crew'; c.groups=[{id:'crew',members:c.characters.map(x=>x.avatar)}]; c.characterId=2;
    }
    const at=()=>position(c), post=(mes,time=Date.now()+60000)=>c.chat.push({name,mes,send_date:new Date(time).toISOString()})-1;
    const edit=(field,value)=>amend(data,at(),{name,field,value},c);
    const update=(message,fields,earlier='')=>applyUpdate(c,at(),data,JSON.stringify({people:[{name,message,fields,proof:c.chat[message].mes,earlier}]}));
    const line=()=>planningPeople(c,at(),data,{}).people.find(s=>s.startsWith(name));
    const cast=()=>profiles(data,at()).get(name);
    const outputs=()=>[line(),castBaseline(c,at(),data,{}).line,castEntries(data,at(),{owners:new Map(),aliases:new Map()}).get(name).content];
    const card=()=>applySeed(data,at(),0,readSeed([JSON.stringify({people:[{name,role:'Light keeper',ties:'Ivo’s sister'}]})],at(),[0]).get(0));
    card(); post('Joy Vale keeps the lighthouse.',10000);
    return {c,data,at,post,edit,update,line,cast,outputs,card};
}
for(const group of [false,true])test((group?'World narrator group':'Single card')+' keeps one role and one relationship through a refresh and a second assignment',()=>{
    const s=lighthouse(group);
    if(group)assert.equal(s.at().unified,true);
    s.outputs().forEach(text=>once(text,'Light keeper'));
    s.edit('role','Cartographer'); s.edit('ties','Ivo’s cousin'); s.card();
    assert.equal(s.update(0,{role:'Light keeper'}),0);
    for(const text of s.outputs()){once(text,'Cartographer');once(text,'Ivo’s cousin');assert.doesNotMatch(text,/Light keeper/);}
    const id=s.post('Joy Vale takes command of the cutter.');
    assert.equal(s.update(id,{role:'Cutter captain'}),1);
    for(const text of s.outputs()){once(text,'Cutter captain');once(text,'Ivo’s cousin');assert.doesNotMatch(text,/Cartographer|Light keeper/);}
    assert.ok(undo(s.data,s.cast().role.id));
    s.outputs().forEach(text=>once(text,'Cartographer'));
});
test('Age is attributed to its current source and undo restores the player attribution',()=>{
    const s=lighthouse();
    s.edit('age','37');assert.match(s.line(),/37 \(age set by the player\)/);
    const first=s.post('Joy Vale celebrates her thirty-eighth birthday.');
    const second=s.post('Joy Vale is now thirty-eight.');
    assert.equal(s.update(second,{age:'38'}),0);
    assert.equal(s.update(second,{age:'38'},s.c.chat[first].mes),1);
    assert.equal(playerSet(s.data,s.at(),'age').size,0);
    assert.match(s.line(),/38/); assert.doesNotMatch(s.line(),/age set by the player/);
    assert.ok(undo(s.data,s.cast().age.id)); assert.match(s.line(),/37 \(age set by the player\)/);
});
test('Existing chat with unsplit Ties stays intact and needs no new card reading',()=>{
    const s=lighthouse();
    s.data.profiles=s.data.profiles.filter(e=>e.field!=='role');
    const old='Ivo’s cousin, keeps the lighthouse';
    s.edit('ties',old);
    const restored=JSON.parse(JSON.stringify(s.data));
    assert.deepEqual(unread(restored,s.at()),[]);
    assert.equal(profiles(restored,s.at()).get('Joy Vale').ties.value,old);
    assert.match(s.line(),/Ivo’s cousin, keeps the lighthouse/);
    s.edit('role','Harbour master');s.edit('ties','Ivo’s cousin');
    for(const text of s.outputs()){once(text,'Harbour master');once(text,'Ivo’s cousin');assert.doesNotMatch(text,/keeps the lighthouse/);}
});
test('The same profile requests read role, and it is never a guessed field',()=>{
    const s=lighthouse();
    assert.match(seedUnits(s.at(),[0])[0].requests[0][0].content,/"role":""/);
    s.data.profiles=s.data.profiles.filter(e=>e.field!=='role');
    const job={}, messages=updateRequest(s.c,s.at(),s.data,[],null,true,job);
    assert.equal(messages.length,2); assert.match(messages[0].content,/new job in role/);
    const request=JSON.parse(messages[1].content);
    assert.ok(request.gaps['Joy Vale'].length);
    assert.equal(request.gaps['Joy Vale'].includes('role'),false);
    applyUpdate(s.c,s.at(),s.data,JSON.stringify({people:[{name:'Joy Vale',guess:{role:'Diver'}}]}),[],null,job);
    assert.equal(s.cast().role,undefined);
    assert.ok(!s.data.guesses?.some(g=>g.field==='role'));
});
