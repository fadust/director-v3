// A small stand-in for SillyTavern. It loads the real index.js and follows ST's
// event order for sends, swipes, edits and group rounds. No server or model.
import {registerHooks} from 'node:module';
const stubs={
    'script.js':`export const extension_prompt_types={NONE:-1,IN_PROMPT:0,IN_CHAT:1};export const extension_prompt_roles={SYSTEM:0,USER:1,ASSISTANT:2};export const isGenerating=()=>false;`,
    'chats.js':`export const hasPendingFileAttachment=()=>false;`,
    'personas.js':`export let user_avatar='guest.png';globalThis.dv3Stub.persona=v=>{user_avatar=v;};`,
    'group-chats.js':`export let group_generation_id=null,is_group_generating=false;globalThis.dv3Stub.group=v=>{group_generation_id=v;is_group_generating=v!==null;};`,
    'world-info.js':`export const getWorldInfoSettings=()=>({world_info:{}});export const worldInfoCache=globalThis.dv3Stub.cache=new Map();export const newWorldInfoEntryTemplate={order:100,position:0};export const reloadEditor=()=>{};export const saveWorldInfo=(name,data)=>{(globalThis.dv3Stub.queued??=[]).push(name);globalThis.dv3Stub.later={name,data};};export const openWorldInfoEditor=()=>{};`,
    'world-info-character-filter.js':`export const evaluateCharacterFilter=()=>({pass:true});export const migrateCharacterFilter=()=>{};`,
    'tags.js':`export const getTagKeyForEntity=()=>'';`,
    'ui.js':`export function mount(view,action){globalThis.dv3Stub.mounted={view,action};return ()=>{};}`,
};
globalThis.dv3Stub={};
registerHooks({resolve(specifier,context,next){
    const name=specifier.split('/').at(-1);
    const outside=/^(?:\.\.\/){3}/.test(specifier) || name==='ui.js';
    if(outside && stubs[name])return {url:'data:text/javascript,'+encodeURIComponent(stubs[name]),shortCircuit:true};
    return next(specifier,context);
}});
let loaded=0;
const E=Object.fromEntries(['WORLDINFO_ENTRIES_LOADED','GROUP_WRAPPER_STARTED','GROUP_WRAPPER_FINISHED','GENERATE_AFTER_DATA','MESSAGE_RECEIVED',
    'GENERATION_AFTER_COMMANDS','GENERATION_STOPPED','GENERATION_ENDED','WORLD_INFO_ACTIVATED','WORLDINFO_UPDATED','CHAT_CHANGED','CHAT_LOADED','PERSONA_CHANGED',
    'PERSONA_UPDATED','GROUP_UPDATED','CHARACTER_EDITED','MESSAGE_SWIPED','MESSAGE_EDITED','MESSAGE_DELETED','MESSAGE_UPDATED'].map(x=>[x,x]));

