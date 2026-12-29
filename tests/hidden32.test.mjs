// BaiBai Book hides older messages after summing them up. They are still the story.
import test from 'node:test';
import assert from 'node:assert/strict';
import {start} from './cast-host.mjs';
import {chronicleDue} from '../chronicle.js';
import {emptyLore} from '../book.js';

const hide=(h,keep=2)=>h.state.chat.slice(0,-keep).forEach(m=>{m.is_system=true;m.extra={...m.extra,bbs_hidden:true};});
const book=(h,npcs)=>{globalThis.STBaiBaiBook={getHistory:({before})=>({before,text:'',chat:{id:'chat'},coverage:{missingAiFloors:[]}}),getSnapshot:()=>({chat:{},state:{location:'The Copper Kettle'},npcs})};};
test('people met in messages the Book has hidden stay in Cast',async()=>{
    const s=await start({speak:n=>n<8?'Hugh leans in.\n\nHugh: "Pay up."\n\nGreta: "Not here."':'Agnes wipes the bar.'});
    await s.h.on();for(const t of ['a','b','c','d','e'])await s.say(t);
    s.h.state.chat.slice(-4).forEach(m=>{if(!m.is_user)m.mes='Agnes wipes the bar.';});
    const before=s.people().filter(p=>p.group==='story').map(p=>p.name);
    hide(s.h);
    assert.deepEqual(s.people().filter(p=>p.group==='story').map(p=>p.name),before);assert.ok(before.includes('Hugh')&&before.includes('Greta'));
    assert.ok(s.who('Hugh').ago>=1);
    // A message the player or SillyTavern hid is no part of it.
    s.h.state.chat.slice(0,-2).forEach(m=>{delete m.extra.bbs_hidden;});
    assert.equal(s.who('Hugh'),undefined);
});
test('the Book’s own notes bring in who never spoke twice, and fill what is empty',async()=>{
    const s=await start({speak:()=>'Ewan the guard nods. Agnes laughs and wipes the bar.'});
    try{
        await s.h.on();await s.say('a');
        book(s.h,[{name:'Ewan',gender:'male',title:'Guardsman at the post',desc:'Short, grey beard',personality:'Businesslike',location:'The Guard Post'},{name:'Agnes',gender:'female',personality:'from the Book',age:'41'},
            {name:'Vera',title:'Carter'},{name:'Guest',gender:'male'},{name:'<b>x</b>'},null]);
        const ewan=s.who('Ewan');
        assert.equal(ewan.group,'story');assert.equal(ewan.where,'The Guard Post');
        assert.deepEqual(Object.fromEntries(Object.entries(ewan.profile).map(([k,e])=>[k,e.value])),{gender:'man',look:'Short, grey beard',role:'Guardsman at the post'},'the Book’s personality is a remark on one scene and stays out');
        const agnes=s.who('Agnes Holt').profile;assert.equal(agnes.core.value,'proud, guarded');assert.equal(agnes.age.value,'41');assert.equal(agnes.age.by,'book');
        assert.equal(s.who('Vera').profile.role.value,'Carter','the Book is enough, no message has to name them');assert.equal(s.people().filter(p=>p.name==='Guest'&&p.group!=='you').length,0);
        await s.say('b');
        const notes=JSON.parse(s.log.review.at(-1)[1].content).people.join('\n');
        assert.match(notes,/Ewan · man, human, Guardsman at the post.* · at: The Guard Post/);
        await s.h.action('amend',{name:'Ewan',field:'core',value:'secretly kind'});
        assert.equal(s.who('Ewan').profile.core.value,'secretly kind');assert.equal(s.who('Ewan').profile.core.by,'you');
    }finally{delete globalThis.STBaiBaiBook;}
});
test('profiles read Book memory and recent unread exchanges, then only the latest exchange',async()=>{
    const asked=[],history='Bas the smith mended the pump. He is old and laughs a lot.\nAgnes hired a carter.\nBas lent the inn his cart without asking for money.\nAgnes trusts nobody with the cash box.\nAgnes let Marlow count the cash box alone.';
    let give=()=>[];
    const s=await start({speak:n=>'Agnes wipes the bar, turn '+n+'.',update:q=>{asked.push(q);return {people:give(q)};}});
    try{
        await s.h.on();for(const t of ['one','two','three'])await s.say(t);
        globalThis.STBaiBaiBook={getHistory:({before})=>({before,text:history,chat:{id:'chat'},coverage:{missingAiFloors:[]}}),getSnapshot:()=>({chat:{},state:{},npcs:[{name:'Bas',title:'Smith'},{name:'Agnes',age:'41'},{name:'Guest'}]})};
        give=()=>[{name:'Bas',proof:'He is old and laughs a lot',fields:{core:'cheerful, generous',look:'old'}},{name:'Hugo',proof:'Agnes hired a carter',fields:{core:'made up'}},{name:'Bas',proof:'Bas was seen in the palace',fields:{voice:'invented'}},
            {name:'Agnes Holt',proof:'Agnes let Marlow count the cash box alone',earlier:'Agnes let Marlow count the cash box alone',fields:{change:'one moment only'}},
            {name:'Agnes Holt',proof:'Agnes let Marlow count the cash box alone',earlier:'Agnes trusts nobody with the cash box',fields:{change:'trusts Marlow with money'}}];
        asked.length=0;await s.h.action('fillProfiles');await s.h.action('fillProfiles');
        assert.equal(asked.length,2,'asking by hand works without a new reply');
        const q=asked[0];assert.equal(q.memory,history);assert.ok(q.messages.length<=6);assert.match(q.messages.at(-1).text,/Agnes wipes/);
        assert.equal(asked[1].messages.length,2,'a repeat refresh keeps only the latest pair');
        assert.deepEqual(q.known.Bas,{role:'Smith'});assert.equal(q.known['Agnes Holt'].age,'41');assert.equal(q.known.Guest,undefined);
        const bas=s.who('Bas').profile;assert.equal(bas.core,undefined,'a summary tells nobody’s nature');assert.equal(bas.look.value,'old');assert.equal(bas.look.memory,true);assert.equal(bas.voice,undefined);
        assert.equal(s.who('Hugo'),undefined);assert.equal(s.who('Agnes Holt').profile.change.value,'trusts Marlow with money');
        await s.h.swipe();assert.equal(s.who('Bas').profile.look.value,'old','a swipe leaves it alone');
    }finally{delete globalThis.STBaiBaiBook;}
});
test('hidden replies count towards the next lorebook update',()=>{
    const chat=Array.from({length:24},(_,i)=>i%2?{name:'K',mes:'x',is_system:i<20,extra:i<20?{bbs_hidden:true}:{}}:{is_user:true,mes:'y'}), pos={keys:[...chat.keys(),24].map(String)};
    const d={lore:emptyLore('B','t','o'),frames:[]};
    assert.equal(chronicleDue({chat},pos,d),true);
    chat.forEach(m=>{m.extra={};});assert.equal(chronicleDue({chat},pos,d),false);
});
test('a name in someone else’s mouth puts nobody in the scene',async()=>{
    const s=await start({speak:n=>n<3?'Hugh blocks the lane with his arm.\n\nGreta: "Hugh again."':'Agnes wipes the bar. "We ran. Hugh drew steel, and Greta saw it," she says.\n\nMarlow: “Bertil sent Hugh.'});
    await s.h.on();for(const t of ['a','b','c'])await s.say(t);
    globalThis.STBaiBaiBook={getSnapshot:()=>({chat:{},state:{},npcs:[{name:'Bertil'},{name:'Hugh'},{name:'Greta'}]})};
    try{assert.ok(s.who('Hugh').ago>=1);assert.equal(s.who('Hugh').doing,'Hugh blocks the lane with his arm.');assert.equal(s.who('Greta').doing,'Greta: "Hugh again."');
        assert.equal(s.who('Bertil').ago,undefined);assert.equal(s.who('Bertil').heard,0);}finally{delete globalThis.STBaiBaiBook;}
});
