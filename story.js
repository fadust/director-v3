import {castConfig,openingIds} from './cast.js';
import {selectSpecialist,specialists} from './specialists.js';
/** BaiBai Book hides older messages once it has summed them up. They were played all the same. */
export const wasPlayed=m=>!m.is_system || !!m.extra?.bbs_hidden;
// Each checkpoint belongs to an exact played prefix. No raw chat copies or timestamps
// are needed to recover the last compatible reading after a fork, edit or swipe.
export const KEY = 'story_director_v3';
/** Shortens at the end of a thought, or at least of a word. */
// One limit for each kind of text, so nothing is accepted in one place and cut in the next.
export const GUIDE_MAX=700, GENRE_MAX=400, QUESTION_MAX=4000;
export const cut=(text,max)=>{
    if (text.length<=max) return text;
    const part=text.slice(0,max+1), end=Math.max(...['. ','; ',', ','! ','? '].map(s=>part.lastIndexOf(s)));
    return (end>max*.6 ? part.slice(0,/[.!?]/.test(part[end]) ? end+1 : end) : part.replace(/\s+\S*$/,'')).slice(0,max).trim();
};
const clean = value => String(value ?? '').trim();
// Book appends bookkeeping tags asynchronously. These can change after a
// scene is accepted and should never reopen an already retired suggestion.
const narrative = text => clean(text).replace(/(?:\r?\n)?<(bbs_items|bbs_vars)\b[^>]*>[\s\S]*?<\/\1>/gi,'').trim();
const narrativeBefore347 = text => clean(text).replace(/<(bbs_items|bbs_vars)\b[^>]*>[\s\S]*?<\/\1>/gi,'').trim();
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
    // The story up to the player's last line. What they told the Director hangs on this, so it
    // outlives a swipe of the reply and another wording of that line.
    let turn = '0';
    // Preserve existing 24.1 checkpoints once, only where a saved image changed the hash.
    const upgrading=data && !data.imageKeys;
    const imageKeys=data && (data.imageKeys??={});
    const reblock=data && !data.blockKeys;
    if (data) data.blockKeys=true;
    let hash;
    for (const m of c.chat) {
        // Book may toggle is_system when compressing old messages. This does not change the story.
        const next=prefix(m,hash);
        const key=keys.length+'.'+next.toString(36);
        if(upgrading && /<bbi_image\b/i.test(m.mes)) imageKeys[key]=checkpoint(m,hash,narrative(m.mes));
        if(reblock && !imageKeys[key] && /<bbs_(?:items|vars)\b/i.test(m.mes)) imageKeys[key]=checkpoint(m,hash,withoutImages(narrativeBefore347(m.mes)));
        hash=imageKeys?.[key]??next;
        if (m.is_user) turn=keys.at(-1);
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
    return {who, persona, keys, at, turn, prefixHash:hash, scope, available, cards, speakers, basis, group,people,...cast};
}
export function record(c) {
    return c.chatMetadata[KEY] ??= {enabled:false, paused:false, frames:[], notes:[], messages:[], receipts:[], imageKeys:{}};
}
/** Whether something still belongs to this version of the story. */
export const holds=(x,valid)=>valid.has(x.at) || (x.from!==undefined && valid.has(x.from));
// Standing guidance and guidance for this scene live side by side. The end of a scene ends only its own.
function guidanceOf(notes) {
    let kept=null, scene=null, repair=null, last;
    for (const n of notes) {
        last=n;
        if (n.mode==='scene') scene=n.text?n:null;
        else if (n.mode==='repair') repair=n.text?n:null;
        else if (n.mode==='sceneOver') {if (scene?.at!==n.at) scene=null;if (repair?.at!==n.at) repair=null;}
        else if (n.text) kept=n;
        else kept=scene=repair=null;
    }
    const parts=[kept,scene,repair].filter(Boolean);
    if (!parts.length) return last && {...last,text:'',said:'',open:'',scene:null};
    const line=n=>(n.mode==='scene'?'scene':n.mode==='repair'?'correction':'standing')+' · '+n.text;
    return {id:parts.map(n=>n.id).join('+'),text:parts.map(n=>n.text).join('\n'),said:parts.map(line).join('\n'),open:parts.filter(n=>!n.private).map(line).join('\n'),
        mode:parts.at(-1).mode,at:parts.at(-1).at,private:parts.some(n=>n.private),scene,repair};
}
export function reading(data, pos) {
    const valid = new Set(pos.keys);
    const own = x => x.who === pos.who && valid.has(x.at), said = x => x.who === pos.who && holds(x,valid);
    const latest = data?.frames.findLast(x => valid.has(x.at)) ?? data?.milestones?.findLast(x=>valid.has(x.at));
    const sameView = latest?.who === pos.who && latest.basis === pos.basis;
    const experienceChanged = sameView && latest.experienceId !== data.experience?.id;
    const frame = sameView && !experienceChanged ? latest : null;
    const note = guidanceOf(data?.notes.filter(said) ?? []);
    const messages = data?.messages.filter(said) || [];
    const receipt = data?.receipts.findLast(own);
    // A change of viewpoint is a knowledge boundary. Prior material remains
    // available to the private planner but never becomes the new persona's chat.
    const viewFrom = latest && latest.who!==pos.who ? Number(latest.at.split('.')[0]) : latest?.viewFrom ?? 0;
    // Editing a card, muting a member or moving someone is not a new viewpoint.
    const personaChanged = !!latest && latest.who !== pos.who;
    return {frame, latest, note, messages, receipt,viewFrom,experienceChanged,personaChanged};
}
export function remember(data,pos,values) {
    preserveTimeline(data);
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
    saveMark(data,chapterMark(item));
}
// Timeline is a view of play, independent of the rolling planner. Store boundaries
// and receipts, never another transcript. Keep each judgment on the turn that made it.
function chapterMark({at,who,state:s}) {
    return {at,who,theme:s.theme,end:s.sceneEnded||undefined,
        change:s.movement&&cut(s.movement,180),answer:s.uptake?.at,result:s.uptake?.result};
}
function saveMark(data,item) {
    const log=data.chapters??=[];
    const old=log.findLast(x=>x.at===item.at && x.who===item.who);
    if(old) {
        if(old.answer && !item.answer) {delete item.answer;delete item.result;}
        Object.assign(old,item);
    }
    else log.push(item);
}
// Before this version some deliveries survived only on an archived reading.
function* savedMarks(data) {
    for(const f of [...(data?.milestones??[]),...(data?.frames??[])]) {
        yield chapterMark(f);
        for(const r of f.deliveries??[]) yield {at:r.at??r,who:f.who,sent:true,
            cue:r.mode==='watch'?f.archivedWatch:f.archivedCue};
    }
    for(const {at,who,cue} of data?.receipts??[]) yield {at,who,sent:true,cue};
}
export function preserveTimeline(data) {
    if(!data.chapters?.length) for(const item of savedMarks(data)) saveMark(data,item);
}
// Keep the words of a quote through emphasis, smart quotes or line wrapping.
const plainWords=t=>' '+String(t??'').normalize('NFKC').toLowerCase().replace(/['’*_]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim()+' ';
export const quotes=(text,quote)=>plainWords(quote).length>2 && plainWords(text).includes(plainWords(quote));
// These marks belong to selected replies. Never keep the premise in a receipt.
export function hiddenState(c,pos,data) {
    const secret=data?.hidden;
    if(!secret)return;
    const traces=[];
    let shown, sent;
    for(const mark of data.chapters??[]) {
        if(!mark.secret && !mark.attempt)continue;
        const i=parseInt(mark.at)-1;
        if(pos.keys[i+1]!==mark.at)continue;
        if(mark.attempt===secret.order)sent=i;
        const proof=mark.secret;
        if(proof?.id!==secret.id || !quotes(readReply(c.chat[i]?.mes||'').text,proof.quote))continue;
        if(proof.kind==='shown')shown={...proof,index:i};
        else if(!traces.includes(proof.quote)) traces.push(proof.quote);
    }
    return {...secret,traces:traces.slice(-3),shown,sent,ready:!!secret.manual && sent===undefined && !shown};
}
export function markSecret(data,pos,proof) {
    const at=pos.keys[proof.index+1];
    if(!at || !data.hidden)return;
    saveMark(data,{at,who:pos.who,secret:{...proof,id:data.hidden.id}});
}
export function delivered(data,pos,receipt) {
    preserveTimeline(data);
    add(data.receipts,pos,receipt);
    saveMark(data,{at:pos.at,who:pos.who,sent:true,cue:receipt.cue,...(receipt.attempt?{attempt:receipt.attempt}:{})});
}
function passage(text,book=false) {
    return text.replace(trackers,'').replace(/\[PLAN\][\s\S]*?\[\/PLAN\]|<(svt|trk)\b[^>]*>[\s\S]*?<\/\1>/gi,'')
        .replace(/(?:\*\*)?(?:RIDE BOOKER|Suggested actions:)[\s\S]*$/i,'').replace(book?/[ \t]+/g:/\s+/g,' ').trim();
}
export function chapters(c,pos,data,book) {
    const valid=new Set(pos.keys), marks=new Map(), answers=new Map();
    const keep=item=>{
        if(item.who!==pos.who || !valid.has(item.at))return;
        marks.set(item.at,{...marks.get(item.at),...item});
        if(item.answer && valid.has(item.answer)) answers.set(item.answer,item.result);
    };
    for(const m of data?.chapters??[]) keep(m);
    for(const item of savedMarks(data)) keep(item);
    const skip=pos.members?openingIds(c,pos):new Set();
    const pages=[];
    let page,lastTheme='',next=true;
    const nodes=new Map();
    // Book can bridge older compressed stretches. Never stand in for a new swipe.
    for(const n of book?.nodes??[]) {
        if(Number.isInteger(n.floorStart) && Number.isInteger(n.floorEnd) && n.floorStart>=0 &&
            n.floorEnd>=n.floorStart && n.floorEnd<c.chat.length-1 && n.text &&
            c.chat.slice(n.floorStart,n.floorEnd+1).every((m,j)=>!skip.has(n.floorStart+j) &&
                (m.is_user || m.extra?.bbs_hidden && (m.swipe_id??0)===(m.extra.bbs_leaf?.swipe??0))))
            nodes.set(n.floorStart-(c.chat[n.floorStart-1]?.is_user?1:0),n);
    }
    for(let i=0;i<c.chat.length;i++) {
        const m=c.chat[i], at=pos.keys[i+1], mark=marks.get(at);
        if(skip.has(i)||!wasPlayed(m)||m.extra?.bbs_internal_notice) continue;
        const n=nodes.get(i);
        const reply=readReply(n?.text??m.mes);
        const text=passage(reply.text,!!n);
        // A review after a reply also covers the player's line just before it.
        const theme=(m.is_user && marks.get(pos.keys[i+2])?.theme) || mark?.theme;
        // A new caption for every turn isn't a scene break. Keep short exchanges together.
        const changed=theme && lastTheme && lastTheme!==theme && page?.rows.length>=6;
        const kind=n?'Book':!text?'Gap':'Chat';
        const answering=!m.is_user && c.chat[i-1]?.is_user;
        if(next || kind!==page.kind || (n && n.floorEnd>n.floorStart) || (!answering && (changed || page.rows.length>=12))) {
            page={first:i,kind,rows:[]};
            pages.push(page);
        }
        if(theme) lastTheme=page.theme=theme;
        page.time||=n?.timeStart||reply.time;
        page.last=n?.floorEnd??i;
        next=false;
        if(n) page.rows.push({index:n.floorStart,speaker:'BaiBai Book',text});
        // A compressed passage can cover several deliveries. Keep their actual
        // reply and outcome separate from the Book's account.
        for(let j=i;j<=page.last;j++) {
            const key=pos.keys[j+1], inner=marks.get(key), said=c.chat[j];
            if(inner?.theme) lastTheme=page.theme=inner.theme;
            if(!said.is_user && inner?.end) next=true;
            if(n && !inner?.sent && !inner?.secret) continue;
            page.rows.push({index:j,speaker:said.is_user?'You':said.name,
                text:excerpt(n?passage(readReply(said.mes).text):text,200),sent:inner?.sent,
                secret:inner?.secret?.id===data?.hidden?.id?inner?.secret:undefined,
                cue:inner?.cue,uptake:answers.get(key),change:inner?.change});
        }
        i=page.last;
    }
    return pages.reverse();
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
/** Something the player said, which outlives another version of the latest reply. */
export const addSaid=(list,pos,values,limit)=>add(list,pos,{from:pos.turn,...values},limit);
// A fork gets a copy of the entire ST header. Remove events beyond the fork even if
// the user later types the same words. Retain alternate swipes within the original chat.
export function trimBranch(data, pos, identity) {
    // Earlier versions kept manual edits without dates. Protect the saved
    // profile up to this opening and let later play develop it normally.
    for (const e of data.profiles??[]) if (e.by==='you' && e.field && e.time==null) {
        e.time=Date.now();e.through=pos.keys.length-1;
    }
    if (data.origin && data.origin !== identity) {
        const valid = new Set(pos.keys);
        for (const k of ['chapters','frames','milestones','notes','messages','receipts','specialists','presence','feedback','dismissed','profiles','guesses','profileRuns','corrections']) data[k] = (data[k]||[]).filter(x => valid.has(x.at));
    }
    if (data.castReset?.from>pos.keys.length-1) {
        data.castReset.from=pos.keys.length-1;
        data.castReset.versions=[];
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
// Preset output is untrusted text. Never open it as a document. Only a named
// panel (or a titled disclosure) can contribute advisory notes.
const panel=/^(?:details|tracker|state|status|statusblock|scene_state|status_tracker|tracking|state_tracker|scene_tracker|threads|internal_states|gm_notebook|world_ledger|story_notes|sola_hud|hud_summary|svt|trk|ride_booker)$/i;
const heading=/\b(?:ride booker|goals\s*\/\s*agendas|social dynamics|living world|story (?:threads|notes)|world ledger|internal states|gm['’]?s notebook|npc (?:agenda|location)s?|status|thread keeper|bonds|tracker|plot points|relationships|factions|seeds|ramifications|inventory|quests|inner feelings|plotlines|continuity|undercurrents|companions|meanwhile|world sim|physics & world)\b/i;
const fields={ch:'Chapter',cs:'Cast',lc:'Location',wx:'Weather',tm:'Time',bg:'Background',hg:'Hunger',th:'Thirst',ai:'Condition',sx:'Motives'};
const markup=/<(\/?)([a-z][\w:.-]*)(?=[\s/>])(?:[^<>"']|"[^"]*"|'[^']*')*>/gi;
function plainNotes(raw) {
    const lines=raw.replace(/\x60{3}[\s\S]*?(?:\x60{3}|$)/g,'').replace(/<(script|style|pre|code|svg|think(?:ing)?|thoughts?|reasoning|analysis|true_thoughts?|bbi_image|image(?:_?prompt)?|suggest(?:ed)?_?actions?|choices|ob)\b[^>]*>[\s\S]*?(?:<\/\1>|$)/gi,'\n')
        .replace(markup,(_,end,tag)=>{
            tag=tag.toLowerCase();
            if(!end && Object.hasOwn(fields,tag))return '\n'+fields[tag]+' · ';
            return /^(?:b|i|em|strong|span|a|u|font|small|sub|sup)$/.test(tag)?'':'\n';
        })
        .replace(/&(?:nbsp|#160);/gi,' ').replace(/&amp;/gi,'&').replace(/&#124;/g,'|')
        .replace(/\{\{[\s\S]*?\}\}|[*#_~]/g,'').split(/\r?\n/);
    const kept=[];
    for(let line of lines) {
        line=line.replace(/\s+/g,' ').trim();
        if(!line||/[<>{}\x60]/.test(line)||!/\p{L}|\d/u.test(line)||/^.{0,4}(?:RIDE BOOKER|Tracker)$/i.test(line))continue;
        if(/^(?:[-•]\s*)?(?:suggested (?:actions|replies)|image prompts?|choices for|next actions?|what (?:can|will) you do|reasoning|analysis|chain of thought)\b/i.test(line))break;
        if(/^(?:[-•]\s*)?(?:\[(?:D|R)\]|(?:debug|instructions?|prompt|system|assistant|could pay off by|ignore (?:all|previous))\b)/i.test(line))continue;
        kept.push(line);
    }
    return kept.join('\n');
}
function panels(source,collect=false) {
    if(!/[<&]|RIDE BOOKER|\[PLAN\]/i.test(source))return {body:source,notes:''};
    const text=source.replace(/\[PLAN\][\s\S]*?(?:\[\/PLAN\]|(?=<bbs_start\b))/gi,'')
        .replace(/&(?:amp;)?(?:lt|#0*60|#x0*3c);/gi,'<').replace(/&(?:amp;)?(?:gt|#0*62|#x0*3e);/gi,'>')
        .replace(/<!--[\s\S]*?-->|<(script|style|thinking|think|reasoning|analysis|svg|image_prompt|suggested_actions)\b[^>]*>(?:[\s\S]*?<\/\1>|[\s\S]*?(?=<bbs_start\b))/gi,'');
    let body='',from=0,begin=0;
    const stack=[],found=[];
    for(const tag of text.matchAll(markup)){
        const name=tag[2].toLowerCase();
        // A broken wrapper before the scene cannot swallow the dated reply.
        if(name==='bbs_start' && !tag[1] && stack.length){stack.length=0;from=tag.index;}
        if(!panel.test(name) && !(name==='div' && (stack[0]==='div' || (!stack.length && /(?:tracker|story.notes|world.ledger|status.panel)/i.test(tag[0])))))continue;
        if(!tag[1]){
            if(tag[0].endsWith('/>'))continue;
            if(!stack.length){body+=text.slice(from,tag.index);begin=tag.index;}
            stack.push(name);
        }else if(stack.length){
            const matched=name===stack.at(-1);
            if(!matched && stack.length>1) {
                const enclosing=stack.lastIndexOf(name);
                if(enclosing<0)continue;
                stack.length=enclosing;
            } else stack.pop();
            if(stack.length)continue;
            from=tag.index+tag[0].length;
            if(!collect||!matched)continue;
            const raw=text.slice(begin,from);
            if(name==='details' && !heading.test(raw.slice(0,320).replace(markup,' ')))continue;
            const clean=plainNotes(raw);
            if(clean && !/^.{0,4}(?:Story Threads|GM['’]?s Notebook|Status)$/i.test(clean)) found.push(clean);
        }
    }
    if(!stack.length)body+=text.slice(from);
    const start=body.search(/^[ \t*#📕]*RIDE BOOKER[ \t*:]*\r?$/im);
    if(start>=0){
        if(collect)found.push(plainNotes(body.slice(start)));
        body=body.slice(0,start);
    }
    return {body,notes:found.join('\n').trim()};
}
export async function writerNotes(c,pos,viewFrom=0) {
    const hidden=pos.members?openingIds(c,pos):null;
    const i=c.chat.findLastIndex((m,j)=>!m.is_user&&!m.is_system&&!m.extra?.bbs_internal_notice&&!hidden?.has(j));
    if(i<viewFrom || i<0)return '';
    let notes=panels(String(c.chat[i].mes??''),true).notes;
    if(!notes)return '';
    // Measure the final text with ST's active tokenizer, never the wrapper.
    if(c.getTokenCountAsync) try {
        for(let n=0;n<3;n++) {
            let timer;
            const count=await Promise.race([c.getTokenCountAsync(notes),new Promise(resolve=>{
                timer=setTimeout(()=>resolve(0),1200);
            })]).finally(()=>clearTimeout(timer));
            if(!(count>0))break;
            if(count<=1000)return notes;
            notes=cut(notes,Math.floor(notes.length*980/count));
        }
    } catch {/* Tokenizer unavailable. */}
    const bytes=new TextEncoder().encode(notes);
    return bytes.length<=1000?notes:new TextDecoder().decode(bytes.slice(0,1000)).replace(/\uFFFD$/,'').trimEnd();
}
// Keep both the setup and the outcome inside a bounded message.
export function excerpt(value, limit) {
    if (typeof value !== 'string'||limit<=0) return '';
    if(limit<5)return value.trim().slice(0,limit);
    const clean = value.trim();
    if (clean.length <= limit) return clean;
    const head = Math.floor((limit - 3) / 2);
    return clean.slice(0, head) + ' … ' + clean.slice(-(limit - head - 3));
}

/** The story in a reply, and the last story time it gives. */
export function readReply(mes) {
    // Reasoning can talk about the tags before the reply uses them.
    const source=panels(String(mes??'')).body;
    const starts=[...source.matchAll(START)], ends=[...source.matchAll(END)];
    const time=[...starts,...ends].sort((a,b)=>a.index-b.index).at(-1)?.[1].trim().slice(0,120) ?? '';
    const from=starts.length ? starts[0].index+starts[0][0].length : 0;
    const last=ends.findLast(e=>e.index>=from);
    const tidy=text=>text.replace(START,'').replace(END,'')
        .replace(/(?:\r?\n)?<(bbi_image|bbs_items|bbs_vars|true_thoughts?)\b[^>]*>[\s\S]*?<\/\1>/gi,'')
        .replace(/^[ \t]*\[COLORS:[^\]\n]*\][ \t]*$/gim,'').replace(MARKUP,'').replace(statusLine,'').trim();
    // A closing timestamp can be followed by more play and a mislabelled final start.
    // With a genuine new opening directly after the end, read that unfinished section too.
    const open=last && starts.at(-1)?.index>last.index ? starts.at(-1) : null;
    const to=open ? (tidy(source.slice(last.index+last[0].length,open.index)) ? open.index : undefined) : last?.index;
    const played=tidy(source.slice(from,to));
    // Tags with nothing between them mark no scene. Read the reply as it stands.
    return {text:/[\p{L}\p{N}]/u.test(played) ? played : tidy(source),time};
}
const spokenPart=text=>narrative(text)
    .replace(/\[PLAN\][\s\S]*?\[\/PLAN\]|<(bbi_image|svt|trk)\b[^>]*>[\s\S]*?<\/\1>/gi,'')
    .replace(/<(think|thinking|reasoning)\b[^>]*>[\s\S]*?<\/\1>/gi,'');
/** Every reply this viewpoint has played, also those the Book has put away. Read only to check a quote. */
export function playedReplies(c,pos,slips) {
    const hidden=pos.members?openingIds(c,pos):new Set();
    return c.chat.flatMap((m,id)=>{
        if (m.is_user || slips.has(id) || hidden.has(id) || m.extra?.bbs_internal_notice || !wasPlayed(m)) return [];
        const text=spokenPart(readReply(m.mes).text).replace(/\*\*Suggested actions:\*\*[\s\S]*$/i,'').replace(trackers,'').trim();
        return text ? [{id,user:false,name:m.name,text}] : [];
    });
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
        const spoken=spokenPart(reply.text);
        const current=!m.is_user && !m.is_system && !seenReply && !!spoken.trim();
        if (current) {
            seenReply=true;
            storyTime=reply.time;
            const inline=String(m.mes??'').match(trackers)?.at(-1);
            if(inline) tracker=plainNotes(inline);
        }
        const text = spoken.replace(/\*\*Suggested actions:\*\*[\s\S]*$/i,'').replace(trackers,'').trim();
        if (missing.delete(id) && m.is_system && text && !m.is_user && pending.length < 3)
            pending.unshift('Unsummarized reply '+id+' · '+text.slice(-900));
        if (m.is_system || !text || scene.length>=limit) continue;
        scene.unshift({id,user:!!m.is_user,name:m.name,text});
    }
    return {scene,tracker,storyTime,pending};
}
// Spend the same allowance on history the Director cannot already see.
// Keep a summary spanning the cut, since it may be the only record of earlier play.
function olderBook(book,scene) {
    const nodes=book?.nodes, edge=scene[0]?.id;
    if (!nodes?.length || edge==null || !nodes.some(n=>Number.isInteger(n?.floorStart) && n.floorStart>=edge))
        return book?.text?.slice(-3650);
    const older=[];
    let left=3650;
    for (let i=nodes.length-1; i>=0 && left>0; i--) {
        const n=nodes[i];
        if (!n?.text || (Number.isInteger(n.floorStart) && n.floorStart>=edge)) continue;
        const time=n.timeLabel || [...new Set([n.timeStart,n.timeEnd].filter(Boolean))].join(' - ');
        const text=time ? '【'+time+'】'+n.text : n.text;
        older.unshift(text.slice(-left));
        left-=text.length+2;
    }
    return older.join('\n\n');
}
export function evidence(c, pos, book, lore) {
    const {scene,tracker,storyTime,pending}=visibleScene(c,pos,book,10);
    const own = c.chatMetadata?.[KEY]?.lore;
    const constant = (own && !own.left) || pos.group ? [] : pos.people
        .flatMap(ch => ch.data?.character_book?.entries ?? []).filter(e=>e.enabled!==false && e.constant).map(e=>e.content);
    return {scene, tracker, storyTime, book:[olderBook(book,scene),...pending].filter(Boolean).join('\n'),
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
    if (data.corrections?.some(x=>x.field==='reading' && !x.seen && x.who===pos.who && holds(x,new Set(pos.keys)))) return 'Reading corrected';
    if (frame.at===pos.at && !frame.extended) return '';
    const replies=c.chat.slice(parseInt(frame.at,10)).filter(m=>!m.is_user && wasPlayed(m)).length;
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
    // The prompt sets its own full stop behind a cue.
    cue=String(cue??'').replace(/[.\s]+$/,'');
    if (!cue) return false;
    if (typeof prompt==='string') return prompt.includes(cue);
    if (Array.isArray(prompt)) return prompt.some(item=>includesCue(item,cue));
    return !!prompt && typeof prompt==='object' && includesCue(prompt.content ?? prompt.text, cue);
}

// Continue appends to the existing reply, changing its prefix key in place.
export const carryLore=(lore,to)=>{for (const k of ['changes','asks','runs']) for (const x of lore[k]??[]) if (to.has(x.at)) x.at=to.get(x.at);};
// The same story under new keys, after Continue or a correction in an older message.
function carry(data,to) {
    const move=x=>{if (to.has(x?.at)) x.at=to.get(x.at);if (to.has(x?.from)) x.from=to.get(x.from);};
    for(const m of data.chapters??[]) {move(m);if(to.has(m.answer))m.answer=to.get(m.answer);}
    const frames=[...data.frames,...(data.milestones??[])];
    for (const k of ['receipts','notes','messages','specialists','presence','feedback','dismissed','profiles','guesses','profileRuns','corrections']) (data[k]??[]).forEach(move);
    if (data.lore) carryLore(data.lore,to);
    for (const f of frames) {
        move(f);move(f.state?.uptake);
        if (f.deliveries) f.deliveries=f.deliveries.map(d=>typeof d==='string'?to.get(d)??d:(move(d),d));
    }
}
/** An older message was corrected in place. What came after it still belongs to this story.
    The latest reply is left out: there the Director reads again. */
export function carryEdit(data,before,pos,index) {
    if (!data?.frames || before?.scope!==pos.scope || before.keys.length!==pos.keys.length || !(index>=0) || index>=pos.keys.length-2 ||
        before.keys[index]!==pos.keys[index] || before.keys[index+1]===pos.keys[index+1]) return null;
    const to=new Map(before.keys.map((key,i)=>[key,pos.keys[i]]).slice(index+1));
    carry(data,to);
    return to;
}
// Carry the old reading only as history, never offer its cue twice.
export function extendReply(data,pos,before,last) {
    if (!last || last.is_user || last.name!==before.name || (last.swipe_id??0)!==before.swipe ||
        pos.keys.at(-2)!==before.parent || !narrative(last.mes).startsWith(before.text) ||
        before.at===pos.at || !before.text) return null;
    for (const f of data.frames) if (f.at===before.at) f.extended=true;
    const to=new Map([[before.at,pos.at]]);
    carry(data,to);
    return to;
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
    const receipt=data.receipts.findLast(r=>own(r) && r.cue && c.chat.slice(parseInt(r.at,10)).some(m=>m.is_user && wasPlayed(m)));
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
export function turnBoundary(c,mode,actor) {
    if (mode!=='watch') return '';
    const player=String(c.name1||'the player').replace(/[{}<>\r\n]/g,'').slice(0,100);
    return '[Watch · '+player+' does, says and decides nothing in this reply. That outranks any rule about carrying their actions forward. '+(actor||'Someone else')+' acts. Stop before '+player+' would answer.]';
}
// The player's own choice, so the cast can carry it through ordinary scenes.
// Nothing the Director planned, guessed or hid belongs here.
export const genreOf=data=>String(data?.genre?.text || data?.genre?.read || '').replace(/\s+/g,' ').trim();
export function genrePrompt(genre) {
    return genre ? '[Genre of this story: '+genre.replace(/[\[\]{}<>]/g,'')+' · It sets the tone and what is ordinary here. What was played wins.]' : '';
}
/** The longest Experience. Every place that saves, shows or sends one uses this. */
export const EXPERIENCE_MAX=2500;
export function experiencePrompt(theme) {
    const text=String(theme??'').replace(/\s+/g,' ').trim();
    if (!text) return '';
    return '[The player chose this experience for the whole story: '+text.replace(/[\[\]]/g,'')+' · It runs through every scene, in what people want, say and do to each other. Nobody knows of it or names it.]';
}
// A direction, the way a director gives it. The writing model finds the scene for it.
export function scenePrompt(cue,mode,state) {
    const watch=mode==='watch'?'The cast goes on by itself.':'';
    if (!cue) return watch?'[Watch. '+watch+']':'';
    cue=cue.replace(/[.\s]+$/,'')+'.';
    return '[Director: '+[watch,cue,state?.pace==='shared'
        ? 'Only in the background, as one brief '+(state.channel||'local detail')+'. Nobody turns the scene towards it.'
        : (watch?'':'The player’s line is answered first. A line that moves the story to another place or time leaves this move behind. ')+'How this comes about, who says what and how it looks is yours. What it tells you about them shows and is never spoken.'].filter(Boolean).join(' ')+']';
}
// Keep the player’s sentence authoritative, even when the planner takes a
// back seat. No story content and no extra call to the Director. How the player's body
// moves belongs to the user's own prompt. Their words, mind and decisions stay protected.
export function playerReminder(c,mode,enabled=true) {
    if (!enabled || mode!=='normal' || !c.chat.at(-1)?.is_user) return '';
    return '[The player’s line stands as written. In what they say, "I" is the player and "you" is whoever they speak to. How far to carry it out follows the main prompt’s rules for the player’s character. If it has none, show only what they stated. Their words, thoughts and decisions are theirs alone. Let skipped questions rest unless something at stake now requires an answer.]';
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
                if (!m.is_user || !wasPlayed(m)) continue;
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
        if(!m || m.is_user || !wasPlayed(m) || m.name!==pos.speakers[0]) continue;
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
    const replies=c.chat.slice(-10).filter(m=>!m.is_user && wasPlayed(m)).slice(-3);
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
    const past=observation?' [Already played, earlier in the story and over by now: '+JSON.stringify(observation)+']':
        previous?' [An earlier visit, over by now. It replaces the card’s opening: '+JSON.stringify(previous.passage)+(previous.timeHint?' The present scene begins '+previous.timeHint+'.':'')+']':'';
    const {background,parallel,approach}=frame.state;
    const scene=visibleScene(c,pos,null,3).scene.filter(m=>m.id>=(frame.viewFrom??0));
    const clue=offered?.state.cue && offered.state.move?.kind==='clue' && offered.state.approach==='initiative';
    // A fight is read from the words. For everything else the Director says what the moment is about.
    // A preview cannot label the player's next exchange. A delivered move, its
    // ongoing action or a review of this line can. A fresh fight is read live.
    const current=!between && (offered || frame.at===pos.at || frame.state.playing);
    const skill=specialists[selectSpecialist(scene) || (current && approach!=='listen' ? frame.state.specialist || (clue?'mystery':'') : '')];
    if(skill && delivery) delivery.skill=skill;
    // Watch can be a pause in a personal exchange. It never goes back to the card's opening.
    const pause=!between && approach==='listen' && background==='quiet' && !last?.is_user;
    const says=[approach!=='listen' && 'Play what these people want now, what they do about it and what it costs them, even during ordinary work.',
        !between && ['repeat','change'].includes(background) && 'The last background business has already played. Leave it out.',
        !between && background!=='repeat' && background!=='change' && parallel?.unseen && 'What goes on elsewhere stays there until it reaches someone here.',
        pause && 'The opening situation is over.',skill?.hint,
        repeatedOpening(c) && 'Recent replies start alike. Start this one differently.'].filter(Boolean).join(' ');
    return ((says ? '['+says+']' : '')+past).trim();
}
// A prepared move waits only when the player's line puts the story somewhere else: they leave, time
// passes, or they step out of the story. An objection is part of the scene. What it does to the move
// is up to whoever makes it, never to a word list.
const duration='(?:an?|half an?|one|two|three|four|five|six|seven|eight|nine|ten|twelve|a few|many|some|several|a couple of|\\d+) (?:more |full |long |quiet |whole )?';
const longSpan=duration+'(?:days?|nights?|weeks?|months?|years?)(?! (?:a|per|each|every) (?:day|week|month|year)\\b)';
const span='(?:'+duration+'(?:minutes?|hours?)|'+longSpan+')';
const ELSEWHERE=new RegExp([
    '\\b(?:i|we) (?:(?:wait|stay|sleep|rest|travel) '+longSpan+'|sleep through the night)\\b',
    '(?:^|[.!?:;,\\n*_—–])\\s*(?:then |and |so )?'+span+' (?:(?:has |have )?pass(?:es|ed)?|go(?:es)? by|went by)\\b(?!\\s+since\\b)',
    '\\b(?:skip(?:ping)?|fast[ -]?forward|jump(?:ing)?) (?:ahead|forward|'+span+'|to (?:the )?(?:morning|dawn|evening|night|noon|midnight))\\b',
    '\\b(?:i|we) (?:wait|stay|sleep|rest|work|travel|march|ride|sail)(?: [a-z]+){0,4} (?:(?:until|till) (?:the )?(?:morning|night|nightfall|noon|midnight|dawn|dusk|sunset|sunrise|evening)|for '+longSpan+')\\b',
    `^\\s*[*_]*(?:at|by) (?:midnight|noon|dawn|dusk|sunrise|sunset|\\d{1,2}(?::\\d{2}|\\s*[ap]\\.?m\\.?))\\b`,
    `\\b(?:an?|one|half an?) (?:minute|hour|day|week|month|year) later\\b`,
    `\\booc\\b`,`^\\W*correction\\b`,`\\bi meant\\b`,
    `\\b(?:later that|(?:the )?next (?:day|morning|evening|night|week|month|year)|(?:minutes|hours|days|weeks|months|years) later|after (?:\\d+|an?|some|several|a few|two|three|half an?) (?:minutes?|hours?|days?|weeks?|months?|years?)|time ?skip)\\b`,
    `\\b(?:we|i) leave(?=\\s*(?:$|[.!?,]|(?:for|through|by|to|now|together|(?:the |this |my |our )?(?:room|house|home|scene|building|place|city|town|village|inn|tavern|bar|shop|market|school|office|station|camp|ship|party))\\b))`,
    `\\b(?:we|i) (?:(?:go|head|walk|drive|ride) (?:home|away)|walk out)\\b`,
].join('|'),'i');
// Giving an order is play. Staging an event or writing the cast's response directs the reply.
// A stated situation followed by the player's actions fixes just the setup.
const TAGGED=/\[\s*(?:director|ooc|narrator|scene)\b[^\]]*\]|\(\s*ooc\b|(?:^|\s)ooc\s*:/i;
const TOLD="(?!(?:to|and|or|nor|about|for|with|in|on|at|from|by|into|onto|out|off|up|down|over|of|who|that|if|when|because|while|as|where|how|what|why|but|so|again|together|here|there|inside|outside|home|away|back|a|an|the|my|our|his|her|their|your|it|him|them|me|us|too|also|please|come|let|i|you|we)\\b)[\\p{L}']+";
const BE='(?!(?:is|are|was|were|has|had|have|can|could|will|would|should|must|may|might|does|did|do|needs?|wants?)\\b)';
export function direction(c,names=[],line=c.chat.at(-1)) {
    if (!line?.is_user) return 'play';
    const mes=String(line.mes??'').replaceAll('’',"'");
    if (TAGGED.test(mes)) return 'full';
    const others=[...new Set(names.flatMap(n=>[n,...n.split(/\s+/)]))].filter(n=>n.length>2 && !samePlayer(n,c.name1) && !/^(?:the|and|lady|lord|sir|mrs?|miss|captain|old|sergeant|doctor|dr)$/i.test(n))
        .map(n=>n.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|');
    // Speech is speech. What stands between asterisks is told, and bare words are told when speech has quotes.
    const speech=/["“”]/, starred=!speech.test(mes) && mes.match(/\*[^*]+\*/g);
    const told=starred ? starred.join(' . ').replaceAll('*','') : mes.replace(/["“][^"“”]*["”]/g,' ¶ ').replace(/["“][^"“”]*$/,' ¶ ');
    const sure=!!starred || speech.test(mes) || c.chat.slice(-40).some(m=>m.is_user && speech.test(m.mes));
    // "I put it where A and B sit" gives a location. Leave any following event intact.
    const list=others && `(?:${others})(?:\\s*,\\s*(?:${others}))*\\s*,?\\s+and\\s+(?:${others})\\b`;
    const actions=others && told.replace(new RegExp(`\\b(?:(?:where|wherever|which|whom|whose|so that)\\s+${list}|(?:to|at|with|for|beside|near|behind|between|tell|ask|told|asked)\\s+${list}(?=\\s*(?:[a-z]+ly\\s*)?(?:$|[¶.!?;,:\\n]))|so\\s+${list}(?=\\s+(?:can|cannot|could)\\b))`,'giu'),' ');
    if (others && new RegExp(`(?:^|[.!?;,:¶\\n—–]|\\b(?:then|and|while|after|before|later|meanwhile|suddenly|until)\\b)\\s*(?:${others})\\s+(?:(?:then|just|now|slowly|quickly|suddenly|finally|only)\\s+)?${sure?'':BE}${TOLD}`,'iu').test(actions)) return 'full';
    if (setsScene(told)) return 'partial';
    // Narrating an event needs no named actor. Keep quoted speech and the player's own actions out.
    const passage=told.trim(), staged=/^then\s+/i.test(passage);
    const words=passage.split(/\s+/).length, self=(passage.match(/\b(?:i|im|me|my|mine|we|our|us)\b/gi)||[]).length;
    const event=(sure || staged) && !passage.includes('¶') && !/[?]\s*$/.test(passage) &&
        words>=(staged?4:8) && self*40<=words &&
        new RegExp(`^(?:then\\s+)?(?:the|a|an|there|it|outside|inside|meanwhile|somewhere|later|at|that|by|in|some|several${others?'|'+others:''})\\s+(?!,)`,'iu').test(passage);
    return event?'full':'play';
}
export function directs(c,names,line) {
    return direction(c,names,line)==='full';
}
// An outside circumstance before a first-person action can replace a preview.
// A time phrase alone ("at noon I go home") only changes timing.
function setsScene(text) {
    const own=text.search(/\b(?:i|im|we)\b/i);
    if (own<=0) return false;
    const lead=text.slice(0,own).trim();
    return /[,.;:]$/.test(lead) &&
        /^(?:then\s+)?(?:the|a|an|there|it|outside|inside|at|by|in|only|some|several)\s/i.test(lead) &&
        /\b(?:there|is|are|was|were|left|remain|remains|has|have|had)\b/i.test(lead);
}
const samePlayer=(name,player)=>String(player??'').toLowerCase().split(/\s+/).concat(String(player??'').toLowerCase()).includes(name.toLowerCase());
export const DIRECTED='[The player directs this reply. What they wrote happens as they wrote it. What stands in OOC or after Director: is an instruction to you and is never spoken in the scene. Build the scene from their words alone.]';
export function holdPreview(c,frame) {
    const m=c.chat.at(-1);
    // The player wrote this move and this line.
    if (frame?.state?.yours) return false;
    if (!frame?.afterReply || !m?.is_user) return false;
    const told=String(m.mes??'').replace(/["“][^"“”]*(?:["”]|$)/g,' ¶ ');
    // A return to a named place can finish the trip before a preview can play.
    const returned=/(?:^|[.!?;¶\n])\s*(?:[Ii]|[Ww]e) (?:walk|head|drive|ride|go|follow [\p{L}’' -]+|match [\p{L}’' -]+ pace) back (?:home\b|to the \p{Lu})/u.test(told);
    return returned || ELSEWHERE.test(told) || setsScene(told);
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
export const activityMatches=(data,frame)=>frame?.state?.yours || (frame?.activity??3)===(data?.activity??3);
export function playable(c, pos, data, mode='normal',roundAnchor=null) {
    if (!data?.enabled || data.paused || !pos.available) return null;
    const {frame:original,note}=reading(data,pos);
    const reserve=mode==='watch' && original?.at===pos.at && original.state.watch;
    const frame=reserve?{...original,state:{...original.state,...reserve}}:original;
    if (!activityMatches(data,frame) || holdPreview(c,frame) || !frame?.state.cue || frame.extended || frame.noteId !== note?.id) return null;
    const anchor = c.chat.at(-1)?.is_user ? pos.keys.at(-2) : pos.at;
    if (frame.at !== pos.at && frame.at !== anchor && frame.at !== roundAnchor) return null;
    if (data.receipts.some(x=>x.frame===frame.id && pos.keys.includes(x.at))) return null;
    const speaker = c.characters[c.characterId]?.name;
    if (frame.state.actor && frame.state.participants?.some(m=>m.name===frame.state.actor&&m.presence==='away'))return null;
    if (frame.state.speaker !== speaker || !pos.speakers.includes(speaker)) return null;
    if (/[{}]/.test(frame.state.cue)) return null; // no ST macros
    return frame;
}

