import {EXPERIENCE_MAX} from './story.js';
import { extension_prompt_types as types, extension_prompt_roles as roles, isGenerating } from '../../../../script.js';
import { hasPendingFileAttachment } from '../../../chats.js';
import { user_avatar } from '../../../personas.js';
import { group_generation_id, is_group_generating } from '../../../group-chats.js';
import { genreOf, genrePrompt, KEY, position, reading, record, trimBranch, playable, add, evidence, remember, timeline, chapters, delivered, preserveTimeline, writerNotes, hiddenState, markSecret, activityMatches, guestResponse, scenePrompt, experiencePrompt,
    holdPreview, swipeAnchor, reviewContext, playerReminder, pacingPrompt, generationScene, reviewReason, includesCue,
    continuationAnchor, extendReply,playedReplies,turnBoundary,direction,directs,DIRECTED, addSaid, carryEdit, carryLore, holds, GUIDE_MAX, GENRE_MAX, QUESTION_MAX } from './story.js';
import { planMessages, parsePlan, chatMessages, parseChat, consultation, partOf, overnight } from './agent.js';
import {roles as cardRoles,roster,planningCast,sceneContext,openingIds,narratorNudge} from './cast.js';
import {libraries} from './library.js';
import {refuse,allow,emptyBook,originOf,ownersOf,lock,cleanKeys,levelOf,levelFields,STAY,EXTRA,ENTRY_MAX,HIDDEN} from './book.js';
import {PREFIX,channelOf,tidy as tidyChannel,send as sendChannel,check as checkChannel,models as channelModels} from './channels.js';
import {starterRequest,applyStarter,remembered,memoryRequest,chronicleDue,chronicleRequest,applyChronicle,applyMemory} from './chronicle.js';
import {ideasRequest,readIdeas} from './ideas.js';
import {conflictsDue,conflictRequest,applyConflicts,conflictEntry,listConflicts} from './conflicts.js';
import {rounds} from './round.js';
import {usePrompts,keepPrompt,promptList} from './prompts.js';
import {notices,decided,reopen,advice,installCheck,OPEN} from './feedback.js';
import {resetPoint,castList,personNames,stageNames,profiles,planningPeople,castBaseline,cardKey,unread,withNotes,amendNote,cardNote,seedUnits,readSeed,applySeed,updateDue,updateRequest,applyUpdate,amend,rethink,applyRethink,letGo,dropCue,finder,removePerson,bringBack,addPerson,undo as undoProfile,useSpellings,respell,joinPeople,splitPerson,CAST} from './profiles.js';
import {amendKnown} from './known.js';
import { mount } from './ui.js';
import {steadySwipes} from './swipe.js';

const context = () => SillyTavern.getContext();
// B playtest: V2 may use a macro instead of its normal prompt slot.
// Its public active() includes card markers, groups and per-chat /director off.
const v2Active = () => globalThis.narratorDirector?.active?.() === true;
const here = (c=context()) => {
    const p=position(c,user_avatar);
    if (v2Active()) {p.available=false; p.v2Active=true;}
    return p;
};
const uid = () => crypto.randomUUID?.() || Date.now()+'-'+Math.random();
const settings = () => context().extensionSettings[KEY] ??= { profile:'', budget:8192 };
usePrompts(()=>settings().prompts);
let lastSent=null;
// What the player can try again after it failed.
let failed=null;
const promptKey = KEY+'_scene';
let refresh = () => {};
let completed,writerCast;
let task, chatJob, profileJob, profileWait = 0, loreJob, loreWait = 0, loreTimer, bookJob, bookWait = 0, worldJob, settledKeys, round, pending, watching, activeGeneration = false, lastKeys, lore = [], error = '', diagnostics = [], bookStatus = '', ideaJob = null, ideaError = '', castNews = '';
const clearPrompt = () => {
    writerCast=null;
    for(const key of [promptKey,promptKey+'_boundary',promptKey+'_cast'])context().setExtensionPrompt(key,'',types.NONE,0);
};
const note = text => { diagnostics = [text, ...diagnostics].slice(0,10); };
// A new error takes the old one's Try again with it.
const report=text=>{error=text;failed=null;refresh();};
// What went wrong, in words that say what to do about it.
const why=(e,what)=>{
    const text=String(e?.message??''), said=String(e?.cause?.message||text).replace(/\b(sk|key|Bearer)[-_ ]\S+/gi,'…').replace(/\s+/g,' ').trim();
    if (/^(Director (channel|request|plan|chat|returned)|Select a)/.test(text) && !/timed out/.test(text)) return text.slice(0,260);
    return [what,/timed out/.test(text) ? 'The model did not answer in time. Try again, or choose a faster connection in Settings.' :
        /usable|JSON|no list/i.test(text) ? 'The model answered, but not in a form that could be read. Try again, or raise the response budget in Settings.' :
        'Check the Director connection in Settings.'+(said ? ' The connection said: '+said.slice(0,140).replace(/[.\s]*$/,'.') : ''),'Your story is not affected.'].filter(Boolean).join(' ');
};
const EMPTY='Director request came back empty. The model may have used its whole response budget for thinking. Raise the budget in Settings, or try again.';
// While a swipe is written, the reply it replaces no longer counts.
const library=libraries(context,()=>{const pos=here();return settledKeys?.scope===pos.scope?{...pos,keys:settledKeys.keys,at:settledKeys.keys.at(-1)}:pos;},report);
useSpellings(()=>context().chatMetadata?.[KEY]?.same,()=>library.cast(context().chatMetadata?.[KEY])?.aliases);
const turns=rounds(context,here,report);
let working=false;
// The chat's own lorebook is brought up to date without any model.
async function syncBook(create=false){
    const c=context(),pos=here(c),d=c.chatMetadata?.[KEY];
    if(!pos.available||!d||v2Active()||(!d.lore&&!create))return;
    try{await library.sync(c,pos,{create});}catch(e){report(e.message);}
    refresh();
}
async function manage(name,value,c,pos,d) {
    if(working||activeGeneration)return report('That can be changed once the reply is finished.');
    // A review that is still running read the old roles, so it is done again later.
    cancel('plan');
    working=true;error='';refresh();
    const valid=()=>here().scope===pos.scope&&here().at===pos.at&&context().chatMetadata?.[KEY]===d;
    try{
        if(name==='role'||name==='mode'){
            const config=d.castConfig??={};
            if(name==='mode')config.mode=value;
            else if(cardRoles.includes(value.value))(config.roles??={})[value.avatar]=value.value;
        }
        if(name==='presence')addSaid(d.presence??=[],pos,value,100);
        if(name==='checkDraft')d.checkDraft=value;
        if(valid()){clearPrompt();pending=null;c.saveMetadataDebounced();}
    }catch(e){if(valid())report(e.message);}
    finally{working=false;refresh();}
}
// Why the lorebook cannot be written right now, or nothing.
const loreWaits=d=>d.lore?.left?'This chat uses the original lorebooks. Go back to its own one first.':!d.enabled||d.paused?'Resume the Director first, then choose again.':
    worldJob||bookJob?'The lorebook is being written right now. Choose again in a moment.':'';
const openConflicts=(d,pos)=>listConflicts(d,pos,library.entries(pos,d,true));
// A choice in Feedback. Whatever it changes can be undone where it was changed.
async function decide({key,choice,text},c,pos,d) {
    error='';
    try{
        const conflict=openConflicts(d,pos).find(x=>x.key===key);
        if(conflict){
            if(choice==='fine')d.conflicts.find(x=>x.key===key).dismissed=true;
            else{
                if(choice==='lore'){
                    if(!conflict.lore||!amend(d,pos,{name:conflict.name,field:conflict.field,value:conflict.lore}))throw Error('The lorebook’s version could not be used. Edit the person in Cast.');
                }else{
                    const entry=conflictEntry(library.entries(pos,d),{...conflict,title:conflict.entry}),put=text?.trim();
                    if(!entry||!put)throw Error('That entry changed in the meantime.');
                    await library.change(c,pos,lore=>lore.changes.push({id:uid(),at:'0',by:'you',op:'edit',uid:entry.uid,find:conflict.quote,put,title:entry.title,reason:'To agree with Cast · '+conflict.title}));
                }
                d.conflicts=d.conflicts.filter(x=>x.key!==key);
                // Undo can bring the same difference back, so this person is compared anew.
                delete d.loreChecked?.[conflict.name];
                compareSoon();
            }
            c.saveMetadataDebounced();
            return;
        }
        const item=notices(d,pos).find(x=>x.key===key);
        if(!item)return;
        // A choice that needs the lorebook counts only once the work can start.
        const wait=((item.kind==='slip'&&choice==='truth')||(item.kind==='essentials'&&choice==='fill'))&&loreWaits(d);
        if(wait)return report(wait);
        if(item.kind==='slip'){
            const {reply,before}=item.sides??{};
            decided(d,key,!reply?(choice==='mistake'?'A mistake, not true: ':choice==='truth'?'Now true: ':'Left as it is: ')+item.content:
                choice==='mistake'?'True: '+before+' Not true, a slip: '+reply:choice==='truth'?'True now: '+reply:'Left open: '+item.content);
            if(choice==='mistake')guide(d,pos,'Bring the story back to what was true, in passing and without a fuss. '+(reply?'True is: '+before+' A reply slipped and said: '+reply:'A reply slipped. '+item.content),'repair',false,item);
            if(choice==='truth')void chronicle(true,reply??item.content);
        }else if(item.kind==='ask'){
            await library.change(c,pos,lore=>{
                // A no is remembered with the change, so the same line cannot bring it back.
                lore.changes.push(choice==='allow'?item.change:{...item.change,undone:true,refused:true});
                lore.asks=lore.asks.filter(x=>x.key!==key);
                if(choice==='never')refuse(emptyBook(),lore,{title:item.change.entry.comment},uid);
            });
            decided(d,key);
        }else if(item.kind==='source')await library.settle(c,pos,item.name,choice==='take');
        else if(item.kind==='essentials'){decided(d,key);if(choice==='fill')void writeWorld(true);}
        else decided(d,key);
        c.saveMetadataDebounced();
    }catch(e){report(e.message);}
    finally{refresh();}
}
// Trigger words are separated by commas. A comma inside /a pattern/ belongs to it.
const splitKeys=text=>(String(text??'').match(/\s*\/(?:\\.|[^/\\\n])+\/[gimsuy]*\s*(?=,|\n|$)|[^,\n]+/g)??[]).map(k=>k.trim()).filter(Boolean).slice(0,60);
// The player's own hand in the lorebook. An entry they wrote or rewrote is locked.
async function lorebook({do:what,uid:entry,id:change,on,level:wanted,fields,title},c,pos,d) {
    error='';let said='';
    if(what==='make')return d.enabled?syncBook(true):undefined;
    if(what==='open')return library.open(d.lore?.name);
    if(what==='update')return chronicle(true);
    if(what==='fill')return writeWorld(true);
    if(what==='leave'||what==='use'){
        await library.leave(c,d,what==='leave');
        if(what==='use')await syncBook();
        refresh();return;
    }
    const tidy=(f,old)=>{
        // The form shows every field. One the player left alone is not theirs to change.
        const same=(now,was)=>old&&now!==undefined&&String(now).replace(/\r\n?/g,'\n').trim()===String(was??'').replace(/\r\n?/g,'\n').trim();
        const text=String(f.text??'').trim(), most=Math.max(ENTRY_MAX,old?.content?.length??0);
        return {...(f.title===undefined||same(f.title,old?.comment)?{}:{comment:String(f.title).trim().slice(0,120)}),...(f.text===undefined||same(f.text,old?.content)?{}:{content:text.slice(0,most)}),
            ...(f.keys===undefined||same(f.keys,(old?.key??[]).join(', '))?{}:{key:splitKeys(f.keys)})};
    };
    try{
        await library.change(c,pos,(lore,book)=>{
            const yours=ch=>lore.changes.push({id:uid(),at:'0',by:'you',title:book.entries[ch.uid]?.comment||ch.entry?.comment||'',...ch});
            if(what==='undo'){const ch=lore.changes.find(x=>x.id===change);if(ch){ch.undone=!ch.undone;if(ch.by==='you'&&(ch.op==='add'||(ch.op==='set'&&['comment','content','key'].some(k=>k in ch.fields))))lock(lore,ch.uid,!ch.undone);}}
            if(what==='lock')lock(lore,entry,!!on);
            if(what==='refuse')said=refuse(book,lore,{uid:entry,title},uid);
            if(what==='allow')said=allow(book,lore,change,uid);
            if(what==='edit'&&fields.text!==undefined&&!String(fields.text).trim())throw Error('An empty entry does nothing. Switch it off instead.');
            if(what==='level'||(what==='edit'&&fields.level)){
                const old=book.entries[entry], level=wanted??fields.level;
                if(!old)return;
                if(levelOf(old)!==level){
                    const keys=what==='edit'?tidy(fields,old).key??old.key:old.key;
                    if(level==='off')yours({op:'off',uid:entry});
                    else{
                        if(level!=='always'&&!keys?.length)throw Error('Give the entry a trigger word first.');
                        const next=levelFields(level,old.sticky);
                        if(old.disable)yours({op:'on',uid:entry});
                        if(!!old.constant!==next.constant||(old.sticky||null)!==next.sticky)yours({op:'set',uid:entry,fields:next});
                    }
                }
            }
            if(what==='edit'){
                const old=book.entries[entry],next=tidy(fields,old);
                for(const k of Object.keys(next))if(JSON.stringify(next[k])===JSON.stringify(old[k]))delete next[k];
                if(!Object.keys(next).length)return;
                yours({op:'set',uid:entry,fields:next});lock(lore,entry,true);
            }
            if(what==='add'){
                const next=tidy(fields);
                if(!next.comment||!next.content)throw Error('Give the entry a title and a text.');
                const uid=lore.next++;
                yours({op:'add',uid,extra:EXTRA,entry:{...next,key:next.key?.length?next.key:cleanKeys([next.comment]),...levelFields(fields.level)}});lock(lore,uid,true);
            }
        });
        compareSoon();
        if(said&&what==='allow')d.loreNews='“'+said+'” may be recorded again.';
    }catch(e){said='';report(e.message);}
    refresh();
    const key=d.lore?.refused?.at(-1)?.id;
    if(said&&what==='refuse')return {text:'“'+said+'” stays out of the lorebook.',undo:()=>lorebook({do:'allow',id:key},context(),here(),d)};
}

