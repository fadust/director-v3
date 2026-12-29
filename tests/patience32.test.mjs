// How long the Director may take. What nobody waits for gets minutes, a reply never does.
import test,{mock} from 'node:test';
import assert from 'node:assert/strict';
import {host} from './host.mjs';

const real=setTimeout, turn=()=>new Promise(r=>real(r,30));
const plan=(o={})=>JSON.stringify({theme:'Tides',question:'',scene:'The steps.',cast:[],world:[],offstage:[],plans:[],participants:[],wants:{},reviewAfter:9,...o});
/** Real waits stay real. Longer limits run on a clock the test moves. */
function clock() {
    let now=Date.now(), id=0;
    const due=new Map(), kept=globalThis.clearTimeout;
    const date=mock.method(Date,'now',()=>now);
    globalThis.setTimeout=(fn,ms,...a)=>{if(!(ms>5000))return real(fn,ms,...a);due.set(++id,{at:now+ms,fn});return {limit:id};};
    globalThis.clearTimeout=t=>t?.limit?due.delete(t.limit):kept(t);
    return {async pass(seconds){now+=seconds*1000;for(const [k,t] of due)if(t.at<=now){due.delete(k);t.fn();}await turn();},
        waiting:()=>due.size,
        restore(){globalThis.setTimeout=real;globalThis.clearTimeout=kept;date.mock.restore();}};
}
async function begin(slow) {
    globalThis.toastr={info(){}};
    let answer;
    const seen=[];
    const h=await host({characters:[{name:'Mira',description:'Keeps the light.'}],speaker:()=>'She nods.',director:(m,signal)=>{
        const s=m[0].content;
        if(slow.on?.(s,m)){seen.push(signal);return new Promise(r=>{answer=r;});}
        if(/LOREBOOK_START/.test(s))return JSON.stringify({genre:'',entries:[]});
        if(/LOREBOOK_UPDATE|PROFILES|CONFLICTS/.test(s))return '{"people":[],"changes":[],"conflicts":[]}';
        return plan();
    }});
    await h.on();await h.say('Hi.');await turn();await turn();
    return {h,seen,answer:x=>answer(x)};
}
test('ideas asked for by button have five minutes',async()=>{
    const slow={}, {h,answer,seen}=await begin(slow), t=clock();
    try{
        slow.on=s=>/DIRECTOR_V3_IDEAS/.test(s);
        const asked=h.action('themes');await turn();
        await t.pass(200);
        assert.equal(h.view().ideating,true);assert.equal(seen[0].aborted,false);
        answer('{"ideas":["A storm nobody forecast","A letter for the wrong house"]}');await asked;
        assert.equal(h.view().ideaError,'');
        assert.equal(h.data().experience.choices.length,2);
        const again=h.action('themes');await turn();
        await t.pass(299);assert.equal(h.view().ideating,true);
        await t.pass(2);await again;
        assert.match(h.view().ideaError,/within 5 minutes/);assert.equal(h.data().experience.choices.length,2,'the old ideas stay');
        assert.equal(t.waiting(),0,'no limit is left running');
    }finally{t.restore();}
});
test('private chat, lorebook and essentials have five minutes too',async()=>{
    for(const [match,go,done] of [[/CHAT/,h=>h.action('ask',{text:'How does it go?'}),JSON.stringify({answer:'Well.',idea:'',action:'discuss'})],
        [/LOREBOOK_UPDATE/,h=>h.action('lorebook',{do:'update'}),'{"changes":[]}'],[/LOREBOOK_START/,h=>h.action('lorebook',{do:'fill'}),'{"genre":"","entries":[]}']]){
        const slow={}, {h,answer,seen}=await begin(slow), t=clock();
        try{
            slow.on=s=>match.test(s.slice(0,60));
            const asked=go(h);await turn();
            assert.equal(seen.length,1,String(match));
            await t.pass(280);assert.equal(seen[0].aborted,false,String(match));
            answer(done);await asked;assert.equal(h.view().error,'',String(match));
        }finally{t.restore();}
    }
});
test('a reply waits ninety seconds at most, also for a review started by hand just before',async()=>{
    const slow={}, {h,seen}=await begin(slow), t=clock();
    try{
        slow.on=s=>/PLAN/.test(s);
        void h.action('prepare');await turn();
        await t.pass(60);
        h.state.chat.push({name:'Guest',is_user:true,mes:'So.'});
        const before=h.log.prompts.length, sent=h.generate('normal');await turn();
        assert.equal(h.log.prompts.length,before,'it waits first');
        await t.pass(20);assert.equal(h.log.prompts.length,before);
        await t.pass(11);await turn();
        assert.equal(h.log.prompts.length,before+1,'and then the reply starts');
        assert.equal(seen[0].aborted,true,'the new reply is read instead');
        await sent;await h.action('skip');
    }finally{t.restore();}
});
test('a review that starts with the reply, or after it, still ends at ninety seconds',async()=>{
    const slow={}, {h,seen}=await begin(slow), t=clock();
    try{
        slow.on=s=>/PLAN/.test(s);
        h.state.chat.at(-1).mes='She shakes her head.';await h.emit(h.events.MESSAGE_EDITED,h.state.chat.length-1);
        h.state.chat.push({name:'Guest',is_user:true,mes:'So.'});
        const sent=h.generate('normal');await turn();
        assert.equal(seen.length,1);
        await t.pass(91);await sent;await turn();
        assert.equal(seen[0].aborted,true);
        assert.equal(seen.length,2,'then the review after the reply');
        await t.pass(91);assert.equal(seen[1].aborted,true);
    }finally{t.restore();}
});
test('refresh stops what hangs and starts it anew, and a late answer of the old one changes nothing',async()=>{
    for(const [match,go,busy,done] of [[/PLAN/,h=>h.action('prepare'),v=>v.busy,plan()],[/LOREBOOK_UPDATE/,h=>h.action('lorebook',{do:'update'}),v=>v.updating,'{"changes":[]}'],
        [/LOREBOOK_START/,h=>h.action('lorebook',{do:'fill'}),v=>v.founding,'{"genre":"","entries":[]}'],[/IDEAS/,h=>h.action('themes'),v=>v.ideating,'{"ideas":["One storm","Two letters"]}']]){
        const slow={}, {h,seen,answer}=await begin(slow);
        slow.on=s=>match.test(s.slice(0,60));
        void go(h);await turn();
        assert.equal(seen.length,1,String(match));const late=answer;
        const said=await h.action('unstick');await turn();
        assert.match(said.text,/started again/);assert.equal(seen[0].aborted,true,String(match));assert.equal(seen.length,2,String(match));assert.ok(busy(h.view()));
        answer(done);await turn();await turn();
        assert.ok(!busy(h.view()),String(match));assert.equal(h.view().error,'',String(match));
    }
});
test('refresh tries again what failed, and says so when nothing is wrong',async()=>{
    let down=true;const slow={}, {h,seen}=await begin(slow);
    slow.on=(s)=>{if(/PLAN/.test(s.slice(0,60))&&down)throw Error('model down');return false;};
    await h.action('prepare');
    assert.ok(h.view().error);assert.equal(h.view().canRetry,true);
    down=false;const frames=h.data().frames.length;
    await h.action('unstick');await turn();await turn();
    assert.equal(h.view().error,'');assert.equal(h.view().canRetry,false);assert.ok(h.data().frames.length>=frames);
    assert.match((await h.action('unstick')).text,/Nothing was stuck/);
    await h.action('pause',true);assert.match((await h.action('unstick')).text,/paused/);
});
test('refresh during a reply lets the reply go on',async()=>{
    const slow={}, {h,seen}=await begin(slow);
    slow.on=s=>/PLAN/.test(s.slice(0,60));
    h.state.chat.at(-1).mes='She shakes her head.';await h.emit(h.events.MESSAGE_EDITED,h.state.chat.length-1);
    h.state.chat.push({name:'Guest',is_user:true,mes:'So.'});
    const before=h.log.prompts.length, sent=h.generate('normal');await turn();
    assert.equal(seen.length,1);slow.on=null;
    assert.match((await h.action('unstick')).text,/goes on without/);
    await sent;assert.equal(h.log.prompts.length,before+1);
});
