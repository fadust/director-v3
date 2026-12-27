// Campaign books are normal ST books. Only V3-created names bearing our token
// may be written. Source entries and native activation settings stay immutable.
import {world,roster} from './cast.js';
import {mark} from './story.js';

const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const filename=ch=>ch.avatar?.replace(/\.[^/.]+$/,'');
export function sources(c,pos,extra) {
    const found=new Map();
    function include(name,owner,embedded){
        if(!name||name===c.chatMetadata.story_director_v3?.campaign?.name)return;
        const source=found.get(name)||{name,owners:[],embedded};
        if(!source.owners.includes(owner))source.owners.push(owner);
        found.set(name,source);
    }
    include(c.chatMetadata.world_info,'chat');
    for(const ch of pos.people){
        const primary=ch.data?.extensions?.world;
        include(primary,ch.avatar);
        for(const book of extra?.find(x=>x.name===filename(ch))?.extraBooks||[])include(book,ch.avatar);
        if(!primary && ch.data?.character_book?.entries?.length)
            include('Embedded · '+ch.avatar,ch.avatar,ch.data.character_book);
    }
    return [...found.values()];
}
export const emptyBook=(token,owner)=>({entries:{},dv3:{token,owner,sources:[],revisions:[],active:[],next:0}});
function signature(entry){
    const {uid,displayIndex,world,dv3,...rest}=entry;
    return JSON.stringify(Object.entries(rest).sort(([a],[b])=>a.localeCompare(b)));
}
export async function compile(c,book,refs){
    const info=book.dv3,missing=[];
    const seen=new Map(Object.values(book.entries).map(e=>[signature(e),e]));
    for(const ref of refs){
        const {name,owners}=ref;
        const existing=info.sources.find(s=>s.name===name);
        if(existing){
            existing.owners=[...new Set([...existing.owners,...owners])];
            continue;
        }
        const data=ref.embedded?c.convertCharacterBook(structuredClone(ref.embedded)):await c.loadWorldInfo(name);
        if(!data?.entries || (!ref.embedded && !c.getWorldInfoNames().includes(name))){missing.push(name);continue;}
        info.sources.push({name,owners:[...owners],embedded:!!ref.embedded});
        for(const source of Object.values(data.entries)) {
            while(book.entries[info.next])info.next++;
            const key=signature(source);
            let entry=seen.get(key);
            if(!entry){
                const uid=info.next++;
                entry=book.entries[uid]={...structuredClone(source),uid,displayIndex:uid,dv3:[]};
                delete entry.world;
                seen.set(key,entry);
            }
            entry.dv3.push({name,uid:source.uid});
        }
    }
    return missing;
}
// Replay only changed entries, including both sides of a merge. A different
// swipe cannot inherit a revision whose supporting prefix no longer exists.
export function checkout(book,keys) {
    const info=book.dv3;
    const selected=info.revisions.filter(r=>keys.includes(r.at));
    if(same(info.active,selected.map(r=>r.id)))return false;
    const last=new Map();
    for(const r of info.revisions)if(info.active.includes(r.id))for(const ch of r.changes)last.set(ch.uid,ch.after);
    for(const [uid,entry] of last)if(!same(book.entries[uid]??null,entry))
        throw Error('An entry edited in World Info conflicts with the selected revision. Check the campaign copy before switching.');
    const apply=(changes,side)=>{
        for(const change of changes){
            const value=change[side];
            if(value==null)delete book.entries[change.uid];
            else book.entries[change.uid]=structuredClone(value);
        }
    };
    for(const r of info.revisions.slice().reverse())if(info.active.includes(r.id))apply(r.changes,'before');
    for(const r of selected)apply(r.changes,'after');
    info.active=selected.map(r=>r.id);
    return true;
}
export function undo(book,id,at,token){
    const info=book.dv3;
    const latest=info.revisions.find(r=>r.id===info.active.at(-1));
    if(!latest||latest.id!==id)throw Error('Review the latest revision first.');
    const changes=latest.changes.map(ch=>({uid:ch.uid,before:ch.after,after:ch.before}));
    for(const ch of changes)if(!same(book.entries[ch.uid]??null,ch.before))throw Error('Entry changed outside Feedback. Undo cancelled.');
    for(const ch of changes){
        if(ch.after===null)delete book.entries[ch.uid];
        else book.entries[ch.uid]=structuredClone(ch.after);
    }
    info.revisions.push({id:token,at,changes,reason:'Undo · '+latest.reason});
    info.active.push(token);
}
export function amend(book,p,at,id,template){
    const info=book.dv3;
    const create=p.kind==='create',current=create?null:book.entries[p.uid];
    if(!p.content?.trim() || (!create && (!current || !same(current,p.original))))throw Error('Review the current entry before applying changes.');
    while(book.entries[info.next])info.next++;
    const uid=create?info.next++:current.uid;
    const after={...(current||structuredClone(template)),uid,comment:p.title,content:p.content.trim(),key:p.keys};
    if(create)Object.assign(after,{constant:false,disable:false,displayIndex:uid,dv3:[]});
    const changes=[{uid,before:current,after}];
    if(p.kind==='merge'){
        const other=book.entries[p.other];
        if(!other||other.uid===uid||!same(other,p.second))throw Error('The other entry changed. Compare again.');
        changes.push({uid:other.uid,before:other,after:{...other,disable:true}});
    }
    info.revisions.push({id,at,changes,reason:p.reason});
    info.active.push(id);
    for(const ch of changes)book.entries[ch.uid]=structuredClone(ch.after);
}
export function inspect(book){
    const pairs=[],seen=new Map();
    for(const e of Object.values(book?.entries||{})){
        if(e.disable)continue;
        const name=String(e.comment||e.key?.[0]||'').trim().toLowerCase();
        if(!name)continue;
        const prior=seen.get(name);
        if(prior && prior.content!==e.content)pairs.push({uid:prior.uid,other:e.uid,title:e.comment||name});
        else seen.set(name,e);
    }
    return pairs;
}
export function activeOwners(c,pos,state){
    const ids=new Set(['chat',c.characters[c.characterId]?.avatar]);
    if(!pos.group)ids.add(pos.people[0]?.avatar);
    for(const m of roster(c,pos,state))if(world(m.role)||m.presence==='present'||m.presence==='remote'||(m.presence!=='away'&&m.rank>0))ids.add(m.id);
    return ids;
}
export function project(lists,book,name,active,adapt){
    const sources=new Map(book.dv3.sources.map(s=>[s.name,s]));
    const staged={globalLore:[],chatLore:[],characterLore:[],personaLore:[]};
    const destinations=new Map();
    for(const key of ['chatLore','personaLore','globalLore','characterLore']){
        for(const e of lists[key]){
            if(e.world===name)continue;
            if(sources.has(e.world)){
                if(!destinations.has(e.world))destinations.set(e.world,key);
            }else staged[key].push(e);
        }
    }
    for(const e of Object.values(book.entries)){
        const books=(e.dv3||[]).map(ref=>ref.name);
        const owners=books.flatMap(b=>sources.get(b)?.owners||[]);
        const dest=books.map(b=>destinations.get(b)).find(Boolean)||'characterLore';
        if(e.constant && dest==='characterLore' && owners.length===1 && !active.has(owners[0]))continue;
        const {dv3,...entry}=e;
        const copy={...entry,world:name};
        adapt?.(copy,owners);
        staged[dest].push(copy);
    }
    for(const key of Object.keys(staged)){
        lists[key].length=0;
        for(const e of staged[key])lists[key].push(e);
    }
}
export function relevant(book,active,scene){
    const text=scene.map(m=>m.text).join(' ').toLowerCase();
    const focus=new Set(book.dv3.sources.filter(s=>s.owners.some(a=>active.has(a))).map(s=>s.name));
    return Object.values(book.entries).filter(e=>!e.disable).map(e=>{
        const match=e.key?.some(k=>k && text.includes(String(k).toLowerCase()));
        const here=!e.dv3?.length||e.dv3.some(ref=>focus.has(ref.name));
        return {e,score:(match?4:0)+(here&&e.constant?2:0)+(here?1:0)};
    }).filter(x=>x.score>1).sort((a,b)=>b.score-a.score).slice(0,8).map(({e})=>({
        uid:e.uid,title:e.comment,keys:e.key?.slice(0,6),content:String(e.content).slice(0,480)
    }));
}
export function feedbackKey(item){return String(mark(JSON.stringify([item.kind,item.uid,item.other,item.title,item.content,item.evidence])));}
