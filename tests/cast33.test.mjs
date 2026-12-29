import test from 'node:test';
import assert from 'node:assert/strict';
import {host} from './host.mjs';
import {KEY, holdPreview} from '../story.js';

const entry=new URL('../index.js',import.meta.url).href;
const settle=()=>new Promise(resolve=>setTimeout(resolve,50));
const plan={theme:'Harbour',question:'',scene:'The ferry docks.',cast:[],world:[],plans:[],offstage:[],wants:{},participants:[],reviewAfter:2,entries:[],changes:[]};

async function clerk(withHistory){
    const h=await host({entry,characters:[{name:'Harbour'}],director:()=>JSON.stringify(plan),speaker:()=>'Cora checks the crates.'});
    const ctx=SillyTavern.getContext();
    ctx.extensionSettings[KEY].autoProfiles=false;
    await h.on();
    await settle();
    const d=h.data();
    if(withHistory)d.lore.changes.push({id:'past',op:'add',uid:d.lore.next++,by:'story',at:'0',
        entry:{comment:'Cora Bell',key:['Cora','Cora Bell'],content:'Cora Bell is a clerk. She grew up in an orchard. Her brother calls her Skip.'}});
    d.profiles=['core','change'].map((field,i)=>({id:'p'+i,at:'0',name:'Cora Bell',field,
        value:i?'warm with the pilot':'distant with strangers',by:'story'}));
    const intercept=globalThis.storyDirectorV3Intercept;
    globalThis.storyDirectorV3Intercept=async(chat,...args)=>{
        await intercept(chat,...args);
        const world=ctx.chatMetadata.world_info;
        const rows=Object.values(h.books[world].entries).map(e=>({...structuredClone(e),world}));
        const lists={globalLore:[],personaLore:[],characterLore:[],chatLore:rows};
        await h.emit(h.events.WORLDINFO_ENTRIES_LOADED,lists);
        const active=lists.chatLore.filter(e=>!e.disable&&(e.constant||e.key?.some(k=>chat.slice(-2).some(m=>m.mes.includes(k)))));
        if(active.length)await h.emit(h.events.WORLD_INFO_ACTIVATED,active);
        ctx.setExtensionPrompt('WI',active.map(e=>e.content).join('\n'),1,4,false,0);
    };
    const read=()=>h.log.prompts.at(-1).filter(m=>m.role==='system').map(m=>m.content).join('\n');
    async function send(swipe=false){
        if(swipe)await h.swipe();
        else await h.say('I wave to Cora Bell.');
        await settle();
        return read();
    }
    await send();
    const world=d.lore.name;
    const actor=Object.values(h.books[world].entries).find(e=>e.dv3?.cast==='Cora Bell');
    async function disable(off){
        const book=structuredClone(h.books[world]);
        book.entries[actor.uid].disable=off;
        dv3Stub.cache.set(world,book);
        h.books[world]=structuredClone(book);
        if(h.events.WORLDINFO_UPDATED)await h.emit(h.events.WORLDINFO_UPDATED,world,book);
        return send();
    }
    return {h,disable,send};
}

for(const history of [false,true])test('World Info Off, swipe, restore and later Cast corrections with history='+history,async()=>{
    const {h,disable,send}=await clerk(history);
    const original=/warm with the pilot|distant with strangers|orchard/;
    assert.doesNotMatch(await disable(true),original);
    assert.doesNotMatch(await send(true),original);
    const restored=await disable(false);
    assert.match(restored,/distant with strangers/);
    if(history)assert.match(restored,/orchard/);
    const facts={voice:'whispers with a whistle',change:'friends with the captain'};
    for(const [field,value] of Object.entries(facts))await h.action('amend',{name:'Cora Bell',field,value});
    await settle();
    for(const prompt of [await send(),await send(true)]){
        for(const fact of Object.values(facts))assert.equal(prompt.split(fact).length-1,1,fact);
    }
});

test('Only elapsed time suspends the prepared move for a wait',()=>{
    const held=mes=>holdPreview({chat:[{is_user:true,mes}]},{afterReply:true,state:{}});
    assert.equal(held('I wait two days.'),true);
    assert.equal(held('I wait two days a week for the ferry.'),false);
    assert.equal(held('We travel two weeks every year.'),false);
});
