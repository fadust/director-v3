import {getWorldInfoSettings,worldInfoCache,newWorldInfoEntryTemplate} from '../../../world-info.js';
import {evaluateCharacterFilter,migrateCharacterFilter} from '../../../world-info-character-filter.js';
import {getTagKeyForEntity} from '../../../tags.js';
import {user_avatar} from '../../../personas.js';
import {KEY,reading} from './story.js';
import {sources,emptyBook,compile,amend,undo,checkout,activeOwners,project,relevant,inspect} from './lore.js';

const refs=(c,pos)=>sources(c,pos,getWorldInfoSettings().world_info.charLore);
const owner=(c,pos)=>JSON.stringify([pos.group?.id||pos.people[0]?.avatar,c.getCurrentChatId()]);
const id=()=>crypto.randomUUID();
const equal=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
const validName=ref=>/^V3 Campaign [a-f0-9-]{36}$/.test(ref?.name)&&ref.name==='V3 Campaign '+ref.token;
async function api(c,path,payload) {
    const response=await fetch('/api/worldinfo/'+path,{method:'POST',headers:c.getRequestHeaders(),body:JSON.stringify(payload)});
    if(!response.ok)throw Error('Campaign file request failed. Check World Info before retrying.');
    return response.json();
}
// Native loadWorldInfo may schedule a write when it migrates legacy
// filters. Read original files without triggering that migration on disk.
async function sourceBook(c,name) {
    const data=worldInfoCache.get(name)??await api(c,'get',{name});
    for(const entry of Object.values(data?.entries||{}))migrateCharacterFilter(entry);
    if(data?.entries&&c.getWorldInfoNames().includes(name))worldInfoCache.set(name,data);
    return data;
}
export function campaigns(ctx,here,report) {
    let queue=Promise.resolve(),cached=null;
    function current(c,pos) {
        return ctx().chatMetadata===c.chatMetadata && here().scope===pos.scope && here().at===pos.at;
    }
    function load(c,pos,operation) {
        const job=async()=>{
            if(!current(c,pos))return;
            const d=c.chatMetadata[KEY],ref=d?.campaign;
            if(!ref && operation?.kind!=='build')return;
            if(ref && !validName(ref))throw Error('Campaign file reference invalid.');
            const origin=ref?await c.loadWorldInfo(ref.name):null;
            if(ref && (!origin?.dv3||origin.dv3.token!==ref.token))throw Error('Campaign copy missing or unrecognized. Check World Info. Originals were not changed.');
            const identity=owner(c,pos);
            const fresh=!origin||origin.dv3.owner!==identity;
            const book=origin?structuredClone(origin):emptyBook(id(),identity);
            if(origin && fresh){
                book.dv3.owner=identity;
                book.dv3.token=id();
            }
            const token=book.dv3.token,name='V3 Campaign '+token;
            const switched=checkout(book,pos.keys);
            if(fresh && origin)book.dv3.revisions=book.dv3.revisions.filter(r=>book.dv3.active.includes(r.id));
            let missing=[];
            if(operation?.kind==='build'){
                if(pos.group)await c.unshallowGroupMembers(pos.group.id);
                if(!current(c,pos))return;
                missing=await compile({...c,loadWorldInfo:n=>sourceBook(c,n)},book,refs(ctx(),here()));
            }
            else if(operation?.kind==='undo')undo(book,operation.id,pos.at,id());
            else if(operation)amend(book,operation,operation.anchor&&pos.keys.includes(operation.anchor)?operation.anchor:pos.at,id(),newWorldInfoEntryTemplate);
            if(!current(c,pos))return;
            if(fresh||switched||operation){
                if(!fresh){
                    const disk=await api(c,'get',{name});
                    if(!equal(disk,origin)||!equal(worldInfoCache.get(name),origin))
                        throw Error('Campaign changed outside this review. Reload before editing it.');
                }else if(c.getWorldInfoNames().includes(name))throw Error('Campaign name already exists.');
                if(!current(c,pos))return;
                const result=await api(c,'edit',{name,data:book});
                if(!result.ok)throw Error('Campaign save failed.');
                worldInfoCache.set(name,structuredClone(book));
                if(fresh)await c.updateWorldInfoList();
                if(ctx().chatMetadata!==c.chatMetadata)return;
                d.campaign={name,token};
                if(operation?.kind==='build')d.missing=missing;
                c.saveMetadataDebounced();
            }
            if(current(c,pos))cached={name,book,at:pos.at,scope:pos.scope};
            return book;
        };
        const result=queue.then(job);
        queue=result.catch(()=>{});
        return result;
    }
    function peek(d,pos){
        if(!d?.campaign||cached?.name!==d.campaign.name||cached.scope!==pos.scope)return null;
        return cached.book;
    }
    async function inject(lists) {
        const c=ctx(),pos=here(c),d=c.chatMetadata?.[KEY];
        if(!pos.available||!d?.enabled||d.paused||(!pos.group&&!d.campaign))return;
        if(lists.chatLore.some(e=>e.world && e.world!==c.chatMetadata.world_info))return;
        try{
            const active=activeOwners(c,pos,reading(d,pos).frame?.state);
            const adapt=(entry,all)=>{
                const owners=all.filter(a=>active.has(a));
                const ownerIds=[...new Set(all.filter(a=>a!=='chat'))];
                if(ownerIds.length===1){
                    const person=pos.people.find(ch=>ch.avatar===ownerIds[0]);
                    if(person && typeof entry.content==='string')entry.content=entry.content.replace(/\{\{char\}\}/gi,()=>person.name);
                }
                if(!pos.unified || !entry.characterFilter?.length || !ownerIds.length)return;
                const filter=entry.characterFilter;
                const check=i=>evaluateCharacterFilter(filter,{character:c.characters[i]?.avatar?.replace(/\.[^/.]+$/,''),tags:c.tagMap?.[getTagKeyForEntity(i)]||[],persona:user_avatar});
                const native=check(c.characterId);
                if(native.pass||native.reason==='excluded item matched')return;
                if(owners.some(a=>{
                    const i=c.characters.findIndex(ch=>ch.avatar===a);
                    return i>=0&&check(i).pass;
                }))entry.characterFilter=[];
            };
            if(d.campaign){
                const book=await load(c,pos);
                if(book&&current(c,pos)&&d.enabled&&!d.paused)project(lists,book,d.campaign.name,active,adapt);
                return;
            }
            const have=new Set(Object.values(lists).flat().map(e=>e.world)),added=[];
            for(const ref of refs(c,pos)){
                if(have.has(ref.name)||ref.embedded)continue;
                const data=await sourceBook(c,ref.name);
                if(!current(c,pos)||!d.enabled||d.paused)return;
                for(const e of Object.values(data?.entries||{})){
                    const owners=ref.owners.filter(a=>active.has(a));
                    if(e.constant && !owners.length && ref.owners.length===1)continue;
                    const copy={...e,world:ref.name};
                    adapt(copy,ref.owners);
                    added.push(copy);
                }
            }
            lists.characterLore.push(...added);
        }catch(e){report(e.message);}
    }
    function view(c,pos,d){
        const book=peek(d,pos);
        if(!pos.available)return {};
        const all=refs(c,pos);
        const missing=all.filter(r=>!r.embedded&&!c.getWorldInfoNames().includes(r.name)).map(r=>r.name);
        const unbound=book?all.filter(r=>!book.dv3.sources.some(s=>s.name===r.name && r.owners.every(o=>s.owners.includes(o)))).map(r=>r.name):[];
        return {file:d?.campaign?.name,missing,unbound,book,overlaps:inspect(book),sources:all.map(r=>r.name)};
    }
    return {inject,load,peek,view,clear:()=>{cached=null;},async evidence(c,pos,scene,state){
        if(!c.chatMetadata[KEY]?.campaign)return [];
        const book=await load(c,pos);
        return book?relevant(book,activeOwners(c,pos,state),scene):[];
    }};
}
