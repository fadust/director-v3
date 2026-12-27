import {specialists,selectSpecialist} from './specialists.js';
import {readScene} from './cast.js';
import { extractJson } from './json.js';
import {MISSION,MOVES,instructions} from './instructions.js';

const RIPE=8;
// Look for an opening after a lull without requiring a move.
function rhythm({previous,personaChanged,experienceChanged}) {
    if (personaChanged || experienceChanged || !Number.isFinite(previous?.still)) return '';
    return (previous.run??0)>=2 ? '\n- Rhythm: two moves have run together. Leave cue "" and let the cast play. Only a reveal or payoff may break in.' :
        previous.still===0 ? '\n- Rhythm: a move has just gone to the cast. Let it land. Intervene only for a fresh consequence, a new opening or a direct need.' :
        previous.still>=3 ? '\n- Rhythm: no move for '+previous.still+' reviews. Check for an overlooked consequence. Otherwise leave room.' : '';
}

// Put the player's own answer beside the offer it answered.
function answerTo({openOffer,scene}) {
    const line=scene?.find(m=>m.user && m.visible!==false && m.id>openOffer.playedIn)?.text;
    return line ? {playerAnswer:excerpt(line,400)} : {};
}

const CHAT_SYSTEM = `DIRECTOR_V3_CHAT
${MISSION}
Here you are speaking privately with the player, outside the roleplay. Answer their question or help develop their idea. Use the JSON evidence packet as story material. Only "request" is the current conversation request. The persona remains under the player's control. The player's chosen experience is a creative preference, never a played event. Discuss changes as ideas. Only the player can set the experience in Scene.

When "spoilers" is false, use the visible exchange and what the player has said in this conversation. Distinguish what is known from guesses. Do not infer or expose a secret as a fact. Ask before exploring something the player has not uncovered. When "spoilers" is true, you may discuss the private notes. Clearly separate possibilities, things someone believes and established events. Never treat discussion as an event, move fictional time or write a scene into the chat.

Output only {"answer":"concise natural response","idea":"one short actionable suggestion or an empty string","action":"discuss"}.
Use "discuss" whenever the user asks a question, explores an idea, or leaves their intent unclear. You may offer an idea for the user to adopt. For an unambiguous direct instruction, "adopt" applies an ongoing creative preference, "scene" applies a direction to the current or explicitly next scene, "defer" saves a possible idea for later, "correct" corrects an interpretation, and "withdraw" clears the current guidance. For any action except "withdraw", capture only the necessary guidance in "idea", away from the conversational answer. Use an empty idea for a withdrawal. Never claim a suggested event has occurred.`;

function excerpt(value, limit) {
    if (typeof value !== 'string'||limit<=0) return '';
    if(limit<5)return value.trim().slice(0,limit);
    const clean = value.trim();
    if (clean.length <= limit) return clean;
    const head = Math.floor((limit - 3) / 2);
    return clean.slice(0, head) + ' … ' + clean.slice(-(limit - head - 3));
}

function take(values, limit) {
    return Array.isArray(values) ? values.slice(0, limit) : [];
}

function visibleExchange(scene) {
    const recent = Array.isArray(scene) ? scene.filter(entry => entry?.visible !== false).slice(-10) : [];
    // The reply being answered is read whole. Most replies fit, however long the preset runs.
    const lastReply=recent.findLastIndex(entry=>entry?.user!==true);
    return recent.map((entry, index) => ({
        id: Number.isSafeInteger(entry?.id) ? entry.id : excerpt(entry?.id, 100),
        name: excerpt(entry?.name, 120),
        user: entry?.user === true,
        text: excerpt(entry?.text, index===lastReply ? 6000 : index>=recent.length-2 ? 1700 : 720),
    })).filter(entry => entry.text);
}

