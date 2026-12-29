// Claude's tests for fix 2: gaps in Cast get a likely guess that never becomes proof.
// Agreed form: the update request holds gaps, the answer an optional guess beside fields, stored in data.guesses.
import test from 'node:test';
import assert from 'node:assert/strict';
import {yard,pause,at,OPEN,SECOND} from './yard.mjs';

const G='late forties', V='clipped, dry';
const guess=(o={})=>({fields:{},guess:{age:G,voice:V,...o}});
/** Mira without an age and a voice, and the first pass that guesses them. */
async function start(o,answer=guess()) {
    const x=await yard(o);const d=x.h.data();d.profiles=d.profiles.filter(p=>p.field!=='voice');
    await x.pass(answer);
    assert.ok(JSON.stringify(d.guesses??[]).includes(G),'the guess was stored');
    x.guessed=()=>JSON.stringify(x.h.data().guesses??[]);
    x.asks=(i=-1)=>JSON.stringify(x.asked.at(i).gaps??'');
    x.shown=async()=>JSON.stringify((await x.h.view().people()).find(p=>p.name==='Mira'));
    return x;
}
const times=(x,text)=>x.sent().split(text).length-1;

test('A gap is asked for, shown in Cast and told to the writer once, as likely',async()=>{
    const x=await start();
    assert.match(x.asks(),/age/);assert.match(x.asks(),/voice/);assert.doesNotMatch(x.asks(),/gender|pronouns|ties|change|now|core/);
    assert.ok((await x.shown()).includes(G));assert.match(await x.shown(),/guess/,'marked as a guess');
    await x.say('Mira, the rope.');assert.equal(times(x,G),1);assert.equal(times(x,V),1);
    const line=x.sent().split('\n').find(l=>l.includes(G));assert.match(line.slice(0,line.indexOf(G)),/likely|guess|not stated|unstated/i);
    await x.swipe('Mira shrugs.');assert.equal(times(x,G),1,'swipe');
});
test('What an older entry says comes before a guess',async()=>{
    const x=await start({older:'Mira is 31 years old. She grew up in the ropewalk.'});
    await x.say('Mira, the rope.');const s=x.sent();
    assert.ok(s.includes('31 years old'));if (s.includes(G)) assert.ok(s.indexOf('31 years old')<s.indexOf(G));
});
test('A guess is in no saved lorebook and never reaches the Director',async()=>{
    const x=await start();await x.say('Mira, the rope.');
    assert.ok(!x.file().includes(G)&&!x.file().includes(V));
    const sent=await x.review();assert.ok(sent.includes('Mira'));assert.ok(!sent.includes(G)&&!sent.includes(V));
});
test('Also not after the player touched her entry in the World Info editor',async()=>{
    const x=await start();await x.say('Mira, the rope.');
    const name=x.h.data().lore.name, e=Object.values(x.h.books[name].entries).find(e=>e.dv3?.cast==='Mira');
    e.key.push('rigger');dv3Stub.cache.set(name,structuredClone(x.h.books[name]));await x.say('Mira, once more.');
    assert.ok(!x.file().includes(G));assert.ok(!(await x.review()).includes(G));assert.ok(times(x,G)<=1);
});
test('One real quote ends a guess, for a settled field too',async()=>{
    const x=await start();await x.say('I ask.','Mira grins. "Thirty-one and still climbing masts," says Mira.');
    await x.pass({message:at(x,'Thirty-one'),proof:'Thirty-one and still climbing masts',fields:{age:'31'}});
    assert.equal(await x.cast('age'),'31');await x.say('Mira, the rope.');assert.equal(times(x,G),0);assert.ok(!(await x.shown()).includes(G));
});
test('A gap is asked once, and a second guess does not change the first',async()=>{
    const x=await start();await x.pass(guess({age:'twenty'}));
    assert.doesNotMatch(x.asks(),/age|voice/);await x.say('Mira, the rope.');assert.equal(times(x,G),1);assert.equal(times(x,'twenty'),0);
});
test('Clearing a guess is a decision. It stays away and is not asked again',async()=>{
    const x=await start();await x.write('age','');
    assert.ok(!(await x.shown()).includes(G));await x.pass(guess());
    assert.doesNotMatch(x.asks(),/"age"/);assert.ok(!(await x.shown()).includes(G));await x.say('Mira, the rope.');assert.equal(times(x,G),0);
});
test('The player’s own words replace a guess, also when they are the same',async()=>{
    for (const mine of ['fifty',G]) {
        const x=await start();await x.write('age',mine);
        const p=(await x.h.view().people()).find(p=>p.name==='Mira');
        assert.equal(p.profile.age.value,mine);assert.equal(p.profile.age.by,'you');
        await x.say('Mira, the rope.');assert.equal(times(x,mine),1);if (mine!==G) assert.equal(times(x,G),0);
    }
});
test('Nothing is guessed that was not asked for',async()=>{
    const x=await start({},guess({gender:'man',pronouns:'he/him',ties:'Sam’s mother',change:'hates Sam',now:'furious',core:'cheerful'}));
    await x.say('Mira, the rope.');const all=x.guessed()+x.sent()+await x.shown();
    for (const w of ['he/him','Sam’s mother','hates Sam','furious','cheerful']) assert.ok(!all.includes(w),w);
    assert.equal(await x.cast('core'),'stern');
});
test('A guess from a reply that was swiped away goes with it',async()=>{
    const x=await start();await x.swipe('Mira shrugs.');
    assert.ok(!(await x.shown()).includes(G));await x.say('Mira, the rope.');assert.equal(times(x,G),0);
});
test('Resetting the Cast takes the guesses along',async()=>{
    const x=await start();await x.h.action('startOver','cast');await pause();
    assert.ok(!x.guessed().includes(G));
});
test('Switched off, her guesses stay out too. Without lorebook budget nothing is told twice',async()=>{
    const y=await start({worldInfo:()=>[]});await y.say('Mira, the rope.');assert.ok(times(y,G)<=1);
    const x=await start({older:false});await x.say('I wait.');
    const uid=Object.values(x.h.books[x.h.data().lore.name].entries).find(e=>e.dv3?.cast==='Mira').uid;
    await x.h.action('lorebook',{do:'level',uid,level:'off'});await pause();await x.say('Mira, the rope.');assert.equal(times(x,G),0);
});
test('Guessing costs no request of its own',async()=>{
    const cost=async gaps=>{
        const x=await yard();const d=x.h.data();
        if (gaps) d.profiles=d.profiles.filter(p=>p.field!=='voice');
        else for (const field of ['age','look']) d.profiles.push({id:field,at:'0',name:'Mira',field,value:'known',by:'story',proof:''});
        const n=x.h.log.director.length;await x.pass(gaps?guess():{fields:{}});await x.pass({fields:{}});
        return x.h.log.director.length-n;
    };
    assert.equal(await cost(true),await cost(false));
});