/** An entry the private chat proposed and the player wants. It is not locked, so the story keeps it true. */
async function keepEntry(m,{index,fields},c,pos,d) {
    const entry=m.entries?.[index], title=String(fields?.title??'').trim(), text=String(fields?.text??'').trim();
    error='';
    if (!entry || entry.done) return;
    if (d.lore?.left) {report('This chat uses the original lorebooks. Go back to its own one first.');return refresh();}
    if (!title || !text) {report('Give the entry a title and a text.');return refresh();}
    if (!d.lore) await syncBook(true);
    const keys=splitKeys(fields.keys), always=!!fields.always;
    let made, changed=false;
    try {
        await library.change(c,pos,(lore,book)=>{
            const old=Object.values(book.entries).find(e=>String(e.comment??'').trim().toLowerCase()===title.toLowerCase());
            const add=ch=>lore.changes.push(made={id:uid(),at:'0',by:'you',title,...ch});
            if (old) {
                changed=true;
                // The player chose between the two. Without a choice nothing is lost that the Director did not see.
                const put=fields.put??(m.private?'replace':'add');
                const content=put==='replace' || old.content.includes(text) ? (put==='replace'?text:old.content) : old.content.trim()+' '+text;
                const key=[...new Set([...(old.key??[]),...keys])], level=!!old.constant===always || (!always&&!key.length) ? {} : levelFields(always?'always':'named',old.sticky);
                add({op:'set',uid:old.uid,fields:{content,key,...level}});
                if (old.disable) lore.changes.push({id:uid(),at:'0',by:'you',title,op:'on',uid:old.uid});
            } else {
                // The tick is the player's own choice, so it counts.
                add({op:'add',uid:lore.next++,extra:EXTRA,entry:{comment:title,content:text,key:keys.length?keys:cleanKeys([title]),...levelFields(always?'always':'named')}});
            }
        });
    } catch (e) {report(e.message);}
    if (made) {
        entry.done=changed?'changed':'added';entry.title=title;entry.text=text;
        if (m.entries.every(e=>e.done)) m.applied=true;
        compareSoon();c.saveMetadataDebounced();
    }
    refresh();
    if (made) return {text:'“'+title+'” is '+(changed?'changed':'in the lorebook')+'.',undo:async()=>{
        delete entry.done;delete m.applied;
        await lorebook({do:'undo',id:made.id},context(),here(),d);
        lock(d.lore,made.uid,false);
        c.saveMetadataDebounced();refresh();
    }};
}

// A fresh start in this chat. What the player chose, Cast and the story itself stay.
async function startOver(what,c,pos,d) {
    if(working||activeGeneration)return;
    error='';
    if(what==='cast'){
        profileJob?.abort();loreJob?.abort();profileJob=loreJob=null;profileWait=0;failed=null;
        const before=structuredClone(Object.fromEntries(CAST.map(k=>[k,d[k]])));
        const reset=resetPoint(c,pos,d);
        for(const k of CAST)delete d[k];
        d.castReset=reset;
        note('Cast · started over');c.saveMetadataDebounced();await syncBook();refresh();
        const on=d.enabled&&!d.paused;
        if(on)void fillProfiles(true);
        return {text:'Cast is reset.'+(on?' It is read anew now.':' It is read anew once the Director is on.'),undo:()=>{
            if(context().chatMetadata?.[KEY]!==d)return;
            profileJob?.abort();profileJob=null;castNews='';
            for(const k of CAST)if(before[k]===undefined)delete d[k];else d[k]=before[k];
            c.saveMetadataDebounced();refresh();void syncBook();
        }};
    }
    if(what==='lorebook'){
        if(!d.lore||d.lore.left)return;
        bookJob?.abort();worldJob?.abort();bookJob=worldJob=null;bookWait=0;
        working=true;refresh();
        try{await library.restart(c,pos);delete d.loreNews;delete d.owedTruth;delete d.owedStart;note('Lorebook · started over');c.saveMetadataDebounced();}
        catch(e){report(e.message);}
        finally{working=false;refresh();}
        return rebuild(true);
    }
    cancel();clearPrompt();pending=null;watching=null;turns.clear();
    preserveTimeline(d);
    // What was answered stays answered, so an old question does not come back.
    for(const k of ['frames','milestones','notes','messages','receipts','specialists','feedback','decisions','corrections'])d[k]=[];
    note('Director · started over');
    c.saveMetadataDebounced();refresh();
    if(reviewReason(c,pos,d))return run('plan');
}

