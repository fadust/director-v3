// What the player says to the Director stays when a reply is swiped, continued or an old line is corrected.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {host} from './host.mjs';
import {plan,pause} from './cast-host.mjs';
import {position,holds} from '../story.js';
import {planMessages} from '../agent.js';

async function start({review=()=>plan(),lore=()=>({entries:[],changes:[]}),chat=()=>({answer:'ok',idea:'',action:'discuss',entries:[],taste:''}),members,characters=[{name:'Agnes',description:'Agnes runs the inn.'}]}={}) {
    const log={plan:[],lore:[]};let n=0;
    const h=await host({characters,members,speaker:()=>'Agnes wipes the bar '+(++n)+'.',
        chat:[{name:characters[0].name,original_avatar:'c0.png',mes:'Agnes looks up.',swipes:['Agnes looks up.'],swipe_id:0}],director:async m=>{
        const s=m[0].content;
        if(/^DIRECTOR_V3_PLAN/.test(s)){log.plan.push(m);return review(log.plan.length);}
        if(/^DIRECTOR_V3_CHAT/.test(s))return JSON.stringify(await chat());
        if(/^DIRECTOR_V3_LOREBOOK/.test(s)){log.lore.push(m);return JSON.stringify(await lore(m));}
        if(/^DIRECTOR_V3_PROFILES/.test(s))return JSON.stringify({people:[],notes:[]});
        return '{}';
    }});
    await h.on();await pause();
    return {h,log,packet:()=>JSON.parse(log.plan.at(-1)[1].content),pos:()=>position(SillyTavern.getContext(),'guest.png')};
}
const slip=()=>{const p=JSON.parse(plan());p.feedback='The reply says the gate is open, but it was bricked up.';return JSON.stringify(p);};

test('guidance, private chat and corrections outlive a swipe and a reworded line',async()=>{
    const {h,packet}=await start();
    await h.say('hello');await pause();
    await h.action('guide',{text:'Make her angry',mode:'adopt'});
    await h.action('ask',{text:'thanks'});
    await h.swipe();await pause();
    assert.equal(h.view().guidance,'Make her angry');
    assert.equal(h.view().messages.length,1);
    assert.match(packet().guidance,/Make her angry/);
    // One plan with the new guidance. The next swipe uses it again and asks for nothing.
    const plans=h.log.director.filter(m=>/^DIRECTOR_V3_PLAN/.test(m[0].content)&&JSON.parse(m[1].content).playerIntent).length;
    await h.swipe();await pause();
    assert.equal(h.log.director.filter(m=>/^DIRECTOR_V3_PLAN/.test(m[0].content)&&JSON.parse(m[1].content).playerIntent).length,plans);
    // The player deletes the exchange and says it differently.
    h.state.chat.splice(-2);await h.emit(h.events.MESSAGE_DELETED,h.state.chat.length);
    await h.say('hello there');await pause();
    assert.equal(h.view().guidance,'Make her angry');
});

test('going further back than the last exchange still leaves later guidance behind',async()=>{
    const {h}=await start();
    await h.say('one');await h.say('two');await h.say('three');await pause();
    await h.action('guide',{text:'Later words',mode:'adopt'});
    h.state.chat.splice(3);await h.emit(h.events.MESSAGE_DELETED,3);
    assert.equal(h.view().guidance,'');
});

test('a typo corrected in an old message drops nothing that came after it',async()=>{
    const {h}=await start();
    await h.say('helo');await h.say('and then');await h.say('more');await pause();
    await h.action('guide',{text:'Keep her cold',mode:'adopt'});await h.action('ask',{text:'thanks'});await pause();
    const d=h.data();
    d.lore.changes.push({id:'z',at:position(SillyTavern.getContext(),'guest.png').at,by:'story',op:'add',uid:99,entry:{comment:'Gate',content:'The gate fell.',key:['gate']}});
    const live=()=>{const keys=position(SillyTavern.getContext(),'guest.png').keys;return [h.view().guidance,h.view().messages.length,d.frames.filter(f=>keys.includes(f.at)).length,d.lore.changes.filter(x=>x.id==='z'&&keys.includes(x.at)).length];};
    const before=live();
    assert.deepEqual([before[0],before[1],before[3]],['Keep her cold',1,1]);assert.ok(before[2]>=2);
    await h.edit(1,'hello');await h.emit(h.events.MESSAGE_UPDATED,1);
    assert.deepEqual(live(),before);
    // The next edit works from the new keys.
    await h.edit(3,'and then?');
    assert.deepEqual(live(),before);
});

test('correcting the latest reply is still read again',async()=>{
    const {h}=await start();
    await h.say('hello');await pause();
    assert.equal(h.view().current,true);
    await h.edit(h.state.chat.length-1,'Agnes throws the bar rag at you.');
    assert.equal(h.view().current,false);
});

