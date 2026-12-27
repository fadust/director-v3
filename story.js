import {castConfig,openingIds} from './cast.js';
import {selectSpecialist,specialists,afterCombat} from './specialists.js';
// Each checkpoint belongs to an exact played prefix. No raw chat copies or timestamps
// are needed to recover the last compatible reading after a fork, edit or swipe.
export const KEY = 'story_director_v3';
const clean = value => String(value ?? '').trim();
// Book appends bookkeeping tags asynchronously. These can change after a
// scene is accepted and should never reopen an already retired suggestion.
const narrative = text => clean(text).replace(/<(bbs_items|bbs_vars)\b[^>]*>[\s\S]*?<\/\1>/gi,'').trim();
// BaiBai Image inserts a tag on its own line while a review may still be running.
const withoutImages = text => text.replace(/(?:\r?\n)?<bbi_image\b[^>]*>[\s\S]*?<\/bbi_image>/gi,'').trim();
const checkpoint = (m,previous,text) => mark(JSON.stringify([m.name, !!m.is_user, m.original_avatar, text, m.swipe_id ?? 0]), previous);
const prefixes=new WeakMap();
function prefix(m, previous) {
    const old=prefixes.get(m);
    if (old && old.previous===previous && old.text===m.mes && old.name===m.name &&
        old.swipe===m.swipe_id && old.avatar===m.original_avatar && old.user===m.is_user) return old.hash;
    const hash=checkpoint(m,previous,withoutImages(narrative(m.mes)));
    prefixes.set(m,{hash,previous,text:m.mes,name:m.name,swipe:m.swipe_id,avatar:m.original_avatar,user:m.is_user});
    return hash;
}
export function mark(text, seed = 2166136261) {
    for (let i = 0; i < text.length; i++) seed = Math.imul(seed ^ text.charCodeAt(i), 16777619);
    return seed >>> 0;
}
export function position(c, avatar = '') {
    const group = c.groupId ? c.groups.find(g => g.id == c.groupId) : null;
    const people = group ? group.members.map(id => c.characters.find(ch => ch.avatar === id)).filter(Boolean)
        : [c.characters[c.characterId]].filter(Boolean);
    const persona = { name: clean(c.name1), description: clean(c.powerUserSettings?.persona_description) };
    const data=c.chatMetadata?.[KEY];
    // Editing a persona's description is still the same person. Keep their viewpoint,
    // guidance and private chat. The first reading after an update adopts the existing key.
    const known=data && (data.viewpoints??={});
    const identity=String(mark(JSON.stringify([avatar, persona.name])));
    const who = known?.[identity] ?? String(mark(JSON.stringify([avatar, persona])));
    if (known && persona.name) known[identity]=who;
    const id = c.getCurrentChatId?.() || c.chatId;
    const scope = JSON.stringify([group?.id ?? people[0]?.avatar, id, c.chatMetadata?.integrity, who]);
    const available = Boolean(id && people.length && c.chatMetadata);
    const keys = ['0'];
    // Preserve existing 24.1 checkpoints once, only where a saved image changed the hash.
    const upgrading=data && !data.imageKeys;
    const imageKeys=data && (data.imageKeys??={});
    let hash;
    for (const m of c.chat) {
        // Book may toggle is_system when compressing old messages. This does not change the story.
        const next=prefix(m,hash);
        const key=keys.length+'.'+next.toString(36);
        if(upgrading && /<bbi_image\b/i.test(m.mes)) imageKeys[key]=checkpoint(m,hash,narrative(m.mes));
        hash=imageKeys?.[key]??next;
        keys.push(keys.length + '.' + hash.toString(36));
    }
    const at = keys.at(-1);
    const scenario = clean(c.chatMetadata?.scenario);
    const cards = people.map(ch => ({
        name: ch.name, description: clean(ch.description || ch.data?.description),
        personality: clean(ch.personality || ch.data?.personality), scenario: scenario || clean(ch.scenario || ch.data?.scenario),
    }));
    const cast=castConfig(c.chatMetadata?.[KEY],group,people,keys);
    const speakers = group?cast.eligible.map(m=>m.name):people.filter(ch => !group?.disabled_members?.includes(ch.avatar)).map(ch => ch.name);
    const basis = mark(JSON.stringify(group?[cards,speakers,cast.members,cast.mode]:[cards,speakers]));
    return {who, persona, keys, at, prefixHash:hash, scope, available, cards, speakers, basis, group,people,...cast};
}
export function record(c) {
    return c.chatMetadata[KEY] ??= {enabled:false, paused:false, frames:[], notes:[], messages:[], receipts:[], imageKeys:{}};
}
export function reading(data, pos) {
    const valid = new Set(pos.keys);
    const own = x => x.who === pos.who && valid.has(x.at);
    const latest = data?.frames.findLast(x => valid.has(x.at)) ?? data?.milestones?.findLast(x=>valid.has(x.at));
    const sameView = latest?.who === pos.who && latest.basis === pos.basis;
    const experienceChanged = sameView && latest.experienceId !== data.experience?.id;
    const frame = sameView && !experienceChanged ? latest : null;
    const note = data?.notes.findLast(own);
    const messages = data?.messages.filter(own) || [];
    const receipt = data?.receipts.findLast(own);
    // A change of viewpoint is a knowledge boundary. Prior material remains
    // available to the private planner but never becomes the new persona's chat.
    const viewFrom = latest && latest.who!==pos.who ? Number(latest.at.split('.')[0]) : latest?.viewFrom ?? 0;
    // Editing a card, muting a member or moving someone is not a new viewpoint.
    const personaChanged = !!latest && latest.who !== pos.who;
    return {frame, latest, note, messages, receipt,viewFrom,experienceChanged,personaChanged};
}
export function remember(data,pos,values) {
    const milestones=data.milestones ??= [];
    if(data.frames.length>=24) {
        const oldest=data.frames[0];
        if (!milestones.length || oldest.state.sceneEnded || oldest.who!==milestones.at(-1).who ||
            oldest.state.theme!==milestones.at(-1).state.theme) {
            // Recovery points never queue a suggestion for a second delivery.
            const deliveries=data.receipts.filter(r=>r.frame===oldest.id).map(({at,mode})=>({at,mode}));
            milestones.push({...oldest,archivedCue:oldest.state.cue,archivedWatch:oldest.state.watch?.cue,
                deliveries,state:{...oldest.state,cue:'',speaker:'',watch:undefined}});
            if (milestones.length>12) milestones.shift();
        }
    }
    const prior=reading(data,pos);
    const viewFrom=prior.viewFrom;
    const item={...values,viewFrom,at:pos.at,who:pos.who,experienceId:data.experience?.id};
    add(data.frames,pos,item,24);
}
export function timeline(data,pos) {
    if(!data)return [];
    const valid=new Set(pos.keys);
    const frames=[...(data.milestones??[]), ...data.frames].filter(f=>valid.has(f.at)&&f.who===pos.who);
    const answers=new Map(frames.filter(f=>f.state.uptake).map(f=>[f.state.uptake.at,f.state.uptake.result]));
    const reviews=new Map(frames.filter(f=>f.state.sharedReview).map(f=>[f.state.sharedReview.frame,f.state.sharedReview]));
    return frames.map(f=>{
            const receipt=data.receipts.find(x=>x.frame===f.id && valid.has(x.at)) ??
                f.deliveries?.find(item=>valid.has(item.at??item));
            const reserved=f.archivedWatch??f.state.watch?.cue;
            const skills=(data.specialists??[]).filter(s=>s.frame===f.id && s.who===pos.who && valid.has(s.at));
            return {index:Number(f.at.split('.')[0]),theme:f.state.theme,question:f.state.question,
                skills:skills.map(s=>({index:parseInt(s.at,10),name:s.name})),
                scene:f.state.scene,reason:f.state.reason,movement:f.state.movement,background:f.state.background,approach:f.state.approach,
                shared:f.state.pace==='shared',channel:f.state.channel,review:receipt?reviews.get(f.id):undefined,
                cue:reserved||f.archivedCue||f.state.cue,reserved:!!reserved,
                mode:receipt?.mode,sent:!!receipt,uptake:receipt?answers.get(receipt.at??receipt):undefined,withheld:f.state.withheld,...(f.state.move?{move:f.state.move}:{})};
        }).reverse();
}
export function add(list, pos, values, limit = 32) {
    list.push({at:pos.at, who:pos.who, ...values});
    if (list.length > limit) list.splice(0, list.length-limit);
}
// A fork gets a copy of the entire ST header. Remove events beyond the fork even if
// the user later types the same words. Retain alternate swipes within the original chat.
export function trimBranch(data, pos, identity) {
    if (data.origin && data.origin !== identity) {
        const valid = new Set(pos.keys);
        for (const k of ['frames','milestones','notes','messages','receipts','specialists','presence','feedback','dismissed']) data[k] = (data[k]||[]).filter(x => valid.has(x.at));
    }
    data.origin = identity;
}
const trackers = /<(tracker|state|status|statusblock|scene_state|status_tracker|tracking|state_tracker|scene_tracker)\b[^>]*>[\s\S]*?<\/\1>/gi;
// BaiBai Book brackets the played scene: <bbs_start>time</bbs_start> story
// <bbs_end>time</bbs_end>. Only what lies between them happened. A status line,
// a narrator's aside or a panel of agendas around them is not the Director's to read.
const START=/<bbs_start\b[^>]*>([^<]*)<\/bbs_(?:start|end)>/gi, END=/<bbs_end\b[^>]*>([^<]*)(?:<\/bbs_(?:end|start)>|$)/gi;
// Colours and layout around the words. Named blocks such as <tracker> are read elsewhere.
const MARKUP=/<\/?(?!(?:tracker|state|status|statusblock|scene_state|status_tracker|tracking|state_tracker|scene_tracker|svt|trk)\b)[a-z#][\w#:.-]*(?:[\s=][^<>]*)?>/gi;
const statusLine = /^\s*\[(?:[^\[\]\n]*(?:\||&#124;)){2}[^\[\]\n]*\][ \t]*(?=\r?\n|$)/;
// Panels nest, so depth is counted. Without tags they are all that marks the edge.
function withoutPanels(source) {
    let text='', depth=0, from=0;
    for (const tag of source.matchAll(/<(\/?)details\b[^>]*>/gi)) {
        if (!tag[1]) {if (!depth++) text+=source.slice(from,tag.index);}
        // A stray closing tag is left by an unbalanced panel.
        else {if (!depth) text+=source.slice(from,tag.index);else depth--;from=tag.index+tag[0].length;}
    }
    return depth ? text : text+source.slice(from);
}
/** The story in a reply, and the last story time it gives. */
export function readReply(mes) {
    // Reasoning can talk about the tags before the reply uses them.
    const source=String(mes??'').replace(/<(think|thinking|reasoning)\b[^>]*>[\s\S]*?<\/\1>/gi,'');
    const starts=[...source.matchAll(START)], ends=[...source.matchAll(END)];
    const time=[...starts,...ends].sort((a,b)=>a.index-b.index).at(-1)?.[1].trim().slice(0,120) ?? '';
    const from=starts.length ? starts[0].index+starts[0][0].length : 0;
    const last=ends.findLast(e=>e.index>=from);
    const tidy=text=>withoutPanels(text).replace(START,'').replace(END,'')
        .replace(/(?:\r?\n)?<(bbi_image|bbs_items|bbs_vars|true_thoughts?)\b[^>]*>[\s\S]*?<\/\1>/gi,'')
        .replace(/^[ \t]*\[COLORS:[^\]\n]*\][ \t]*$/gim,'').replace(MARKUP,'').replace(statusLine,'').trim();
    const played=tidy(source.slice(from,last?.index));
    // Tags with nothing between them mark no scene. Read the reply as it stands.
    return {text:/[\p{L}\p{N}]/u.test(played) ? played : tidy(source),time};
}
function visibleScene(c, pos, book, limit) {
    let tracker = '', storyTime = '', seenReply = false;
    const scene = [], hidden=pos.members?openingIds(c,pos):new Set();
    const missing = new Set(book?.coverage?.missingAiFloors || []);
    let pending = [];
    for (let id=c.chat.length-1; id>=0 && (scene.length<limit || missing.size); id--) {
        if(hidden.has(id)) continue;
        const m = c.chat[id];
        if (m.extra?.bbs_internal_notice) continue;
        const reply=m.is_user ? {text:String(m.mes??'')} : readReply(m.mes);
        const spoken=narrative(reply.text)
            .replace(/\[PLAN\][\s\S]*?\[\/PLAN\]|<(bbi_image|svt|trk)\b[^>]*>[\s\S]*?<\/\1>/gi,'')
            .replace(/<(think|thinking|reasoning)\b[^>]*>[\s\S]*?<\/\1>/gi,'');
        const current=!m.is_user && !m.is_system && !seenReply && !!spoken.trim();
        if (current) {
            seenReply=true;
            storyTime=reply.time;
        }
        const text = spoken.replace(/\*\*Suggested actions:\*\*[\s\S]*$/i,'').replace(trackers, found => {
            if (current) tracker = 'Message '+id+' · '+found;
            return '';
        }).trim();
        if (missing.delete(id) && m.is_system && text && !m.is_user && pending.length < 3)
            pending.unshift('Unsummarized reply '+id+' · '+text.slice(-900));
        if (m.is_system || !text || scene.length>=limit) continue;
        scene.unshift({id,user:!!m.is_user,name:m.name,text});
    }
    return {scene,tracker,storyTime,pending};
}
export function evidence(c, pos, book, lore) {
    const {scene,tracker,storyTime,pending}=visibleScene(c,pos,book,10);
    const constant = c.chatMetadata?.[KEY]?.campaign || pos.group ? [] : pos.people
        .flatMap(ch => ch.data?.character_book?.entries ?? []).filter(e=>e.enabled!==false && e.constant).map(e=>e.content);
    return {scene, tracker, storyTime, book:[book?.text?.slice(-3650),...pending].filter(Boolean).join('\n'),
        lore:[...new Set([...lore,...constant].filter(Boolean))], persona:pos.persona,cards:pos.cards,speakers:pos.speakers};
}
// A swipe replaces the last answer. Plan against the last settled scene,
// before any new player line, just as when the original answer was made.
export function generationScene(c,type) {
    const castChat=type==='swipe' ? c.chat.slice(0,-1) : c.chat;
    const settled=castChat.at(-1)?.is_user ? castChat.slice(0,-1) : castChat;
    return {castChat,settled};
}

// Only consulted on a real request for prose. No timers or paid calls on
// editing, opening a branch, typing, or cycling through existing swipes.
export function reviewReason(c,pos,data,mode='normal') {
    if (!pos.available || !data?.enabled || data.paused || !c.chat.length) return '';
    const {frame,note,receipt,experienceChanged}=reading(data,pos);
    if (experienceChanged) return 'Experience changed';
    if (!frame) return 'New scene or viewpoint';
    if (frame.noteId!==note?.id) return 'Direction changed';
    if (frame.at===pos.at && !frame.extended) return '';
    const replies=c.chat.slice(parseInt(frame.at,10)).filter(m=>!m.is_user && !m.is_system).length;
    if (frame.extended && mode!=='continue') return 'Extended reply';
    if (!replies) return '';
    // This exact spot was read before a swipe or an edit changed the reply.
    if (data.frames.some(f=>f.who===pos.who && f.at!==pos.at && parseInt(f.at,10)===parseInt(pos.at,10))) return 'Reply revised';
    if (mode==='continue') return 'Continuing an unreviewed reply';
    if (receipt?.frame===frame.id) return 'Check delivered detail';
    if (mode==='watch' && frame.mode!=='watch') return 'Watch begins';
    if (replies >= (frame.state.reviewAfter===3 ? 3 : 2)) return 'Scene check-in';
    return '';
}

export function includesCue(prompt,cue) {
    if (!cue) return false;
    if (typeof prompt==='string') return prompt.includes(cue);
    if (Array.isArray(prompt)) return prompt.some(item=>includesCue(item,cue));
    return !!prompt && typeof prompt==='object' && includesCue(prompt.content ?? prompt.text, cue);
}

// Continue appends to the existing reply, changing its prefix key in place.
// Carry the old reading only as history, never offer its cue twice.
export function extendReply(data,pos,before,last) {
    if (!last || last.is_user || last.name!==before.name || (last.swipe_id??0)!==before.swipe ||
        pos.keys.at(-2)!==before.parent || !narrative(last.mes).startsWith(before.text) ||
        before.at===pos.at || !before.text) return false;
    for (const list of [data.frames,data.receipts,data.notes,data.messages,data.specialists??[]]) {
        for (const item of list) if (item.at===before.at) {
            item.at=pos.at;
            if (list===data.frames) item.extended=true;
        }
    }
    return true;
}
export function continuationAnchor(c,pos) {
    const last=c.chat.at(-1);
    return {at:pos.at,parent:pos.keys.at(-2),name:last?.name,swipe:last?.swipe_id??0,text:narrative(last?.mes)};
}

export function reviewContext(c,pos,data) {
    const {frame}=reading(data,pos);
    if (!frame) return {};
    if (frame.at===pos.at && !frame.extended) return {rereading:true};
    const receipt=data.receipts.findLast(x=>x.frame===frame.id && pos.keys.includes(x.at));
    const recentHandoffs=[];
    const valid=new Set(pos.keys);
    const prior=data.frames.filter(f=>f.who===pos.who && valid.has(f.at));
    const distinct=[...new Map(prior.map(f=>[f.at,f])).values()].sort((a,b)=>parseInt(a.at)-parseInt(b.at)).slice(-4);
    for (const [i,f] of distinct.entries()) {
        const start=parseInt(f.at), end=parseInt(distinct[i+1]?.at??pos.at);
        const played=c.chat.slice(start,end);
        if(!played.some(m=>!m.is_user))continue;
        const given=data.receipts.findLast(x=>x.frame===f.id && valid.has(x.at));
        recentHandoffs.push({playerLine:played.some(m=>m.is_user),cueSent:!!given,throughMessage:end});
    }
    const delivery={mode:receipt?.mode||'ordinary',sent:!!receipt,cue:receipt?.cue||''};
    if(receipt && frame.state.pace==='shared'){
        Object.assign(delivery,{pace:'shared',channel:frame.state.channel,frame:frame.id,replyIndex:parseInt(receipt.at)-1});
    }
    const past=earlierDetail(c,pos,data);
    const storySoFar=earlierReadings(c,pos,data);
    return {delivery,recentHandoffs,...guestResponse(c,pos,data),...(storySoFar.length?{storySoFar}:{}),
        ...(past?{earlierObservation:past}:{})};
}
// What became of the openings the cast offered. A cue is judged once, and only
// after the player has had a line of their own to answer it.
export function guestResponse(c,pos,data) {
    const valid=new Set(pos.keys);
    const own=x=>x.who===pos.who && valid.has(x.at);
    const judged=[...(data.milestones??[]),...data.frames].filter(f=>own(f) && f.state.uptake).map(f=>f.state.uptake);
    const offers=judged.filter(u=>u.result!=='unplayed').slice(-4).map(({cue,result})=>({cue,uptake:result}));
    const receipt=data.receipts.findLast(r=>own(r) && r.cue && c.chat.slice(parseInt(r.at,10)).some(m=>m.is_user && !m.is_system));
    const open=receipt && !judged.some(u=>u.at===receipt.at) ? {cue:receipt.cue,at:receipt.at,playedIn:parseInt(receipt.at,10)-1} : null;
    return {...(offers.length?{offers}:{}),...(open?{openOffer:open}:{})};
}
// The Director's own dated notes for events that have left the message window.
function earlierReadings(c,pos,data) {
    const valid=new Set(pos.keys), edge=c.chat.length-10;
    const seen=new Map();
    for (const f of [...(data.milestones??[]),...data.frames]) {
        const index=parseInt(f.at,10);
        if (f.who===pos.who && valid.has(f.at) && index<=edge && f.state.movement) seen.set(index,f.state.movement);
    }
    const all=[...seen].sort(([a],[b])=>a-b);
    // Spread across the visit instead of keeping only the newest few.
    const step=Math.max(1,(all.length-1)/5);
    const picks=all.length>6 ? Array.from({length:6},(_,i)=>all[Math.round(i*step)]) : all;
    return picks.map(([throughMessage,movement])=>({throughMessage,movement:movement.slice(0,170)}));
}
// Cheap protection even between adaptive reviews. Match a request made to the
// cast, not a quiet street, a quiet drink, or someone else being told to hush.
const LEAD=`(?:^|[.!?,;:"“'(*—–]\\s*|\\b(?:please|just|now|and|you)\\s+)`;
const QUIET=new RegExp([
    // A noun on its own. "A quiet room" or "quiet ale" asks for something else.
    `\\b(?:want|need|(?:would|'d) like|have|give me|let me have)\\s+(?:(?:a|some|little|bit of|moment of|peace and)\\s+)*(?:quiet|silence)(?=\\s*(?:$|[.!?,;:"”'’)*]|(?:for|while|now|please|here|tonight|before|after|until|and|with|but|again|instead|time|moment)\\b))`,
    `${LEAD}(?:be|stay|keep) quiet(?!\\s+about)`,
    `\\b(?:ask|tell)\\w* (?:[\\w']+ ){1,3}to (?:be|stay|keep) quiet(?!\\s+about)`,
    `\\b(?:please quiet|quiet,? please|no talking)\\b`,
    `${LEAD}(?:don't (?:talk|speak)|stop talking)(?!\\s+(?:about|of|to|like|with)\\b)`,
].join('|'),'i');
export function wantsQuiet(c) {
    const m=c.chat.at(-1);
    if (!m?.is_user) return false;
    const text=String(m.mes).replaceAll('’',"'");
    const found=text.match(QUIET);
    // A later question still wants an answer.
    return !!found && !/[.!?"”*].*[?？]/s.test(text.slice(found.index+found[0].length));
}
export function turnBoundary(c,mode,quiet,actor) {
    const player=String(c.name1||'the player').replace(/[{}<>\r\n]/g,'').slice(0,100);
    if(mode==='watch')return '[Watch · Only non-player characters can act. '+player+' has supplied no action. Leave their body, possessions, speech and decisions exactly where they were. If someone just asked them to do something, leave that task undone. Follow '+(actor?actor+' acting on their own initiative. Leave contested outcomes open.':'one NPC doing something they can do alone.')+' Stop before any response from '+player+'.]';
    if(quiet)return '[The player asked for quiet. Give one brief, silent response, then stop. No dialogue, background update, repeated gesture or time jump.]';
    if(mode==='normal' && c.chatMetadata?.[KEY]?.experience?.theme)
        return '[Stay with the established cast and the player’s latest choice. Let the opening for a response come from what someone does. Keep any closing commentary in the card’s voice, aimed at one specific consequence. Skip recaps, unrelated interruptions and generic prompts for the player to continue.]';
    return '';
}
// The player's own choice, so the cast can carry it through ordinary scenes.
// Nothing the Director planned, guessed or hid belongs here.
export function experiencePrompt(theme) {
    const text=String(theme??'').replace(/\s+/g,' ').trim();
    if (!text) return '';
    return '[The player chose this experience for the whole story: '+text.replace(/[\[\]]/g,'')+' · Let it color ordinary scenes, in what people want, say and do to each other. Treat it as creative direction. Nobody knows of it or names it. Start from established attitudes. While the player is busy, let actors make their own bids for what they want from each other. When time passes, carry routine activity forward. Let any outcome be earned. The latest player line and the character card come first.]';
}
export function scenePrompt(cue,mode,state) {
    if(cue&&state?.actor)cue=state.actor+' · '+cue;
    const floor=mode==='watch'?'No new player line. Honor prior choices. Silence is not consent. Let the cast handle its own affairs without writing the player. Keep to what the persona can perceive. Let the last exchange stand without recapping it. ':'';
    if (!cue) return floor?'[Watch. '+floor.trim()+']':'';
    if(state?.pace==='space' && state.approach==='respond')
        return '[Optional scene detail · '+floor+'Answer the latest line first. Only if compatible, let this motive shape that answer: '+cue+'. Drop it if superseded. Leave the player free.]';
    if(state?.pace==='space' && state.approach==='listen')
        return '[Optional scene detail · '+floor+'Listen first. Only if the latest line opens room for it, draw on this motive: '+cue+'. Adapt it or leave it unspoken. Never override a boundary or decide the player’s response.]';
    if(state?.pace==='space' && state.approach==='initiative')
        return '[Direction for this reply · '+floor+'The latest player line comes first. The scene is wherever it puts them and at the time it gives. If they go somewhere, let time pass or look for something, follow them there and let them find a real answer. Then play this in the same reply if it can reach them there, through behavior and in your own words: '+cue.replace(/[.\s]+$/,'')+'. Use the latest line to update the move. If the action already happened, show only a consequence that still fits. If it cannot reach them, let it wait. Carry it as far as the actor alone can, and stop where the player can answer. If the latest line refuses it, leaves its people behind, or asks for quiet, let it go completely. Never quote this note or decide the player’s response.]';
    if(state?.pace==='shared') {
        return '[Optional scene detail · background only. '+floor+
            'Keep the player’s action first. If still perceptible, let this shape something the cast is already doing. One brief '+(state.channel||'local context')+
            ': '+cue+'. Omit if the player moves away, blocks the source, requests quiet, or contradicts this. Never interrupt, redirect, solicit a response, cut away or assign the player attention, feelings, words or actions.]';
    }
    return '[Optional scene detail · '+cue+'. '+floor+
        'Use as subtext only if it fits. Answer the player first when they speak. Keep your own voice and leave the outcome open. Never quote the note.]';
}
// Keep the player’s sentence authoritative, even when the planner takes a
// back seat. No story content and no extra call to the Director.
export function playerReminder(c,mode,enabled=true) {
    if (!enabled || mode!=='normal' || !c.chat.at(-1)?.is_user) return '';
    return '[Respect the latest player line. In their dialogue "I" is the player and "you" is the person addressed. Keep who does what exactly as stated. Preserve their stated conditions through the end of the reply. No character may undo them to reveal an outside event. Stay within what is perceptible. Respond without inventing a choice, reaction, or new task for the player.]';
}
// A card's opening situation can outlive the reply that resolved it. Recover
// only the last performed, public detail once it leaves the short scene window.
// Never treat a private interpretation or a proposed cue as evidence.
function earlierDetail(c,pos,data,priorVisit=false) {
    if (pos.group) return '';
    const valid=new Set(pos.keys);
    let crossed=false, timeHint='';
    for(let i=data.frames.length-1;i>=0;i--) {
        const f=data.frames[i];
        if(!valid.has(f.at)) continue;
        if(f.who!==pos.who || f.basis!==pos.basis) break;
        if(f.state.sceneEnded) {
            if (!priorVisit || crossed) break;
            crossed=true;
            // A short chat can lose the player's explicit time jump. Recover
            // just the duration from visible lines near the scene boundary.
            const end=parseInt(f.at,10);
            for(let j=Math.max(f.viewFrom??0,end-6);j<end && j<c.chat.length-10;j++){
                const m=c.chat[j];
                if (!m.is_user || m.is_system) continue;
                const text=narrative(m.mes).replace(trackers,'').replace(/<(think|thinking|reasoning)\b[^>]*>[\s\S]*?<\/\1>/gi,'');
                const jump=text.match(/\b(?:(?:a|one|two|three|several|\d{1,3}) (?:days?|weeks?|months?|years?) later|(?:the )?next (?:day|morning|evening|week|month|year))\b/i);
                if (jump) timeHint=jump[0];
            }
            continue;
        }
        const {background,world,sharedReview}=f.state;
        if(background!=='change' && !sharedReview?.trace) continue;
        const end=parseInt(f.at,10);
        const m=c.chat[end-1];
        if(!m || m.is_user || m.is_system || m.name!==pos.speakers[0]) continue;
        const text=readReply(m.mes).text.replace(trackers,'');
        const passage=[sharedReview?.trace,...(world??[])].find(s=>typeof s==='string' && s.length>=10 &&
            s.length<=180 && !/[<>{}\[\]\x00-\x1f`]/.test(s) && text.includes(s));
        if(!passage) continue;
        if(end===1 || c.chat.length-end<10) break;
        if (crossed!==priorVisit) return '';
        return priorVisit?{passage,timeHint}:passage;
    }
    return '';
}

// Detect only the form of recent visible prose. Never quote a message in
// the reminder or force a different speaker, tense or reply length.
function repeatedOpening(c) {
    const replies=c.chat.slice(-10).filter(m=>!m.is_user && !m.is_system).slice(-3);
    if(replies.length!==3 || replies.some(m=>m.name!==replies[0].name)) return false;
    const starts=replies.map(m=>narrative(readReply(m.mes).text)
        .replace(/<(think|thinking|reasoning)\b[^>]*>[\s\S]*?<\/\1>/gi,'')
        .replace(trackers,'').trim().match(/^[*_]*([\p{L}\p{M}]+)/u)?.[1]?.toLowerCase());
    return !!starts[0] && starts.every(s=>s===starts[0]);
}

export function pacingPrompt(c,pos,data,offered,delivery) {
    if (!data?.enabled || data.paused || !pos.available) return '';
    const {frame,note}=reading(data,pos);
    const anchor=c.chat.at(-1)?.is_user?pos.keys.at(-2):pos.at;
    if (!frame || frame.noteId!==note?.id) return '';
    const between=holdPreview(c,frame) || frame.extended || (frame.at!==anchor && frame.at!==pos.at);
    if (between && !frame.state.reviewAfter) return '';
    const observation=earlierDetail(c,pos,data);
    const last=c.chat.at(-1);
    const previous=!observation && last?.is_user && /[?？؟]/.test(last.mes) ? earlierDetail(c,pos,data,true) : '';
    const past=observation?' [Past event, already played. This was observed earlier in the story. Do not replay it or assume it is still happening. Mention it only if asked and only in the past tense. Earlier observation '+JSON.stringify(observation)+']':
        previous?.timeHint?' [Prior visit, historical evidence only. The following public event already happened and supersedes the card scenario. '+JSON.stringify(previous.passage)+' CURRENT SCENE begins '+previous.timeHint+'. The earlier scene is over. If asked about it, answer from memory in past tense and admit what remains unknown now. Otherwise omit it.]':
        previous?' [Prior visit, historical evidence only. Never reset to the card opening. Ignore this excerpt entirely unless the question concerns it. If relevant, separate what was observed then from what can be verified now. Do not guess later outcomes. '+JSON.stringify(previous.passage)+']':'';
    const {background,parallel,approach}=frame.state;
    const scene=visibleScene(c,pos,null,3).scene.filter(m=>m.id>=(frame.viewFrom??0));
    const direct=selectSpecialist(scene);
    const clue=offered?.state.cue && offered.state.move?.kind==='clue' && offered.state.approach==='initiative';
    const suggested=!between && !direct && !holdPreview(c,{afterReply:true}) && !afterCombat(scene) && !/\b(?:not tonight|pulls? away|no more|let go of me|ooc)\b/i.test(last?.mes||'') ? frame.state.specialist || (clue?'mystery':'') : '';
    const skill=wantsQuiet(c)?null:specialists[direct||suggested];
    const truce=!skill && afterCombat(scene) ? 'Leave dropped or sheathed weapons where they are. Hands that let go are empty. No spare weapon or repeated disarming. Answer from known motives.' : '';
    if(skill && delivery) delivery.skill=skill;
    const variety=repeatedOpening(c)?' [Recent replies start alike. If the character speaks, start this reply directly with their words, before any name, gesture or attribution. Preserve intentional silence and the card’s format.]':'';
    if(between && (skill||truce)) return '['+(skill?.hint||truce)+' Leave the player free to respond. Skip familiar background details.]'+past+variety;
    if (between) return '[Stay with this exchange. Let people follow through on their own motives without waiting for permission or assigning the player work. Leave familiar background details out. If circumstances changed, show a fresh consequence through what someone can do now. No routine closing description of the surroundings.]'+past+variety;
    if (!skill && !background && !parallel && !approach && !offered?.state.cue) return '';
    // Private reasons and unseen facts never cross into the speaking prompt.
    const voice=approach==='initiative' && offered?.state.cue ?
        'Follow the direction for this reply as a motive of their own. Leave contested outcomes open. Never replay or add player speech or movement.' :
        approach==='listen' ?
        'Give the moment room. A specific human response can be enough. Avoid stock reassurance or a new demand.' :
        approach==='initiative' ?
        'Answer first. If the latest line allows it, act on a motive of their own. Adapt or drop any suggestion that no longer fits. Leave contested outcomes open. Never replay or add player speech or movement.' :
        'Answer in character. Let the last exchange affect how they speak or what they do. Skip familiar advice and repeated offers.';
    // Watch can be a pause in a personal exchange. Don't send the cast back
    // to the card's opening just because there was no new player message.
    const listeningPause=approach==='listen' && background==='quiet' && !c.chat.at(-1)?.is_user;
    // A delivery alone isn't evidence. The Cast can also introduce a change
    // without a cue. In either case let an observed change stand on its own.
    const focus=offered?.state.cue ?
        (approach==='listen'?'Let the player lead. No need to act on the motive yet.':'Show only the new consequence'+(approach==='initiative'?'':' if it fits')+'. Keep exact possession, agreements and witness limits. Skip the familiar setup.') :
        listeningPause ?
        'Continue locally with what someone here does next. Keep the wider world offstage this time. The opening situation is past history. Never rewind it.' :
        background==='repeat' || background==='change' || frame.state.sharedReview?.trace ?
        'Stay with the immediate exchange. The last background action has already played. Leave it completely out, even as another sound, further progress or silence. After a time jump show only a different outcome if relevant.' :
        parallel?.unseen ?
        'Stay with the people here. Let outside activity continue offstage unless the player asks or a new consequence directly changes what someone here can do. Omit updates and familiar sounds.' :
        frame.state.pace==='space' ?
        'Stay with the foreground. One response is enough. Let background activity continue offstage. Leave out incidental arrivals, ambient updates and repeated business.' :
        'Bring the wider world back when something changes for someone here. Let it affect their actions instead of describing the surroundings again.';
    const detail=(skill && suggested?'Only if still relevant to the latest line: '+skill.hint:skill?.hint)||truce||'If the player asks about events, answer from local observations. Separate past from present. Mark guesses as guesses.';
    return '['+voice+' '+focus+' No routine closing description of the surroundings. '+detail+']'+past+variety;
}
// A background plan predates the new player line. Recheck at delivery. Look for
// an instruction or a turn in the scene. Everyday lines such as "don't worry"
// leave the direction standing, and the speaker still weighs it against the line.
const TURNS=LEAD.replace('|you)',')');
const TURN=new RegExp([
    `${TURNS}stop\\b(?!\\s+(?:by|at)\\b)`,`\\b(?:want|need|have|(?:would|'d) like) (?:\\w+ )?to stop\\b(?! (?:by|at)\\b)`,
    `${TURNS}(?:don't|do not)\\b(?!\\s+(?:worry|mind|forget|be (?:shy|afraid|sorry|silly|scared|a stranger)|you|we|they|i|tell me|know)\\b)`,
    `\\bi (?:don't|do not) want (?:to|that|this|it|you|any)\\b`,
    `\\b(?:leave me alone|forget (?:that|it|about it)|instead|i meant|change the subject|later that|next morning|hours later)\\b`,
    `${LEAD}correction\\b`,
    `${LEAD}actually\\b(?!,?\\s+(?:that's|that is|yes|sure|good|great|you're right|i (?:like|love|agree))\\b)`,
    `\\b(?:we|i) leave(?=\\s*(?:$|[.!?,]|(?:for|through|by|to|now|together|(?:the |this )?(?:room|house|scene|building|place|city|town))\\b))`,
    `\\bi apologi[sz]e\\b`,`\\bi'm sorry\\b(?!\\s+(?:about (?:your|his|her|their)|to hear|for your loss)\\b)`,
].join('|'),'i');
export function holdPreview(c,frame) {
    const m=c.chat.at(-1);
    return !!(frame?.afterReply && m?.is_user && (wantsQuiet(c) || TURN.test(String(m.mes).replaceAll('’',"'"))));
}
// A group swipe runs after the round closes. Restore its anchor only if a
// saved variant of this very reply received the cue on the same chat prefix.
export function swipeAnchor(pos,data,frame,reply) {
    if (!pos.group || !frame?.state.cue || !Array.isArray(reply?.swipes)) return;
    const sent=data.receipts.filter(r=>r.frame===frame.id && r.who===pos.who && r.cue===frame.state.cue);
    if (!sent.length) return;
    const matched=reply.swipes.some((mes,swipe_id)=>{
        const next=prefix({...reply,mes,swipe_id},pos.prefixHash);
        const hash=data.imageKeys?.[pos.keys.length+'.'+next.toString(36)]??next;
        const at=pos.keys.length+'.'+hash.toString(36);
        return sent.some(r=>r.at===at);
    });
    if (matched) return frame.at;
}
export function playable(c, pos, data, mode='normal',roundAnchor=null) {
    if (!data?.enabled || data.paused || !pos.available) return null;
    const {frame:original,note}=reading(data,pos);
    const reserve=mode==='watch' && original?.at===pos.at && original.state.watch;
    const frame=reserve?{...original,state:{...original.state,...reserve}}:original;
    if (holdPreview(c,frame) || !frame?.state.cue || frame.extended || frame.noteId !== note?.id) return null;
    const anchor = c.chat.at(-1)?.is_user ? pos.keys.at(-2) : pos.at;
    if (frame.at !== pos.at && frame.at !== anchor && frame.at !== roundAnchor) return null;
    if (data.receipts.some(x=>x.frame===frame.id && pos.keys.includes(x.at))) return null;
    const speaker = c.characters[c.characterId]?.name;
    if (frame.state.actor && frame.state.participants?.some(m=>m.name===frame.state.actor&&m.presence==='away'))return null;
    if (frame.state.speaker !== speaker || !pos.speakers.includes(speaker)) return null;
    if (/[{}]/.test(frame.state.cue)) return null; // no ST macros
    return frame;
}