function readBook(c) {
    const api = globalThis.STBaiBaiBook;
    bookStatus = 'Unavailable · using recent replies';
    if (!api?.getHistory) return null;
    try {
        const before = c.chat.length;
        const book = api.getHistory({before});
        if (book.before !== before || (book.chat?.id && book.chat.id!==c.getCurrentChatId())) throw Error();
        bookStatus = book.text ? 'History through message '+(before-1)+' · '+(book.coverage?.missingAiFloors?.length ?? 0)+' pending'
            : 'Connected · no summaries yet';
        return book;
    } catch { bookStatus = 'History unavailable · using recent replies'; return null; }
}
function view() {
    const c=context(), pos=here(c), data=c.chatMetadata?.[KEY], r=reading(data,pos);
    const enabled = !!data?.enabled && pos.available, paused = !!data?.paused;
    const control=enabled?direction(c,stageNames(data,pos),c.chat.findLast(m=>m.is_user)):'play';
    const items=pos.available&&data?notices(data,pos,data.conflicts?.length?openConflicts(data,pos):[]):[];
    return {items:items.slice(0,OPEN),later:Math.max(0,items.length-OPEN),canRetry:!!failed,comparing:!!loreJob,updating:!!bookJob,founding:!!worldJob,ideating:!!ideaJob,ideaError,lorebook:()=>bookView(c,pos,data),hasLore:!!data?.lore,genre:data?.genre,tastes:data?.tastes??[],roster:roster(c,pos,r.frame?.state),mode:pos.mode,activity:data?.activity??3,checkDraft:!!data?.checkDraft,compared:data?.compared,loreNews:data?.loreNews,
        available:pos.available,v2Active:pos.v2Active,enabled,paused,busy:working||!!task||!!chatJob,consulting:!!chatJob,scope:pos.scope,persona:pos.persona.name,
        experience:data?.experience, hidden:()=>hiddenState(c,pos,data), generating:activeGeneration,
        current:r.frame?.at===pos.at && !r.frame.extended && r.frame.noteId===r.note?.id,
        due:reviewReason(c,pos,data),reviewing:!!task,
        ...settings(),profiles:c.extensionSettings.connectionManager?.profiles ?? [],book:bookStatus || (globalThis.STBaiBaiBook?'Connected':'Unavailable'),
        status: !pos.available?'Open a character or group chat':!enabled?'Off for this chat':chatJob?'Consulting privately…':task?'Reviewing the scene…':paused?'Paused':error?'The last request failed':control==='full'?'You direct this reply. The Director steps aside':control==='partial'?'You set the scene. The cast responds':r.frame?'Active':'Waiting for a scene',
        watching:!!watching, group:!!pos.group, state:r.frame && !activityMatches(data,r.frame)?{...r.frame.state,cue:'',watch:undefined,move:undefined}:r.frame?.state, messages:r.messages, guidance:r.note?.text||'', guidancePrivate:!!r.note?.private,
        guidanceDisplay:r.note?.said,
        // Built only when the Cast tab asks.
        people:()=>castList(c,pos,data,r.frame?.state),gone:data?.gone??[],played:c.chat?.length??0,decisions:data?.decisions??[],cardNotes:()=>pos.people.map(p=>({id:p.avatar,name:p.name,...cardNote(data,p.avatar)})).filter(n=>n.text),filling:!!profileJob,castNews,autoProfiles:settings().autoProfiles!==false,
        prompts:promptList,lastSent,
        last:r.receipt?.at===pos.at?r.receipt.label:'',history:timeline(data,pos),chapters:()=>chapters(c,pos,data,storyMemory(c)),error,diagnostics};
}
// Built only when the Lorebook tab asks.
function bookView(c,pos,d) {
    const lore=d?.lore,book=library.peek(d,pos);
    if(!lore)return null;
    const people=new Map(pos.people.map(p=>[p.avatar,p.name]));
    const entries=Object.values(book?.entries??{}).map(e=>({uid:e.uid,title:e.comment||e.key?.[0]||'#'+e.uid,text:e.content,keys:e.key??[],always:!!e.constant,off:!!e.disable,level:levelOf(e),stay:e.sticky>0?e.sticky:STAY,
        locked:lore.locks.includes(e.uid),origin:originOf(lore,e.uid),who:ownersOf(lore,e.uid).map(o=>people.get(o)).filter(Boolean)}));
    const constant=entries.filter(e=>e.always&&!e.off);
    const out=new Set((lore.refused??[]).map(x=>x.drop));
    return {refused:(lore.refused??[]).map(x=>({id:x.id,title:x.title,entry:x.uid!==undefined})),name:lore.name,left:!!lore.left,rebuild:!!lore.rebuild,ready:!!book,missing:lore.missing??[],starter:!!lore.starter,entries,sources:lore.sources.map(s=>s.name),
        always:{count:constant.length,tokens:Math.round(constant.reduce((n,e)=>n+e.text.length,0)/4.2)},
        changes:lore.changes.filter(ch=>!ch.absent&&(ch.by!=='start'||ch.undone)&&!ch.refused&&!out.has(ch.id)&&pos.keys.includes(ch.at)).slice(-40).reverse().map(ch=>({...ch,secret:HIDDEN(lore,ch.uid),title:ch.title||ch.entry?.comment||ch.fields?.comment||book?.entries[ch.uid]?.comment||'#'+ch.uid}))};
}
// Thinking models can need minutes. What nobody waits for gets them. A reply never
// waits longer than HOLD, also when the review it waits for was started by hand.
const HOLD=90000, PATIENT=300000;
const target=background=>(background && settings().background) || settings().profile;
// A channel has its own limit.
const patience=background=>{const ch=channelOf(settings(),target(background));return ch ? ch.timeout*1000 : PATIENT;};
async function held(job) {
    let timer;
    await Promise.race([job.done,new Promise(resolve=>{timer=setTimeout(resolve,Math.max(0,job.start+HOLD-Date.now()));})]);
    clearTimeout(timer);
}
function cancel(which='both') {
    if (which!=='chat') { task?.controller.abort(); task=null; }
    if (which!=='plan') { chatJob?.controller.abort(); chatJob=null; }
}
function reset() {
    ideaJob?.abort();ideaJob=null;ideaError='';castNews='';
    completed=null;lastSent=null;failed=null;library.clear();settledKeys=null;turns.clear();
    profileJob?.abort();profileJob=null;profileWait=0;
    cancel(); clearPrompt(); pending=null; round=null; watching=null; activeGeneration=false; error=''; diagnostics=[]; lore=[]; bookStatus='';
    const c=context(), pos=here(c), data=c.chatMetadata?.[KEY];
    if (data && pos.available) trimBranch(data,pos,c.chatMetadata.integrity||c.getCurrentChatId());
    refresh();void syncBook();
}
// Lorebook and profile work can have a connection of its own, so nothing waits for it.
async function request(c, messages, signal, background=false) {
    const {budget=8192}=settings(), profile=target(background), channel=channelOf(settings(),profile);
    if (channel) return sendChannel(c,channel,messages,signal);
    if (profile?.startsWith(PREFIX)) throw Error('Select an available Director connection in Settings. The channel is gone.');
    const params={stream:false,signal,extractData:true,includePreset:false,includeInstruct:false};
    if (profile) {
        if (!c.extensionSettings.connectionManager?.profiles?.some(p=>p.id===profile)) throw Error('Select an available '+(background && settings().background?'background':'Director')+' profile in Settings.');
        return (await c.ConnectionManagerRequestService.sendRequest(profile,messages,budget,params))?.content;
    }
    // Use ST's isolated chat request service. No raw generation hooks, preset
    // history, summarizer callbacks, connection switching or fallback provider.
    if (c.mainApi!=='openai') throw Error('Select a Director connection profile in Settings for this API.');
    const service = c.ChatCompletionService;
    const payload = await service.presetToGeneratePayload({}, {}, {messages,model:c.getChatCompletionModel(),max_tokens:budget,stream:false});
    signal.throwIfAborted();
    return (await service.sendRequest(payload,true,signal))?.content;
}
function guide(d,pos,text,mode='adopt',hidden=false,slip) {
    // The end of a scene is something the Director read, so it goes with that very reply.
    const result=mode==='sceneOver' || (mode==='repair' && !text);
    (result?add:addSaid)(d.notes,pos,{id:uid(),text:String(text||'').trim().slice(0,GUIDE_MAX),mode,private:hidden,
        ...(slip?{slipKey:slip.key,slipAt:slip.at}:{})});
}
// An edit of the Director's reading stays in its ear for a few reviews.
const corrections=(d,pos)=>(d.corrections??[]).filter(x=>x.who===pos.who&&holds(x,new Set(pos.keys))&&(x.seen??0)<6).slice(-8);
async function run(kind, args={}, c=context(), mode='normal',incoming,limit=patience()) {
    if(c.groupId && c.characters.some(ch=>ch.shallow && c.groups.find(g=>g.id==c.groupId)?.members.includes(ch.avatar))){
        await c.unshallowGroupMembers(c.groupId);
        if(context().chatMetadata!==c.chatMetadata)return;
    }
    const pos=here(c), d=c.chatMetadata?.[KEY], planning=kind==='plan';
    if (!pos.available || !d?.enabled || (planning ? task || d.paused : chatJob)) return;
    // Book posts its backlog notice through /sendas when it blocks a generation.
    if (planning && c.chat.at(-1)?.extra?.bbs_internal_notice) return;
    let answered=false;
    const at=incoming?.at??pos.at;
    const r=reading(d,pos), controller=new AbortController();
    const job={controller,at,start:Date.now()};
    job.done=new Promise(resolve=>{job.finish=resolve;});
    if (planning) task=job;
    else chatJob=job;
    error=''; failed=null; refresh();
    const start=job.start, timeout=setTimeout(()=>controller.abort(),limit);
    const valid=()=>{
        const now=here();
        return now.available && (planning?task:chatJob)===job && pos.scope===now.scope && now.keys.includes(at) && pos.basis===now.basis &&
            context().chatMetadata?.[KEY]===d && d.enabled &&
            (!planning || (!d.paused && reading(d,now).note?.id===r.note?.id));
    };
    try {
        if ((planning||args.spoilers) && d.lore && !library.peek(d,pos)) {
            await syncBook();
            if (!valid()) return;
        }
        const book=readBook(c);
        if (planning) withNotes(d,pos);
        const input={...evidence(c,pos,book,lore),previous:r.latest?.state,...reviewContext(c,pos,d),
            archiveAvailable:(!!d.lore && !d.lore.left) || book?.text?.length>3650 || pos.cards.some(ch=>ch.note || ch.description.length>4000/pos.cards.length),
            genre:genreOf(d),decisions:d.decisions,tastes:d.tastes,
            experience:d.experience?.theme, experienceChanged:r.experienceChanged,
            suggestThemes:planning && !d.experience,
            personaChanged:r.personaChanged, viewFrom:r.viewFrom, messages:r.messages,
            guidance:r.note?.said||'',openGuidance:r.note?.open||'',lastCue:r.receipt?.cue||'',watching:mode==='watch',...args};
        delete input.tracker;
        if(planning) {
            // Feedback can be settled several replies after the slip. Only that take is excluded.
            input.slips=new Set(d.notes.filter(n=>n.mode==='repair' && n.text && pos.keys.includes(n.slipAt??n.at))
                .map(n=>parseInt(n.slipAt??n.at,10)-1));
            input.played=()=>playedReplies(c,pos,input.slips);
            input.activity=d.activity??3;
            // A replacement swipe can correct the original line at the same index.
            if(r.note?.repair) input.repairFrom=parseInt(r.note.repair.at,10)-(pos.keys.includes(r.note.repair.at)?0:1);
            input.hidden=hiddenState(c,pos,d);
            if(input.hidden)input.hidden.awaiting=input.hidden.sent!==undefined && input.scene.some(m=>!m.user && m.id===input.hidden.sent);
            if(r.note) input.served=d.receipts.some(x=>(x.note===r.note.id ||
                (input.activity>2 || x.note) && x.wish && x.wish===r.note.scene?.id ||
                input.activity>2 && d.frames.some(f=>f.id===x.frame && String(f.noteId).split('+').includes(r.note.scene?.id ?? r.note.id))) && pos.keys.includes(x.at) &&
                !d.frames.some(f=>f.state.uptake?.at===x.at && f.state.uptake.result==='unplayed' && pos.keys.includes(f.at)));
            // A cue can serve another thread. Only the story says whether the wish is over.
            const wish=r.note?.scene;
            input.nightPassed=!!wish && wish.at!==pos.at && overnight(r.frame?.state.storyTime,input.storyTime);
            if(input.activity>=4) input.answered=r.receipt
                ? Boolean(input.playerIntent || c.chat.slice(parseInt(r.receipt.at)).some(m=>m.is_user && !m.is_system))
                : Boolean(input.playerIntent || input.scene.some(m=>m.user));
            input.writerNotes=await writerNotes(c,pos,r.viewFrom);
            if(controller.signal.aborted || !valid())return;
        }
        Object.assign(input,planningCast(c,pos,r.frame?.state));
        if (planning) Object.assign(input,planningPeople(c,pos,d,r.latest?.state,args.playerIntent));
        const told=planning?corrections(d,pos):[];
        input.corrected=told.filter(x=>x.field!=='cue').map(x=>x.text);
        // A move turned down is about that move, never about its subject.
        input.turnedDown=told.filter(x=>x.field==='cue' && (x.ask==='another'?x.at===pos.at:(x.seen??0)<2)).slice(-3).map(x=>({move:x.cue,asked:x.ask==='another'?'another':'not now'}));
        input.unfollowed=d.gone;
        if((planning||args.spoilers)&&d.lore){
            input.canon=library.canon(c,pos,d,input.scene,r.frame?.state,{theme:[d.experience?.theme,r.note?.text].filter(Boolean).join(' '),people:personNames(d,pos)})??undefined;
            // Entries that were active last time are the same ones, read once is enough.
            const known=new Set(library.entries(pos,d).map(e=>e.content));
            if(input.canon)input.lore=input.lore.filter(text=>!known.has(text));
        }
        if(!planning)Object.assign(input,runSoFar(c,pos,d,book,args));
        const msgs=kind==='plan'?planMessages(input):chatMessages(input);
        lastSent={kind,when:Date.now(),messages:input.hidden?msgs.map((m,i)=>i?{...m,content:JSON.stringify({...JSON.parse(m.content),hidden:'Private premise omitted'})}:m):msgs};
        const aborted = new Promise((_,reject)=>controller.signal.addEventListener('abort',()=>reject(Error('Director request timed out.')), {once:true}));
        let found;
        let text=await Promise.race([request(c,msgs,controller.signal),aborted]);
        if (!valid()) return;
        if (!String(text??'').trim()) throw Error(EMPTY);
        if (kind==='plan') {
            if (input.archiveAvailable) {
                const recalled=consultation(text,book,pos.cards,library.peek(d,pos));
                if (recalled) {
                    found=recalled;
                    note('Private lookup · '+recalled.matches.length+' sources');
                    text=await Promise.race([request(c,planMessages({...input,recalled}),controller.signal),aborted]);
                    if (!valid()) return;
                }
            }
            // Refusals still count on Review now. Reuse them only for validation.
            if(input.rereading) input.offers=guestResponse(c,pos,d).offers;
            const state=respell(parsePlan(text,{...input,recalled:found}));
            if(state.secretProof) {
                markSecret(d,pos,state.secretProof);
                delete state.secretProof;
            }
            for(const x of told)x.seen=(x.seen??0)+1;
            // What was changed while this review ran is not in it yet.
            for(const x of corrections(d,pos))if(!told.includes(x)&&!x.seen)applyRethink(state,x);
            // What was taken out stays out, whatever the model wrote.
            for(const x of told)if(!x.drop&&(['thread','cue'].includes(x.field)||x.swaps?.every(([,to])=>!to)))applyRethink(state,x);
            letGo(state,d);
            if(state.withheld)note('Cue withheld · '+state.withheld);
            // A pitch belongs to the chooser, never to the next scene or to the lorebook.
            if(input.suggestThemes){
                const experience=d.experience??={theme:'',choices:[]};
                if(state.themeChoices?.length)experience.choices=state.themeChoices;
                else note('No new theme ideas returned. You can write your own.');
                delete state.themeChoices;
            }
            if(input.storyTime) state.storyTime=input.storyTime;
            let noteId=r.note?.id;
            if (state.repaired && r.note?.repair) {
                guide(d,pos,'','repair');
                noteId=reading(d,pos).note?.id;
                delete state.repaired;
            }
            if (state.sceneEnded && [r.note?.scene,r.note?.repair].some(n=>n && pos.at!==n.at)) {
                if(input.nightPassed) add(d.notes,pos,{id:uid(),mode:'scene',text:''});
                else guide(d,pos,'','sceneOver');
                noteId=reading(d,pos).note?.id;
            }
            // A review that used a new player's line expires on editing that line.
            remember(d,incoming??pos,{id:uid(),basis:pos.basis,state,noteId,mode,activity:input.activity,
                // Any reading made before the player's next line is provisional, however it was started.
                afterReply:!incoming});
            if(state.feedback)advice(d,incoming??pos,'slip',state.feedback);
        } else {
            const reply=parseChat(text);
            // Talking changes nothing. The player applies an idea, or does not.
            answered=true;
            addSaid(d.messages,pos,{id:uid(),user:args.text,answer:reply.answer,idea:reply.idea,action:reply.action,...(reply.entries?{entries:reply.entries}:{}),private:!!args.spoilers},48);
            if(reply.taste && !d.tastes?.includes(reply.taste))d.tastes=[...(d.tastes??[]),reply.taste].slice(-8);
        }
        note(kind+' · '+Math.round((Date.now()-start)/100)/10+' s · '+(input.scene.length)+' messages · '+bookStatus);
        c.saveMetadataDebounced();
        if (planning) setTimeout(()=>void afterReview(),0);
    } catch (e) {
        if (valid()) {
            error=why(e,'The Director could not finish.');
            // A private question goes back into its box instead.
            failed=planning?()=>run('plan'):null;
            note(kind+' · failed');
        }
    } finally {
        clearTimeout(timeout);
        if (task===job) task=null;
        if (chatJob===job) chatJob=null;
        job.finish(); refresh();
    }
    return answered;
}
// Asked for by hand. Nothing else waits for it and it changes nothing in the story.
async function ideas() {
    const c=context(),pos=here(c),d=c.chatMetadata?.[KEY];
    // Also before the Director is on. That is when a player needs them most.
    if (ideaJob || !pos.available || !d || d.paused) return;
    const controller=new AbortController(), limit=patience(), start=Date.now();
    let late=false;
    const timer=setTimeout(()=>{late=true;controller.abort();},limit);
    ideaJob=controller;ideaError='';refresh();
    const valid=()=>ideaJob===controller && here().scope===pos.scope && context().chatMetadata?.[KEY]===d;
    try {
        if (c.groupId) await c.unshallowGroupMembers?.(c.groupId);
        if (!valid()) return;
        const given=d.experience?.choices??[], now=context();
        const messages=ideasRequest(now,here(now),{genre:genreOf(d),experience:d.experience?.theme,tastes:d.tastes,given,gone:d.gone,earlier:earlierStory(now).slice(-2500)});
        const stopped=new Promise((_,reject)=>controller.signal.addEventListener('abort',()=>reject(Error('stopped')),{once:true}));
        const text=await Promise.race([request(now,messages,controller.signal),stopped]);
        if (!valid()) return;
        const found=readIdeas(text,given);
        if (found.length) {
            (d.experience??={theme:'',choices:[]}).choices=found;
            note('Ideas · '+found.length+' · '+Math.round((Date.now()-start)/1000)+' s');
            c.saveMetadataDebounced();
        } else ideaError=String(text??'').trim() ? 'The model answered, but not with ideas that could be read. Try again.' :
            'The model sent back an empty answer. It may have used its whole response budget for thinking. Raise the budget in Settings, or try again.';
    } catch (e) {
        if (valid()) ideaError=late ? 'No ideas came within '+Math.round(limit/60000)+' minutes, the model was still thinking. Try again, or choose another Director connection in Settings.' :
            why(e,'No ideas came.');
        if (ideaError && !error) failed=ideas;
    } finally {
        clearTimeout(timer);
        if (ideaError) note('Ideas · failed');
        if (ideaJob===controller) ideaJob=null;
        refresh();
    }
}
/** The refresh button: stops whatever is running, then starts it anew, or what failed last. */
async function unstick(c,pos,d) {
    const again=[], was=failed;
    // A turn SillyTavern no longer knows of would block every later one.
    if (activeGeneration && !isGenerating() && !task) activeGeneration=false;
    if (!activeGeneration) watching=null;
    // A reply on its way goes on without the Director. The next message brings a new review.
    if (task && !activeGeneration) again.push(()=>run('plan'));
    if (worldJob) again.push(()=>writeWorld(true));
    if (bookJob) again.push(()=>chronicle(true));
    if (profileJob) again.push(()=>fillProfiles(true));
    if (loreJob) again.push(()=>compareLore(true));
    if (ideaJob) again.push(ideas);
    const waited=!!task && activeGeneration, asked=!!chatJob, stopped=again.length>0 || waited || asked;
    cancel();
    for (const job of [ideaJob,worldJob,bookJob,profileJob,loreJob]) job?.abort();
    ideaJob=worldJob=bookJob=profileJob=loreJob=null;
    profileWait=loreWait=bookWait=0;failed=null;error='';ideaError='';
    if (!again.length && was) again.push(was);
    note('Refreshed'+(stopped?' · something was running':was?' · tried again':''));
    refresh();
    if (d.enabled) await syncBook(true);
    if (context().chatMetadata?.[KEY]!==d) return;
    if (!stopped && !was && d.enabled && !d.paused) {
        if (!activeGeneration && reviewReason(context(),here(),d)) again.push(()=>run('plan'));
        else void afterReview();
    }
    for (const start of again) void start();
    return {text:waited?'Stopped. The reply goes on without the Director.':again.length?(stopped?'Stopped and started again.':was?'Trying again.':'Reading the new part of the story.'):asked?'Stopped. Your question is back in the box.':
        !d.enabled?'The Director is off, so nothing was running.':d.paused?'The Director is paused, so nothing was running.':'Nothing was stuck.'};
}
async function afterReview(){
    await fillProfiles();
    await writeWorld();
    await chronicle();
    await compareLore();
}
// What the private conversation can look back on.
function runSoFar(c,pos,d,book,{about,spoilers}) {
    // Without spoilers the Director gets no more than the window shows.
    const hidden='hidden, it can hold spoilers', veiled=x=>x.secret&&!spoilers;
    const people=profiles(d,pos),played=(d.lore?.changes??[]).filter(ch=>ch.by==='story'&&!ch.cast&&!ch.undone&&pos.keys.includes(ch.at)&&
        // New words in an entry were played in front of the player. A rewritten entry holds its old text as well.
        (spoilers||!HIDDEN(d.lore,ch.uid)||(ch.op==='edit'&&!ch.memory)));
    return {history:!reading(d,pos).viewFrom&&book?.text?book.text.slice(-6000):undefined,
        world:played.slice(-10).map(ch=>ch.title+' · '+(ch.op==='add'?ch.entry.content:ch.op==='edit'?ch.put:ch.op==='set'?ch.fields.content??(ch.fields.constant?'matters in every scene now':'matters only when named now'):ch.op==='off'?'gone or over':'back')).map(t=>t.slice(0,220)),
        growth:[...people].filter(([,p])=>p.change?.value).map(([n,p])=>n+' · '+p.change.value).slice(0,8),
        notice:about?notices(d,pos,openConflicts(d,pos)).filter(x=>x.key===about).map(x=>({title:veiled(x)&&x.kind==='ask'?'An entry of the player':x.title,...(x.content?{says:x.content}:{}),...(x.change&&!veiled(x)?{change:x.change.entry?.content??x.change.put??''}:{}),...(x.parts?{differences:x.parts.map(p=>({field:p.label,cast:p.cast,lorebook:spoilers?p.quote:hidden}))}:{}),
            choices:x.parts?['Keep Cast and change the entry','Use the lorebook’s version in Cast','Both are fine']:x.choices.map(([,label])=>label),ifIgnored:x.holds??'Cast counts.'}))[0]:undefined};
}
// ---- The world: a starter for bare cards, then what the story changes.
const earlierStory=c=>readBook(c)?.text||'';
const apart=()=>!task||!!settings().background;
function late(controller){return new Promise((_,reject)=>controller.signal.addEventListener('abort',()=>reject(Error('timed out')),{once:true}));}
/** After a reset, the story so far is written into the lorebook in one go, from BaiBai Book's memory
    and the newest reply. Without a memory it grows the usual way. */