test('Continue takes along who is away, corrections, notices and lorebook changes',async()=>{
    const {h,pos}=await start({members:true,characters:[{name:'Mara',description:'Mara, smith'},{name:'Theo',description:'Theo, baker'}]});
    await h.action('prepare');await h.settle();
    await h.action('presence',{avatar:'c1.png',value:'away'});
    const d=h.data(),at=pos().at;
    (d.corrections??=[]).push({at,who:pos().who,text:'x'});(d.feedback??=[]).push({at,who:pos().who,key:'k',kind:'slip',content:'c'});
    d.lore.changes.push({id:'z',at,by:'story',op:'add',uid:99,entry:{comment:'Gate',content:'The gate fell.',key:['gate']}});
    await h.emit('GENERATION_AFTER_COMMANDS','continue',{},false);h.state.characterId=0;
    await globalThis.storyDirectorV3Intercept(h.state.chat.map(m=>({...m})),8192,()=>{},'continue');
    const last=h.state.chat.at(-1);last.mes+=' She laughs again.';if(last.swipes)last.swipes[0]=last.mes;
    await h.emit('MESSAGE_RECEIVED',h.state.chat.length-1,'continue');await h.emit('GENERATION_ENDED');await h.settle();
    const now=pos(),valid=new Set(now.keys);
    assert.notEqual(now.at,at);
    assert.equal(now.members.find(m=>m.name==='Theo').override,'away');
    for(const list of [d.corrections,d.feedback,d.lore.changes.filter(x=>x.id==='z')])assert.ok(list.some(x=>x.at===now.at||valid.has(x.at)),JSON.stringify(list));
});

test('guidance for one scene stands beside standing guidance and ends alone',async()=>{
    let ended=false;
    const {h,packet}=await start({review:()=>{const p=JSON.parse(plan());p.sceneEnded=ended;return JSON.stringify(p);}});
    await h.action('guide',{text:'Keep Agnes cold.',mode:'adopt'});
    await h.action('guide',{text:'Bring the gate back.',mode:'scene'});
    assert.equal(h.view().guidance,'Keep Agnes cold.\nBring the gate back.');
    ended=true;
    await h.say('go on');await pause();await h.say('and on');await pause();
    assert.match(JSON.parse(h.log.director.filter(m=>/^DIRECTOR_V3_PLAN/.test(m[0].content)).at(-2)[1].content).guidance+packet().guidance,/standing · Keep Agnes cold\./);
    assert.equal(h.view().guidance,'Keep Agnes cold.');
    assert.equal(h.view().current,true);
    await h.action('guide',{mode:'withdraw'});
    assert.equal(h.view().guidance,'');
});

test('an Experience set while a reply is written is refused aloud and stays unapplied',async()=>{
    const {h}=await start({chat:()=>({answer:'Here.',idea:'A slow family comedy.',action:'experience',entries:[],taste:''})});
    await h.action('ask',{text:'write one'});
    const m=h.view().messages.at(-1);
    await h.emit(h.events.GENERATION_AFTER_COMMANDS,'normal',{},false);
    await h.action('apply',{id:m.id,text:m.idea});
    assert.ok(!h.view().messages.at(-1).applied);assert.match(h.view().error,/once the reply is finished/);
    await h.emit(h.events.GENERATION_ENDED);
    await h.action('apply',{id:m.id,text:m.idea});
    assert.equal(h.view().messages.at(-1).applied,true);assert.equal(h.data().experience.theme,'A slow family comedy.');
});

test('a choice that cannot start keeps its notice, and Try again keeps the truth',async()=>{
    let fail=false;
    const {h,log}=await start({review:slip,lore:()=>{if(fail)throw Error('down');return {entries:[],changes:[]};}});
    await h.action('prepare');await h.settle();await pause();
    const it=()=>h.view().items.find(i=>i.kind==='slip');
    await h.action('pause',true);
    const key=it().key;
    await h.action('decide',{key,choice:'truth'});await pause();
    assert.ok(it(),'the notice is still there');assert.match(h.view().error,/Resume the Director/);
    await h.action('pause',false);await pause();
    fail=true;await h.action('decide',{key,choice:'truth'});await pause();
    assert.ok(h.view().canRetry);
    fail=false;const n=log.lore.length;
    await h.action('unstick');await pause();await pause();
    assert.ok(log.lore.slice(n).some(m=>JSON.parse(m[1].content).truth));
});

test('every button with a command has someone who listens',()=>{
    const ui=readFileSync(new URL('../ui.js',import.meta.url),'utf8');
    const names=new Set([...ui.matchAll(/data-command="(\w+)"/g)].map(m=>m[1]));
    assert.ok(names.has('compareLore'));
    for(const name of names)assert.match(ui,new RegExp("dataset\\.command ?=== ?'"+name+"'"),name);
});

test('the lines the code adds fit a story without a fight or a loss',()=>{
    const s=planMessages({experience:'A gentle summer by the sea.',genre:'Feel-good slice of life',scene:[],cards:[],speakers:[],
        previous:{journey:{to:'Feeling at home',unmet:'a first friend',way:5}}})[0].content;
    const added=s.match(/Present stage[^\n]*/)[0];
    assert.doesNotMatch(added,/advantage|does not come back|cost|hardest stretch|enemy|fight/i);
    assert.match(added,/experience/);
    assert.ok(holds({at:'x',from:'1.a'},new Set(['0','1.a']))&&!holds({at:'x'},new Set(['0','1.a'])));
});
