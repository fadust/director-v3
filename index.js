import { extension_prompt_types as types, extension_prompt_roles as roles, isGenerating } from '../../../../script.js';
import { hasPendingFileAttachment } from '../../../chats.js';
import { user_avatar } from '../../../personas.js';
import { group_generation_id, is_group_generating } from '../../../group-chats.js';
import { KEY, position, reading, record, trimBranch, playable, add, evidence, remember, timeline, scenePrompt, experiencePrompt,
    holdPreview, swipeAnchor, reviewContext, playerReminder, pacingPrompt, generationScene, reviewReason, includesCue,
    continuationAnchor, extendReply,wantsQuiet,turnBoundary } from './story.js';
import { planMessages, parsePlan, chatMessages, parseChat, consultation } from './agent.js';
import {roles as cardRoles,roster,planningCast,sceneContext,openingIds,narratorNudge} from './cast.js';
import {campaigns} from './campaign.js';
import {rounds} from './round.js';
import {proposal,autoAllowed,listFeedback,advice,auditMessages,installCheck} from './feedback.js';
import {extractJson} from './json.js';
import { mount } from './ui.js';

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
const promptKey = KEY+'_scene';
let refresh = () => {};
let completed;
let task, chatJob, round, pending, watching, activeGeneration = false, lore = [], error = '', diagnostics = [], bookStatus = '';
const clearPrompt = () => {
    for(const key of [promptKey,promptKey+'_boundary'])context().setExtensionPrompt(key,'',types.NONE,0);
};
const note = text => { diagnostics = [text, ...diagnostics].slice(0,10); };
const report=text=>{error=text;refresh();};
const library=campaigns(context,here,report);
const turns=rounds(context,here,report);
let working=false;
async function syncCampaign(){
    const c=context(),pos=here(c),d=c.chatMetadata?.[KEY];
    if(!pos.available||!d?.campaign||!d.enabled||d.paused)return;
    try{await library.load(c,pos);refresh();}catch(e){report(e.message);}
}
async function manage(name,value,c,pos,d) {
    if(working||task||chatJob||activeGeneration)return;
    working=true;error='';refresh();
    const valid=()=>here().scope===pos.scope&&here().at===pos.at&&context().chatMetadata?.[KEY]===d;
    try{
        if(name==='role'||name==='mode'){
            const config=d.castConfig??={};
            if(name==='mode')config.mode=value;
            else if(cardRoles.includes(value.value))(config.roles??={})[value.avatar]=value.value;
        }
        if(name==='presence')add(d.presence??=[],pos,value,100);
        if(name==='policy')d.policy=value;
        if(name==='checkDraft')d.checkDraft=value;
        if(name==='build'){
            const book=await library.load(c,pos,{kind:'build'});
            if(book&&valid())note('Campaign · '+Object.keys(book.entries).length+' entries');
        }
        if(name==='undo')await library.load(c,pos,{kind:'undo',id:value});
        if(name==='dismiss')add(d.dismissed??=[],pos,{key:value},80);
        if(name==='commit'){
            const p=listFeedback(d,pos,library.view(c,pos,d)).find(x=>x.key===value.key);
            if(!p||!value.content?.trim()||!['create','update','merge'].includes(p.kind))throw Error('Reopen Feedback to review the latest entry.');
            if(p.kind==='create'&&!value.keys.length)throw Error('Enter an activation key.');
            await library.load(c,pos,{...p,content:value.content,keys:value.keys,anchor:p.at});
            if(valid())add(d.dismissed??=[],pos,{key:p.key},80);
        }
        if(name==='audit'){
            const book=await library.load(c,pos);
            if(!book||!valid())return;
            const scene=evidence(c,pos,null,[]).scene;
            const entries=Object.values(book.entries).filter(e=>!e.disable).map(e=>({uid:e.uid,topic:e.comment,keys:e.key?.slice(0,5),content:e.content.slice(0,440)}));
            const start=(d.auditAt||0)%Math.max(entries.length,1);
            const batch=entries.slice(start,start+30);
            const text=await request(c,auditMessages(scene,batch),AbortSignal.timeout(90000));
            if(!valid())return;
            const result=extractJson(text).value;
            if(!Array.isArray(result?.items))throw Error('Director audit returned no usable report.');
            for(const item of result.items.slice(0,4))if(item?.issue&&item.action)advice(d,pos,{kind:'audit',title:String(item.issue).slice(0,180),content:String(item.action).slice(0,580)});
            d.auditAt=start+batch.length;
            d.auditStatus='Reviewed '+batch.length+' of '+entries.length+' active entries · '+result.items.length+' findings. '+(d.auditAt<entries.length?'Run again for the next set.':'Reached the end.');
        }
        if(valid()){clearPrompt();pending=null;c.saveMetadataDebounced();}
    }catch(e){if(valid())report(e.message);}
    finally{working=false;refresh();}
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
    const campaign=library.view(c,pos,data);
    return {campaign,items:listFeedback(data,pos,campaign),roster:roster(c,pos,r.frame?.state),mode:pos.mode,policy:data?.policy||'manual',checkDraft:!!data?.checkDraft,auditStatus:data?.auditStatus,
        available:pos.available,v2Active:pos.v2Active,enabled,paused,busy:working||!!task||!!chatJob,consulting:!!chatJob,scope:pos.scope,persona:pos.persona.name,
        experience:data?.experience, generating:activeGeneration,
        current:r.frame?.at===pos.at && !r.frame.extended && r.frame.noteId===r.note?.id,
        due:reviewReason(c,pos,data),reviewing:!!task,
        ...settings(),profiles:c.extensionSettings.connectionManager?.profiles ?? [],book:bookStatus || (globalThis.STBaiBaiBook?'Connected':'Unavailable'),
        status: !pos.available?'Open a character or group chat':!enabled?'Off for this chat':chatJob?'Consulting privately…':task?'Reviewing the scene…':paused?'Paused':error?'Review needed':r.frame?'Active':'Waiting for a scene',
        watching:!!watching, group:!!pos.group, state:r.frame?.state, messages:r.messages, guidance:r.note?.text||'', guidancePrivate:!!r.note?.private,
        last:r.receipt?.at===pos.at?r.receipt.label:'',history:timeline(data,pos),error,diagnostics};
}
function cancel(which='both') {
    if (which!=='chat') { task?.controller.abort(); task=null; }
    if (which!=='plan') { chatJob?.controller.abort(); chatJob=null; }
}
function reset() {
    completed=null;library.clear();turns.clear();
    cancel(); clearPrompt(); pending=null; round=null; watching=null; activeGeneration=false; error=''; diagnostics=[]; lore=[]; bookStatus='';
    const c=context(), pos=here(c), data=c.chatMetadata?.[KEY];
    if (data && pos.available) trimBranch(data,pos,c.chatMetadata.integrity||c.getCurrentChatId());
    refresh();void syncCampaign();
}
async function request(c, messages, signal) {
    const {profile,budget=8192}=settings();
    const params={stream:false,signal,extractData:true,includePreset:false,includeInstruct:false};
    if (profile) {
        if (!c.extensionSettings.connectionManager?.profiles?.some(p=>p.id===profile)) throw Error('Select an available Director profile in Settings.');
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
function guide(d,pos,text,mode='adopt',hidden=false) {
    add(d.notes,pos,{id:uid(),text:String(text||'').trim().slice(0,450),mode,private:hidden});
}
async function run(kind, args={}, c=context(), mode='normal',incoming) {
    if(c.groupId && c.characters.some(ch=>ch.shallow && c.groups.find(g=>g.id==c.groupId)?.members.includes(ch.avatar))){
        await c.unshallowGroupMembers(c.groupId);
        if(context().chatMetadata!==c.chatMetadata)return;
    }
    const pos=here(c), d=c.chatMetadata?.[KEY], planning=kind==='plan';
    if (!pos.available || !d?.enabled || (planning ? task || d.paused : chatJob)) return;
    // Book posts its backlog notice through /sendas when it blocks a generation.
    if (planning && c.chat.at(-1)?.extra?.bbs_internal_notice) return;
    const at=incoming?.at??pos.at;
    const r=reading(d,pos), controller=new AbortController();
    const job={controller,at};
    job.done=new Promise(resolve=>{job.finish=resolve;});
    if (planning) task=job;
    else chatJob=job;
    error=''; refresh();
    const start=Date.now(), timeout=setTimeout(()=>controller.abort(),90000);
    const valid=()=>{
        const now=here();
        return now.available && (planning?task:chatJob)===job && pos.scope===now.scope && now.keys.includes(at) && pos.basis===now.basis &&
            context().chatMetadata?.[KEY]===d && d.enabled &&
            (!planning || (!d.paused && reading(d,now).note?.id===r.note?.id));
    };
    try {
        const book=readBook(c);
        const input={...evidence(c,pos,book,lore),previous:r.latest?.state,...reviewContext(c,pos,d),
            archiveAvailable:!!d.campaign || book?.text?.length>3650 || pos.cards.some(ch=>ch.description.length>4000/pos.cards.length),
            experience:d.experience?.theme, experienceChanged:r.experienceChanged,
            suggestThemes:planning && !d.experience,
            personaChanged:r.personaChanged, viewFrom:r.viewFrom, messages:r.messages,
            guidance:r.note?.text ? r.note.mode+' · '+r.note.text : '',lastCue:r.receipt?.cue||'',watching:mode==='watch',...args};
        Object.assign(input,planningCast(c,pos,r.frame?.state));
        if((planning||args.spoilers)&&d.campaign){
            const live=context();
            try{input.canon=await library.evidence(live,here(live),input.scene,r.frame?.state);}
            catch(e){note(e.message);}
            if(!valid())return;
        }
        const msgs=kind==='plan'?planMessages(input):chatMessages(input);
        const aborted = new Promise((_,reject)=>controller.signal.addEventListener('abort',()=>reject(Error('Director request timed out.')), {once:true}));
        let text=await Promise.race([request(c,msgs,controller.signal),aborted]);
        if (!valid()) return;
        if (kind==='plan') {
            if (input.archiveAvailable) {
                const recalled=consultation(text,book,pos.cards,library.peek(d,pos));
                if (recalled) {
                    note('Private lookup · '+recalled.matches.length+' sources');
                    text=await Promise.race([request(c,planMessages({...input,recalled}),controller.signal),aborted]);
                    if (!valid()) return;
                }
            }
            const state=parsePlan(text,input);
            if(state.withheld)note('Cue withheld · '+state.withheld);
            // A pitch belongs to the chooser, never to the next scene or to canon.
            if(input.suggestThemes){
                const experience=d.experience??={theme:'',choices:[]};
                if(state.themeChoices?.length)experience.choices=state.themeChoices;
                else note('No new theme ideas returned. You can write your own.');
                delete state.themeChoices;
            }
            if(input.storyTime) state.storyTime=input.storyTime;
            let noteId=r.note?.id;
            if (state.sceneEnded && r.note?.mode==='scene' && pos.at!==r.note.at) {
                guide(d,pos,''); noteId=d.notes.at(-1).id;
            }
            // A review that used a new player's line expires on editing that line.
            remember(d,incoming??pos,{id:uid(),basis:pos.basis,state,noteId,mode,
                // Any reading made before the player's next line is provisional, however it was started.
                afterReply:!incoming});
            if(state.feedback)advice(d,incoming??pos,{kind:'warning',title:'Continuity',content:state.feedback});
            if(d.campaign){
                const item=proposal(extractJson(text).value,input.scene,library.peek(d,pos));
                if(item&&advice(d,pos,item)&&autoAllowed(item,d.policy)){
                    try{await library.load(context(),here(),{...item,anchor:pos.at});}catch(e){report(e.message);}
                }
                if(!valid())return;
            }
        } else {
            const reply=parseChat(text);
            add(d.messages,pos,{user:args.text,answer:reply.answer,idea:reply.idea,private:!!args.spoilers},48);
            if (reply.action!=='discuss' && !/[?？]\s*$/.test(args.text)) {
                guide(d,pos,reply.idea,reply.action,!!args.spoilers);
            }
        }
        note(kind+' · '+Math.round((Date.now()-start)/100)/10+' s · '+(input.scene.length)+' messages · '+bookStatus);
        c.saveMetadataDebounced();
    } catch (e) {
        if (valid()) {
            error=/^(Director (plan|chat|request)|Select a)/.test(e.message)?e.message.slice(0,180):
                'The Director could not complete this request. Check its connection or response budget. Roleplay can continue.';
            note(kind+' · failed');
        }
    } finally {
        clearTimeout(timeout);
        if (task===job) task=null;
        if (chatJob===job) chatJob=null;
        job.finish(); refresh();
    }
}
async function watch(c,pos,d) {
    if (!d.enabled || d.paused || watching || task || activeGeneration || isGenerating()) return;
    const warn=text=>{error=text;refresh();};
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
function action(name,value) {
    const c=context(), pos=here(c);
    if(name==='protectPlayer'){
        settings().protectPlayer=!!value;c.saveSettingsDebounced();refresh();return;
    }
    if (name==='profile' || name==='budget') {
        cancel(); settings()[name]=name==='profile'?value:Math.min(16384,Math.max(512,Number(value)||8192));
        c.saveSettingsDebounced(); error=''; refresh(); return;
    }
    if (!pos.available) {refresh();return;}
    const d=record(c);
    trimBranch(d,pos,c.chatMetadata.integrity||c.getCurrentChatId());
    if(['role','mode','presence','policy','checkDraft','build','commit','undo','dismiss','audit'].includes(name))return manage(name,value,c,pos,d);
    if (name==='watch') return watch(c,pos,d);
    if (name==='ask' && value.text?.trim()) return run('chat',{text:value.text.slice(0,1500),spoilers:value.spoilers===true});
    if (name==='prepare') return run('plan');
    if (name==='themes') return run('plan',{suggestThemes:true});
    if (name==='experience') {
        if (!d.enabled || working || task || chatJob || activeGeneration) return;
        const choice=d.experience??={theme:'',choices:[]};
        const theme=String(value??'').trim().slice(0,1200);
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
    if (name==='skip') {cancel('plan'); refresh();return;}
    if (name==='cancel') {cancel('chat'); refresh();return;}
    cancel(); clearPrompt(); pending=null; error='';
    if (name==='enable') { d.enabled=!!value; d.paused=false; }
    if (name==='pause') d.paused=!!value;
    if ((name==='enable'&&value)||(name==='pause'&&!value))void syncCampaign();
    if (name==='guide') guide(d,pos,value?.text ?? value,'adopt',!!value?.private);
    c.saveMetadataDebounced(); refresh();
    if (name==='enable' && value && reviewReason(c,pos,d)) return run('plan');
}

globalThis.storyDirectorV3Intercept = async (_chat,_size,_abort,type) => {
    pending=null; clearPrompt();
    const live=context(), d=live.chatMetadata?.[KEY];
    if (v2Active()) return;
    if (!d?.enabled || d.paused || !['normal','group_chat','regenerate','swipe','continue',undefined,''].includes(type)) return;
    const {castChat,settled}=generationScene(live,type);
    const c={...live,chat:castChat}, before={...live,chat:settled};
    if (c.extensionPrompts.narrator_director_brief?.value) return;
    const pos=here(c), anchor=here(before);
    let mode=watching?.scope===pos.scope && watching.at===pos.at?'watch':type==='continue'?'continue':'normal';
    const batch=pos.group && is_group_generating ? group_generation_id : null;
    const first=!turns.continuing && (batch==null || round!==batch);
    round=batch;
    if (first && type!=='swipe' && type!=='regenerate') {
        const reason=reviewReason(before,anchor,d,mode);
        // A review of a reply that was since edited or swiped can only be discarded.
        if (task && task.at!==anchor.at) cancel('plan');
        if (task) await task.done;
        else if (reason) {
            note('Before reply · '+reason);
            const line=castChat.length>settled.length && castChat.at(-1);
            const intent=line&&!line.is_system?String(line.mes||'').trim():'';
            await run('plan',intent?{playerIntent:intent}:{},before,mode,intent?pos:null);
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
    const direction=frameNow?.at===base.at&&!holdPreview(c,frameNow)?state:{participants:state?.participants};
    const routed=batch!=null&&type==='normal'?turns.draft(c,pos,direction,mode,base,_abort):null;
    if(routed?.skip)return;
    mode=routed?.mode||mode;
    for(const id of openingIds(c,pos)){
        const original=c.chat[id];
        const i=_chat.findIndex(m=>m.original_avatar===original.original_avatar && m.mes===original.mes);
        if(i>=0)_chat.splice(i,1);
    }
    const quiet=mode==='normal'&&wantsQuiet(c);
    const roundAnchor=type==='swipe'?swipeAnchor(pos,d,frameNow,live.chat.at(-1)):routed?.anchor;
    const frame=quiet?null:playable(c,pos,d,mode,roundAnchor);
    const boundary=turnBoundary(c,mode,quiet,frame?.state.actor);
    const cast=sceneContext(c,pos,state);
    const reminder=playerReminder(c,mode,settings().protectPlayer!==false);
    const delivery={};
    const pacing=quiet?'':pacingPrompt(c,pos,d,frame,delivery);
    const theme=experiencePrompt(d.experience?.theme);
    if (!boundary && !cast && !frame && mode==='normal' && !reminder && !pacing && !theme) return;
    const cue=frame?.state.cue||'';
    const line=[theme,cast,scenePrompt(cue,mode,frame?.state),reminder,pacing].filter(Boolean).join('\n');
    pending={scope:pos.scope,frame:frame?.id,cue,line,at:pos.at,mode,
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
on(E.WORLDINFO_ENTRIES_LOADED,library.inject);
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
    void run('plan',{afterReply:true},{...c,chat:c.chat.slice()});
}
on(E.GROUP_WRAPPER_FINISHED,async()=>{
    await turns.finish();
    if(!turns.continuing)reviewCompleted();
});
installCheck(context,here,request,report);
on(E.GENERATE_AFTER_DATA,(data,dryRun)=>{
    if (dryRun || !pending || pending.scope!==here().scope) return;
    const prompt=data?.prompt ?? data?.input;
    narratorNudge(prompt,pending.narrator);
    if (includesCue(prompt,pending.cue)) pending.sent=true;
    if (pending.skill && includesCue(prompt,pending.skill.hint)) pending.skillSent=true;
});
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
    if (continued) c.saveMetadataDebounced();
    if ((pending?.sent || pending?.skillSent) && pending.scope===pos.scope && (continued || pos.keys.includes(pending.at))) {
        if(pending.sent) add(d.receipts,pos,{frame:pending.frame,cue:pending.cue,mode:pending.mode,label:pending.mode==='watch'?'Watch · One action reached the speaking prompt.':'One scene detail reached the speaking prompt.'});
        // Specialist delivery never consumes a story cue or triggers another review.
        if(pending.skillSent) add(d.specialists??=[],pos,{frame:pending.reading,name:pending.skill.name});
        c.saveMetadataDebounced();
    }
    pending=null; clearPrompt(); refresh();
});
on(E.GENERATION_AFTER_COMMANDS, (type,_options,dryRun)=>{
    if(!dryRun)turns.setManual(typeof _options?.force_chid==='number');
    if (!dryRun && !['quiet','impersonate'].includes(type)) {activeGeneration=true;clearPrompt();}
});
on(E.GENERATION_STOPPED,()=>{completed=null;turns.stop();if(activeGeneration)cancel('plan');});
on(E.GENERATION_ENDED,()=>{if(!context().groupId)reviewCompleted();});
for (const event of [E.GENERATION_ENDED,E.GENERATION_STOPPED]) on(event,()=>{
    activeGeneration=false; pending=null; clearPrompt(); refresh();
});
on(E.WORLD_INFO_ACTIVATED,entries=>{
    if (activeGeneration && Array.isArray(entries)) lore=entries.filter(e=>!e.disable).map(e=>e.content).slice(0,6);
});
for (const event of [E.CHAT_CHANGED,E.CHAT_LOADED]) on(event,reset);
for (const event of [E.PERSONA_CHANGED,E.PERSONA_UPDATED,E.GROUP_UPDATED,E.CHARACTER_EDITED]) on(event,()=>{
    reset();
});
for (const event of [E.MESSAGE_SWIPED,E.MESSAGE_EDITED,E.MESSAGE_DELETED,E.MESSAGE_SWIPE_DELETED,E.MESSAGE_UPDATED,E.CHARACTER_FIRST_MESSAGE_SELECTED]) on(event,()=>{
    clearPrompt(); pending=null; lore=[]; refresh();void syncCampaign();
});
refresh=mount(view,action);
reset();
