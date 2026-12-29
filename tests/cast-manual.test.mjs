// Claude's tests for fix 1: what the player writes in Cast is the new fact. Whole path, through the real index.js.
// Run with: node tests/run.mjs next
import test from 'node:test';
import assert from 'node:assert/strict';
import {yard,pause,at,now,OPEN,SECOND} from './yard.mjs';
const OLD={ties:{proof:'Sam, my little brother',fields:{ties:'Sam’s sister'}},
    core:{proof:'I trust nobody here',earlier:'still late',fields:{core:'bitter, closed'}},
    change:{proof:'I trust nobody here',earlier:'still late',fields:{change:'trusts nobody'}}};
const MINE={ties:'Sam’s boss, no relation',core:'warm, open',change:'trusts Sam fully'};
const old=(x,f)=>({...OLD[f],message:at(x,OLD[f].proof)});

for (const f of ['ties','core','change']) test('Old quotes never undo what the player wrote · '+f,async()=>{
    const x=await yard();await x.write(f,MINE[f]);await x.pass(old(x,f));
    assert.equal(await x.cast(f),MINE[f]);
    assert.ok(x.row().includes(MINE[f]),'the lorebook entry');
    await x.say('Mira, the rope.');
    assert.equal(x.sent().split(MINE[f]).length,2,'the writer is told once');assert.ok(!x.sent().includes(Object.values(OLD[f].fields)[0]));
});
test('A field the player cleared stays empty until something new is played',async()=>{
    const x=await yard();await x.write('ties','');await x.pass(old(x,'ties'));
    assert.equal(await x.cast('ties'),'');
    await x.say('I ask her.','Mira shrugs. "I married your cousin Tom last spring," says Mira.');
    await x.pass({message:at(x,'your cousin Tom'),proof:'I married your cousin Tom last spring',fields:{ties:'married to Sam’s cousin Tom'}});
    assert.match(await x.cast('ties'),/cousin Tom/);
});
test('One newer moment develops a tie',async()=>{
    const x=await yard();await x.write('ties',MINE.ties);
    await x.say('I ask her.','Mira tears up the papers. "I am not your boss any more, partner," says Mira.');
    await x.pass({message:at(x,'partner'),proof:'I am not your boss any more, partner',fields:{ties:'Sam’s partner'}});
    assert.equal(await x.cast('ties'),'Sam’s partner');assert.ok(x.row().includes('Sam’s partner'));
    await x.pass(old(x,'ties'));
    assert.equal(await x.cast('ties'),'Sam’s partner','the old quote does not come back after that either');
});
for (const f of ['core','change']) test('Core and change need two newer moments · '+f,async()=>{
    const x=await yard();await x.write(f,MINE[f]);
    await x.say('I wait.','Mira slams the gate. "Everyone out of my yard," says Mira.');
    const mixed={message:at(x,'Everyone out'),proof:'Everyone out of my yard',earlier:'I trust nobody here',fields:{[f]:'shuts everyone out'}};
    await x.pass(mixed);
    assert.equal(await x.cast(f),MINE[f],'one new and one old is not two');
    await x.say('I knock.','Mira bars the door. "I will not open for any of you," says Mira.');
    await x.pass({...mixed,earlier:'I will not open for any of you'});
    assert.equal(await x.cast(f),'shuts everyone out');
});
test('Another version of the same reply is newer. Going back to the old version is not',async()=>{
    const x=await yard();await x.say('I wait.','Mira waves. "Come here, brother," says Mira.');
    const m=x.h.state.chat.at(-1), first={mes:m.mes,send_date:m.send_date,gen_started:m.gen_started};
    await x.write('ties',MINE.ties);
    await x.swipe('Mira waves. "Come here, partner," says Mira.');
    const second={mes:m.mes,send_date:m.send_date,gen_started:m.gen_started};
    Object.assign(m,first);m.swipe_id=0;
    await x.pass({message:at(x,'Come here, brother'),proof:'Come here, brother',fields:{ties:'Sam’s sister'}});
    assert.equal(await x.cast('ties'),MINE.ties);
    Object.assign(m,second);m.swipe_id=1;
    await x.pass({message:at(x,'Come here, partner'),proof:'Come here, partner',fields:{ties:'Sam’s partner'}});
    assert.equal(await x.cast('ties'),'Sam’s partner');
});
test('Deleting back and playing on does not block what happens next',async()=>{
    const x=await yard();for (let i=0;i<4;i++) await x.say('I wait '+i+'.');
    await x.write('ties',MINE.ties);
    x.h.state.chat.splice(4);await x.h.emit('MESSAGE_DELETED',4);await pause();
    await x.say('I ask her.','Mira nods. "Partners from now on," says Mira.');
    await x.pass({message:at(x,'Partners from'),proof:'Partners from now on',fields:{ties:'Sam’s partner'}});
    assert.equal(await x.cast('ties'),'Sam’s partner');
});
test('A pass that was already running does not undo the edit',async()=>{
    const x=await yard();let go;x.wait=new Promise(r=>go=r);
    const running=x.pass(old(x,'ties'));await pause();
    await x.write('ties',MINE.ties);go();x.wait=null;await running;
    assert.equal(await x.cast('ties'),MINE.ties);
});
test('A reply that was being written during the edit still had the old fact',async()=>{
    const x=await yard();const started=now();await x.write('ties',MINE.ties);
    await x.say('I wait.','Mira grins. "Sleep well, brother of mine," says Mira.');x.h.state.chat.at(-1).gen_started=started;
    await x.pass({message:at(x,'brother of mine'),proof:'Sleep well, brother of mine',fields:{ties:'Sam’s sister'}});
    assert.equal(await x.cast('ties'),MINE.ties);
});
// The Book tells which messages each remembered line covers: getHistory().nodes with floorStart and floorEnd.
const book=async(nodes,go)=>{
    globalThis.STBaiBaiBook={getHistory:()=>({text:nodes.map(n=>n.text).join('\n'),nodes}),getSnapshot:()=>({npcs:[]})};
    try {await go();} finally {delete globalThis.STBaiBaiBook;}
};
const SAID='Mira tells everyone that she and Sam are partners', partner={proof:'she and Sam are partners',fields:{ties:'Sam’s partner'}};
test('A line of the Book about messages before the edit undoes nothing, however late it was written',async()=>{
    const x=await yard();await x.write('ties',MINE.ties);await x.say('I wait.');
    await book([{text:SAID,floorStart:0,floorEnd:1,createdAt:Date.now()}],()=>x.pass(partner));
    assert.equal(await x.cast('ties'),MINE.ties);
});
test('A line of the Book about messages after the edit develops it',async()=>{
    const x=await yard();await x.write('ties',MINE.ties);await x.say('I wait.','Mira climbs on a crate and speaks to the whole yard.');
    const n=x.h.state.chat.length-1;
    await book([{text:'They work.',floorStart:0,floorEnd:1},{text:SAID,floorStart:n,floorEnd:n}],()=>x.pass(partner));
    assert.equal(await x.cast('ties'),'Sam’s partner');
});
test('A summary that spans the edit, or a Book that tells no messages, proves nothing against it',async()=>{
    for (const spot of [{floorStart:1,floorEnd:5},{},{floorStart:null,floorEnd:null}]) {
        const x=await yard();await x.write('ties',MINE.ties);await x.say('I wait.');
        await book([{text:SAID,...spot}],()=>x.pass(partner));
        assert.equal(await x.cast('ties'),MINE.ties,JSON.stringify(spot));
    }
});
test('The same words were said before and after. The later time counts, whatever number the model gives',async()=>{
    const x=await yard();await x.write('ties',MINE.ties);
    await x.say('I tease her.','Mira snorts. "Sam, my little brother in arms," says Mira.');
    await x.pass({message:at(x,OPEN),proof:'Sam, my little brother',fields:{ties:'fights beside Sam now'}});
    assert.equal(await x.cast('ties'),'fights beside Sam now');
});
test('What the player replaced comes back only when two newer replies show it',async()=>{
    for (const word of ['Sam’s sister','elder sister of Sam']) {
        const x=await yard();await x.write('ties',MINE.ties);
        await x.say('I wait.','Mira laughs. "Come on, brother of mine," says Mira.');
        const slip={message:at(x,'brother of mine'),proof:'Come on, brother of mine',fields:{ties:word}};
        await x.pass(slip);assert.equal(await x.cast('ties'),MINE.ties,'one slip · '+word);
        await x.pass({...slip,earlier:'Sam, my little brother'});assert.equal(await x.cast('ties'),MINE.ties,'one slip and an old line');
        await x.say('I stare.','Mira sighs. "It is true, I lied, we share a mother," says Mira.');
        await x.pass({...slip,earlier:'It is true, I lied, we share a mother'});assert.equal(await x.cast('ties'),word);
    }
});
test('Messages without a date cannot undo an edit',async()=>{
    const x=await yard();for (const m of x.h.state.chat) {delete m.send_date;delete m.gen_started;}
    await x.write('ties',MINE.ties);await x.pass(old(x,'ties'));
    assert.equal(await x.cast('ties'),MINE.ties);
});
test('The edit still holds after the chat was saved and opened again',async()=>{
    const x=await yard();await x.write('ties',MINE.ties);
    x.h.state.chatMetadata=JSON.parse(JSON.stringify(x.h.state.chatMetadata));await x.h.emit('CHAT_CHANGED');await pause();
    await x.pass(old(x,'ties'));assert.equal(await x.cast('ties'),MINE.ties);
});
test('A field the player never touched is still filled from the whole story',async()=>{
    const x=await yard();await x.write('ties',MINE.ties);
    await x.pass({message:at(x,SECOND),proof:'I trust nobody here',fields:{look:'heavy boots'}},old(x,'core'));
    assert.equal(await x.cast('look'),'heavy boots');assert.equal(await x.cast('core'),'bitter, closed');
});
test('Edited by hand in the World Info editor before, the entry still brings the new fact',async()=>{
    const x=await yard();await x.say('I wait.');
    const name=x.h.data().lore.name, e=Object.values(x.h.books[name].entries).find(e=>e.dv3?.cast==='Mira');
    e.key.push('rigger');dv3Stub.cache.set(name,structuredClone(x.h.books[name]));await x.say('I wait again.');
    await x.write('ties',MINE.ties);await x.pass(old(x,'ties'));await x.say('Mira, the rope.');
    assert.equal(x.sent().split(MINE.ties).length,2);
});
test('The Director plans with the new fact',async()=>{
    const x=await yard();await x.write('ties',MINE.ties);const sent=await x.review();
    assert.ok(sent.includes(MINE.ties));assert.ok(!/ties[^"]*Sam’s sister/.test(JSON.stringify(JSON.parse(sent.slice(sent.lastIndexOf('\n{'))).people)));
});
test('Swiping away the reply that developed a tie brings the player’s words back',async()=>{
    const x=await yard();await x.write('ties',MINE.ties);
    await x.say('I ask her.','Mira nods. "Partners from now on," says Mira.');
    await x.pass({message:at(x,'Partners from'),proof:'Partners from now on',fields:{ties:'Sam’s partner'}});
    assert.equal(await x.cast('ties'),'Sam’s partner');
    await x.swipe('Mira shakes her head.');
    assert.equal(await x.cast('ties'),MINE.ties);
    await x.say('Mira, the rope.');assert.equal(x.sent().split(MINE.ties).length,2);assert.ok(!x.sent().includes('Sam’s partner'));
});
test('An edit from before this version has no time. Old quotes leave it alone, new ones still develop it',async()=>{
    const x=await yard();await x.write('ties',MINE.ties);
    for (const e of x.h.data().profiles) for (const k of Object.keys(e)) if (!['id','at','name','field','value','by','proof','message','memory','undone','card'].includes(k)) delete e[k];
    x.h.state.chatMetadata=JSON.parse(JSON.stringify(x.h.state.chatMetadata));await x.h.emit('CHAT_CHANGED');await pause(60);
    await x.pass(old(x,'ties'));assert.equal(await x.cast('ties'),MINE.ties);
    await x.say('I ask her.','Mira nods. "Partners from now on," says Mira.');
    await x.pass({message:at(x,'Partners from'),proof:'Partners from now on',fields:{ties:'Sam’s partner'}});
    assert.equal(await x.cast('ties'),'Sam’s partner');
});
for (const [what,o] of [['the player wrote the older entry',{by:'you'}],['no lorebook entry fits the budget',{worldInfo:()=>[]}],['both',{by:'you',worldInfo:()=>[]}]])
test('The writer gets the edit exactly once · '+what,async()=>{
    const x=await yard(o);await x.write('ties',MINE.ties);await x.pass(old(x,'ties'));
    await x.say('Mira, the rope.');assert.equal(x.sent().split(MINE.ties).length,2,'send');
    await x.swipe('Mira shrugs.');assert.equal(x.sent().split(MINE.ties).length,2,'swipe');
});
test('Switched off, she stays out, also right after an edit',async()=>{
    const x=await yard({older:false});await x.say('I wait.');
    const uid=Object.values(x.h.books[x.h.data().lore.name].entries).find(e=>e.dv3?.cast==='Mira').uid;
    await x.h.action('lorebook',{do:'level',uid,level:'off'});await pause();await x.write('ties',MINE.ties);await x.say('Mira, the rope.');
    assert.ok(!x.sent().includes(MINE.ties));
});