/** director(messages) and speaker(prompt, character, type) return text and may be async. */
export async function host({director,speaker,characters,members,persona={name:'Guest',description:''},chat=[],books={},worldInfo,lost,entry='../index.js'}) {
    const handlers={},extensionPrompts={},settings={story_director_v3:{profile:'test',budget:8192},connectionManager:{profiles:[{id:'test',name:'Test'}]}};
    const people=characters.map((c,i)=>({avatar:'c'+i+'.png',description:'',personality:'',scenario:'',first_mes:'',data:{},...c}));
    const s={chat,characterId:members?undefined:0,groupId:members?'g':null,chatMetadata:{integrity:'x'},name1:persona.name,
        groups:members?[{id:'g',members:people.map(p=>p.avatar),disabled_members:[]}]:[],power:{persona_description:persona.description}};
    const log={director:[],prompts:[]};
    const emit=async(event,...args)=>{for(const fn of handlers[event]??[])await fn(...args);};
    async function speak(type,index,options={}) {
        s.characterId=index;
        await emit(E.GENERATION_AFTER_COMMANDS,type,options,false);
        const core=(type==='swipe'?s.chat.slice(0,-1):s.chat).filter(m=>!m.is_system).map(m=>({...m}));
        let aborted=false;
        await globalThis.storyDirectorV3Intercept(core,8192,()=>{aborted=true;},type);
        // ST ends a skipped turn like any other.
        if(aborted){await emit(E.GENERATION_ENDED,s.chat.length);return false;}
        // World Info as SillyTavern does it: the lists, then what fits, told only when something did.
        let world=[];
        if(worldInfo){
            const w=s.chatMetadata.world_info, l={globalLore:[],characterLore:[],personaLore:[],chatLore:Object.values(books[w]?.entries??{}).map(e=>({...structuredClone(e),world:w}))};
            await emit(E.WORLDINFO_ENTRIES_LOADED,l);
            const near=s.chat.slice(-2).map(m=>m.mes).join(' ').toLowerCase();
            world=worldInfo(l.chatLore.filter(e=>!e.disable&&(e.constant||(e.key??[]).some(k=>near.includes(k.toLowerCase())))),l);
            if(world.length)await emit(E.WORLD_INFO_ACTIVATED,world);
        }
        const prompt=core.map(m=>({role:m.is_user?'user':'assistant',content:m.name+': '+m.mes}));
        prompt.unshift(...world.filter(e=>!lost||!lost.test(e.content)).map(e=>({role:'system',content:e.content})));
        const injected=Object.values(extensionPrompts).filter(p=>p.value).sort((a,b)=>b.depth-a.depth);
        for(const p of injected)prompt.splice(prompt.length-p.depth,0,{role:'system',content:p.value});
        if(members)prompt.push({role:'system',content:'[Write the next reply only as '+people[index].name+'.]'});
        await emit(E.GENERATE_AFTER_DATA,{prompt},false);
        log.prompts.push(prompt);
        // SillyTavern dates every message, and every version of a reply.
        const gen_started=new Date().toISOString(), mes=await speaker(prompt,people[index],type), last=s.chat.at(-1), send_date=new Date().toISOString();
        if(type==='swipe'){last.swipes.push(mes);last.swipe_id=last.swipes.length-1;last.mes=mes;Object.assign(last,{gen_started,send_date});}
        else s.chat.push({name:people[index].name,original_avatar:people[index].avatar,mes,swipe_id:0,swipes:[mes],gen_started,send_date});
        await emit(E.MESSAGE_RECEIVED,s.chat.length-1,type);
        await emit(E.GENERATION_ENDED,s.chat.length);
        return true;
    }
    async function generate(type='normal',options={}) {
        if(!members)return speak(type,0,options);
        dv3Stub.group(Date.now()+Math.random());
        await emit(E.GROUP_WRAPPER_STARTED,{type});
        const queue=options.force_chid!=null?[options.force_chid]:people.map((_,i)=>i).filter(i=>!s.groups[0].disabled_members.includes(people[i].avatar));
        for(const i of queue)await speak(type==='swipe'?'swipe':type==='normal'?'normal':type,i,options);
        dv3Stub.group(null);
        await emit(E.GROUP_WRAPPER_FINISHED,{type});
    }
    dv3Stub.cache?.clear();
    const page={};
    // World Info files on a disk of their own. Every read is a fresh copy.
    globalThis.fetch=async(url,{body})=>{
        const {name,data}=JSON.parse(body);
        if(url.endsWith('/edit'))books[name]=data;
        return {ok:true,json:async()=>url.endsWith('/edit')?{ok:true}:structuredClone(books[name])};
    };
    globalThis.document={querySelector:()=>null,addEventListener(e,fn){(page[e]??=[]).push(fn);}};
    globalThis.SillyTavern={getContext:()=>({chat:s.chat,characters:people,characterId:s.characterId,groupId:s.groupId,groups:s.groups,chatId:'chat',
        getCurrentChatId:()=>'chat',chatMetadata:s.chatMetadata,name1:s.name1,powerUserSettings:s.power,extensionSettings:settings,extensionPrompts,
        eventSource:{on:(e,fn)=>(handlers[e]??=[]).push(fn)},eventTypes:E,onlineStatus:'ok',mainApi:'openai',generate,getWorldInfoNames:()=>Object.keys(books),getRequestHeaders:()=>({}),
        loadWorldInfo:async name=>books[name]&&structuredClone(books[name]),updateWorldInfoList:async()=>{},convertCharacterBook:b=>({entries:Object.fromEntries(b.entries.map((e,uid)=>[uid,{uid,key:e.keys,comment:e.name,content:e.content}]))}),
        setExtensionPrompt:(key,value,position,depth,scan,role,filter)=>{extensionPrompts[key]={value,position,depth,role,filter};},
        saveMetadataDebounced(){},saveSettingsDebounced(){},unshallowGroupMembers:async()=>{},
        ConnectionManagerRequestService:{sendRequest:async(_p,messages,_b,{signal})=>{log.director.push(messages);return {content:await director(messages,signal)};}}})};
    await import(entry+(entry.includes('?')?'&':'?')+'host='+(++loaded));
    const {view,action}=dv3Stub.mounted;
    const settle=async()=>{for(let i=0;i<2000 && (await new Promise(r=>setTimeout(r,i<20?0:50)),view().reviewing);i++);};
    return {state:s,people,books,log,view,action,settle,emit,events:E,data:()=>s.chatMetadata.story_director_v3,generate,
        // Text the Director added to the latest speaking prompt.
        direction:()=>log.prompts.at(-1).filter(m=>m.role==='system'&&/^\[(?!Write the next)/.test(m.content)).map(m=>m.content).join('\n'),
        packet:(i=-1)=>JSON.parse(log.director.at(i)[1].content),
        async say(mes){s.chat.push({name:s.name1,is_user:true,mes,send_date:new Date().toISOString()});await generate('normal');await settle();return s.chat.at(-1).mes;},
        async swipe(){await generate('swipe');await settle();return s.chat.at(-1).mes;},
        async edit(index,mes){s.chat[index].mes=mes;await emit(E.MESSAGE_EDITED,index);},
        /** The player starts writing in the message box. */
        async type(value){for(const fn of page.input??[])fn({target:{id:'send_textarea',value}});await settle();},
        async on(){await action('enable',true);await settle();}};
}
