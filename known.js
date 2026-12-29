// What each person knows about the player, and where they are. BaiBai Book records both
// after a reply and stays their source. The player's changes lie on top, so new notes
// still arrive. A place they set holds until the Book sees that person somewhere else.
import {samePerson} from './profiles.js';

export const KNOWS={line:500,lines:40,where:120};
const flat=(text,max)=>String(text??'').replace(/[<>{}\[\]`]/g,'').replace(/\s+/g,' ').trim().slice(0,max);
const loose=text=>String(text??'').trim().toLowerCase().replace(/[.,!?;:\s]+$/,'');
const short=(text,max)=>text.length>max ? text.slice(0,max-1).replace(/\s+\S*$/,'')+'…' : text;

// The Book shares places through its public interface, but not these notes. They are
// kept with the message they came from, as a list of changes, so they are played back.
function notes(chat) {
    const list=[];
    for (const m of chat) {
        const leaf=m?.extra?.bbs_leaf, ops=leaf?.delta?.knowledge;
        if (!Array.isArray(ops) || !leaf.id || m.extra.bbs_omit || (leaf.swipe??0)!==(m.swipe_id??0)) continue;
        ops.forEach((op,i)=>{
            if (op?.op==='add') {
                if (op.subject && op.text && !list.some(k=>k.subject===op.subject && loose(k.text)===loose(op.text))) list.push({id:'know:'+leaf.id+'#'+i,subject:String(op.subject),text:String(op.text)});
                return;
            }
            const at=list.findIndex(k=>k.id===op?.id);
            if (at<0) return;
            const [k]=list.splice(at,1);
            if (op.op!=='update') return;
            if (op.subject) k.subject=String(op.subject);
            if (op.text) k.text=String(op.text);
            list.push(k);
        });
    }
    return list;
}
/** {name: {knows, where, own, moved}} for the people listed, and the place of the scene. */
export function known(c,pos,data,names) {
    const people=new Map(), get=name=>{if (!people.has(name)) people.set(name,{knows:[],where:''});return people.get(name);};
    const player=pos.persona?.name||'the player', book=globalThis.STBaiBaiBook;
    // Two spellings of one name are one person, and a name that fits two is nobody's.
    for (const k of notes(c.chat)) {
        const name=samePerson(k.subject,names), text=flat(k.text.replace(/\bthe protagonist\b/gi,()=>player),KNOWS.line);
        if (name && text) get(name).knows.push(text);
    }
    let place='';
    try {
        const kept=typeof book?.getSnapshot==='function' ? book.getSnapshot() : null;
        if (kept?.chat?.id===undefined || kept.chat.id===c.getCurrentChatId?.()) {
            place=flat(kept?.state?.location,KNOWS.where);
            for (const n of kept?.npcs??[]) {
                const name=samePerson(n?.name,names), where=n?.follow===true ? 'with '+player : flat(n?.location,KNOWS.where);
                if (name && where) get(name).where=where;
            }
        }
    } catch {/* Without the Book there is only what the player wrote. */}
    for (const [who,mine] of Object.entries(data?.known??{})) {
        const name=samePerson(who,names);
        if (!name) continue;
        const p=get(name), gone=new Set((mine.gone??[]).map(loose));
        const added=(mine.added??[]).filter(t=>!p.knows.some(x=>loose(x)===loose(t)));
        p.own=[...(p.own??[]),...added];
        p.knows=[...p.knows.filter(t=>!gone.has(loose(t))),...added];
        if (mine.where && loose(mine.where.from)===loose(p.where)) {p.where=mine.where.to;p.placed=true;}
    }
    return {people,place};
}
const GENDER={female:'woman',male:'man',shemale:'trans woman',transwoman:'trans woman',transman:'trans man',nonbinary:'non-binary'};
/** Everyone the Book met in the story, with what it wrote down about them. It fills what Cast does not know yet.
 * Its personality is a remark on the scene someone was met in, so that one is left out. */
export function bookPeople(c) {
    try {
        const kept=globalThis.STBaiBaiBook?.getSnapshot?.();
        if (!kept || (kept.chat?.id!==undefined && kept.chat.id!==c.getCurrentChatId?.())) return [];
        return (kept.npcs??[]).filter(n=>typeof n?.name==='string' && n.name.trim()).map(n=>{
            const gender=flat(n.gender,40), all={gender:GENDER[gender.toLowerCase().replace(/[ -]/g,'')]??gender,age:flat(n.age,30),look:short(flat(n.desc,400),260),ties:short(flat(n.ties,400),240),role:short(flat(n.title,200),90)};
            return {name:flat(n.name,60),fields:Object.fromEntries(Object.entries(all).filter(([,v])=>v).map(([field,value])=>[field,{field,value,by:'book'}]))};
        });
    } catch {return [];}
}
/** One box of the Cast form. Returns whether anything changed. */
export function amendKnown(c,pos,data,names,{name,field,value}) {
    const who=samePerson(name,names);
    if (!who || !['knows','where'].includes(field)) return false;
    const mine={...data.known?.[who]};
    // What the Book says by itself, without the player's changes.
    const kept=known(c,pos,{},names).people.get(who)??{knows:[],where:''}, now=known(c,pos,data,names).people.get(who)??{knows:[],where:''};
    if (field==='where') {
        const to=flat(value,KNOWS.where);
        if (to===now.where) return false;
        if (to===kept.where) delete mine.where;
        else mine.where={to,from:kept.where};
    } else {
        const lines=[...new Set(String(value??'').split('\n').map(t=>flat(t,KNOWS.line)).filter(Boolean))].slice(0,Math.max(KNOWS.lines,now.knows.length+5));
        if (lines.join('\n')===now.knows.join('\n')) return false;
        const has=(list,t)=>list.some(x=>loose(x)===loose(t));
        mine.added=lines.filter(t=>!has(kept.knows,t));
        // A line taken out stays out, also if the Book writes it again.
        mine.gone=[...new Set([...(mine.gone??[]).filter(t=>!has(lines,t)),...kept.knows.filter(t=>!has(lines,t))])].slice(-60);
    }
    (data.known??={})[who]=mine;
    return true;
}
const words=text=>new Set(String(text??'').toLowerCase().match(/[\p{L}\p{N}]{5,}/gu)??[]);
/** The notes that matter to what is going on now, then the newest, in the order learned. */
export function fitting(person,about,size,most=4) {
    const topic=words(about);
    const ranked=person.knows.map((text,i)=>({text,i,score:Math.min(3,[...words(text)].filter(w=>topic.has(w)).length)+(person.own?.includes(text)?4:0)+i/(person.knows.length||1)}))
        .sort((a,b)=>b.score-a.score);
    const out=[];
    let room=size;
    for (const x of ranked.slice(0,most)) {
        const text=short(x.text,150);
        if (text.length+2>room) continue;
        out.push({...x,text});room-=text.length+2;
    }
    return out.sort((a,b)=>a.i-b.i).map(x=>x.text.replace(/[.;]+$/,''));
}
/** Where someone is when that is not the place of the scene. */
export const apart=(person,place)=>{
    const a=loose(person?.where), b=loose(place);
    return !a || a.startsWith('with ') || (b && (a.includes(b) || b.includes(a))) ? '' : person.where;
};
