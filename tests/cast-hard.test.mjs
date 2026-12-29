// Claude's harder cases for fix 1, written after reading the first build.
import test from 'node:test';
import assert from 'node:assert/strict';
import {yard,pause,at,OPEN,SECOND} from './yard.mjs';
const BOSS='Sam’s boss, no relation', SIS={fields:{ties:'Sam’s older sister'}};
test('A new reply that only repeats what the player corrected does not bring it back',async()=>{
    const x=await yard();await x.write('ties',BOSS);
    await x.swipe('Mira laughs. "Come on, brother of mine," says Mira.');
    await x.pass({message:at(x,'brother of mine'),proof:'Come on, brother of mine',...SIS});
    assert.equal(await x.cast('ties'),BOSS);
});
test('Nor does it fill a field the player cleared with the same thing',async()=>{
    const x=await yard();await x.write('ties','');
    await x.say('I wait.','Mira laughs. "Come on, brother of mine," says Mira.');
    await x.pass({message:at(x,'brother of mine'),proof:'Come on, brother of mine',...SIS});
    assert.equal(await x.cast('ties'),'');
});
test('After two edits neither of the replaced versions comes back',async()=>{
    const x=await yard();await x.write('ties','Sam’s cousin');await x.write('ties',BOSS);
    await x.say('I wait.','Mira laughs. "Come on, brother of mine," says Mira.');
    await x.pass({message:at(x,'brother of mine'),proof:'Come on, brother of mine',...SIS});
    assert.equal(await x.cast('ties'),BOSS);
});
test('Editing again after a real development starts from there',async()=>{
    const x=await yard();await x.write('ties',BOSS);
    await x.say('I ask.','Mira nods. "Partners from now on," says Mira.');
    const p={message:at(x,'Partners from'),proof:'Partners from now on',fields:{ties:'Sam’s partner'}};
    await x.pass(p);assert.equal(await x.cast('ties'),'Sam’s partner');
    await x.write('ties','Sam’s rival');await x.pass(p);assert.equal(await x.cast('ties'),'Sam’s rival');
});
test('Undo of a development brings the player’s words back, and the same line does not return',async()=>{
    const x=await yard();await x.write('ties',BOSS);
    await x.say('I ask.','Mira nods. "Partners from now on," says Mira.');
    const p={message:at(x,'Partners from'),proof:'Partners from now on',fields:{ties:'Sam’s partner'}};
    await x.pass(p);const e=(await x.h.view().people()).find(p=>p.name==='Mira').profile.ties;
    await x.h.action('undoProfile',e.id);assert.equal(await x.cast('ties'),BOSS);
    await x.pass(p);assert.equal(await x.cast('ties'),BOSS);
});
test('A longer form of the name is the same person',async()=>{
    const x=await yard();await x.write('ties',BOSS);
    await x.pass({name:'Captain Mira Voss',message:at(x,OPEN),proof:'Sam, my little brother',fields:{ties:'Sam’s sister'}});
    const all=(await x.h.view().people()).filter(p=>/Mira/.test(p.name));assert.equal(all.length,1);assert.equal(all[0].profile.ties.value,BOSS);
});
test('A second name joined to hers does not undo the edit',async()=>{
    const x=await yard();x.h.data().profiles.push({id:'m2',at:'0',name:'Rosk',field:'ties',value:'Sam’s sister',by:'story',proof:''});
    await x.write('ties',BOSS);await x.h.action('person',{do:'join',name:'Rosk',into:'Mira'});await pause();assert.ok(!(await x.h.view().people()).some(p=>p.name==='Rosk'),'one person now');
    assert.equal(await x.cast('ties'),BOSS);await x.pass({name:'Rosk',message:at(x,OPEN),proof:'Sam, my little brother',fields:{ties:'Sam’s sister'}});
    assert.equal(await x.cast('ties'),BOSS);
});
test('An edit for one person leaves another free',async()=>{
    const x=await yard();x.h.data().profiles.push({id:'t',at:'0',name:'Tove',field:'core',value:'quick',by:'story',proof:''});
    x.h.state.chat[1].mes+=' Tove spits. "I am her daughter," says Tove.';
    await x.write('ties',BOSS);
    await x.pass({message:at(x,OPEN),proof:'Sam, my little brother',fields:{ties:'Sam’s sister'}},{name:'Tove',message:1,proof:'I am her daughter',fields:{ties:'Mira’s daughter'}});
    assert.equal(await x.cast('ties'),BOSS);assert.equal(await x.cast('ties','Tove'),'Mira’s daughter');
});
test('Old date formats and numbers are understood',async()=>{
    const x=await yard();for (const m of x.h.state.chat) {m.send_date='December 20, 2026 9:08pm';delete m.gen_started;}
    await x.write('ties',BOSS);await x.pass({message:at(x,OPEN),proof:'Sam, my little brother',fields:{ties:'Sam’s sister'}});assert.equal(await x.cast('ties'),BOSS);
    await x.say('I ask.','Mira nods. "Partners from now on," says Mira.');const m=x.h.state.chat.at(-1);m.send_date=Date.now();delete m.gen_started;
    await x.pass({message:at(x,'Partners from'),proof:'Partners from now on',fields:{ties:'Sam’s partner'}});assert.equal(await x.cast('ties'),'Sam’s partner');
});
test('For now: an old mood does not appear beside the one the player wrote',async()=>{
    const x=await yard();await x.write('now','calm, at peace');
    await x.pass({message:at(x,SECOND),proof:'I trust nobody here',fields:{now:'furious with everyone'}});
    assert.equal(await x.cast('now'),'calm, at peace');assert.ok(!JSON.stringify((await x.h.view().people()).find(p=>p.name==='Mira')).includes('furious'));
});
test('What the player writes with {{user}} in it reaches the writer readable',async()=>{
    const x=await yard();await x.write('ties','{{user}}’s boss');await x.say('Mira, the rope.');
    assert.ok(/\{\{user\}\}’s boss|Sam’s boss/.test(x.sent()),x.sent().split('\n').find(l=>/boss/.test(l))?.slice(0,140));
});
test('A cleared field is gone for the writer too',async()=>{
    const x=await yard();await x.say('Mira?');await x.write('ties','');await x.say('Mira, the rope.');
    assert.ok(!x.sent().includes('Sam’s sister'));assert.ok(!x.row().includes('Sam’s sister'));
});
test('A long edit arrives whole',async()=>{
    const long='Sam’s boss. '+'She took him in after the fire and never let him forget it. '.repeat(7).trim();
    const x=await yard();await x.write('ties',long);const v=await x.cast('ties');await x.say('Mira, the rope.');
    assert.ok(v.length>400);assert.equal(x.sent().split(v).length,2);
});
test('Developed after the edit, a locked entry still gets the newest fact and not the old one',async()=>{
    const x=await yard();await x.say('I wait.');const uid=Object.values(x.h.books[x.h.data().lore.name].entries).find(e=>e.dv3?.cast==='Mira').uid;
    await x.h.action('lorebook',{do:'lock',uid,on:true});await pause();await x.write('ties',BOSS);
    await x.say('I ask.','Mira nods. "Partners from now on," says Mira.');
    await x.pass({message:at(x,'Partners from'),proof:'Partners from now on',fields:{ties:'Sam’s partner'}});
    await x.say('Mira, the rope.');assert.equal(x.sent().split('Sam’s partner').length,2);assert.ok(!x.sent().includes(BOSS));
});