async function rebuild(force=false) {
    const c=context(),pos=here(c),d=c.chatMetadata?.[KEY];
    if(worldJob||!pos.available||!d?.enabled||d.paused||!d.lore?.rebuild||d.lore.left)return;
    if(!force&&bookWait>0){bookWait--;return;}
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),patience());
    worldJob=controller;refresh();
    const valid=()=>worldJob===controller&&here().scope===pos.scope&&context().chatMetadata?.[KEY]===d&&d.enabled&&!d.paused;
    try{
        const book=await library.sync(c,pos);
        if(!valid()||!book)return;
        const memory=storyMemory(c);
        if(!memory){
            await library.change(c,pos,lore=>{lore.rebuild=false;});
            d.loreNews='BaiBai Book has no memory of this chat yet, so the lorebook grows with the story again.';
            return;
        }
        memory.length=c.chat.length;
        const people=personNames(d,pos);
        const text=await Promise.race([request(c,memoryRequest(c,pos,book,{genre:genreOf(d),memory,people,lore:d.lore,personal:library.personal(d)}),controller.signal),late(controller)]);
        if(!valid())return;
        const live=context();
        let sum={};
        await library.change(live,here(live),(lore,now,at)=>{
            sum=applyMemory(at,lore,now,text,{id:uid,people,memory,personal:library.personal(d)});
            lore.rebuild=false;
            // Nothing at all to go on leaves a bare card to its starter world.
            lore.starter=Object.values(now.entries).some(e=>!e.dv3?.cast);
        });
        const told=[[sum.rewritten,'rewritten'],[sum.added,'new'],[sum.levels,'with a new activity'],[sum.off,'switched off']].filter(([n])=>n).map(([n,t])=>n+' '+t).join(', ')||'everything still held';
        d.loreNews='Written from memory · '+told;
        note('Lorebook · from memory · '+told);
        c.saveMetadataDebounced();
        compareSoon();
    }catch(e){
        if(worldJob===controller){bookWait=2;note('Lorebook · not written from memory this time');if(force){failed=()=>rebuild(true);error='The lorebook is reset, but writing it from memory did not work. '+why(e,'')+' It tries again after a coming reply, or press Try again.';}}
    }finally{
        clearTimeout(timer);
        if(worldJob===controller)worldJob=null;
        refresh();
    }
}
/** Written once, when the player has set the scene with a first message. */
async function writeWorld(force=false) {
    const c=context(),pos=here(c),d=c.chatMetadata?.[KEY];
    if(d?.lore?.rebuild)return rebuild(force);
    if(worldJob||!pos.available||!d?.enabled||d.paused||!d.lore||d.lore.left||(!force&&(d.lore.starter||!c.chat.some(m=>m.is_user))))return;
    if(!force&&bookWait>0){bookWait--;return;}
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),patience());
    worldJob=controller;if(force){d.owedStart=true;refresh();}
    const valid=()=>worldJob===controller&&here().scope===pos.scope&&context().chatMetadata?.[KEY]===d&&d.enabled&&!d.paused;
    try{
        const book=await library.sync(c,pos);
        if(!valid()||!book)return;
        const count=Object.values(book.entries).filter(e=>!e.disable && !e.dv3?.cast).length;
        if(!force&&count){
            // An author's lorebook is never added to unasked.
            await library.change(c,pos,lore=>{lore.starter=true;lore.thin=count<4;});
            return;
        }
        refresh();
        const messages=starterRequest(c,pos,{genre:genreOf(d),experience:d.experience?.theme,book,lore:d.lore,earlier:c.chat.length>8?earlierStory(c).slice(-3000):''});
        // This one is creative and happens once, so the Director's own model writes it.
        const text=await Promise.race([request(c,messages,controller.signal),late(controller)]);
        if(!valid())return;
        let made;
        const people=personNames(d,pos);
        await library.change(context(),here(),(lore,now)=>{made=applyStarter(lore,now,text,{id:uid,people,persona:pos.persona.name});lore.thin=false;});
        delete d.owedStart;
        if(made?.genre&&!d.genre?.text)d.genre={...d.genre,read:made.genre};
        d.loreNews=made?.count?'The Director wrote '+made.count+(made.count===1?' entry':' entries')+' about this world':'Essentials · nothing was missing';
        note('Lorebook · '+(made?.count??0)+' starter entries');
        c.saveMetadataDebounced();
    }catch(e){
        if(worldJob===controller){bookWait=2;note('Lorebook · no starter world this time');if(force){failed=()=>writeWorld(true);error=why(e,'The essentials could not be written.');}}
    }finally{
        clearTimeout(timer);
        if(worldJob===controller)worldJob=null;
        refresh();
    }
}
/** Small changes the story made to the world. truth is something the player just decided. */
async function chronicle(force=false,truth) {
    const c=context(),pos=here(c),d=c.chatMetadata?.[KEY];
    // What the player decided is written down before anything else, also after a pause or a failure.
    if(truth&&d)d.owedTruth=[...(d.owedTruth??[]).filter(t=>t!==truth),truth].slice(-4);
    const owed=d?.owedTruth??[];
    truth=owed.length?owed.join(' '):undefined;
    if(d?.lore?.rebuild&&!truth)return force?rebuild(true):undefined;
    if(bookJob||worldJob||!pos.available||!d?.enabled||d.paused||!d.lore||d.lore.left||(!force&&!apart()))return;
    if(!truth&&!chronicleDue(c,pos,d,force)){if(force){d.loreNews='Nothing new was played since the last update.';refresh();}return;}
    if(!force&&bookWait>0){bookWait--;return;}
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),patience(true));
    bookJob=controller;refresh();
    const valid=()=>bookJob===controller&&here().scope===pos.scope&&context().chatMetadata?.[KEY]===d&&d.enabled&&!d.paused;
    try{
        const book=await library.sync(c,pos);
        if(!valid()||!book)return;
        const history=earlierStory(c), messages=chronicleRequest(c,pos,d,book,{genre:genreOf(d),truth,history,personal:library.personal(d)});
        const text=await Promise.race([request(c,messages,controller.signal,true),late(controller)]);
        if(!valid())return;
        // The chat may have moved on. Quotes are checked against what stands now.
        const live=context(),people=personNames(d,pos);
        let done=[];
        const report={};
        await library.change(live,here(live),(lore,now,at)=>{done=applyChronicle(live,at,lore,now,text,{id:uid,people,truth,history,personal:library.personal(d),report});});
        d.owedTruth=(d.owedTruth??[]).filter(t=>!owed.includes(t));if(!d.owedTruth.length)delete d.owedTruth;
        const detail=Object.entries(report).map(([why,n])=>{
            if (why==='awaiting review'||why==='unchanged or skipped') return n+' '+why;
            const reason=why==='unverified quote'?'quote not found':why;
            return n+(n===1?' change':' changes')+' left out ('+reason+')';
        }).join(' · ');
        d.loreNews=[done.length?'Updated · '+[...new Set(done.map(x=>x.title))].slice(0,4).join(', '):'Read',
            detail||(!done.length?'no changes proposed':'')].filter(Boolean).join(' · ');
        note('Lorebook · '+done.length+' changes'+(detail?' · '+detail:''));
    }catch(e){
        if(bookJob===controller){bookWait=3;note('Lorebook · not updated this time');if(force){failed=()=>chronicle(true);error=why(e,'The lorebook could not be updated.');}}
    }finally{
        clearTimeout(timer);
        if(bookJob===controller)bookJob=null;
        refresh();
    }
}
// What BaiBai Book remembers of this chat, or null.
function storyMemory(c) {
    try {return globalThis.STBaiBaiBook?.getHistory ? remembered(globalThis.STBaiBaiBook,c) : null;} catch {return null;}
}
// Read only the original versions of attached entries. Campaign edits belong to play.
function originalCast(pos,d) {
    const entries=library.peek(d,pos)?.entries, parts=[];
    if (!entries) return parts;
    for (const {uid,dv3} of Object.values(entries)) {
        const source=dv3?.base;
        if (!source?.content || source.disable || originOf(d.lore,uid)!=='card') continue;
        const owners=ownersOf(d.lore,uid);
        const i=pos.people.findIndex(p=>owners.includes(p.avatar));
        if (i<0 && !owners.includes('chat')) continue;
        const index=Math.max(i,0);
        parts[index]=(parts[index]??'Original lorebook')+'\n'+(source.comment||source.key?.[0]||'')+' · '+source.content;
    }
    return parts;
}
// Profiles have their own small request, so a review is never larger or slower.
// A card is read once and reused in later chats. Failure waits for a few reviews.
async function fillProfiles(force=false) {
    let c=context();
    if (c.groupId && c.characters.some(ch=>ch.shallow && c.groups.find(g=>g.id==c.groupId)?.members.includes(ch.avatar))) {
        await c.unshallowGroupMembers(c.groupId);
        if (context().chatMetadata!==c.chatMetadata) return;
        c=context();
    }
    const pos=here(c), d=c.chatMetadata?.[KEY];
    if (profileJob || !pos.available || !d?.enabled || d.paused || (!force && settings().autoProfiles===false)) return;
    if (!force && profileWait>0) {profileWait--;return;}
    // Asking by hand also reads a card again whose note came back empty.
    const waiting=unread(d,pos), cards=pos.cards.map((_,i)=>i).filter(i=>waiting.includes(i) || (force && !cardNote(d,pos.people[i].avatar)));
    if (!cards.length && !updateDue(c,pos,d,force)) return;
    const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),patience(true));
    profileJob=controller;castNews='';refresh();
    const valid=()=>{const now=here();return profileJob===controller && now.scope===pos.scope && context().chatMetadata?.[KEY]===d && d.enabled && !d.paused;};
    const ask=messages=>Promise.race([request(c,messages,controller.signal,true),
        new Promise((_,reject)=>controller.signal.addEventListener('abort',()=>reject(Error('timed out')),{once:true}))]);
    try {
        if (cards.length) {
            // A reset reads local lore alongside the card. Never cache that in another chat.
            const originals=d.castReset?originalCast(pos,d):[];
            const cache=d.castReset?{}:(settings().profileCards??={});
            let count=0,asked=0;
            const keep=(i,read)=>{
                cache[cardKey(pos,i)]={people:read.people,note:read.note,used:Date.now()};
                applySeed(d,pos,i,read);count++;
            };
            const fresh=cards.filter(i=>{
                const known=!force && cache[cardKey(pos,i)];
                if (known?.people) keep(i,known);
                return !known?.people;
            });
            // Each finished card is kept, so a failure later on never costs it again.
            for (const unit of seedUnits(pos,fresh,originals)) {
                // A very large group is read over a few reviews.
                if (asked>=4) break;
                const texts=[];
                for (const messages of unit.requests) {texts.push(await ask(messages));asked++;}
                if (!valid()) return;
                for (const [i,read] of readSeed(texts,pos,unit.cards)) keep(i,read);
                c.saveMetadataDebounced();
            }
            for (const old of Object.keys(cache).sort((a,b)=>cache[b].used-cache[a].used).slice(40)) delete cache[old];
            c.saveSettingsDebounced();
            note('Profiles · '+count+(count===1?' card':' cards')+' read');
            if (force) castNews=count+(count===1?' card':' cards')+' read.';
        }
        // Asked by hand, the people of the story follow right after the cards.
        if (cards.length ? force && updateDue(c,pos,d,true) : true) {
            const described=d.castReset?[]:library.entries(pos,d), job={};
            let memory=storyMemory(c);
            if (memory && d.castReset) {
                const nodes=memory.nodes.filter(n=>n.floorStart>=d.castReset.from && n.floorEnd<c.chat.length);
                memory=nodes.length?{nodes,history:nodes.map(n=>n.text).join('\n')}:null;
            }
            const text=await ask(updateRequest(c,pos,d,described,memory,force,job));
            if (!valid()) return;
            // The chat may have moved on. Quotes are checked against what stands now.
            const live=context();
            const count=applyUpdate(live,here(live),d,text,described,memory,job);
            note('Profiles · '+count+' updates');
            if (force) castNews=count?count+(count===1?' detail':' details')+' filled in or updated.':'Read. Nothing new was found.';
        }
        c.saveMetadataDebounced();
        if (valid() && d.lore && !d.lore.left) await syncBook();
    } catch (e) {
        if (profileJob===controller) {profileWait=3;note('Profiles · not updated this time');if (force) {failed=()=>fillProfiles(true);error=why(e,'The profiles could not be filled.');}}
    } finally {
        clearTimeout(timer);
        if (profileJob===controller) profileJob=null;
        refresh();
    }
}
// Compares the lorebook with the Cast tab, only for people where either changed.
function compareSoon() {
    clearTimeout(loreTimer);
    loreTimer=setTimeout(()=>void compareLore(),5000);
    loreTimer.unref?.();
}
async function compareLore(force=false) {
    const c=context(), pos=here(c), d=c.chatMetadata?.[KEY];
    if (loreJob || !pos.available || !d?.enabled || d.paused || (!force && settings().autoProfiles===false)) return;
    if ((!apart() || profileJob || working) && !force) return;
    if (!force && loreWait>0) {loreWait--;return;}
    const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),patience(true));
    loreJob=controller;
    const valid=()=>loreJob===controller && here().scope===pos.scope && context().chatMetadata?.[KEY]===d && d.enabled && !d.paused;
    try {
        await library.sync(c,pos);
        const due=valid() ? conflictsDue(d,pos,library.entries(pos,d,true),force) : [];
        if (!valid() || !due.length) {if (force && valid()) d.compared='Nothing to compare yet. No entry names anyone with a profile.';return;}
        refresh();
        const fresh=[];
        // A large lorebook is compared over a few reviews.
        for (let rest=due,asked=0;rest.length && asked<2;asked++) {
            const batch=conflictRequest(rest);
            const text=await Promise.race([request(c,batch.messages,controller.signal,true),
                new Promise((_,reject)=>controller.signal.addEventListener('abort',()=>reject(Error('timed out')),{once:true}))]);
            if (!valid()) return;
            fresh.push(...applyConflicts(d,batch,text));
            // Whoever has too many entries for one request goes on in the next.
            rest=rest.filter(p=>p.entries.length);
        }
        d.compared='Compared '+due.map(p=>p.name).slice(0,6).join(', ')+(due.length>6?' and others':'')+' · '+(fresh.length||'no')+' new'+(fresh.length===1?' difference':' differences');
        note('Lorebook · '+fresh.length+' differences from Cast');
        c.saveMetadataDebounced();
        if (fresh.length) globalThis.toastr?.info('The lorebook and Cast disagree about '+[...new Set(fresh.map(x=>x.name))].join(', ')+'. Open Feedback to choose.','Director V3',{escapeHtml:true});
    } catch (e) {
        if (loreJob===controller) {loreWait=3;note('Lorebook · not compared this time');if (force) {failed=()=>compareLore(true);error=why(e,'The lorebook could not be compared.');}}
    } finally {
        clearTimeout(timer);
        if (loreJob===controller) loreJob=null;
        refresh();
    }
}
async function watch(c,pos,d) {
    if (!d.enabled || d.paused || watching || task || activeGeneration || isGenerating()) return;
    const warn=report;
    if (!c.chat.length || !pos.speakers.length) return warn('Open a scene with an available speaker.');
    if (document.querySelector('#send_textarea')?.value || hasPendingFileAttachment())
        return warn('Keep the main message box empty for Watch. Your draft is still there.');
    if (c.onlineStatus==='no_connection') return warn('Connect the speaking model to watch a scene.');
    const ticket=watching={scope:pos.scope,at:pos.at};
    error='';refresh();
    try {
        await c.generate('normal',{automatic_trigger:true});
        if (watching===ticket && here().at===ticket.at) warn('No reply arrived. Check the speaking connection or group settings.');
    } catch {
        if(watching===ticket) warn('The speaking turn stopped. Check the conversation before trying again.');
    } finally {
        if(watching===ticket){watching=null;refresh();}
    }
}
/** Channels belong to the user, not to a chat. Testing and listing work before saving. */
async function channel({do:what,channel:raw},c) {
    const list=settings().channels??=[], ch=tidyChannel(raw), limited=async(seconds,work)=>{
        const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),seconds*1000);
        try {return await work(controller.signal);}
        catch (e) {throw controller.signal.aborted ? Error('No answer within '+seconds+' seconds.') : e;}
        finally {clearTimeout(timer);}
    };
    if (what==='test') return limited(ch.timeout,signal=>checkChannel(c,ch,signal));
    if (what==='models') return limited(30,signal=>channelModels(c,ch,signal));
    const at=list.findIndex(x=>x.id===ch.id);
    if (what==='save') {
        if (at>=0) list[at]=ch;
        else list.push(Object.assign(ch,{id:uid()}));
    }
    if (what==='delete' && at>=0) {
        list.splice(at,1);
        if (settings().profile===PREFIX+ch.id) {cancel();settings().profile='';}
        if (settings().background===PREFIX+ch.id) settings().background='';
    }
    error='';c.saveSettingsDebounced();refresh();
}
// The parts of a reading that taking something out can change.
const HELD=['reason','approach','pace','plans','owed','owedFor','parallel','loose','retired','wants','cue','speaker','actor','move','watch','yours'];
const pick=(state,keys)=>({of:state,kept:structuredClone(Object.fromEntries(keys.map(k=>[k,state[k]])))});
const putBack=({of,kept})=>{for (const [k,old] of Object.entries(kept)) if (old===undefined) delete of[k];else of[k]=old;};
async function action(name,value) {
    const c=context(), pos=here(c);
    if(name==='protectPlayer'){
        settings().protectPlayer=!!value;c.saveSettingsDebounced();refresh();return;
    }
    if (name==='autoProfiles') {
        settings().autoProfiles=!!value;c.saveSettingsDebounced();refresh();return;
    }
    if (name==='background') {
        settings().background=value;c.saveSettingsDebounced();refresh();return;
    }
    if (name==='channel') return channel(value,c);
    if (name==='prompt') {
        const s=settings(), before=s.prompts;
        s.prompts=keepPrompt(before,value.id,value.text);
        c.saveSettingsDebounced();refresh();
        return {text:value.text?'Saved. It counts from the next request.':'The original is back.',undo:()=>{
            const back={...s.prompts};
            if (before?.[value.id]) back[value.id]=before[value.id];else delete back[value.id];
            s.prompts=back;c.saveSettingsDebounced();refresh();
        }};
    }
    if (name==='profile' || name==='budget') {
        cancel(); settings()[name]=name==='profile'?value:Math.min(65536,Math.max(512,Number(value)||8192));
        c.saveSettingsDebounced(); error=''; refresh(); return;
    }
    if (!pos.available) {refresh();return;}
    const d=record(c);
    trimBranch(d,pos,c.chatMetadata.integrity||c.getCurrentChatId());
    if(name==='hidden'){
        if(activeGeneration || watching)return;
        if(value==='clear')delete d.hidden;
        else if(value==='reveal' || value==='cancel') {
            if(!d.hidden || hiddenState(c,pos,d).shown)return;
            d.hidden.manual=value==='reveal';
            d.hidden.order=uid();
        } else {
            const text=String(value?.text||'').trim();
            if(!text || /[<>{}]/.test(text) || text.length>500 || text===d.hidden?.text)return refresh();
            d.hidden={id:uid(),text,order:uid()};
        }
        cancel('plan');c.saveMetadataDebounced();refresh();return;
    }
    if(name==='activity'){
        const level=Number(value);
        if(![1,2,3,4,5].includes(level) || level===(d.activity??3) || activeGeneration)return refresh();
        d.activity=level;
        c.saveMetadataDebounced();refresh();return;
    }
    if(['role','mode','presence','checkDraft'].includes(name))return manage(name,value,c,pos,d);
    if (name==='decide') return decide(value,c,pos,d);
    if (name==='lorebook') return lorebook(value,c,pos,d);
    if (name==='startOver') return startOver(value,c,pos,d);
    if (name==='unstick') return unstick(c,pos,d);
    if (name==='person' && ['join','split'].includes(value.do)) {
        const from=String(value.name??''), into=String(value.into??''), before=structuredClone(Object.fromEntries(CAST.map(k=>[k,d[k]])));
        if (!(value.do==='join' ? joinPeople(d,pos,from,into) : splitPerson(d,from))) return refresh();
        const state=reading(d,pos).latest?.state, held=state && pick(state,Object.keys(state));
        respell(state);
        castNews='';compareSoon();c.saveMetadataDebounced();await syncBook();refresh();
        return {text:value.do==='join' ? from+' and '+into+' are one person now.' : from+' is someone else again.',undo:()=>{
            for (const k of ['same','conflicts','loreChecked']) if (before[k]===undefined) delete d[k];else d[k]=before[k];
            if (held && reading(d,pos).latest?.state===held.of) putBack(held);
            c.saveMetadataDebounced();refresh();void syncBook();
        }};
    }
    if (name==='person') {
        const to=String(value.name??'');
        let held;
        const done=value.do==='add' ? addPerson(d,pos,to) : value.do==='back' ? bringBack(d,to) : removePerson(d,to);
        if (done) {
            // The Director's present reading lets go of them as well.
            const state=reading(d,pos).latest?.state;
            if (state && value.do==='remove') {held=pick(state,HELD);letGo(state,d);}
            castNews='';
            compareSoon();c.saveMetadataDebounced();await syncBook();
        }
        refresh();
        return done && value.do==='remove' ? {text:to+' is out of Cast.',undo:async()=>{
            // Unless a new reading came in between.
            const state=reading(d,pos).latest?.state;
            if (held && state===held.of) putBack(held);
            await action('person',{do:'back',name:to});
        }} : done;
    }
    if (name==='drop') {
        const state=reading(d,pos).frame?.state, plan=value.what==='plan' && state?.plans?.find(p=>p.title===value.title);
        const fix=['cue','another'].includes(value.what) ? state?.cue && {field:'cue',cue:state.cue,ask:value.what==='another'?'another':'drop',text:'The move “'+state.cue+'”'} :
            value.what==='thread' ? state?.parallel?.thread && {field:'thread',thread:state.parallel.thread,text:'The background thread “'+state.parallel.thread+'” is not wanted. It is over, start a different one'} :
            value.what==='owed' ? state?.owed?.includes(value.title) && {field:'owed',swaps:[[value.title,'']],text:'“'+value.title+'” is settled, never return to it'} :
            plan && {field:'threads',drop:{title:plan.title,opening:plan.opening??''},swaps:[[value.title,'']],text:'The plan “'+value.title+'” is not wanted, drop it'};
        if (!fix) return refresh();
        const before=pick(state,HELD);
        applyRethink(state,fix);
        // The next move goes with the plan it came from.
        if (plan && partOf(state.cue,plan,pos)) dropCue(state);
        if (plan && partOf(state.watch?.cue,plan,pos)) delete state.watch;
        addSaid(d.corrections??=[],pos,fix,16);c.saveMetadataDebounced();refresh();
        if (value.what==='another') {void run('plan');return {text:'The Director looks for another way to do it.'};}
        return {text:fix.field==='cue'?'Not now. The cast plays on by itself.':'“'+value.title+'” is dropped.',undo:()=>{
            putBack(before);
            d.corrections=(d.corrections??[]).filter(x=>x.text!==fix.text);c.saveMetadataDebounced();refresh();
        }};
    }
    if (name==='recue') {
        // The player's own move. It goes into the next reply as it is.
        const state=reading(d,pos).frame?.state, text=String(value??'').replace(/[{}]/g,'').replace(/\s+/g,' ').trim().slice(0,400);
        if (!state || !text) return refresh();
        const before=pick(state,HELD), old=state.speaker;
        dropCue(state);delete state.watch;
        // Whoever the new words name acts, by the whole name. Anna is not Annabel.
        const names=personNames(d,pos).filter(n=>n!==pos.persona.name), away=n=>state.participants?.some(m=>m.name===n && m.presence==='away');
        const named=names.map(n=>({n,at:text.search(finder(n,names))})).filter(x=>x.at>=0 && !away(x.n)).sort((a,b)=>a.at-b.at || b.n.length-a.n.length);
        const card=planningPeople(c,pos,d,state).voices??{}, plays=n=>pos.speakers.includes(n) ? n : pos.speakers.includes(card[n]) ? card[n] : '';
        const speaker=named.map(x=>plays(x.n)).find(Boolean) || (pos.speakers.includes(old) ? old : pos.speakers[0]) || '', who=named[0]?.at===0 ? named[0].n : '';
        Object.assign(state,{cue:text,speaker,yours:true,approach:'initiative',pace:'space',...(who && who!==speaker?{actor:who}:{})});
        c.saveMetadataDebounced();refresh();
        return {text:'Your move goes into the next reply.',undo:()=>{putBack(before);c.saveMetadataDebounced();refresh();}};
    }
    if (name==='unsettle') {
        const back=reopen(d,value);
        c.saveMetadataDebounced();refresh();
        return {text:'Forgotten. It is open again.',undo:()=>{back();c.saveMetadataDebounced();refresh();}};
    }
    if (name==='unsay') {
        const at=d.messages.findIndex(x=>x.id===value), [gone]=at<0?[]:d.messages.splice(at,1);
        if (!gone) return refresh();
        c.saveMetadataDebounced();refresh();
        return {text:'Deleted from the private chat.',undo:()=>{
            // Only this one comes back. An answer that arrived since stays.
            if (!d.messages.some(x=>x.id===gone.id)) d.messages.splice(Math.min(at,d.messages.length),0,gone);
            c.saveMetadataDebounced();refresh();
        }};
    }
    if (name==='forget') {d.tastes=(d.tastes??[]).filter(t=>t!==value);c.saveMetadataDebounced();refresh();return;}
    if (name==='genre') {
        const text=String(value??'').replace(/\s+/g,' ').trim().slice(0,GENRE_MAX);
        d.genre={...d.genre,text};
        c.saveMetadataDebounced();refresh();return;
    }
    if (name==='apply') {
        const m=d.messages.find(x=>x.id===value.id), text=String(value.text??'').trim();
        if (m?.action==='entry') return keepEntry(m,value,c,pos,d);
        if (!m || m.applied || (!text && !['withdraw','essentials'].includes(m.action))) return;
        if (m.action==='experience' && activeGeneration) return report('The Experience can be changed once the reply is finished.');
        if (m.action==='essentials') {
            const wait=loreWaits(d);
            if (wait) return report(wait);
            m.applied=true;c.saveMetadataDebounced();
            if (!d.lore) await syncBook(true);
            return writeWorld(true);
        }
        m.applied=true;
        // What counts is what the player made of it.
        if (text) m.idea=text.slice(0,m.action==='experience'?EXPERIENCE_MAX:m.action==='genre'?GENRE_MAX:GUIDE_MAX);
        if (m.action==='genre' || m.action==='experience') return action(m.action,text);
        if (m.action==='correct') {
            // About the reading, so it corrects that. An order would be something to carry out.
            const fix={id:uid(),field:'reading',text:m.idea};
            addSaid(d.corrections??=[],pos,fix,16);c.saveMetadataDebounced();refresh();
            return {text:'The Director corrects this before the next reply.',undo:()=>{
                d.corrections=(d.corrections??[]).filter(x=>x.id!==fix.id);m.applied=false;c.saveMetadataDebounced();refresh();
            }};
        }
        value={text,private:m.private,mode:m.action==='withdraw'?'withdraw':m.action==='scene'?'scene':'adopt'};
        name='guide';
    }
    if (name==='fillProfiles') {error='';return fillProfiles(true).then(()=>compareLore());}
    if (name==='compareLore') {error='';return compareLore(true);}
    if (name==='rethink') {
        const state=reading(d,pos).frame?.state;
        error='';
        if (!state) return report('The Director has no reading of this scene yet. Press Review now on the Scene tab first.');
        else {
            const fix=rethink(castList(c,pos,d,state).find(p=>p.name===value.name),value);
            if (fix) {applyRethink(state,fix);addSaid(d.corrections??=[],pos,fix,16);c.saveMetadataDebounced();}
        }
        refresh();return;
    }
    if (name==='know') {
        const people=castList(c,pos,d,reading(d,pos).frame?.state).filter(p=>p.group!=='you').map(p=>p.name);
        if (amendKnown(c,pos,d,people,value)) c.saveMetadataDebounced();
        refresh();return;
    }
    if (name==='amend' || name==='amendNote' || name==='undoProfile') {
        if (name==='amend' ? amend(d,pos,value,c) : name==='amendNote' ? amendNote(d,value) : undoProfile(d,value)) {
            c.saveMetadataDebounced();
            if (name!=='amendNote') {await syncBook();compareSoon();}
        }
        refresh();return;
    }
    if (name==='watch') return watch(c,pos,d);
    if (name==='ask' && value.text?.trim()) return run('chat',{text:value.text.slice(0,QUESTION_MAX),spoilers:value.spoilers===true,about:value.about});
    if (name==='prepare') return run('plan');
    if (name==='themes') return ideas();
    if (name==='experience') {
        if (activeGeneration) return report('The Experience can be changed once the reply is finished.');
        // A review on the way still has the old experience. The next turn brings a new one.
        cancel('plan');
        const choice=d.experience??={theme:'',choices:[]};
        const theme=String(value??'').trim().slice(0,EXPERIENCE_MAX);
        if (choice.theme!==theme) {
            choice.theme=theme;
            choice.id=uid();
            pending=null;
            clearPrompt();
        }
        c.saveMetadataDebounced();
        refresh();
        return;
    }
    if (name==='dismiss') {error='';failed=null;refresh();return;}
    if (name==='skip') {cancel('plan'); refresh();return;}
    if (name==='cancel') {cancel('chat'); refresh();return;}
    cancel(); clearPrompt(); pending=null; error='';
    if (name==='enable') { d.enabled=!!value; d.paused=false; }
    if (name==='pause') d.paused=!!value;
    if (!d.enabled || d.paused) {
        // Nothing goes on in the background. What the player decided is done after Resume.
        for (const job of [ideaJob,worldJob,bookJob,profileJob,loreJob]) job?.abort();
        ideaJob=worldJob=bookJob=profileJob=loreJob=null;
    } else if ((d.owedTruth?.length || d.owedStart) && (name==='pause' || name==='enable')) setTimeout(async()=>{
        if (d.owedStart) await writeWorld(true);
        if (d.owedTruth?.length) await chronicle(true);
    },0);
    // Its own lorebook is there before the first review reads it.
    if (name==='enable'&&value) {c.saveMetadataDebounced();await syncBook(true);}
    if (name==='guide') guide(d,pos,value?.mode==='withdraw' ? '' : value?.text ?? value,value?.mode||'adopt',!!value?.private);
    c.saveMetadataDebounced(); refresh();
    if (name==='enable' && value && reviewReason(c,pos,d)) return run('plan');
}

