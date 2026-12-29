// New ideas are a question of their own, apart from the review.
import test from 'node:test';
import assert from 'node:assert/strict';
import {host} from './host.mjs';
import {readIdeas} from '../ideas.js';

const plan=JSON.stringify({theme:'Supper',question:'',scene:'The inn is busy.',cast:[],world:[],plans:[],offstage:[],reviewAfter:2,participants:[]});
const three=['A quiet war · Keep the inn from a rival.','Slow embers · Trust grows.','The debt · Old names return.'];
async function start(ideas) {
    const log={ideas:[],plans:0};
    const h=await host({characters:[{name:'The Copper Kettle',description:'Agnes Holt runs the inn.'}],director:m=>{
        const s=m[0].content;
        if(/DIRECTOR_V3_IDEAS/.test(s)){log.ideas.push(m);return ideas(log.ideas.length);}
        if(/PROFILES|LOREBOOK/.test(s.slice(0,40)))return '{"people":[],"entries":[],"changes":[]}';
        log.plans++;return plan;
    },speaker:()=>'Agnes laughs and wipes the bar.'});
    await h.on();await h.say('Hi.');await h.settle();
    return {h,log,choices:()=>h.data().experience?.choices??[]};
}
test('ideas come without a review and leave the story alone',async()=>{
    const {h,log,choices}=await start(()=>JSON.stringify({ideas:three}));
    await h.action('experience','Dry comedy');await h.action('experience','');
    const plans=log.plans, frames=JSON.stringify(h.data().frames);
    await h.action('themes');
    assert.deepEqual(choices(),three);assert.equal(log.plans,plans);assert.equal(JSON.stringify(h.data().frames),frames);
    const [sys,user]=log.ideas[0], q=JSON.parse(user.content);
    assert.ok((sys.content.length+user.content.length)/4.2<1200);
    assert.equal(q.given,undefined);assert.match(JSON.stringify(q.played),/Agnes laughs/);assert.match(q.cards[0].text,/Agnes Holt/);
    await h.action('experience','A heist');
    await h.action('themes');
    const next=JSON.parse(log.ideas[1][1].content);
    assert.deepEqual([next.given,next.experience],[three,'A heist']);
    assert.deepEqual(choices(),three,'repeats only: the old ideas stay');assert.match(h.view().ideaError,/not with ideas/);
    assert.equal(h.data().experience.theme,'A heist');
});
test('any sensible wrapping is read',()=>{
    const objects=three.map(x=>({title:x.split(' · ')[0],invitation:x.split(' · ')[1]}));
    for(const text of [JSON.stringify({ideas:three}),JSON.stringify(three),'```json\n'+JSON.stringify(objects)+'\n```',JSON.stringify({themeChoices:objects}),JSON.stringify({ideas:objects}),
        JSON.stringify({idea1:three[0],idea2:three[1],idea3:three[2]}),'Here you go:\n```json\n'+JSON.stringify({ideas:three})+'\n```',
        'Here are three:\n1. **A quiet war** · Keep the inn from a rival.\n2. Slow embers · Trust grows.\n3. The debt · Old names return.'])
        assert.deepEqual(readIdeas(text),three,text);
    for(const text of ['',undefined,'I cannot help.','{"ideas":[]}','{"ideas":["<b>x</b>",null,7]}','{"ideas":["cut off'])assert.deepEqual(readIdeas(text),[],String(text));
    assert.equal(readIdeas(JSON.stringify([...three,'A fourth · More.'])).length,3);
    assert.deepEqual(readIdeas(JSON.stringify(three),[three[0].toUpperCase()]),three.slice(1));
});
test('a failure is always said, and says what it was',async()=>{
    const {h,choices}=await start(n=>{if(n===3)throw Error('socket');return ['','Sorry, no.','',JSON.stringify({ideas:three})][n-1];});
    await h.action('themes');assert.match(h.view().ideaError,/empty answer.*budget/);
    await h.action('themes');assert.match(h.view().ideaError,/not with ideas/);
    await h.action('themes');assert.match(h.view().ideaError,/No ideas came/);
    assert.equal(h.view().ideating,false);
    await h.action('themes');assert.equal(h.view().ideaError,'');assert.equal(choices().length,3);
});
test('play goes on while the ideas are written, and turning off stops them',async()=>{
    let release;const {h,log,choices}=await start(()=>new Promise(r=>{release=()=>r(JSON.stringify({ideas:three}));}));
    const asked=h.action('themes');
    for(let i=0;i<30&&!release;i++)await new Promise(r=>setTimeout(r,5));
    assert.equal(h.view().ideating,true);
    await h.action('themes');assert.equal(log.ideas.length,1,'asked once');
    await h.say('More tea.');await h.settle();
    release();await asked;assert.equal(choices().length,3);
    release=null;const late=h.action('themes');
    for(let i=0;i<30&&!release;i++)await new Promise(r=>setTimeout(r,5));
    await h.action('enable',false);await late;
    assert.equal(h.view().ideating,false);assert.equal(h.view().ideaError,'');
});
