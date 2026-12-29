// The chat's own lorebook, without any file access. It starts as a copy of the
// books its cards bring along, or empty. Everything that happens to it afterwards is
// a change in the chat's own data. The file is only what those changes add up to, so
// a swipe, a branch, Undo or a lost file never needs a repair.
import {mark,readReply,wasPlayed} from './story.js';

const EMPTY={comment:'',content:'',key:[],keysecondary:[],constant:false,disable:false,sticky:null};
export const fieldsOf=e=>Object.fromEntries(Object.keys(EMPTY).map(f=>[f,structuredClone(e?.[f]??EMPTY[f])]));
const print=e=>String(mark(JSON.stringify(fieldsOf(e))));
export const emptyLore=(name,token,owner)=>({name,token,owner,sources:[],from:{},changes:[],shown:[],locks:[],asks:[],runs:[],next:0});
export const emptyBook=()=>({entries:{}});

/** The books this chat would use without V3. own names its own book, and the one it branched from. */
export function sources(c,pos,extra,own=[]) {
    const found=new Map();
    const include=(name,owner,embedded)=>{
        if (!name || own.includes(name)) return;
        const source=found.get(name) ?? {name,owners:[],embedded};
        if (!source.owners.includes(owner)) source.owners.push(owner);
        found.set(name,source);
    };
    include(c.chatMetadata.world_info,'chat');
    for (const ch of pos.people) {
        const primary=ch.data?.extensions?.world, inside=ch.data?.character_book?.entries?.length ? ch.data.character_book : undefined;
        // A card can name a book that was never imported. Its embedded copy stands in.
        include(primary,ch.avatar,inside);
        for (const name of extra?.find(x=>x.name===ch.avatar?.replace(/\.[^/.]+$/,''))?.extraBooks ?? []) include(name,ch.avatar);
        if (!primary && inside) include('Embedded · '+ch.avatar,ch.avatar,inside);
    }
    return [...found.values()];
}
/** Whose entry it is. An entry made in this chat belongs to the chat. */
export const ownersOf=(lore,uid)=>{
    const from=lore.from[uid];
    return from ? [...new Set(from.flatMap(([name])=>lore.sources.find(s=>s.name===name)?.owners ?? []))] : ['chat'];
};
// {{char}} would become whoever speaks next, so an entry of one card gets the name.
function named(raw,person) {
    const entry=structuredClone(raw), plain=text=>typeof text==='string' ? text.replace(/\{\{char\}\}/gi,()=>person.name) : text;
    delete entry.world;delete entry.dv3;
    if (person) {
        entry.comment=plain(entry.comment);entry.content=plain(entry.content);
        for (const f of ['key','keysecondary']) if (Array.isArray(entry[f])) entry[f]=entry[f].map(plain);
    }
    return entry;
}
const signature=entry=>JSON.stringify(Object.entries(entry).filter(([k])=>!['uid','displayIndex','world','dv3'].includes(k)).sort(([a],[b])=>a.localeCompare(b)));
const one=(owners,people)=>owners.length===1 ? people.find(p=>p.avatar===owners[0]) : undefined;
/** Copies books that are not in yet. loaded: [{name,owners,entries}]. */
export function compile(book,lore,loaded,people) {
    const twins=new Map(Object.values(book.entries).filter(e=>e.dv3?.base).map(e=>[signature({...e,...e.dv3.base}),e]));
    const taken=new Map(Object.entries(lore.from).flatMap(([uid,from])=>from.map(f=>[JSON.stringify(f),Number(uid)])));
    for (const {name,owners,entries} of loaded) {
        const known=lore.sources.find(s=>s.name===name);
        const source=known ?? {name,owners:[]};
        source.owners=[...new Set([...source.owners,...owners])];
        source.marks={};
        if (!known) lore.sources.push(source);
        const person=one(source.owners,people);
        for (const raw of Object.values(entries??{})) {
            source.marks[raw.uid]=print(raw);
            const entry=named(raw,person), at=JSON.stringify([name,raw.uid]), twin=twins.get(signature(entry));
            if (twin) {
                if (!taken.has(at)) (lore.from[twin.uid]??=[]).push([name,raw.uid]);
                continue;
            }
            const uid=taken.get(at) ?? lore.next++;
            if (book.entries[uid]) continue;
            // Two cards can each have an entry called Personality. They stay two people.
            const other=entry.comment && person && Object.values(book.entries).find(e=>e.dv3?.base && e.dv3.base.comment===entry.comment);
            if (other) {
                const theirs=one(ownersOf(lore,other.uid),people);
                if (theirs) other.dv3.base.comment=theirs.name+' · '+other.dv3.base.comment;
                entry.comment=person.name+' · '+entry.comment;
            }
            book.entries[uid]={...entry,uid,displayIndex:uid,dv3:{base:fieldsOf(entry)}};
            lore.from[uid]??=[[name,raw.uid]];
            twins.set(signature(entry),book.entries[uid]);
        }
    }
}
/** Entries of an original that changed or were added since they were copied. */
export function sourceNews(lore,loaded) {
    return loaded.flatMap(({name,entries})=>{
        const marks=lore.sources.find(s=>s.name===name)?.marks;
        if (!marks) return [];
        const uids=Object.values(entries??{}).filter(e=>marks[e.uid]!==print(e)).map(e=>e.uid);
        return uids.length ? [{name,uids,titles:uids.map(uid=>entries[uid]?.comment || Object.values(entries).find(e=>e.uid===uid)?.comment || '#'+uid).slice(0,5)}] : [];
    });
}
/** Takes the newer original, or only remembers that the player kept this one. */
export function settleSource(book,lore,{name,entries},take,people) {
    const source=lore.sources.find(s=>s.name===name), person=one(source?.owners??[],people);
    if (!source) return;
    for (const raw of Object.values(entries??{})) {
        if (source.marks?.[raw.uid]===print(raw)) continue;
        (source.marks??={})[raw.uid]=print(raw);
        if (!take) continue;
        const entry=named(raw,person), uid=Object.keys(lore.from).find(u=>lore.from[u].some(([n,i])=>n===name && i===raw.uid));
        if (uid!==undefined && book.entries[uid]) book.entries[uid].dv3={base:fieldsOf(entry)};
        else if (uid!==undefined && lore.refused?.some(x=>x.uid===Number(uid))) continue;
        else {
            const id=lore.next++;
            book.entries[id]={...entry,uid:id,displayIndex:id,dv3:{base:fieldsOf(entry)}};
            lore.from[id]=[[name,raw.uid]];
        }
    }
}
// ---- What the player does not want kept.
// Not because it is wrong, but because the story need not hold to it. A copy stays, so
// it can be brought back, also after a reset.
const plain=text=>String(text??'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const within=(text,part)=>(' '+plain(text)+' ').includes(' '+plain(part)+' ');
/** Takes an entry out for good, or keeps out a topic that has no entry yet. */
export function refuse(book,lore,{uid,title},id) {
    const old=book.entries[uid], name=String(old ? old.comment||old.key?.[0]||'' : title??'').replace(/\s+/g,' ').trim().slice(0,80);
    if (!old && !plain(name)) return '';
    const item={id:id(),title:name||'#'+uid,keys:old?.key?.slice(0,10)??[]};
    if (old) {
        Object.assign(item,{uid,kept:structuredClone(old),drop:id()});
        lore.changes.push({id:item.drop,at:'0',by:'you',op:'drop',uid,title:item.title});
        lore.asks=lore.asks.filter(a=>a.change.uid!==uid);
    }
    lore.refused=[...(lore.refused??[]).filter(x=>old || plain(x.title)!==plain(name)),item].slice(-80);
    return item.title;
}
/** Lets a topic in again, with its entry when there was one. */
export function allow(book,lore,key,id) {
    const item=lore.refused?.find(x=>x.id===key);
    if (!item) return '';
    lore.refused=lore.refused.filter(x=>x!==item);
    lore.changes=lore.changes.filter(ch=>ch.id!==item.drop);
    if (item.uid!==undefined && item.kept && !book.entries[item.uid]) {
        book.entries[item.uid]=item.kept;
        // A reset forgot who added it. It is the player's now.
        if (!item.kept.dv3?.base && !lore.changes.some(ch=>ch.op==='add' && ch.uid===item.uid)) lore.changes.push({id:id(),at:'0',by:'you',op:'add',uid:item.uid,entry:fieldsOf(item.kept)});
    }
    return item.title;
}
// What the player undid counts as well.
const undoneAdds=lore=>lore.changes.filter(ch=>ch.op==='add' && ch.undone && !ch.refused).map(ch=>({title:ch.entry?.comment??'',keys:ch.entry?.key??[]}));
export const refusals=lore=>[...new Set([...(lore.refused??[]),...undoneAdds(lore)].map(x=>x.title).filter(Boolean))].slice(-40);
/** Whether a new entry is about something the player does not want kept. */
export function isRefused(lore,title,keys=[]) {
    return [...(lore.refused??[]),...undoneAdds(lore)].some(x=>{
        if (plain(x.title)===plain(title)) return true;
        if (x.uid===undefined && !x.keys.length) return [title,...keys].some(t=>within(t,x.title));
        const theirs=x.keys.map(plain), same=keys.filter(k=>theirs.includes(plain(k))).length;
        return same>0 && same*2>=keys.length;
    });
}
/** Edits made in World Info itself become the player's own changes, and stay. */
export function absorb(book,lore,id) {
    const yours=ch=>{lore.changes.push({id:id(),at:'0',by:'you',...ch});if (ch.op!=='drop') lock(lore,ch.uid,true);};
    for (const e of Object.values(book.entries)) {
        lore.next=Math.max(lore.next,e.uid+1);
        if (!e.dv3) {
            e.dv3={};
            yours({op:'add',uid:e.uid,entry:fieldsOf(e)});
        } else if (e.dv3.print!==undefined && e.dv3.print!==print(e)) yours({op:'set',uid:e.uid,fields:fieldsOf(e)});
    }
    for (const uid of lore.shown) if (!book.entries[uid]) yours({op:'drop',uid});
}
/** The first Alpha 32 could take a former campaign copy in twice. The second set goes, what happened to it stays. */
export function once(book,lore) {
    const old=lore.before;
    if (lore.old || !/^V3 Campaign /.test(old ?? '') || !lore.sources.some(s=>s.name===old)) return;
    lore.old=old;
    lore.sources=lore.sources.filter(s=>s.name!==old);
    const dropped=uid=>lore.changes.filter(ch=>ch.op==='drop' && ch.uid===uid && !ch.undone);
    for (const uid of Object.keys(lore.from).map(Number)) {
        const first=lore.from[uid].find(([name])=>name===old)?.[1], rest=lore.from[uid].filter(([name])=>name!==old);
        if (first===undefined) continue;
        if (rest.length) {lore.from[uid]=rest;continue;}
        // Whoever deleted one of the two wanted one, not none.
        const a=dropped(first), b=dropped(uid), gone=a.length && b.length ? b : [...a,...b];
        lore.changes=lore.changes.filter(ch=>!gone.includes(ch));
        for (const ch of [...lore.changes,...lore.asks.map(x=>x.change)]) if (ch.uid===uid) ch.uid=first;
        lore.locks=[...new Set(lore.locks.map(x=>x===uid?first:x))];
        delete lore.from[uid];delete book.entries[uid];
    }
}
/** Back to the entries the chat started with. What a former campaign copy brought is one of those. */
export function restart(book,lore,loaded,people) {
    // What was taken out for good stays out.
    const out=new Set((lore.refused??[]).map(x=>x.drop));
    lore.changes=lore.changes.filter(ch=>out.has(ch.id) || (ch.op==='add' && ch.by==='story' && ch.at==='0' && !ch.proof && !ch.memory)).map(({undone,...ch})=>ch);
    lore.asks=[];lore.locks=[];lore.runs=[];lore.starter=false;lore.thin=false;lore.rebuild=true;
    // A copied entry that was deleted is no longer in the file. Its original brings it back, and nothing else.
    const lost=new Set(Object.entries(lore.from).filter(([uid])=>!book.entries[uid]).flatMap(([,from])=>from.map(f=>JSON.stringify(f))));
    if (!lost.size) return;
    const marks=new Map(lore.sources.map(s=>[s.name,s.marks]));
    compile(book,lore,loaded.map(l=>({...l,entries:Object.fromEntries(Object.entries(l.entries).filter(([,e])=>lost.has(JSON.stringify([l.name,e.uid]))))})),people);
    for (const s of lore.sources) s.marks=marks.get(s.name);
}
export function lock(lore,uid,on) {
    lore.locks=lore.locks.filter(x=>x!==uid);
    if (on) lore.locks.push(uid);
}
const edited=(text,{find,put})=>!find ? (text.trimEnd()+' '+put).trim() : text.includes(find) ? text.replace(find,()=>put) : text;
/** Brings the book to what holds at this point of the chat. */
export function render(book,lore,keys,template={}) {
    const valid=new Set(keys), state=new Map();
    for (const e of Object.values(book.entries)) if (e.dv3?.base) state.set(e.uid,{entry:e,now:structuredClone(e.dv3.base)});
    for (const ch of lore.changes) {
        if (ch.undone || ch.absent || !valid.has(ch.at)) continue;
        if (ch.op==='add') {
            const entry=book.entries[ch.uid] ?? {...structuredClone(template),...ch.extra,uid:ch.uid,displayIndex:ch.uid,dv3:{}};
            if (ch.cast) entry.dv3.cast=ch.cast;
            state.set(ch.uid,{entry,now:{...structuredClone(EMPTY),...structuredClone(ch.entry)}});
            continue;
        }
        const now=state.get(ch.uid)?.now;
        if (!now) continue;
        if (ch.op==='edit') now.content=edited(now.content,ch);
        if (ch.op==='set') Object.assign(now,structuredClone(ch.fields));
        if (ch.op==='off' || ch.op==='on') now.disable=ch.op==='off';
        if (ch.op==='drop') state.delete(ch.uid);
    }
    book.entries={};lore.shown=[];
    for (const uid of [...state.keys()].sort((a,b)=>a-b)) {
        const {entry,now}=state.get(uid);
        book.entries[uid]=Object.assign(entry,now);
        // Missing filters trigger a delayed migration save on the next ST load.
        entry.characterFilter??=[];
        // The file tells by itself whether somebody edited an entry since.
        entry.dv3={...entry.dv3,print:print(entry)};
        lore.shown.push(uid);
    }
}
/** The longest text of one entry in the form. */
export const ENTRY_MAX=20000;
/** Whether an entry waits behind Show spoilers. */
export const HIDDEN=(lore,uid)=>!['you','story'].includes(originOf(lore,uid));
/** card, start, story or you. */
// A text correction made for Cast and a change in trigger frequency don't transfer authorship.
export function authored(lore,uid) {
    if (lore.locks.includes(uid) || !['story','start'].includes(originOf(lore,uid))) return true;
    const toggle=lore.changes.findLast(x=>x.uid===uid && !x.undone && (x.op==='off' || x.op==='on'));
    if (toggle?.op==='off' && toggle.by==='you') return true;
    return lore.changes.some(x=>x.uid===uid && !x.undone && x.by==='you' &&
        ((x.op==='edit' && !x.reason?.startsWith('To agree with Cast')) ||
        (x.op==='set' && Object.keys(x.fields??{}).some(f=>!['constant','sticky'].includes(f)))));
}
export const originOf=(lore,uid)=>lore.from[uid] ? 'card' : lore.changes.find(ch=>ch.op==='add' && ch.uid===uid)?.by ?? 'you';

// ---- What is active when.
// The Director's own entries that are always active are few and short, because every
// reply pays for them. A card author's settings are kept as they are.
export const ALWAYS=4, ALWAYS_CHARS=2600, STAY=4;
const COMMON=new Set('the a an and or of in on at to he she it they his her their man woman boy girl people person thing place room house door day night time home street town city world school work life way here there one'.split(' '));
/** Trigger words that would fire on nearly everything, or on a person, are dropped. */
export function cleanKeys(keys,recent=[],people=[]) {
    const out=[], names=new Set(people.flatMap(n=>[n,...String(n).split(/\s+/)]).map(n=>n.toLowerCase()));
    for (const k of Array.isArray(keys) ? keys : []) {
        const key=typeof k==='string' ? k.replace(/[{}<>|/\\,]/g,' ').replace(/\s+/g,' ').trim().replace(/^(?:the|an?) /i,'') : '', low=key.toLowerCase();
        if (key.length<3 || key.length>40 || COMMON.has(low) || names.has(low) || out.some(x=>x.toLowerCase()===low)) continue;
        if (key===low && recent.length>=8 && recent.filter(t=>t.toLowerCase().includes(low)).length>recent.length*.6) continue;
        out.push(key);
    }
    return out.slice(0,5);
}
/** When an entry is read, as the player chooses it. */
export const levelOf=e=>e.disable ? 'off' : e.constant ? 'always' : e.sticky>0 ? 'stays' : 'named';
export const levelFields=(level,sticky)=>({constant:level==='always',sticky:level==='stays' ? (sticky>0 ? sticky : STAY) : null});
/** The player chose when this entry is read. The Director leaves that alone. */
export const levelIsYours=(lore,uid)=>lore.changes.some(ch=>ch.by==='you' && !ch.undone && ch.op==='set' && ch.uid===uid && ch.fields.constant!==undefined);
/** Whether there is room for one more that every reply reads. An author's and the player's own do not count. */
export function roomForAlways(book,lore,text,uid) {
    const mine=Object.values(book.entries).filter(e=>e.uid!==uid && e.constant && !e.disable && !(e.dv3?.base?.constant || originOf(lore,e.uid)==='you' || levelIsYours(lore,e.uid)));
    return mine.length<ALWAYS && mine.reduce((n,e)=>n+e.content.length,text.length)<=ALWAYS_CHARS;
}
/** A new entry of the Director. Returns null when nothing could ever call it up. */
export function newEntry(book,lore,{kind,title,text,keys,always}) {
    const constant=!!always && roomForAlways(book,lore,text);
    const words=keys.length ? keys : cleanKeys([title]);
    if (!constant && !words.length) return null;
    return {comment:title,content:text,key:words,constant,sticky:kind==='place' && !constant ? STAY : null};
}
// Nothing the Director writes sets off other entries, so the cost stays foreseeable.
export const EXTRA={excludeRecursion:true,preventRecursion:true,matchWholeWords:true,addMemo:true};

// Only Cast's own additions follow the profile. Authored entries, edits in World
// Info and locks stay intact. Keep the UID across swipes and Undo.
export function syncCast(lore,rows,id) {
    const made=new Map(lore.changes.filter(ch=>ch.cast).map(ch=>[ch.cast,ch]));
    let changed=false;
    for (const [name,ch] of made) {
        if (lore.locks.includes(ch.uid) || ch.undone) continue;
        const entry=rows.get(name);
        if (!entry && !ch.absent) {ch.absent=true;changed=true;}
        if (entry && (ch.absent || JSON.stringify(entry)!==JSON.stringify(ch.entry))) {
            delete ch.absent;ch.entry=entry;changed=true;
        }
    }
    for (const [name,entry] of rows) {
        if (made.has(name) || isRefused(lore,name,entry.key)) continue;
        lore.changes.push({id:id(),at:'0',op:'add',uid:lore.next++,by:'story',cast:name,extra:EXTRA,entry});
        changed=true;
    }
    return changed;
}

const pattern=(key,entry)=>{
    const own=/^\/([\s\S]+)\/([gimsuy]*)$/.exec(key), text=String(key).trim();
    if (!text) return null;
    try {
        if (own) return new RegExp(own[1],own[2].replace(/[gy]/g,''));
        const plain=text.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
        return new RegExp(entry.matchWholeWords && !/\s/.test(text) ? '(?<![\\p{L}\\p{N}_])'+plain+'(?![\\p{L}\\p{N}_])' : plain,entry.caseSensitive ? 'u' : 'iu');
    } catch {return null;}
};
/** Whether an entry that stays was named a short while ago. SillyTavern counts only the
 *  messages it can see, and BaiBai Book hides older ones all the time, so it would never stay. */
export function lingers(entry,chat) {
    if (!(entry.sticky>0) || entry.constant || entry.cooldown || entry.delay || (entry.keysecondary?.length && entry.selective!==false)) return false;
    const near=chat.filter(wasPlayed).slice(-(entry.sticky+2)).map(m=>m.is_user ? String(m.mes??'') : readReply(m.mes).text);
    return (entry.key??[]).some(k=>{const p=pattern(k,entry);return p && near.some(t=>p.test(t));});
}
/** Puts the chat's own book in place of the originals, only in the lists of this prompt. */
export function swap(lists,book,lore,{active,present,adapt,chat=[]}) {
    const replaced=new Set([lore.name,...lore.sources.map(s=>s.name)]);
    for (const key of ['globalLore','chatLore','characterLore','personaLore']) {
        const rest=(lists[key]??[]).filter(e=>!replaced.has(e.world));
        if (lists[key]) lists[key].splice(0,lists[key].length,...rest);
    }
    for (const e of Object.values(book.entries)) {
        const owners=ownersOf(lore,e.uid), own=owners.length && !owners.includes('chat');
        // The entries of a card that left are out. What is always active rests with its people.
        if (own && !owners.some(o=>present.has(o))) continue;
        if (own && e.constant && !owners.some(o=>active.has(o))) continue;
        const {dv3,...copy}=structuredClone(e);
        copy.world=lore.name;
        if (lingers(copy,chat)) Object.assign(copy,{constant:true,sticky:null,useProbability:false});
        if (adapt?.(copy,owners)===false) continue;
        lists.chatLore.push(copy);
    }
}
/** What the Director reads: the entries in play now, and what else exists by title. theme is what the
 * player asked of the story. What it names counts too, or the terms of the house stay unread until
 * someone says the word. Cast already tells who people are, so entries on them are cut short. */
export function canon(book,lore,scene,{active,present,theme='',people=[]}) {
    const text=scene.map(m=>m.text).join(' ').toLowerCase(), wanted=theme.toLowerCase();
    const on=Object.values(book.entries).filter(e=>!e.disable && e.content.trim() && (!e.dv3?.cast || lore.locks.includes(e.uid))).filter(e=>{
        const owners=ownersOf(lore,e.uid);
        return owners.includes('chat') || owners.some(o=>present.has(o));
    });
    const words=e=>[...new Set((e.key??[]).map(k=>String(k??'').trim().toLowerCase()).filter(Boolean))], shared=new Map();
    for (const e of on) for (const k of words(e)) shared.set(k,(shared.get(k)??0)+1);
    // A word that only one entry has says more than one that half of them share.
    const said=(e,where)=>where ? Math.max(0,...words(e).filter(k=>where.includes(k)).map(k=>1/shared.get(k))) : 0;
    const someone=e=>people.some(n=>new RegExp('^'+n.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?![\\p{L}\\p{N}]|[\'’]s?\\b)','iu').test(e.comment??''));
    const ranked=on.map(e=>{
        const now=said(e,text), asked=said(e,wanted), always=e.constant && ownersOf(lore,e.uid).some(o=>o==='chat'||active.has(o));
        return {e,who:someone(e),score:(now ? 3+now : 0)+(asked ? 2+2*asked : 0)+(always ? 3 : 0)};
    }).sort((a,b)=>a.who-b.who || b.score-a.score);
    // Room for the people is set aside first.
    const met=ranked.filter(x=>x.who && x.score).length, kept=Math.min(5,met)*320, first=ranked.find(x=>x.who);
    let room=5600-kept, lines=9;
    const entries=[], others=[];
    for (const x of ranked) {
        const {e,who,score}=x;
        if (x===first) {room+=kept;lines=12;}
        const title=e.comment || e.key?.[0] || '#'+e.uid, max=who && room<met*800 ? 300 : 800;
        const body=e.content.length>max ? e.content.slice(0,max).replace(/\s+\S*$/,'')+' … (longer, look it up if it matters)' : e.content;
        if (score && lines>0 && body.length<=room) {room-=body.length;lines--;entries.push({title,text:body});}
        else others.push(title);
    }
    let titles=1200;
    return {entries,others:others.filter(t=>(titles-=t.length+3)>0)};
}