// Reserve a separate fallback in ST's normal prompt budget. World Info can
// drop individual entries after loading them. Only remove text at the final hook.
function stageCast(c,pos,d,state,cue,active) {
    const {line,cards,selected}=castBaseline(c,pos,d,state,{cue,speaker:c.characters[c.characterId]?.avatar});
    const show=(inBook,activated)=>{
        const group=active && sceneContext(c,pos,state,cards,inBook,!!cue);
        // Bound spare copies only. A person already cut for budget still needs the regular fallback.
        let spare=1300;
        const lines=[];
        if (inBook) for (const p of selected.values()) {
            if (!p.fallback) continue;
            if (activated?.has(p.uid)) {
                if (p.fallback.length+1>spare) continue;
                spare-=p.fallback.length+1;
            }
            lines.push(p.fallback);
        }
        const backup=inBook ? lines.join('\n') : line;
        const rules=inBook && selected.size ? '[Use the given pronouns. Keep played facts about clothing, wounds and mood. Each person knows only what they learned. A profile brings nobody into the scene.]' : '';
        const text=[rules,backup,group].filter(Boolean).join('\n');
        c.setExtensionPrompt(promptKey+'_cast',text,text?types.IN_CHAT:types.NONE,1,false,roles.SYSTEM,
            ()=>!v2Active() && here().scope===pos.scope && context().chatMetadata?.[KEY]===d);
    };
    writerCast={selected,show,scope:pos.scope,data:d};
    show(false);
}
globalThis.storyDirectorV3Intercept = async (_chat,_size,_abort,type) => {
    pending=null; clearPrompt();
    const live=context(), d=live.chatMetadata?.[KEY];
    if (v2Active()) return;
    if (!d || !['normal','group_chat','regenerate','swipe','continue',undefined,''].includes(type)) return;
    const {castChat,settled}=generationScene(live,type);
    const c={...live,chat:castChat}, before={...live,chat:settled};
    if (c.extensionPrompts.narrator_director_brief?.value) return;
    const pos=here(c), anchor=here(before);
    settledKeys=['swipe','regenerate'].includes(type) ? {scope:pos.scope,keys:pos.keys} : null;
    const batch=pos.group && is_group_generating ? group_generation_id : null;
    const first=!turns.continuing && (batch==null || round!==batch);
    round=batch;
    if (d.enabled && !d.paused) await syncBook(true);
    else if (d.lore && !library.peek(d,pos)) await syncBook();
    if (context().chatMetadata?.[KEY]!==d || here().scope!==pos.scope) return;
    // Whoever speaks later in a group round, or goes on writing, still answers that same line.
    const steers=directs(c,stageNames(d,pos),c.chat.at(-1)?.is_user || first && type!=='continue' ? c.chat.at(-1) : c.chat.findLast(m=>m.is_user));
    if (!d.enabled || d.paused) {
        // Without the Director the play goes on as it is. The lorebook stays the chat's
        // own, people stay who they became, and the player's Genre and Experience still count.
        // None of it needs a model.
        if (pos.available) stageCast(c,pos,d,reading(d,pos).frame?.state,'',false);
        const line=(steers?[DIRECTED]:[genrePrompt(genreOf(d)),experiencePrompt(d.experience?.theme)]).filter(Boolean).join('\n');
        if (line && pos.available) c.setExtensionPrompt(promptKey,line,types.IN_CHAT,1,false,roles.SYSTEM,()=>!v2Active() && here().scope===pos.scope);
        return;
    }
    // Beside the first review, so the opening is settled and nobody waits for it.
    if (d.lore && !d.lore.starter && !d.lore.left) void writeWorld();
    let mode=watching?.scope===pos.scope && watching.at===pos.at?'watch':type==='continue'?'continue':'normal';
    // Another version of a reply is not read again, unless the player gave new guidance for it.
    const again=['swipe','regenerate'].includes(type), {frame:read,note:said}=reading(d,pos);
    // They wrote what happens, so there is nothing to plan before it is played.
    if (steers) note('You directed this reply, so the Director stepped aside');
    else if (first && (!again || (read && read.noteId!==said?.id))) {
        const reason=again?'New guidance for another version':reviewReason(before,anchor,d,mode);
        // A review of a reply that was since edited or swiped can only be discarded.
        if (task && task.at!==anchor.at) cancel('plan');
        if (task) await held(task);
        else if (reason) {
            note('Before reply · '+reason);
            const line=castChat.length>settled.length && castChat.at(-1);
            const intent=line&&!line.is_system?String(line.mes||'').trim():'';
            await run('plan',intent?{playerIntent:intent}:{},before,mode,intent?pos:null,Math.min(HOLD,patience()));
        }
    }
    // ST activates lore after interception. Keep the previous exchange's
    // entries through this reading, then start collecting the next set.
    lore=[];
    const now=here();
    if (!now.available || now.scope!==pos.scope || now.basis!==pos.basis || !now.keys.includes(pos.at) ||
        !d.enabled || d.paused || context().chatMetadata?.[KEY]!==d || c.extensionPrompts.narrator_director_brief?.value) return;
    const frameNow=reading(d,pos).frame;
    const state=frameNow?.state;
    const base=frameNow?.at===pos.at?pos:anchor;
    const direction=frameNow?.at===base.at&&!steers&&!holdPreview(c,frameNow)&&activityMatches(d,frameNow)?state:{participants:state?.participants};
    const routed=batch!=null&&type==='normal'?turns.draft(c,pos,direction,mode,base,_abort):null;
    if(routed?.skip)return;
    mode=routed?.mode||mode;
    for(const id of openingIds(c,pos)){
        const original=c.chat[id];
        const i=_chat.findIndex(m=>m.original_avatar===original.original_avatar && m.mes===original.mes);
        if(i>=0)_chat.splice(i,1);
    }
    const roundAnchor=type==='swipe'?swipeAnchor(pos,d,frameNow,live.chat.at(-1)):routed?.anchor;
    let frame=steers?null:playable(c,pos,d,mode,roundAnchor);
    const secret=!steers && mode!=='continue' && hiddenState(c,pos,d);
    const manual=secret?.ready && first;
    const revealing=manual || (secret && !secret.shown && frame?.state.release?.id===secret.id);
    if(manual)frame=null;
    const boundary=turnBoundary(c,mode,frame?.state.actor);
    stageCast(c,pos,d,state,frame?[frame.state.cue,frame.state.actor].filter(Boolean).join('\n'):'',true);
    const reminder=steers?DIRECTED:playerReminder(c,mode,settings().protectPlayer!==false);
    const delivery={};
    const pacing=steers||revealing?'':pacingPrompt(c,pos,d,frame,delivery);
    const theme=steers?'':[genrePrompt(genreOf(d)),experiencePrompt(d.experience?.theme)].filter(Boolean).join('\n');
    if (!revealing && !boundary && !pos.group && !frame && mode==='normal' && !reminder && !pacing && !theme) return;
    const cue=frame?.state.cue||'';
    // A reveal takes the one available direction. Keep the premise out of receipts.
    const reveal=revealing?'[Director: '+(cue?cue+' ':'')+'Show this fact now through one credible event or source. Only those who learn it know it. Leave the player’s response open. '+secret.text+']':'';
    const line=[theme,reveal||(steers?'':scenePrompt(cue,mode,frame?.state)),reminder,pacing].filter(Boolean).join('\n');
    pending={scope:pos.scope,frame:frame?.id,...(revealing?{reveal,attempt:secret.order}:{}),note:frame?.state.move?.asked?frame.noteId:undefined,wish:said?.scene && String(frame?.noteId).split('+').includes(said.scene.id)?said.scene.id:undefined,cue,line,at:pos.at,mode,
        narrator:pos.unified && pos.lead.id===c.characters[c.characterId]?.avatar ? pos.lead.name : null,
        skill:delivery.skill,reading:frameNow?.id,
        continuation:type==='continue'?continuationAnchor(c,pos):null};
    const captured=pending;
    const valid=()=>pending===captured && !v2Active() && here().scope===captured.scope;
    c.setExtensionPrompt(promptKey,line,types.IN_CHAT,1,false,roles.SYSTEM,valid);
    if(boundary)c.setExtensionPrompt(promptKey+'_boundary',boundary,types.IN_CHAT,0,false,roles.SYSTEM,valid);
};
const c=context(), E=c.eventTypes;
const on=(event,fn)=>{if(event)c.eventSource.on(event,fn);};
on(E.WORLDINFO_UPDATED,library.migrated);
on(E.WORLDINFO_ENTRIES_LOADED,async lists=>{
    const cast=writerCast;
    if (await library.inject(lists,cast?.selected) && cast && cast===writerCast) {
        cast.inBook=true;
        cast.show(true);
    }
});
on(E.GROUP_WRAPPER_STARTED,turns.start);
let chosen;
document.addEventListener('input',e=>{
    if(!chosen || e.target?.id!=='send_textarea' || !e.target.value.trim() || activeGeneration)return;
    const anchor=chosen;
    chosen=null;
    review(anchor);
});
function reviewCompleted(){
    const anchor=completed;
    completed=null;
    if(!anchor || task?.at===anchor.at)return;
    // A player hunting for a better swipe pays for one reading, once they start to answer it.
    if(anchor.swipe && !document.querySelector('#send_textarea')?.value){
        if(task)cancel('plan');
        chosen=anchor;
        return;
    }
    review(anchor);
}
function review(anchor){
    const c=context(),pos=here(c),d=c.chatMetadata?.[KEY];
    if(!d?.enabled || d.paused || !pos.available || anchor.scope!==pos.scope ||
        anchor.at!==pos.at || anchor.basis!==pos.basis)return;
    if(task)cancel('plan');
    note('After reply · Reviewing completed scene');
    void run('plan',{afterReply:true},{...c,chat:c.chat.slice()},'normal',undefined,
        // Nobody waits for this one yet, so a channel may use the time it was given.
        channelOf(settings(),target()) ? patience() : HOLD);
}
on(E.GROUP_WRAPPER_FINISHED,async()=>{
    await turns.finish();
    if(!turns.continuing)reviewCompleted();
});
installCheck(context,here,request,report);
function trimCast(data,cast) {
    const field=data?.prompt!=null?'prompt':'input', prompt=data?.[field];
    if (!prompt || !cast || cast.data!==context().chatMetadata?.[KEY] || cast.scope!==here().scope || v2Active()) return;
    const messages=Array.isArray(prompt)?prompt.filter(m=>m.role==='system'):prompt;
    const remove=[...cast.selected.values()].filter(p=>p.fallback && p.expected && includesCue(messages,p.expected));
    if (!remove.length) return;
    const trim=text=>remove.reduce((s,p)=>s.replace(p.fallback,''),text);
    if (typeof prompt==='string') data[field]=trim(prompt);
    else if (Array.isArray(prompt)) for (let i=prompt.length-1;i>=0;i--) {
        const m=prompt[i];
        if (m.role!=='system' || typeof m.content!=='string') continue;
        const value=trim(m.content);
        if (value===m.content) continue;
        if (!value.trim()) prompt.splice(i,1);
        else prompt[i]={...m,content:value};
    }
}
on(E.GENERATE_AFTER_DATA,(data,dryRun)=>{
    if (dryRun) return;
    trimCast(data,writerCast);
    if (!pending || pending.scope!==here().scope) return;
    const prompt=data?.prompt ?? data?.input;
    narratorNudge(prompt,pending.narrator);
    if (includesCue(prompt,pending.reveal||pending.cue)) pending.sent=true;
    if (pending.skill && includesCue(prompt,pending.skill.hint)) pending.skillSent=true;
});
// A save of the lorebook that is still running holds the old keys. It gets the new ones right after.
function movedOn(c,pos,d,to) {
    c.saveMetadataDebounced();
    if (d.lore && !d.lore.left) library.change(c,pos,lore=>carryLore(lore,to)).catch(e=>report(e.message));
}
on(E.MESSAGE_RECEIVED,(_id,type)=>{
    if (['quiet','impersonate'].includes(type)) return;
    const c=context(), d=c.chatMetadata?.[KEY];
    if (!d?.enabled || v2Active()) return;
    const pos=here(c);
    turns.received(pos,c.chat[_id]);
    const reply=c.chat[_id];
    // A new swipe is a different scene to read. Browsing saved swipes stays local.
    if(!d.paused && reply===c.chat.at(-1) && reply?.mes?.trim() && !reply.is_user && !reply.is_system) {
        completed={scope:pos.scope,at:pos.at,basis:pos.basis,swipe:type==='swipe'};
    }
    const continued=pending?.continuation && pending.scope===pos.scope &&
        extendReply(d,pos,pending.continuation,c.chat.at(-1));
    if (continued) movedOn(c,pos,d,continued);
    if ((pending?.sent || pending?.skillSent) && pending.scope===pos.scope && (continued || pos.keys.includes(pending.at))) {
        if(pending.sent) delivered(d,pos,{frame:pending.frame,...(pending.attempt?{attempt:pending.attempt}:{}),...(pending.note?{note:pending.note}:{}),...(pending.wish?{wish:pending.wish}:{}),cue:pending.cue,mode:pending.mode,label:pending.mode==='watch'?'Watch · One action reached the speaking prompt.':'One scene detail reached the speaking prompt.'});
        // Specialist delivery never consumes a story cue or triggers another review.
        if(pending.skillSent) add(d.specialists??=[],pos,{frame:pending.reading,name:pending.skill.name});
        c.saveMetadataDebounced();
    }
    pending=null; clearPrompt(); refresh();
});
on(E.GENERATION_AFTER_COMMANDS, (type,_options,dryRun)=>{
    if(!dryRun)turns.setManual(typeof _options?.force_chid==='number');
    if (!dryRun && !['quiet','impersonate'].includes(type)) {activeGeneration=true;clearPrompt();refresh();}
});
on(E.GENERATION_STOPPED,()=>{completed=null;turns.stop();if(activeGeneration)cancel('plan');});
on(E.GENERATION_ENDED,()=>{if(!context().groupId)reviewCompleted();});
for (const event of [E.GENERATION_ENDED,E.GENERATION_STOPPED]) on(event,()=>{
    activeGeneration=false; pending=null; settledKeys=null; clearPrompt(); refresh();
});
on(E.WORLD_INFO_ACTIVATED,entries=>{
    if (!activeGeneration || !Array.isArray(entries)) return;
    const own=context().chatMetadata?.[KEY]?.lore;
    if (writerCast?.inBook && own && !own.left) writerCast.show(true,new Set(entries.filter(e=>e.world===own.name && !e.disable).map(e=>e.uid)));
    lore=entries.filter(e=>!e.disable && (!own || own.left || e.world!==own.name)).map(e=>e.content).slice(0,6);
});
for (const event of [E.CHAT_CHANGED,E.CHAT_LOADED]) on(event,()=>{reset();setTimeout(()=>void syncBook(),0);});
for (const event of [E.PERSONA_CHANGED,E.PERSONA_UPDATED,E.GROUP_UPDATED,E.CHARACTER_EDITED]) on(event,()=>{
    reset();
});
for (const event of [E.MESSAGE_EDITED,E.MESSAGE_UPDATED]) on(event,id=>{
    const c=context(), d=c.chatMetadata?.[KEY], before=lastKeys;
    const pos=here(c), moved=d && carryEdit(d,before,pos,Number(id));
    if (moved) movedOn(c,pos,d,moved);
    keep(c);
});
for (const event of [E.MESSAGE_SWIPED,E.MESSAGE_EDITED,E.MESSAGE_DELETED,E.MESSAGE_SWIPE_DELETED,E.MESSAGE_UPDATED,E.CHARACTER_FIRST_MESSAGE_SELECTED]) on(event,()=>{
    const c=context(), reset=c.chatMetadata?.[KEY]?.castReset;
    if (event===E.MESSAGE_DELETED && reset?.from>c.chat.length) {
        reset.from=c.chat.length;
        reset.versions=[];
    }
    clearPrompt(); pending=null; lore=[]; refresh();void syncBook();
});
// A new swipe leaves the page where it is.
const page=document.querySelector('#chat');
if (page) {
    const steady=steadySwipes(page), first=(event,fn)=>{if(event)(c.eventSource.makeFirst ?? c.eventSource.on).call(c.eventSource,event,fn);};
    // A swipe can start anywhere: the arrows, a key, a typed command or a button of another extension.
    for (const event of ['click','keydown']) document.addEventListener(event,()=>steady.look(),true);
    page.addEventListener('scroll',()=>steady.look(),{passive:true});
    for (const event of [E.GENERATION_ENDED,E.CHARACTER_MESSAGE_RENDERED,E.CHAT_CHANGED]) on(event,()=>{setTimeout(()=>steady.look(),300);});
    first(E.MESSAGE_SWIPED,()=>steady.hold());
    for (const event of [E.MESSAGE_SENT,E.CHAT_CHANGED]) on(event,()=>steady.free());
}
globalThis.addEventListener?.('st-baibai-image:changed',()=>refresh());
const draw=mount(view,action);
// The keys as they last stood tell what an edit in an older message moved.
const keep=(c=context(),pos=here(c))=>{lastKeys={scope:pos.scope,keys:pos.keys};};
refresh=()=>{keep();draw();};
reset();
