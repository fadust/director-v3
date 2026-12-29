// What the player wrote stays, a Cast can start anew, and one person can have two spellings.
import test from 'node:test';
import assert from 'node:assert/strict';
import {start,plan,pause} from './cast-host.mjs';

const data=h=>h.data();
const speak=n=>['Agnes grips the ledger and says nothing for a while.','Agnes slams the ledger shut and laughs too loudly.','Garick leans on the bar. Agnes pours him an ale.','Garrick counts his coppers. Agnes watches the door.'][n-1]??'Agnes wipes the bar for the '+n+'th time. Garrick drinks.';
const now=(value,proof,message)=>({people:[{name:'Agnes Holt',message,proof,fields:{now:value}}]});

test('For now stays as the player wrote it, and the story’s mood stands beside it',async()=>{
    const moods=[now('angry at the guild','slams the ledger shut',3)];
    const {h,log,who,say}=await start({speak,update:()=>moods[0]});
    await h.action('enable',true);await h.settle();await pause();
    await h.action('amend',{name:'Agnes Holt',field:'now',value:'traumatized by the hanging'});
    await say('i wait');await say('i ask about the guild');
    await h.action('fillProfiles');await h.settle();await pause();
    const agnes=who('Agnes Holt');
    assert.equal(agnes.profile.now.value,'traumatized by the hanging');assert.equal(agnes.profile.now.by,'you');
    assert.equal(agnes.profile.lately.value,'angry at the guild');
    assert.match(log.update.at(-1)[0].content,/player wrote now for Agnes Holt\. It stays as it is/);
    // The Director plans with both.
    await say('i pour myself an ale');await say('i sit down');
    const sent=JSON.stringify(JSON.parse(log.review.at(-1)[1].content));
    assert.match(sent,/now: traumatized by the hanging/);assert.match(sent,/lately: angry at the guild/);
    // Any number of later moods never pushes it out, and writing anew starts clean.
    const d=data(h);
    for(let i=0;i<12;i++)d.profiles.push({id:'x'+i,at:'0',name:'Agnes Holt',field:'now',value:'mood '+i,by:'story'});
    assert.equal(who('Agnes Holt').profile.now.value,'traumatized by the hanging');
    await h.action('amend',{name:'Agnes Holt',field:'now',value:''});
    assert.equal(who('Agnes Holt').profile.lately,undefined);
});

test('the Cast can start over, with an Undo',async()=>{
    const {h,log,who,people}=await start({speak});
    await h.action('enable',true);await h.settle();await pause();
    await h.action('amend',{name:'Agnes Holt',field:'core',value:'cruel'});
    await h.action('person',{do:'remove',name:'Marlow Finch'});
    const frames=data(h).frames.length, reads=log.seed.length;
    const done=await h.action('startOver','cast');await h.settle();await pause();
    assert.match(done.text,/Cast is reset/);
    assert.equal(log.seed.length,reads+1,'the card is read again, not taken from memory');
    assert.equal(who('Agnes Holt').profile.core.value,'proud, guarded');assert.ok(who('Marlow Finch'));
    assert.equal(data(h).frames.length,frames,'the plans stay');
    done.undo();
    assert.equal(who('Agnes Holt').profile.core.value,'cruel');assert.equal(who('Marlow Finch'),undefined);
    // Off: it empties now and asks nothing until the Director is back.
    await h.action('enable',false);const n=log.seed.length+log.update.length;
    await h.action('startOver','cast');await h.settle();await pause();
    assert.equal(log.seed.length+log.update.length,n);assert.equal(people().filter(p=>p.profile&&Object.keys(p.profile).length).length,0);
});

test('two spellings are one person everywhere, until they are separated',async()=>{
    const {h,log,who,people,say}=await start({speak,review:()=>plan({wants:{'Agnes':'keep the inn','Garick':'a free pint'},owed:['Garick · one pint'],plans:[{title:"Garick's word",opening:'Garick talks at the market',release:'',basis:'old Garick'}]})});
    await h.action('enable',true);await h.settle();await pause();
    await h.action('person',{do:'add',name:'Garrick'});await h.action('person',{do:'add',name:'Garick'});
    await h.action('amend',{name:'Garrick',field:'core',value:'an honest carter'});
    await h.action('amend',{name:'Garick',field:'core',value:'a liar'});await h.action('amend',{name:'Garick',field:'age',value:'70'});
    await say('i wait');await say('i wave');await say('i sit');
    assert.ok(who('Garrick')&&who('Garick'));
    const done=await h.action('person',{do:'join',name:'Garick',into:'Garrick'});
    assert.equal(who('Garick'),undefined);
    const garrick=who('Garrick');
    assert.equal(garrick.profile.core.value,'an honest carter','the kept name wins');assert.equal(garrick.profile.age.value,'70','the other fills gaps');
    assert.deepEqual(garrick.spelled,['Garick']);assert.equal(garrick.want,'a free pint');
    // The reading on screen and every later one use the kept spelling.
    assert.doesNotMatch(JSON.stringify(h.view().state),/Garick/);
    await say('i nod');await say('i count the coins');
    assert.doesNotMatch(JSON.stringify(data(h).frames.at(-1).state),/Garick/);
    assert.match(log.review.at(-1)[1].content,/also written Garick, always write Garrick/);
    assert.equal(people().filter(p=>/Gar+ick/.test(p.name)).length,1);
    done.undo();assert.ok(who('Garick'));
    await h.action('person',{do:'join',name:'Garick',into:'Garrick'});
    await h.action('person',{do:'split',name:'Garick'});assert.ok(who('Garick'));
    assert.equal(await h.action('person',{do:'join',name:'Garrick',into:h.state.name1}),undefined,'nobody becomes the player');
});

test('Genre and Experience reach the writing model while paused or off',async()=>{
    const {h,say}=await start({speak});
    await h.action('enable',true);await h.settle();await pause();
    await h.action('experience','a rough tavern life');await h.action('genre','grim fantasy');
    for(const [name,value] of [['pause',true],['enable',false]]) {
        await h.action(name,value);await say('i wait');const sent=h.direction();
        assert.match(sent,/The player chose this experience for the whole story: a rough tavern life/,name);assert.match(sent,/grim fantasy/,name);
        assert.doesNotMatch(sent,/direction, not wording/);
    }
});
