// The Director's reading of a person can be edited, and the Director builds on the edit.
import test from 'node:test';
import assert from 'node:assert/strict';
import {host} from './host.mjs';
import {applyRethink} from '../profiles.js';

const plan=(o={})=>JSON.stringify({theme:'Supper',question:'',scene:'The inn is busy.',cast:[],world:[],offstage:[],reviewAfter:2,participants:[],
    plans:[{title:'Agnes sells the inn',opening:'A buyer comes.',release:'She signs.',basis:'Debt.'},{title:'The flood',opening:'Rain.',release:'',basis:''}],
    wants:{Agnes:'keep the inn'},owed:['Hugh owes Agnes an apology','The roof leaks'],...o});
async function start({review}) {
    const log={review:[]};
    const h=await host({characters:[{name:'The Copper Kettle',description:'Agnes Holt runs the inn. Marlow Finch is her cook.'}],director:m=>{
        const s=m[0].content;
        if(/PROFILES\nRead/.test(s))return JSON.stringify({people:[{name:'Agnes Holt',gender:'woman'},{name:'Marlow Finch'}]});
        if(/PROFILES|LOREBOOK/.test(s.slice(0,40)))return '{"people":[],"entries":[],"changes":[]}';
        log.review.push(m);return review();
    },speaker:()=>'Agnes laughs and wipes the bar.'});
    return {h,log,who:name=>h.view().people().find(p=>p.name===name),say:async line=>{await h.say(line);await new Promise(r=>setTimeout(r,25));}};
}
const packet=m=>JSON.parse(m[1].content);
test('wants, storyline and unsettled matters can be edited, and the next reviews hear it',async()=>{
    const {h,log,who,say}=await start({review:()=>plan()});
    await h.on();await say('I help.');
    const at=()=>who('Agnes Holt');
    assert.deepEqual([at().want,at().threads,at().owed],['keep the inn',['Agnes sells the inn'],['Hugh owes Agnes an apology']]);
    await h.action('rethink',{name:'Agnes Holt',field:'want',value:' leave town\nfor good '});
    await h.action('rethink',{name:'Agnes Holt',field:'threads',value:'Agnes hides the deed\nAgnes finds her son'});
    await h.action('rethink',{name:'Agnes Holt',field:'owed',value:'the stolen ring'});
    assert.deepEqual([at().want,at().owed],['leave town for good',['Agnes Holt · the stolen ring']]);
    assert.deepEqual(at().threads,['Agnes hides the deed','Agnes finds her son']);
    const s=h.view().state;
    assert.deepEqual(s.owed,['Agnes Holt · the stolen ring','The roof leaks'],'what is not hers stays');
    assert.equal(s.owed.length,s.owedFor.length);assert.ok(s.plans.some(p=>p.title==='The flood'));
    const n=h.data().corrections.length;
    await h.action('rethink',{name:'Agnes Holt',field:'want',value:'leave town for good'});
    assert.equal(h.data().corrections.length,n,'the same words are no change');
    await say('And then?');
    const m=log.review.at(-1), q=packet(m);
    assert.equal(q.corrected.length,3);assert.match(q.corrected[0],/^Agnes Holt wants: leave town for good\. No longer: keep the inn$/);
    assert.match(q.corrected.join('\n'),/“Agnes sells the inn”.*over, drop it.*New for Agnes Holt/s);
    assert.match(m[0].content,/corrected is what the player changed/);
    for(let i=0;i<14;i++)await say('On '+i);
    assert.equal(packet(log.review.at(-1)).corrected,undefined,'after a few reviews the story speaks for itself');
});
test('one line reworded keeps the plan behind it, and an empty box drops it',async()=>{
    const {h,who,say}=await start({review:()=>plan()});
    await h.on();await say('I help.');
    await h.action('rethink',{name:'Agnes Holt',field:'threads',value:'Agnes gives the inn away'});
    assert.deepEqual(h.view().state.plans.map(p=>[p.title,p.opening])[0],['Agnes gives the inn away','A buyer comes.']);
    await h.action('rethink',{name:'Agnes Holt',field:'threads',value:''});
    await h.action('rethink',{name:'Agnes Holt',field:'want',value:''});
    assert.deepEqual([who('Agnes Holt').threads,who('Agnes Holt').want],[[],undefined]);
});
test('an edit made while a review runs is not lost',async()=>{
    let release, slow=false;
    const {h,who,say}=await start({review:()=>slow?new Promise(r=>{release=()=>r(plan());}):plan()});
    await h.on();await say('I help.');
    slow=true;const running=h.action('prepare');
    for(let i=0;i<20&&!release;i++)await new Promise(r=>setTimeout(r,10));
    assert.ok(release,'a review is running');
    await h.action('rethink',{name:'Agnes Holt',field:'want',value:'find her son'});
    release();await running;await h.settle();
    assert.equal(who('Agnes Holt').want,'find her son');
});
test('without a reading there is nothing to edit, and starting over forgets the edits',async()=>{
    const {h,say}=await start({review:()=>plan()});
    await h.on();await say('I help.');
    await h.action('rethink',{name:'Agnes Holt',field:'want',value:'rest'});
    await h.action('startOver','director');await h.settle();
    assert.deepEqual(h.data().corrections,[]);
    h.data().frames=[];h.data().milestones=[];
    await h.action('rethink',{name:'Agnes Holt',field:'want',value:'x'});
    assert.match(h.view().error,/no reading/);
});
test('in a group the want of a one-person card is that card’s own',()=>{
    const state={participants:[{id:'a',situation:'old'}]};
    applyRethink(state,{name:'Mira',field:'want',to:'new',card:'a'});
    assert.deepEqual(state,{participants:[{id:'a',situation:'new'}]});
});