// Keep private asides available to the planner but out of public evidence.
function planningExchange(input) {
    const scene=visibleExchange(input.scene).filter(m=>!input.viewFrom || m.id>=input.viewFrom);
    // Presets also weave *unspoken thoughts* and a wry narrator's *aside* into plain prose.
    // One stressed word stays. So does a reply written in *actions*, where italics are the scene.
    const SPAN=/(?<![*\p{L}\p{N}])\*(?![*\s])([^*\n]+?)(?<!\s)\*(?![*\p{L}\p{N}])/gu;
    for(const m of scene) if(!m.user) {
        const bare=m.text.replace(/["“][^"”\n]*["”]/g,'');
        const spans=[...bare.matchAll(SPAN)].map(x=>x[0]).filter(x=>x.split(/\s+/).length>=4);
        const italic=spans.join('').length, plain=bare.replace(SPAN,'').replace(/\s+/g,' ').trim().length;
        if(!italic || italic>plain*1.2) continue;
        for(const span of spans) m.text=m.text.replace(span,()=>{(m.privateThoughts??=[]).push(span.slice(1,-1).trim());return '';});
        m.text=m.text.replace(/[ \t]{2,}/g,' ').replace(/\n{3,}/g,'\n\n').trim();
    }
    const marked=input.cards?.some(c=>/thoughts?.{0,80}`/i.test(c.description));
    // A preset can define the format instead of the card. Where a reply quotes its
    // speech as Name: "...", a Name: `...` line beside it is an unspoken thought.
    const byFormat=scene.some(m=>!m.user && /^[^:\n`"“]{1,60}:[ \t]*["“]/m.test(m.text));
    if(marked || byFormat) {
        for(const m of scene) if(!m.user) {
            if(!marked) {
                m.text=m.text.replace(/^[^:\n`"“]{1,60}:[ \t]*`[^`\n]+`[ \t]*$/gm, line=>{(m.privateThoughts??=[]).push(line.trim());return '';})
                    .replace(/\n{3,}/g,'\n\n').trim();
                continue;
            }
            m.text=m.text.replace(/(?:^[^:\n`]{1,100}:[ \t]*)?`[^`\n]+`/gm, line=>{
                (m.privateThoughts??=[]).push(line.trim());
                return '';
            }).trim();
        }
    }
    return scene;
}

// Only played, viewpoint-filtered messages receive keys. Keep the text once.
const sentences = new Intl.Segmenter(undefined, {granularity:'sentence'});
function numberedScene(visible) {
    let index = 0;
    return visible.map(({text, ...message}) => {
        const passages = {};
        for (const {segment} of sentences.segment(text)) {
            // Blank lines and closing markup belong with their sentence, not on separate keys.
            if (passages['P'+index] && !/[\p{L}\p{N}]/u.test(segment)) passages['P'+index]+=segment;
            else passages['P'+(++index)]=segment;
        }
        return {...message, passages};
    });
}

function worldEvidence(input, planning = false) {
    const selected=take(input.cards,12);
    let room=10000;
    const weight=c=>c.priority?3:1;
    let weights=selected.reduce((s,c)=>s+weight(c),0);
    const cards=selected.map(card=>{
        const allowance=Math.floor(room*weight(card)/weights);
        weights-=weight(card);
        const personality=excerpt(card.personality,Math.floor(allowance*.18));
        const scenario=excerpt(card.scenario,Math.floor(allowance*.26));
        const description=excerpt(card.description,Math.max(0,allowance-personality.length-scenario.length));
        room-=personality.length+scenario.length+description.length;
        return {name:excerpt(card.name,120),description,personality,scenario,...(card.role?{role:card.role,presence:card.presence}:{})};
    });
    if (planning && input.roster) {
        // Compare sources before truncation. Keep the longest allocated excerpt once.
        const owners = new Map();
        for (const [i, card] of cards.entries()) {
            if (!card.scenario) continue;
            const source = selected[i].scenario;
            const first = owners.get(source);
            if (first === undefined) {
                owners.set(source, i);
                continue;
            }
            if (card.scenario.length > cards[first].scenario.length) cards[first].scenario = card.scenario;
            card.scenario = '';
            card.scenarioRef = first;
        }
    }
    return {
        cards,
        ...(input.roster?{roster:input.roster,unified:input.unified}:{}),
        book: excerpt(input.book, 4400),
        tracker: excerpt(input.tracker, 1600),
        lore: take(input.lore, 6).map(entry => excerpt(entry, 560)).filter(Boolean),
    };
}

function currentThread(input, thread) {
    if (!thread || thread.unseen || input.rereading || !input.scene?.length) return thread;
    // Only prune public reminders. Prior frames retain the original record.
    const recent = [...input.scene.slice(-4).map(m=>m.text), input.playerIntent].join(' ').toLowerCase();
    const words = thread.thread?.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [];
    const terms=[...new Set(words)].filter(w=>!['the','and','for','with','from','under','their','that','this','into','over'].includes(w));
    const tokens=new Set(recent.match(/[\p{L}\p{N}]+/gu));
    return terms.filter(w=>tokens.has(w)).length >= (terms.length>=5 ? 2 : 1) ? thread : undefined;
}

function previousPlan(input) {
    const prior = input.previous;
    if (!prior) return null;
    const offstage = take(prior.offstage, 5).map(entry => excerpt(entry, 270)).filter(Boolean);
    // The person playing has not changed, only their role. Keep how they like to play.
    const guest = prior.guest ? {guest:excerpt(prior.guest,170)} : {};
    // Whoever the player now controls has no part on the call sheet.
    const wants = Object.fromEntries(Object.entries(prior.wants??{}).filter(([name])=>!isPlayer(name,input.persona)));
    const sheet = !input.roster && Object.keys(wants).length ? {wants} : {};
    if (input.personaChanged) return { offstage, ...(!input.experienceChanged && prior.spine?{spine:prior.spine}:{}), ...sheet, ...guest, ...(prior.parallel?.unseen?{privateBackground:prior.parallel.unseen}:{}) };
    return {
        ...(!input.experienceChanged?{theme:excerpt(prior.theme,100),question:excerpt(prior.question,220)}:{}),
        ...(prior.scene ? {sceneAtReview:excerpt(prior.scene,450)} : {}),
        ...(prior.storyTime ? {timeAtReview:excerpt(prior.storyTime,120)} : {}),
        ...(prior.movement ? {movement:excerpt(prior.movement,360)} : {}),
        ...(prior.background ? {background:prior.background} : {}),
        ...guest,
        ...sheet,
        parallel:input.experienceChanged?undefined:currentThread(input,prior.parallel),
        plans: take(input.experienceChanged?[]:prior.plans, 3).filter(plan=>!(plan?.waited>=PLAN_LIFE)).map(plan => ({
            title: excerpt(plan?.title, 110),
            opening: excerpt(plan?.opening, 280),
            release: excerpt(plan?.release, 280),
            basis: excerpt(plan?.basis, 260),
            ...(plan?.waited ? {reviewsWithoutThePlayer:plan.waited} : {}),
        })),
        ...(prior.heading?.to ? {heading:prior.heading.to} : {}),
        ...(!input.experienceChanged && prior.spine ? {spine:prior.spine} : {}),
        ...(Number.isFinite(prior.still) ? {reviewsSinceMove:prior.still} : {}),
        ...(prior.moves?.length ? {recentMoves:prior.moves} : {}),
        ...(input.experience && !input.experienceChanged && prior.arc ? {arc:excerpt(prior.arc,220)} : {}),
        ...(input.experience && !input.experienceChanged && prior.journey ? {journey:prior.journey} : {}),
        ...(!input.experienceChanged && prior.owed?.length ? {owed:prior.owed.map((note,i)=>note+((prior.owedFor?.[i]??0)>=RIPE?' · ripe, waiting '+prior.owedFor[i]:''))} : {}),
        ...(input.experience && !input.experienceChanged && prior.loose?.length ? {looseThreads:prior.loose.map(p=>p.title+' · '+excerpt(p.opening,120))} : {}),
        offstage,
    };
}

function evidencePacket(system, packet) {
    return [{ role: 'system', content: system }, { role: 'user', content: JSON.stringify(packet) }];
}

function technique(input) {
    const recent=(input.scene||[]).filter(m=>m.visible!==false && typeof m.text==='string' && (!input.viewFrom || m.id>=input.viewFrom)).slice(-3);
    if(input.playerIntent)recent.push({text:input.playerIntent});
    const direct=selectSpecialist(recent);
    const focus=direct ? 'Local match: '+direct+(input.playerIntent?'. Already handled unless context calls for another skill.':'. Keep only if the next exchange still needs it.') :
        'Use social for a live contest over standing, recognition, leverage or public embarrassment, psychology for a risky disclosure or test of trust. Leave empty for ordinary work or friendly talk.';
    return '\nOne "specialist" for the next performance only. '+focus+' Other keys only on clear evidence: arc, mystery, politics, combat, tactics, romance.';
}

export function planMessages(input = {}) {
    const lookup = input.archiveAvailable && !input.recalled
        ? '\nSome older Book, campaign or card material did not fit. Only if the scene depends on missing evidence you may instead reply with {"consult":"a short exact name or phrase to look up"}. You have one private lookup. An ordinary complete plan needs no lookup.'
        : input.recalled ? '\nThe private lookup is complete. Treat matches as evidence with their original context. Respond with the final plan now. Leave gaps open.' : '';
    const advice=`
Optional, only when needed. When a visible cast reply explicitly establishes a durable fact the campaign lacks, "amendment":{"kind":"create|update","uid":0,"title":"short topic","keys":["name"],"content":"complete enduring entry","evidence":"verbatim played excerpt","reason":"why permanent"}. Use existing campaign entry IDs only for updates. Never plans, passing moods or ordinary memories. For a material problem, "feedback": one actionable, spoiler-safe continuity correction grounded in visible messages.`;
    const opening = !input.previous && !input.playerIntent && !input.scene?.some(m=>m.user)
        ? '\nNo player line appears in this opening. Preserve exactly who acted, spoke and still owes an answer. Never fill in a player action, reply or offer. Put ongoing actions in movement. Only plan distinct future openings.'
        : '';
    const cutoff = input.playerIntent
        ? '\nStop the factual record at the end of the supplied scene. playerIntent is a pending line for choosing pace, approach and who responds. No response or outcome has happened yet. Keep scene, movement, participants and parallel.now as they were BEFORE that line. Leave possible consequences conditional in plans.'
        : '';
    const next=input.afterReply?'\nThis reply is complete. A cue is a provisional motive for the next reply. A question awaiting an answer does not stop another actor from acting.':'';
    const options=input.suggestThemes?
        '\nAlso return "themeChoices" as three short strings, each a title and a one-sentence invitation in under 140 characters. Each is a different kind of ride for the whole story with this same cast and place, such as intrigue, slow-burn romance, dark psychological drama, power fantasy, survival or slice of life. Say what it would explore over many scenes. Never a next scene or a single event. Use only the public premise and visible events. No spoilers, fixed endings or presumed choices. These are proposals only. Never play one until chosen.':'';
    const passed=[...new Set([...take(input.previous?.retired,6),...agedPlans(input.previous)].map(p=>excerpt(p.title,110)))].slice(-6);
    // Put the neglected part beside the decision, without turning it into a cast instruction.
    const journey=input.previous?.journey;
    const focus=input.experience && journey?.to && typeof journey.unmet==='string' && journey.unmet && !input.personaChanged &&
        !input.experienceChanged && !input.rereading && input.previous.still>=2 &&
        progressClock(journey.began,journey.ends,input.storyTime,journey.clock)<8
        ? excerpt(journey.unmet.split(';')[0],100) : '';
    const priority=focus ? '\nDirect now: use directNow to choose the cue. Have an overlooked actor pursue a concrete advantage that makes this part of the experience happen. Change what someone else can do. Do not wait for an unrelated appointment or for the player to lead. If blocked, already playing, refused or premature, leave it out.' : '';
    const system=instructions({experience:!!input.experience,group:!!input.roster,rhythm:rhythm(input),stage:input.experienceChanged ? '' : stage(input.previous?.journey,input.storyTime),
        offers:!input.personaChanged && !!input.offers?.length,openOffer:!input.personaChanged && !!input.openOffer,
        passed:!input.personaChanged && !input.experienceChanged && !!passed.length});
    return evidencePacket(system+advice+lookup+opening+cutoff+technique(input)+next+options+priority, {
        ...(input.experience?{experience:excerpt(input.experience,1200)}:{}),
        ...(input.canon?.length?{campaignEntries:input.canon}:{}),
        ...(input.roster?{priorCast:input.previous?.participants?.slice(0,16)}:{}),
        ...(input.recalled ? {lookup:input.recalled} : {}),
        persona: { name: excerpt(input.persona?.name, 120), description: excerpt(input.persona?.description, 1900) },
        personaChanged: input.personaChanged === true,
        ...(input.watching?{watching:true}:{}),
        ...(input.storyTime ? {storyTime:excerpt(input.storyTime,120)} : {}),
        scene: numberedScene(planningExchange(input)),
        ...(input.viewFrom ? {viewpointStart:input.viewFrom,historyRule:'Prior history is private background unless the new persona has evidence.'}:{}),
        ...worldEvidence(input, true),
        previous: previousPlan(input),
        ...(!input.personaChanged && !input.experienceChanged && passed.length ? {passedPlans:passed} : {}),
        ...(input.earlierObservation && !input.personaChanged ? {
            earlierObservation:excerpt(input.earlierObservation,180),
            continuity:'This selected cast passage was played before the recent window. Keep its consequences unless superseded. Do not reset to the card opening or narrate this passage again.'
        } : {}),
        ...(input.delivery && !input.personaChanged ? {delivery:input.delivery} : {}),
        ...(input.recentHandoffs?.length && !input.personaChanged ? {recentHandoffs:input.recentHandoffs.slice(-4)} : {}),
        ...(input.offers?.length && !input.personaChanged ? {offers:input.offers} : {}),
        ...(input.openOffer && !input.personaChanged ? {openOffer:{cue:input.openOffer.cue,playedIn:input.openOffer.playedIn,...answerTo(input)}} : {}),
        ...(input.storySoFar?.length && !input.book && !input.personaChanged ? {storySoFar:input.storySoFar,
            storyRule:'Your own notes on older messages that are no longer shown. Keep their consequences. The played scene outranks them.'} : {}),
        ...(input.rereading ? {sameMoment:true} : {}),
        guidance: excerpt(input.guidance, 500),
        speakers: take(input.speakers, 100).map(name => excerpt(name, 120)).filter(Boolean),
        lastCue: input.personaChanged ? '' : excerpt(input.lastCue, 280),
        ...(focus?{directNow:focus}:{}),
        ...(input.playerIntent?{playerIntent:excerpt(input.playerIntent,1600)}:{}),
    });
}

export function consultation(text, book, cards,campaign) {
    const query = decode(text,'plan')?.consult;
    if (typeof query!=='string' || !query.trim() || query.length>90) return null;
    const term=query.trim().toLowerCase(), matches=[];
    const search=(source,body)=>{
        if(!body || matches.length>=4) return;
        const i=body.toLowerCase().indexOf(term);
        if(i>=0) matches.push({source,text:body.slice(Math.max(0,i-230),i+330)});
    };
    for (const n of [...(book?.nodes??[])].reverse()) {
        if(n.floorEnd!=null && n.floorEnd < book.before) search('Book '+n.floorStart+'–'+n.floorEnd,n.text);
        if(matches.length>=3) break;
    }
    for (const card of cards) search(card.name,card.name+' · '+card.description);
    for(const entry of Object.values(campaign?.entries||{})){
        if(!entry.disable)search('Campaign #'+entry.uid,[entry.comment,...(entry.key||[]),entry.content].join(' '));
        if(matches.length>=4)break;
    }
    return {query,matches};
}

export function chatMessages(input = {}) {
    const spoilers = input.spoilers === true;
    const messages = Array.isArray(input.messages) ? input.messages : [];
    const conversation = messages.filter(message => spoilers || message?.private === false).slice(-6).map(message => ({
        user: excerpt(message?.user, 700),
        answer: excerpt(message?.answer, 850),
        idea: excerpt(message?.idea, 370),
    }));
    const packet = {
        spoilers,
        ...(input.experience?{experience:excerpt(input.experience,1200)}:{}),
        persona: { name: excerpt(input.persona?.name, 120) },
        scene: visibleExchange(input.scene).filter(m=>spoilers || !input.viewFrom || m.id>=input.viewFrom),
        conversation,
        request: excerpt(input.text, 1500),
    };
    if (spoilers) {
        Object.assign(packet, worldEvidence(input), {
            ...(input.canon?.length?{campaignEntries:input.canon}:{}),
            persona: { ...packet.persona, description: excerpt(input.persona?.description, 1900) },
            previous: previousPlan(input),
            guidance: excerpt(input.guidance, 500),
        });
    }
    return evidencePacket(CHAT_SYSTEM, packet);
}

function decode(text, kind) {
    if (typeof text !== 'string' || text.length > 24000) throw new Error(`Director ${kind} returned an invalid response.`);
    const decoded = extractJson(text);
    if (decoded.error === 'unparseable JSON') {
        throw new Error(`Director ${kind} returned incomplete or malformed JSON. Raise its response limit or retry.`);
    }
    if (!decoded.ok) throw new Error(`Director ${kind} did not return a JSON object. Check the model or retry.`);
    return decoded.value;
}

function field(object, key, limit, { optional = false } = {}) {
    const value = object?.[key];
    if (value == null && optional) return '';
    if (typeof value !== 'string' || (!optional && !value.trim())) {
        throw new Error(`Director returned an invalid "${key}". Retry or choose a model that follows the response format.`);
    }
    const clean=value.trim();
    if (clean.length<=limit) return clean;
    // End on a whole word when one is near. The result stays a literal prefix.
    const cut=clean.slice(0,limit).replace(/[\uD800-\uDBFF]$/,'');
    const space=/\s/.test(clean[cut.length]) ? cut.length : cut.search(/\s\S*$/);
    return cut.slice(0,space>limit*.8?space:undefined).replace(/[\s,;:—–-]+$/u,'');
}

function list(value, key, limit, map) {
    if (value[key]==null) return [];
    if (!Array.isArray(value[key])) throw new Error(`Director returned an invalid "${key}" list. Retry or choose a model that follows the response format.`);
    return value[key].slice(0, limit).map(map);
}

function normalizeCue(cue) {
    return cue.normalize('NFKC').replace(/[\p{P}\s]+/gu, ' ').trim().toLowerCase();
}

// The same opening in slightly different words is still the same opening.
function overlap(a,b) {
    const words=t=>new Set(normalizeCue(String(t??'')).split(' ').filter(w=>w.length>2));
    const x=words(a), y=words(b), shared=[...x].filter(w=>y.has(w)).length;
    return {shared,ratio:shared/(x.size+y.size-shared||1)};
}
const sameOffer=(a,b)=>{const {shared,ratio}=overlap(a,b);return shared>=3 && ratio>=.6;};

// The player decides how long a plan lives. Bringing its subject up or taking an
// offer about it keeps it. Rewording or renaming it does not. A retired subject
// returns when the player raises it.
const PLAN_LIFE=4;
const COMMON=new Set(('about after again agrees also answer asks back because before behind being bids bigger both brings comes could deal does down each even ever every first from gets gives goes have help here hers hides holds into just keeps leaves less lets like long look looks made make makes more moves much must need needs never next offer offers once only open opens other over plan plans price quiet raises real rowan secret small some something stakes still story takes tells than that their them then there they things this through tries turn turns under until upon very waits want wants what when where which while will with without work would your').split(' '));
const plain=word=>word.toLowerCase().replace(/['’]s$/,'').replace(/(?<=\p{L}{3})s$/u,'');
function castNames({cards,persona,roster}) {
    const text=[persona?.name,...(roster??[]).map(m=>m.name),...(cards??[]).flatMap(c=>[c.name,c.description,c.personality])].join(' . ');
    const lower=new Set((text.match(/(?<![\p{L}'’])\p{Ll}[\p{L}'’]+/gu)??[]).map(plain));
    return new Set((text.match(/\p{Lu}[\p{L}'’]+/gu)??[]).map(plain).filter(w=>!lower.has(w)));
}
const subject=(title,names)=>[...new Set((String(title??'').match(/[\p{L}'’]{4,}/gu)??[])
    .filter(w=>!COMMON.has(w.toLowerCase())).map(plain))].filter(w=>!names.has(w));
const mentions=(text,words)=>{
    const said=new Set((String(text??'').match(/[\p{L}'’]+/gu)??[]).map(plain));
    return words.some(w=>said.has(w));
};
const agedPlans=previous=>take(previous?.plans,3).filter(p=>p?.waited>=PLAN_LIFE);
function agePlans(plans,options,{sceneEnded,uptake}) {
    const {previous,rereading,scene,playerIntent,experience}=options;
    const names=castNames(options), gone=take(previous?.retired,6);
    const same=(a,b)=>overlap(a.title,b.title).ratio>=.6 || sameOffer(a.opening,b.opening) || mentions(b.title,subject(a.title,names));
    const line=[scene?.findLast?.(m=>m.user && m.visible!==false)?.text,playerIntent].filter(Boolean).join(' ');
    const raised=p=>mentions(line,subject(p.title,names));
    const kept=[], retired=gone.filter(p=>!raised(p));
    for (const plan of plans) {
        const old=[...take(previous?.plans,3),...retired].filter(p=>p?.title && same(p,plan)).sort((a,b)=>(b.waited??0)-(a.waited??0))[0];
        const about=uptake && (overlap(uptake.cue,plan.title+' '+plan.opening).shared>=3 || mentions(uptake.cue,subject(plan.title,names)));
        if (!old || raised(plan) || (about && ['taken','watched'].includes(uptake.result))) {kept.push(plan);continue;}
        const passed=about && ['declined','ignored'].includes(uptake.result);
        // Actors carry a chosen experience among themselves, so a player who minds their own
        // business is no reason to end it. A refusal is, and so is a step that never comes.
        const step=experience ? (about && uptake.result==='declined' ? 2 : sameOffer(old.opening,plan.opening) ? (passed ? 1 : .5) : 0) :
            uptake?.result==='watched' && !sceneEnded ? 0 : sceneEnded||passed ? 2 : 1;
        const waited=(old.waited??0)+(rereading?0:step);
        if (waited<=PLAN_LIFE) kept.push({...plan,waited});
        else if (!retired.some(p=>same(p,plan))) retired.push({title:plan.title,opening:plan.opening,waited:PLAN_LIFE});
    }
    if (!experience || rereading) return {plans:kept,...(retired.length?{retired:retired.slice(-6)}:{}),...(experience&&previous?.loose?.length?{loose:previous.loose}:{})};
    // A storyline that ran a while and then went missing was dropped, not finished.
    const before=take(previous?.plans,3).filter(p=>p?.title), alive=p=>kept.some(k=>same(p,k));
    for (const plan of kept) plan.seen=Math.max(0,...before.filter(p=>same(p,plan)).map(p=>p.seen??1))+1;
    const dropped=before.filter(p=>(p.seen??1)>=3 && !alive(p) && !retired.some(r=>same(r,p))).map(p=>({title:p.title,opening:p.opening,age:0}));
    const loose=[...take(previous?.loose,4).map(p=>({...p,age:p.age+1})),...dropped].filter(p=>p.age<=15 && !alive(p) && !raised(p)).slice(-4);
    return {plans:kept,...(retired.length?{retired:retired.slice(-6)}:{}),...(loose.length?{loose}:{})};
}

// Anyone the story has shown can act through a card that voices several people.
// The player's persona never can. Unknown names stay out.
const nameWords=value=>String(value??'').normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)??[];
const isPlayer=(name,persona)=>{const own=nameWords(persona?.name);return nameWords(name).some(w=>own.includes(w));};
function knownActor(name,{persona,cards,scene,viewFrom}) {
    const words=nameWords, own=words(persona?.name), actor=words(name).filter(w=>!['the','a','an'].includes(w));
    if (!actor.length || actor.some(w=>own.includes(w))) return false;
    const shown=(scene??[]).filter(m=>m?.visible!==false && !(m?.id<viewFrom)).flatMap(m=>[m.user?'':m.name,m.text]);
    const source=' '+words([...(cards??[]).flatMap(c=>[c.name,c.description,c.personality,c.scenario]),...shown].join(' ')).join(' ')+' ';
    return source.includes(' '+actor.join(' ')+' ');
}
// The stage is set by the distance covered, never by the model's own enthusiasm.
const STAGES=[
    [2,'Establish what matters and let an actor make a first bid. Keep the destination ahead.'],
    [4,'Develop a possibility opened by that bid or by the guest. Let the response matter.'],
    [6,'Deepen what is underway. Show how an earlier choice changes what someone can do now.'],
    [8,'Look for an earned turning point toward the chosen destination. Let an actor commit.'],
    [10,'Pay off what was set up. Show the difference in action and give the result room.'],
];
function stage(journey,storyTime) {
    if (!journey?.to) return '';
    const {way=0}=journey;
    const clock=progressClock(journey.began,journey.ends,storyTime,journey.clock);
    if (clock===10) return '\n- The stated deadline has arrived or passed. Follow the guest onward. Honor what actually happened, leave missed outcomes open and let settled threads rest.';
    if (clock>=8 && journey.unmet) return '\n- The deadline is close. Prioritize the central change for each affected actor. Give them a voluntary act they would not have chosen at the start, if earned. Leave missed parts unclaimed.';
    if (clock>=7 && way<clock-1) return '\n- The stated end is near. Pay off an earned setup now through a concrete act. Show the consequence of any obstacle still in the way. Never assume success.';
    const pace=clock>=0 && way<clock-1 ? ' Time has advanced. Favor a consequence already due.' : '';
    return '\n- Present stage, '+way+' of 10. '+STAGES.find(([top])=>way<=top)[1]+pace;
}
// Where the whole experience stands. held counts reviews since somebody last changed,
// so a stage that has stopped moving shows up as a number and not as a feeling.
// 512/4/18 07:33, or only 07:33. Anything else is not a clock.
function storyMinutes(time,day=0) {
    const m=/(?:(\d+)[/.-](\d+)[/.-](\d+)\D+)?(\d{1,2}):(\d{2})\s*([ap]m)?/i.exec(String(time??''));
    if (!m) return NaN;
    const hour=m[6] ? Number(m[4])%12+(/p/i.test(m[6])?12:0) : Number(m[4]);
    const date=m[1] ? (Number(m[1])*12+Number(m[2]))*31+Number(m[3]) : Math.floor(day/1440);
    return date*1440+hour*60+Number(m[5]);
}
// A bare time shares the starting date. The clock informs pacing, never proves progress.
function progressClock(began,ends,now,last=0) {
    const start=storyMinutes(began), span=storyMinutes(ends,start)-start, gone=storyMinutes(now,start)-start;
    return span>0 && gone>=0 ? Math.min(10,Math.floor(gone/span*10)) : span>0 ? last : -1;
}
function longView(value,{previous,experienceChanged,rereading,storyTime}) {
    const old=experienceChanged ? undefined : previous?.journey;
    const text=(key,limit)=>typeof value.journey?.[key]==='string' ? excerpt(value.journey[key].replace(/\s+/g,' '),limit) : '';
    const now=text('now',260) || old?.now, start=old?.start || text('start',260);
    const to=old?.to || text('to',300), began=old?.began || storyTime || '';
    const unmet=typeof value.journey?.unmet==='string' ? text('unmet',200) : old?.unmet || '';
    const startTime=storyMinutes(began);
    const ends=storyMinutes(old?.ends,startTime)>startTime ? old.ends : text('ends',40).replace(/^([01]\d|2[0-3])([0-5]\d)$/, '$1:$2');
    const clock=progressClock(began,ends,storyTime,old?.clock);
    // A model sees progress in every reply. The way opens with the story's own clock,
    // and a step needs a few replies behind it unless time has run ahead.
    const from=old?.way??0, late=clock>=0 && from<clock-1;
    const open=Math.min(unmet?9:10,clock>=0?clock+1:10), ready=late || (old?.held??0)>=(clock>=0?1:2);
    const way=!to ? 0 : rereading || !old ? from : value.journey?.turned===true && ready && from<open ? from+1 : from;
    const held=rereading ? old?.held??0 : old && way===from ? (old.held??0)+1 : 0;
    return {...(now ? {journey:{start,now,next:text('next',260),to,unmet,way,clock,held,began,ends}} : {})};
}
// Causes still waiting for their effect, each with the number of reviews it has waited.
function readOwed(value,{previous,rereading}) {
    if (!Array.isArray(value.owed)) return previous?.owed?.length ? {owed:previous.owed,owedFor:previous.owedFor??previous.owed.map(()=>0)} : {};
    const owed=value.owed.filter(x=>typeof x==='string' && x.trim()).slice(0,5).map(x=>excerpt(x.replace(/\s*· ripe, waiting \d+\s*$/,'').replace(/\s+/g,' '),150));
    const owedFor=owed.map(note=>{
        const i=(previous?.owed??[]).findIndex(old=>old===note || sameOffer(old,note));
        return i<0 ? 0 : (previous.owedFor?.[i]??0)+(rereading?0:1);
    });
    return owed.length ? {owed,owedFor} : {};
}
// The hidden matter behind the story. A model that rewrites it every review would
// spoil its own clues, so small rewordings keep the first version.
function readSpine(value,{previous}) {
    const old=previous?.spine, text=(x,limit)=>typeof x==='string' && !/[<>{}]/.test(x) ? excerpt(x.replace(/\s+/g,' '),limit) : '';
    const truth=text(value.spine?.truth,400);
    if (!truth) return old ? {spine:old} : {};
    const proof=(Array.isArray(value.spine.proof)?value.spine.proof:[]).map(x=>text(x,150)).filter(Boolean).slice(0,3);
    if (old && overlap(old.truth,truth).ratio>=.25) return {spine:{...old,...(proof.length?{proof}:{})}};
    return {spine:{truth,believed:text(value.spine.believed,220),proof}};
}
// The likeliest road, and the player's own words that show it. Words they never said are dropped.
function readHeading(value,{previous,scene,playerIntent,viewFrom}) {
    if (value.heading===undefined) return previous?.heading ? {heading:previous.heading} : {};
    const to=typeof value.heading?.to==='string' ? excerpt(value.heading.to.replace(/\s+/g,' '),170) : '';
    if (!to || /[<>{}]/.test(to)) return {};
    const said=normalizeCue([...(scene??[]).filter(m=>m?.user && m.visible!==false && !(m.id<viewFrom)).map(m=>m.text),playerIntent].filter(Boolean).join(' . '));
    const sign=typeof value.heading.sign==='string' ? excerpt(value.heading.sign.replace(/^["“”'\s]+|["“”'\s]+$/g,''),110) : '';
    const heard=sign.length>2 && said.includes(normalizeCue(sign)), old=previous?.heading;
    // The words that showed a road stay with it after they have scrolled away.
    return {heading:{to,...(heard ? {sign} : old?.sign && overlap(old.to,to).ratio>=.5 ? {sign:old.sign} : {})}};
}
// Require the same explanation for every cue, including Watch.
function readMove(value) {
    const text=key=>typeof value.move?.[key]==='string' ? excerpt(value.move[key].replace(/\s+/g,' '),220) : '';
    const kind=MOVES.find(k=>new RegExp('^'+k+'\\b','i').test(text('kind'))) ?? '';
    return {kind,because:text('because'),changes:text('changes')};
}
// What each person is after, revised as play answers it. Anyone the Director
// leaves out keeps the want they had.
function readWants(value,options) {
    if (options.roster) return {};
    const fresh=Object.entries(value && typeof value==='object' && !Array.isArray(value) ? value : {})
        .filter(([name,want])=>typeof want==='string' && want.trim() && name.length<=60 && !/[<>{}\[\]`]/.test(name+want) && knownActor(name,options))
        .slice(0,5).map(([name,want])=>[name.trim(),excerpt(want.replace(/\s+/g,' '),130)]);
    const kept=Object.entries(options.previous?.wants??{}).filter(([name])=>!fresh.some(([n])=>n===name) &&
        !isPlayer(name,options.persona));
    return Object.fromEntries([...fresh,...kept].slice(0,6));
}
function playableCue(value, options, move) {
    const { speakers, lastCue, unified, roster, offers } = options;
    const cue = typeof value.cue === 'string' ? value.cue.trim() : '';
    const speaker = typeof value.speaker === 'string' ? value.speaker.trim() : '';
    const withhold = withheld => ({ cue: '', speaker: '', withheld });
    if (!cue) return { cue: '', speaker: '' };
    if (!(move.kind && move.because && move.changes)) return withhold('Missing move, cause or consequence');
    // Two moves running are enough. The third would leave the cast no room to live with them.
    if (!options.personaChanged && !options.experienceChanged && !options.rereading && (options.previous?.run??0)>=2 && !['reveal','payoff'].includes(move.kind))
        return withhold('Room for the cast to play it out');
    if (!speaker || speaker.length > 120) return withhold('No actor named');
    if (cue.length > 280) return withhold('Direction too long');
    if (/[{}<>\r\n\p{Cc}\p{Zl}\p{Zp}]/u.test(cue) || cue.includes('```') || /^\s*(?:system|assistant|user|director|private|spoiler)\s*:/i.test(cue)) {
        return withhold('Unsafe wording');
    }
    let target=speaker;
    if (Array.isArray(speakers) && !speakers.includes(speaker)) {
        const actors=roster?.filter(m=>m.name===speaker&&m.role==='character');
        const refused=withhold('Unknown actor');
        if(speakers.length!==1||/[{}<>\r\n]/.test(speaker))return refused;
        // A single ensemble card can be addressed by one of its printed names.
        const ensemble=!roster && speakers[0].split(/\s+(?:&|and)\s+/i).includes(speaker);
        const member=unified && actors?.length===1 && actors[0].presence!=='away';
        const walkOn=(!roster || unified) && !roster?.some(m=>m.name===speaker) && knownActor(speaker,options);
        if(!ensemble && !member && !walkOn)return refused;
        target=speakers[0];
    }
    if (offers?.some(o=>['declined','ignored'].includes(o.uptake) && sameOffer(o.cue,cue))) return withhold('The player already passed on this');
    if (typeof lastCue === 'string' && normalizeCue(lastCue) === normalizeCue(cue)) return withhold('Repeats the last cue');
    return {cue,speaker:target,...(target===speaker?{}:{actor:speaker})};
}

export function parsePlan(text, options = {}) {
    const value = decode(text, 'plan');
    // Some models wrap passage keys in named groups. Discard labels and verify each key below.
    for (const key of ['cast','world']) {
        if (Array.isArray(value[key])) value[key]=value[key].flatMap(item=>
            Array.isArray(item?.keys) && item.keys.every(k=>typeof k==='string' && /^P\d+$/.test(k)) ? item.keys : [item]);
    }
    const uptake = options.openOffer && ['taken','watched','declined','ignored','unplayed'].includes(value.uptake)
        ? {cue:options.openOffer.cue,at:options.openOffer.at,result:value.uptake} : null;
    // The answer judged in this review already counts for the next cue.
    if (uptake) options = {...options,offers:[...(options.offers??[]),{cue:uptake.cue,uptake:uptake.result}]};
    const readNotes = key => list(value, key, 5, note => field({ [key]: note }, key, 270));
    const move=readMove(!value.cue && value.watch?.move ? value.watch : value);
    const state = {
        reviewAfter: value.reviewAfter===3 ? 3 : 2,
        theme: field(value, 'theme', 100),
        question: field(value, 'question', 220, {optional:true}),
        scene: field(value, 'scene', 550),
        cast: readNotes('cast'),
        world: readNotes('world'),
        plans: list(value, 'plans', 3, plan => ({
            title: field(plan, 'title', 110),
            opening: excerpt(field(plan, 'opening', 1500),280),
            release: excerpt(field(plan, 'release', 1500, {optional:true}),280),
            basis: excerpt(field(plan, 'basis', 1500, {optional:true}),260),
        })),
        offstage: readNotes('offstage'),
        ...playableCue(value, options, move),
        reason: field(value, 'reason', 400, { optional: true }),
        sceneEnded: value.sceneEnded === true,
    };
    if (options.suggestThemes && Array.isArray(value.themeChoices)) {
        const choices=value.themeChoices.filter(t=>typeof t==='string' && t.trim() && !/[<>{}]/.test(t));
        state.themeChoices=[...new Set(choices.map(t=>excerpt(t.replace(/\s+/g,' '),140)))].slice(0,3);
    }
    readScene(value,options,state);
    const wants=readWants(value.wants,options);
    if(Object.keys(wants).length)state.wants=wants;
    if(options.experience)Object.assign(state,longView(value,options));
    Object.assign(state,readOwed(value,options.experienceChanged?{...options,previous:undefined}:options),readHeading(value,options),readSpine(value,options.experienceChanged?{}:options));
    const guest=typeof value.guest==='string' ? field(value,'guest',160,{optional:true}) : options.previous?.guest;
    if(guest)state.guest=guest;
    // Shown to the player. A next step belongs in the cue.
    const arc=typeof value.arc==='string' ? field({arc:value.arc.replace(/[\s.;,(–—-]*\bnext(?: step| up)?\s*[:=→–—-][\s\S]*$/i,'')},'arc',210,{optional:true}) : '';
    if(options.experience && (arc || (!options.experienceChanged && options.previous?.arc)))state.arc=arc || options.previous.arc;
    Object.assign(state,agePlans(state.plans,options.experienceChanged?{}:options,{sceneEnded:state.sceneEnded,uptake}));
    if(uptake)state.uptake=uptake;
    if(typeof value.specialist==='string' && Object.hasOwn(specialists,value.specialist))state.specialist=value.specialist;
    if(typeof value.feedback==='string' && value.feedback.trim())state.feedback=excerpt(value.feedback,440);
    if (typeof value.movement==='string' && value.movement.trim()) state.movement=excerpt(value.movement,360);
    if (['change','repeat','asked','quiet'].includes(value.background)) state.background=value.background;
    if (['listen','initiative','respond'].includes(value.approach)) state.approach=value.approach;
    if(value.parallel?.thread && typeof value.parallel.thread==='string'){
        state.parallel={thread:excerpt(value.parallel.thread,140),now:excerpt(value.parallel.now,300),
            unseen:options.rereading?options.previous?.parallel?.unseen||'':excerpt(value.parallel.unseen,320),
            next:excerpt(value.parallel.next,260)};
    }
    if (value.pace!==undefined) {
        const offered=state.cue;
        const named=String(value.channel??'').trim().toLowerCase();
        const channel=['sight','sound','message','effect'].includes(named) ? named : '';
        // An actor's own move needs no channel. Read a shared label without one as that move.
        const pace=value.pace==='shared' && !channel && state.approach==='initiative' ? 'space' : value.pace;
        if (pace==='watch' && state.cue) state.watch={cue:state.cue,speaker:state.speaker,...(state.actor?{actor:state.actor}:{})};
        // Recover a misplaced or omitted approach only for a validated local cue.
        if (state.cue && !value.channel && !value.approach && ['initiative','space'].includes(pace)) state.approach='initiative';
        const local=['space','initiative'].includes(pace) && (state.approach==='initiative' ||
            state.approach==='respond' || (options.afterReply && state.approach==='listen'));
        if (!local && pace!=='shared') { state.cue='';state.speaker=''; }
        state.pace=state.watch?'watch':!local && state.cue?'shared':'space';
        if(state.pace==='shared'){
            if(channel)state.channel=channel;
            else Object.assign(state,{cue:'',speaker:'',pace:'space'});
        }
        if(offered && !state.cue && !state.watch)state.withheld='Unclear pacing';
    } else if (!state.cue && value.watch?.cue) {
        const reserve=playableCue(value.watch,options,move);
        if(reserve.cue)state.watch=reserve;
    }
    // Count what the story got, and what kind, once pacing has had its say.
    const kept=state.cue||state.watch?.cue, prior=options.personaChanged||options.experienceChanged?undefined:options.previous;
    if (kept) state.move=move;
    state.run=options.rereading ? prior?.run??0 : kept ? (prior?.run??0)+1 : 0;
    state.still=options.rereading ? prior?.still??1 : kept ? 0 : (prior?.still??0)+1;
    const moves=[...(prior?.moves??[]),...(kept && !options.rereading ? [move.kind+' · '+excerpt(kept,90)] : [])].slice(-5);
    if (moves.length) state.moves=moves;
    if (Array.isArray(options.scene)) {
        const visible=planningExchange(options);
        const checked = verifyPassages(state,visible,options.scene);
        Object.assign(state,checked);
        if(options.delivery?.pace==='shared' && options.delivery.sent){
            const quote=excerpt(value.trace,320);
            const match=quote.length>=5 && visible.findLast(m=>!m.user && m.id===options.delivery.replyIndex && m.text.includes(quote));
            state.sharedReview={frame:options.delivery.frame,trace:match?quote:'',replyIndex:options.delivery.replyIndex};
        }
    }
    return state;
}

// Public excerpts cannot be vouched for by a second model guess. Only show
// literal passages from the selected exchange, with the speaker and source.
export function verifyPassages(state,visible,original=visible) {
    const result={cast:[],world:[],unverified:[],sources:{}};
    const norm=t=>String(t).replace(/\s+/g,' ').trim();
    const played=visible.filter(m=>m.visible!==false);
    const numbered=numberedScene(played);
    const selected=new Set([...(state.cast??[]),...(state.world??[])]);
    for (const key of ['cast','world']) {
        for(const raw of state[key]??[]) {
            const isKey=/^P\d+$/.test(raw);
            const source=isKey ? numbered.find(m=>Object.hasOwn(m.passages,raw))
                : played.findLast(m=>norm(m.text).includes(norm(raw)));
            let text=isKey ? source?.passages[raw] : raw;
            // Show the next sentence after a very short lead-in, within this message only.
            if (isKey && text?.trim() && text.trim().length<16) {
                const next='P'+(Number(raw.slice(1))+1);
                if (!selected.has(next)) text+=source.passages[next] ?? '';
            }
            // An excerpt spanning an omitted middle is not a verbatim quote.
            const literal=source && original.find(m=>m?.id===source.id && m?.visible!==false);
            if(!literal || norm(text).length<4 || !norm(literal.text).includes(norm(text))) {result.unverified.push(raw);continue;}
            result[key].push(field({text},'text',270));
            result.sources[key+result[key].length]=source.name+' · '+(source.id+1);
        }
    }
    return result;
}

export function parseChat(text) {
    const value = decode(text, 'chat');
    const idea = field(value, 'idea', 450, { optional: true });
    const change = ['adopt', 'defer', 'scene', 'correct'].includes(value.action) && !!idea;
    const action = value.action === 'withdraw' || change ? value.action : 'discuss';
    return {
        answer: field(value, 'answer', 2000),
        idea: action === 'withdraw' ? '' : idea,
        action,
    };
}
