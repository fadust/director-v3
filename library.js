// Keeps the chat's own lorebook as a normal World Info file, bound to the chat, and
// puts it in place of the originals. None of this needs a model, so it goes on when
// the Director is off or its connection fails. Original books are only ever read.
import {getWorldInfoSettings,worldInfoCache,newWorldInfoEntryTemplate,reloadEditor,openWorldInfoEditor} from '../../../world-info.js';
import {evaluateCharacterFilter,migrateCharacterFilter} from '../../../world-info-character-filter.js';
import {getTagKeyForEntity} from '../../../tags.js';
import {user_avatar} from '../../../personas.js';
import {KEY,reading} from './story.js';
import {roster,world} from './cast.js';
import {castIndex,castEntries} from './profiles.js';
import * as own from './book.js';

const id=()=>crypto.randomUUID();
const same=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
async function api(c,path,payload) {
    const response=await fetch('/api/worldinfo/'+path,{method:'POST',headers:c.getRequestHeaders(),body:JSON.stringify(payload)});
    if (!response.ok) throw Error('The lorebook file could not be '+(path==='edit'?'saved':'read')+'. Your story goes on without the change.');
    return response.json();
}
// Reading through loadWorldInfo can write a migrated original back to disk.
async function original(c,name) {
    const data=worldInfoCache.get(name) ?? await api(c,'get',{name});
    for (const entry of Object.values(data?.entries ?? {})) migrateCharacterFilter(entry);
    if (data?.entries && c.getWorldInfoNames().includes(name)) worldInfoCache.set(name,data);
    return data;
}
// ST keeps the queued save and the cache pointing at the same book. Refresh that
// one object only after a successful write. Queuing another save would cancel the
// last pending edit, even when the player edited a completely different book.
function refreshCopy(name,before,book) {
    if (before && worldInfoCache.cloneOnSet===false) {
        for (const [key,held] of worldInfoCache) if (key===name) {
            if (same(held,before)) held.entries=structuredClone(book.entries);
            return;
        }
    }
    worldInfoCache.set(name,structuredClone(book));
}
export function libraries(ctx,here,report) {
    let queue=Promise.resolve(), cached=null, migration;
    // Only a legacy file read on a cache miss can still have a second, older
    // load in flight. Recognize its exact migrated image, once, for this chat.
    function migrated(name,data) {
        if (!migration || migration.name!==name) return;
        const old=migration;
        migration=null;
        if (cached?.name!==name || !same(data,old.file) || same(data,cached.book)) return;
        queue=queue.then(async()=>{
            if (cached?.name!==name || !same(worldInfoCache.get(name),old.file)) return;
            const book=cached.book, saved=await api(ctx(),'edit',{name,data:book});
            if (!saved?.ok) throw Error('The updated Cast could not be saved.');
            refreshCopy(name,old.file,book);
        }).catch(e=>report(e.message));
        return queue;
    }
    const checked=new Set();
    const current=(c,pos)=>ctx().chatMetadata===c.chatMetadata && here().scope===pos.scope;
    const identity=c=>c.chatMetadata.integrity || c.getCurrentChatId();
    const title=(pos,token)=>'Director · '+(pos.group?.name || pos.people.slice(0,3).map(p=>p.name).join(', ')).replace(/[\/\\?%*:|"<>\x00-\x1f]/g,' ').replace(/\s+/g,' ').trim().slice(0,60)+' · '+token.slice(0,6);
    const refs=(c,pos,lore,parent)=>own.sources(c,pos,getWorldInfoSettings().world_info?.charLore,[lore?.name,lore?.old,parent]);
    async function read(c,list) {
        const loaded=[], missing=[];
        for (const ref of list) {
            const data=c.getWorldInfoNames().includes(ref.name) ? await original(c,ref.name) : ref.embedded ? c.convertCharacterBook(structuredClone(ref.embedded)) : null;
            if (data?.entries) loaded.push({name:ref.name,owners:ref.owners,entries:data.entries});
            else missing.push(ref.name);
        }
        return {loaded,missing};
    }
    // A campaign copy from before Alpha 32 keeps everything it learned.
    async function inherit(c,d,lore,book) {
        const old=d.campaign?.name, data=old && c.getWorldInfoNames().includes(old) ? await original(c,old) : null;
        if (!data?.entries) return;
        // It can still be bound to the chat. It is in now, so it is no source as well.
        lore.old=old;
        for (const s of data.dv3?.sources ?? []) lore.sources.push({name:s.name,owners:[...s.owners]});
        for (const e of Object.values(data.entries)) {
            const {dv3,world,...entry}=structuredClone(e), from=(Array.isArray(dv3)?dv3:[]).map(r=>[r.name,r.uid]);
            lore.next=Math.max(lore.next,e.uid+1);
            if (from.length) lore.from[e.uid]=from;
            else lore.changes.push({id:id(),at:'0',op:'add',uid:e.uid,by:'story',entry:own.fieldsOf(entry)});
            book.entries[e.uid]={...entry,dv3:from.length?{base:own.fieldsOf(entry)}:{}};
        }
    }
    async function work(c,pos,{create=false,edit}={}) {
        const d=c.chatMetadata?.[KEY];
        if (!current(c,pos) || !d || (!d.lore && !create) || d.lore?.left) return;
        let lore=d.lore && structuredClone(d.lore), book, fresh=!lore, parent;
        if (fresh) {
            const token=id();
            lore=own.emptyLore(title(pos,token),token,identity(c));
            lore.before=c.chatMetadata.world_info || '';
            book=own.emptyBook();
            if (pos.group) await c.unshallowGroupMembers(pos.group.id);
            await inherit(c,d,lore,book);
        } else {
            // A cache miss in loadWorldInfo starts a migration save of the pre-Cast file.
            const name=lore.name;
            const file=!c.getWorldInfoNames().includes(name) ? null : worldInfoCache.has(name)
                ? await c.loadWorldInfo(name) : await api(c,'get',{name});
            const older=migration?.name===name && cached?.name===name && same(file,migration.file);
            book=file?.entries ? structuredClone(older ? cached.book : file) : null;
        }
        const live=ctx(), at=here();
        if (!current(c,pos)) return;
        if (!book) {
            // The file is gone. The originals and this chat's changes make it again.
            book=own.emptyBook();lore.shown=[];fresh=true;
            const known=refs(live,at,lore), rest=lore.sources.filter(s=>!known.some(k=>k.name===s.name));
            const {loaded}=await read(c,[...known,...rest]);
            own.compile(book,lore,loaded,at.people);
        } else if (![c.chatMetadata.integrity,c.getCurrentChatId()].includes(lore.owner)) {
            // A branch goes its own way from here.
            parent=lore.name;lore.token=id();lore.name=title(pos,lore.token);lore.owner=identity(c);fresh=true;
        }
        const before=fresh ? null : structuredClone(book), told=structuredClone(lore);
        for (const entry of Object.values(book.entries)) migrateCharacterFilter(entry);
        own.absorb(book,lore,id);
        own.once(book,lore);
        const wanted=refs(live,at,lore,parent).filter(r=>!lore.sources.some(s=>s.name===r.name && r.owners.every(o=>s.owners.includes(o))));
        if (wanted.length) {
            const {loaded,missing}=await read(c,wanted);
            own.compile(book,lore,loaded,at.people);
            lore.missing=missing;
        }
        const check=JSON.stringify([lore.name,at.people.map(p=>p.avatar)]);
        if (!checked.has(check)) {
            checked.add(check);
            const known=refs(live,at,lore).filter(r=>lore.sources.some(s=>s.name===r.name));
            const first=lore.sources.filter(s=>!s.marks), {loaded}=await read(c,known);
            // What a former campaign copy started from is unknown. Today's originals count.
            for (const s of first) own.settleSource(book,lore,loaded.find(l=>l.name===s.name)??{name:s.name,entries:{}},false,at.people);
            lore.news=own.sourceNews(lore,loaded);
        }
        await edit?.(lore,book,at);
        own.render(book,lore,at.keys,newWorldInfoEntryTemplate);
        if (!current(c,pos)) return;
        const present=new Set(['chat',...at.people.map(p=>p.avatar)]);
        const personal=Object.values(book.entries).filter(e=>(!e.dv3?.cast || lore.locks.includes(e.uid)) && own.ownersOf(lore,e.uid).some(o=>present.has(o)));
        const cast=castIndex(d,at,personal);
        cast.protectedNames=new Set();
        cast.personal=new Set();
        for (const [name,e] of cast.owners) {
            cast.personal.add(e.uid);
            if (own.authored(lore,e.uid)) cast.protectedNames.add(name);
        }
        if (own.syncCast(lore,castEntries(d,at,cast),id)) own.render(book,lore,at.keys,newWorldInfoEntryTemplate);
        // Both records survive on disk. The current row carries the history only in the writer's copy.
        cast.past=new Map();
        cast.background=new Set();
        for (const row of Object.values(book.entries)) {
            const name=row.dv3?.cast;
            if (!name) continue;
            cast.personal.add(row.uid);
            const prior=cast.owners.get(name);
            if (prior && !prior.disable && prior.uid!==row.uid && !cast.protectedNames.has(name)) {
                cast.past.set(name,prior);
                cast.background.add(prior.uid);
            }
            cast.owners.set(name,row);
        }
        if (fresh || !same(before,book)) {
            const saved=await api(c,'edit',{name:lore.name,data:book});
            if (!saved?.ok) throw Error('The lorebook file could not be saved. Your story goes on without the change.');
            if (before && Object.values(before.entries).some(e=>!Array.isArray(e.characterFilter))) {
                for (const e of Object.values(before.entries)) migrateCharacterFilter(e);
                if (!worldInfoCache.has(lore.name)) {
                    const pending=migration={name:lore.name,file:before};
                    setTimeout(()=>{if (migration===pending) migration=null;},4000)?.unref?.();
                }
            }
            refreshCopy(lore.name,before,book);
            if (fresh) await c.updateWorldInfoList();
            if (ctx().chatMetadata!==c.chatMetadata) return;
            reloadEditor?.(lore.name);
        } else if (!worldInfoCache.has(lore.name)) worldInfoCache.set(lore.name,structuredClone(book));
        const bound=c.chatMetadata.world_info===lore.name;
        if (!bound) c.chatMetadata.world_info=lore.name;
        if (!bound || fresh || !same(told,lore)) {
            d.lore=lore;
            delete d.campaign;
            c.saveMetadataDebounced();
        }
        cached={name:lore.name,scope:pos.scope,book,data:d,cast};
        return book;
    }
    function sync(c,pos,options) {
        const result=queue.then(()=>work(c,pos,options));
        queue=result.catch(()=>{});
        return result;
    }
    const peek=(d,pos)=>d?.lore && !d.lore.left && cached?.name===d.lore.name && cached.scope===pos.scope ? cached.book : null;
    function scope(c,pos,state) {
        const present=new Set(pos.people.map(p=>p.avatar)), active=new Set([c.characters[c.characterId]?.avatar]);
        if (!pos.group) active.add(pos.people[0]?.avatar);
        for (const m of roster(c,pos,state)) if (world(m.role) || m.presence==='present' || m.presence==='remote' || (m.presence!=='away' && m.rank>0)) active.add(m.id);
        return {present,active};
    }
    async function inject(lists,selected) {
        const c=ctx(), pos=here(c), d=c.chatMetadata?.[KEY];
        if (!pos.available || pos.v2Active || !d?.lore || d.lore.left) return;
        // The lists can still belong to a chat that was just left.
        if ((lists.chatLore??[]).some(e=>e.world && e.world!==c.chatMetadata.world_info)) return;
        try {
            const book=await sync(c,pos);
            if (!book || !current(c,pos)) return;
            const who=scope(c,pos,reading(d,pos).frame?.state);
            const {owners,aliases,background}=cached.cast, names=new Map([...owners].map(([name,e])=>[e.uid,name]));
            own.swap(lists,book,d.lore,{...who,chat:c.chat,adapt:(entry,owners)=>{
                if (background.has(entry.uid)) return false;
                const name=names.get(entry.uid), person=selected?.get(name);
                if (name) {
                    const managed=book.entries[entry.uid].dv3?.cast && !d.lore.locks.includes(entry.uid);
                    const old=cached.cast.past.get(name);
                    if (entry.disable) {
                        // The editor also locks a switched-off row. Its backup must respect Off.
                        if (person) person.fallback='';
                        return;
                    }
                    for (const a of aliases.values()) if (a.name===name && entry.key.length && !entry.key.includes(a.alias)) entry.key.push(a.alias);
                    if (!entry.content.includes(name)) entry.content=name+' · '+entry.content;
                    if (managed && person?.extra.length) {
                        // Image replaces a story look for this prompt only, never a player's look.
                        const fields=entry.content.split(' · ');
                        for (const fact of person.extra) {
                            const i=fact.startsWith('look: ') ? fields.findIndex(f=>f.startsWith('look: ')) : -1;
                            if (i<0) fields.push(fact);
                            else fields[i]=fact;
                        }
                        entry.content=fields.join(' · ');
                    }
                    // ST expands macros in history and authored text. Match the current facts alone.
                    let expected=entry.content;
                    if (old) {
                        entry.content+='\nBackground of '+name+', written earlier. Where it differs, the line above is right · '+old.content;
                        entry.key=[...new Set([...entry.key,...old.key])];
                    }
                    if (person) {
                        if (!managed) {
                            // Never substitute an inferred profile for the player's own words.
                            const facts=[...person.changes,...person.extra];
                            const edits=facts.filter(t=>!entry.content.includes(t));
                            if (edits.length) {
                                expected='Current facts for '+name+' take precedence · '+edits.join(' · ');
                                entry.content+='\n'+expected;
                            }
                            person.fallback=[facts.length ? '[Current facts for '+name+' · '+facts.join(' · ')+']' : '',person.guess].filter(Boolean).join('\n');
                        }
                        // Brackets identify the removable backup. If it only
                        // contains a suggestion, cleanup must not remove both.
                        if (person.guess) entry.content+='\n'+person.guess.slice(1,-1);
                        // A cue may call an actor even if the latest user line didn't say their name.
                        if ((entry.key.length || entry.constant) && !entry.cooldown && !entry.delay && !entry.sticky && !entry.keysecondary?.length && !entry.group &&
                            !(entry.useProbability && entry.probability<100)) {
                            entry.constant=true;
                            person.expected=expected;
                            person.uid=entry.uid;
                        } else person.fallback='';
                    }
                }
                // A narrator speaks for the cast, so an entry meant for one of them still counts.
                if (!pos.unified || !entry.characterFilter?.length || owners.includes('chat')) return;
                const check=i=>evaluateCharacterFilter(entry.characterFilter,{character:c.characters[i]?.avatar?.replace(/\.[^/.]+$/,''),tags:c.tagMap?.[getTagKeyForEntity(i)]||[],persona:user_avatar});
                const native=check(c.characterId);
                if (native.pass || native.reason==='excluded item matched') return;
                if (owners.some(a=>{const i=c.characters.findIndex(ch=>ch.avatar===a);return who.active.has(a) && i>=0 && check(i).pass;})) entry.characterFilter=[];
            }});
            return true;
        } catch(e) {report(e.message);}
    }
    return {inject,sync,peek,migrated,clear(){cached=null;},
        personal:d=>cached?.data===d ? cached.cast.personal : new Set(),
        cast:d=>d && cached?.data===d && !d.lore?.left ? cached.cast : null,
        /** Applies changes to the book. make gets (lore, book) and may push to lore.changes. */
        change:(c,pos,make)=>sync(c,pos,{edit:make}),
        /** The Director's view of the book. */
        canon:(c,pos,d,scene,state,about={})=>{const book=peek(d,pos);return book ? own.canon(book,d.lore,scene,{...scope(c,pos,state),...about}) : null;},
        /** One plain list of what is switched on. */
        entries(pos,d,forConflicts=false) {
            const book=peek(d,pos);
            // Do not compare a profile with its own copy or learn it back as new evidence.
            return book ? Object.values(book.entries).filter(e=>!e.disable && (!forConflicts || !cached.cast.background.has(e.uid)) && e.content.trim() && (!e.dv3?.cast || d.lore.locks.includes(e.uid))).map(e=>({uid:e.uid,book:d.lore.name,title:e.comment||e.key?.[0]||'',keys:e.key??[],content:e.content})) : [];
        },
        /** Settles a changed original. take brings its newer text over. */
        async settle(c,pos,name,take) {
            const {loaded}=await read(c,refs(c,pos,c.chatMetadata[KEY].lore).filter(r=>r.name===name));
            return sync(c,pos,{edit:(lore,book,at)=>{
                if (loaded[0]) own.settleSource(book,lore,loaded[0],take,at.people);
                lore.news=(lore.news??[]).filter(n=>n.name!==name);
            }});
        },
        /** Back to the entries the chat started with. */
        async restart(c,pos) {
            const lore=c.chatMetadata[KEY].lore, known=refs(c,pos,lore).filter(r=>lore.sources.some(s=>s.name===r.name));
            const {loaded}=await read(c,[...known,...lore.sources.filter(s=>!known.some(k=>k.name===s.name))]);
            return sync(c,pos,{edit:(next,book,at)=>own.restart(book,next,loaded,at.people)});
        },
        /** Back to the originals, or in use again. The file and its changes are kept. */
        leave(c,d,left) {
            // A save that is still running would switch the chat's own book back on.
            const result=queue.then(()=>{
            if (!d.lore || ctx().chatMetadata!==c.chatMetadata) return;
            d.lore.left=left;
            if (left) {
                if (d.lore.before) c.chatMetadata.world_info=d.lore.before;
                else delete c.chatMetadata.world_info;
                cached=null;
            }
            c.saveMetadataDebounced();
            });
            queue=result.catch(()=>{});
            return result;
        },
        open:name=>openWorldInfoEditor?.(name)};
}
