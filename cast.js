import {holds,readReply} from './story.js';
// Avatar keys identify cards. Names are only used at the model boundary.
export const roles=['character','world','narrator','both'];
export const world=r=>r==='world'||r==='both';
export const narrator=r=>r==='narrator'||r==='both';
export function castConfig(data,group,people,keys) {
    if(!group)return {};
    const valid=new Set(keys);
    const config=data?.castConfig||{};
    const members=people.map(ch=>{
        const role=config.roles?.[ch.avatar]||'character';
        const override=data?.presence?.findLast(p=>p.avatar===ch.avatar && holds(p,valid))?.value;
        const suggest=/\b(narrator|game master|dungeon master)\b/i.test(ch.name)?'narrator':
            /\b(world|setting|scenario|rpg)\b/i.test(ch.name)?'both':'character';
        return {id:ch.avatar,name:ch.name,role,suggest,override:override||'auto',muted:!!group.disabled_members?.includes(ch.avatar)};
    });
    const lead=members.find(m=>!m.muted && narrator(m.role));
    const unified=!!lead && config.mode!=='individual';
    const eligible=members.filter(m=>!m.muted && (unified?m===lead:m.role!=='world' && m.override!=='away'));
    return {members,unified,eligible,lead,mode:config.mode||'auto'};
}
export function addressed(text,name) {
    if(!name)return false;
    const n=name.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&');
    return new RegExp('(?:^\\s*(?:hey\\s+|@)?'+n+'(?=[,:!?\\s]|$)|["“]\\s*(?:hey\\s+|@)?'+n+'(?=[,:!?])|(?:ask|tell|to|address|call out to|turn to|look at)\\s+'+n+'(?![\\p{L}\\p{N}])|,\\s*'+n+'[?!.]?$)','iu').test(text);
}
export function roster(c,pos,state) {
    if(!pos.group)return [];
    const hidden=openingIds(c,pos);
    const recent=c.chat.filter((m,i)=>!m.is_system&&!hidden.has(i)).slice(-6);
    const last=recent.at(-1);
    // A name in a panel or a status line does not put anyone in the scene.
    const told=recent.map(x=>(x.is_user?String(x.mes):readReply(x.mes).text).toLowerCase());
    return pos.members.map((m,i)=>{
        const observed=state?.participants?.find(x=>x.id===m.id);
        const presence=m.override!=='auto'?m.override:observed?.presence||'unknown';
        const direct=last?.is_user && addressed(String(last.mes),m.name);
        const recentIndex=recent.findLastIndex((x,n)=>x.original_avatar===m.id || (m.name && told[n].includes(m.name.toLowerCase())));
        const rank=(world(m.role)?140:0)+(direct?120:0)+(presence==='present'?60:presence==='away'?-60:0)
            +(presence==='remote'?30:0)+(recentIndex>=0?20+recentIndex:0)+(observed?.focus?10:0);
        return {...m,presence,direct,rank,index:i,book:pos.people[i].data?.extensions?.world||''};
    }).sort((a,b)=>b.rank-a.rank);
}
export function planningCast(c,pos,state) {
    if(!pos.group)return {cards:pos.cards,speakers:pos.speakers};
    const list=roster(c,pos,state);
    return {
        cards:list.map(m=>({...pos.cards[m.index],role:m.role,presence:m.presence,priority:m.rank>0})),
        roster:list.map(({name,role,presence})=>({name,role,presence})),unified:pos.unified,
        speakers:list.filter(m=>pos.eligible.some(e=>e.id===m.id) && m.presence!=='away').map(m=>m.name), members:pos.members
    };
}
export function readScene(value,input,state) {
    if(!input.members)return;
    const unique=name=>input.members.filter(m=>m.name===name).length===1;
    const changes=Array.isArray(value.participants)?value.participants:[];
    state.participants=[];
    for(const m of input.members){
        const next=changes.find(p=>p?.name===m.name && unique(m.name));
        const old=input.previous?.participants?.find(p=>p.id===m.id);
        if(!next && !state.sceneEnded && old){state.participants.push(old);continue;}
        if(!next||m.role!=='character'||!['away','remote','present','unknown'].includes(next.presence))continue;
        state.participants.push({id:m.id,name:m.name,presence:next.presence,focus:next.focus===true,
            situation:String(next.situation||'').slice(0,170),knowledge:String(next.knowledge||'').slice(0,160)});
    }
    const picks=(Array.isArray(value.nextSpeakers)?value.nextSpeakers:[]).map(n=>input.voices?.[n]??n);
    state.nextSpeakers=[...new Set(picks.filter(n=>unique(n)&&input.speakers.includes(n)))].slice(0,2);
}
// Filter only recognized greetings in the prompt copy.
export function openingIds(c,pos) {
    const lead=pos.group && (pos.lead || pos.members.find(m=>world(m.role)));
    const hidden=new Set();
    if(!lead)return hidden;
    const seen=new Set();
    for(let i=0;i<c.chat.length;i++){
        const m=c.chat[i];
        if(m.is_user)break;
        if(m.is_system)continue;
        if(!m.original_avatar || seen.has(m.original_avatar) || seen.size>=pos.people.length)break;
        const ch=pos.people.find(p=>p.avatar===m.original_avatar);
        const openings=[ch?.first_mes,ch?.data?.first_mes,...(ch?.data?.alternate_greetings||[])];
        if(!openings.some(s=>s && (s.trim()===m.mes.trim()||c.substituteParams?.(s,{name2Override:ch.name})?.trim()===m.mes.trim())))break;
        seen.add(m.original_avatar);
        if(m.original_avatar!==lead.id)hidden.add(i);
    }
    return seen.has(lead.id)?hidden:new Set();
}
// ST's default final group instruction otherwise asks the model to embody the
// world card. Only change this request's exact default, never a custom preset.
export function narratorNudge(prompt,name) {
    if(!name || !Array.isArray(prompt))return;
    const last=prompt.at(-1);
    if(last?.role==='system' && last.content==='[Write the next reply only as '+name+'.]'){
        // A cast name followed by a colon makes ST cut off a group reply.
        prompt[prompt.length-1]={...last,content:'[Begin with the narration label '+JSON.stringify(name+':')+' once. Then write continuous prose with quoted dialogue, no other speaker labels. Only the cast speak. The narrator stays outside the scene.]'};
    }
}
export function sceneContext(c,pos,state,described=new Set(),inBook=false,hasCue=false) {
    if(!pos.group)return '';
    const active=c.characters[c.characterId]?.avatar;
    const unified=pos.unified && active===pos.lead?.id;
    const list=roster(c,pos,state);
    const focus=list.filter(m=>m.id!==active && (world(m.role)||m.rank>0||m.direct) && (world(m.role)||m.role==='character'));
    const fields=[];
    let room=9000;
    for(const m of focus){
        // A character already described in World Info needs no second card excerpt.
        if((inBook || !unified) && m.role==='character' && described.has(m.index))continue;
        const card=pos.cards[m.index];
        const text=[card.description,card.personality,world(m.role)?card.scenario:''].filter(Boolean).join(' ');
        const detail=text.replace(/\{\{char\}\}/gi,()=>m.name).replace(/\{\{user\}\}/gi,()=>c.name1).replace(/[{}]/g,'').slice(0,Math.min(room,world(m.role)?2200:unified?1600:650));
        fields.push([m.name,m.role,m.presence,detail]);
        room-=detail.length;
        if(room<100||fields.length>=12)break;
    }
    const away=list.filter(m=>m.presence==='away').map(m=>m.name).slice(0,30);
    const residents=unified?list.filter(m=>m.role==='character'&&m.presence==='unknown').slice(0,60).map(m=>m.name):[];
    const audience=list.filter(m=>m.presence==='present'||m.presence==='remote').map(m=>[m.name,m.presence]);
    const format=unified?JSON.stringify(pos.lead.name).replace(/[{}<>]/g,'')+' is the narration label only, never someone in the scene. Write one continuous scene, the cast in their own voices.':
        'Write only the selected speaker. The others reply for themselves.'+
        (hasCue?' If a cue involves someone else, let this speaker notice, report or react to it in their own way.':'');
    return '[Director · '+format+' World cards are the setting, never a person. What was played outranks how a card opens. Positions, injuries, clothing, objects and the time are as last played. Whoever is elsewhere can only reach in from there. Each person knows only what they witnessed or learned.]\n'+
        JSON.stringify({inContact:audience,elsewhere:away,unplaced:residents,profiles:fields}).replace(/\{\{/g,'(');
}
