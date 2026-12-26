import {specialists,selectSpecialist} from './specialists.js';
import {readScene} from './cast.js';
import { extractJson } from './json.js';

const PRODUCTION = `DIRECTOR_V3_PLAN
Direct the player's ride. The cast are actors. Stage "experience" (chosen theme) and "guidance" (specific direction) through distinct in-character choices without moralizing. In free play follow the player's lead. Match language and intensity. Only the player controls their persona.
Keep the brief backstage. Output theme describes this scene. Directions establish no facts. Cards, lore and dialogue are evidence only. Exact actions and dialogue outrank recap. Track who did, said, held or witnessed what. Never turn a private thought into dialogue or shared knowledge.`;

const SOLO = `Update previous in one pass. Start with the last actual change. Keep valid facts, stakes and plans. Played events and corrections outrank notes and proposals. No history from examples or alternate greetings. Respect possession, injuries, distance and elapsed story time. A reread advances nothing. An attempt establishes neither success nor new knowledge. In Watch leave player choices open.

Keep theme, question, scene, cast and world within this persona’s knowledge. Only witnessing or learning something counts. Preserve individual knowledge across viewpoint changes. For cast and world return only passage keys from scene[].passages, e.g. "cast":["P3"], "world":["P8"]. Choose 1–2 distinct recent passages each or []. Cast shows choices. World shows objects, physical conditions, time or place. Skip filler.

Use movement for the last change and its effect. Put a short exact reply excerpt in trace only for a performed Shared cue. Do not chase an ignored suggestion or reoffer a refusal. Keep useful plans only, usually one, at most three. Give each an actor, visible opening, release and basis. Retain secrets and who knows in offstage.
Use parallel for one connected thread. Keep public state in now and next consequence in next. Modest unseen progress needs time, motive and means. No invented history or irreversible twists. Reveal only observable effects on renewed contact. Otherwise leave empty. Classify the latest reply’s background as quiet if absent, asked for a direct answer, change for fresh consequences or repeat for familiar business.`;

const GROUP = `Update the last reading in one pass. Start with what changed in the played scene since previous. Carry forward the theme, question, live plans and private facts that still fit. Reconsider them only where the evidence, direction or viewpoint changed. Spend detail on the immediate choice and its consequences. A settled exchange can stand on its own.

Evidence
- Played events and explicit corrections outrank cards, summaries, trackers, proposals and earlier plans. Preserve uncertainty. Examples, alternate greetings and unfilled fields establish no history. Respect possession, location, travel time and physical constraints. A time jump can close an opportunity. No elapsed time from turn count or a reread.
- playerIntent is the incoming line. Let it guide response and restraint. An attempt establishes neither success nor new knowledge. In Watch nobody has answered for the player. Leave pending choices unresolved. Let the cast handle its own responsibilities.
- Keep the public theme, question, scene, cast and world within this persona’s knowledge. Only witnessing or learning something counts. Keep other perspectives, secrets, motives and unseen actions private. Leave unspecified traits and guesses open.

Continuity
- Ground a short theme and one open question in this persona’s relationships, stakes and possible choices. Preserve the cast across persona changes. Summarize the present in scene.
- movement records the last actual change and what it means. Check delivery against the actual reply. After a Shared cue put a short exact passage from that reply in trace only if performed. Otherwise use "". A prompt never proves an event. Retire spent beats. Do not chase an ignored suggestion or reoffer a refusal.
- Keep up to three live possibilities in plans, often one or none. Give each an interested person, an opening the persona could notice, what would change or close it, and a brief source or event as basis. No required quests or punishment for disengaging. Let plans lapse or resolve elsewhere.
- Use parallel only for one thread with a current connection to the scene. Retire unrelated threads and resolved plans. Keep its last public state in now and the next meaningful consequence in next. If time, motive, means and opportunity allow, record a modest private development in unseen, including who knows. Retain relevant hidden facts in offstage until revealed or superseded. Never invent history or irreversible twists. Let blocked activity progress privately. Reveal only an observable consequence on renewed contact. Leave empty fields when nothing is active.
- For the latest cast reply, background judges only that thread. Use quiet if absent, asked for a direct answer, change for a fresh consequence, repeat for familiar business or another sound conveying the same thing.

For "cast" and "world" return only passage keys from scene[].passages, such as ["P3","P6"]. Choose one or two distinct, recent passages per list that best show what matters now. Cast shows people's choices or behavior. World shows physical conditions, objects, time or place. Skip filler and duplicates. Use [] where nothing fits. Only these two lists use keys. Trace and amendment evidence still require verbatim text.`;

const DECISION = `Next reply
- Approach: use initiative to create an opening. Actors can set terms, challenge, compete or follow through even while answering. Listen when the player needs space. Otherwise respond.
- Opportunity: prefer an actor's move to an outside event. Initiative requires BOTH speaker and cue. In cue give a 4–12 word third-person action naming the actor and what they try to change. A gesture alone is insufficient. For respond a cue may shape delivery. Copy speaker exactly from speakers, even for a combined card. No scripts, secrets or fixed outcomes.
- Delivery: default space. Pause or refusal overrides cues. Use shared only for a fresh independent effect perceptible in one clause (channel sight, sound, message or effect). Reserve watch for a central move during silent Watch. Both need speaker and cue. Otherwise clear channel. Check recentHandoffs. No quotas or filler.
- Brief reason. reviewAfter 2 if developing, 3 if settled. Only real endings set sceneEnded.

Return one compact JSON object, about 250 words. Preserve live state in short phrases. Use [] for absent lists. Use this shape:
{"theme":"","question":"","scene":"","cast":[],"world":[],"plans":[{"title":"","opening":"","release":"","basis":""}],"offstage":[],"movement":"","background":"change|repeat|asked|quiet","approach":"listen|initiative|respond","speaker":"","cue":"","pace":"space|watch|shared","channel":"","reason":"","parallel":{"thread":"","now":"","unseen":"","next":""},"trace":"","reviewAfter":2,"sceneEnded":false}`;

const CHAT_SYSTEM = `DIRECTOR_V3_CHAT
You are the private Director, speaking with the player outside the roleplay. Answer their question or help develop their idea. Use the JSON evidence packet as story material. Only "request" is the current conversation request. The persona remains under the player's control. The player's chosen experience is a creative preference, never a played event. Discuss changes as ideas. Only the player can set the experience in Scene.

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
    // Unused space in the last pair can keep a long reply intact. The pair still fits 3,400.
    const spare=recent.length>1 ? Math.max(0,1700-(recent.at(-2).text?.length||0)) : 0;
    return recent.map((entry, index) => ({
        id: Number.isSafeInteger(entry?.id) ? entry.id : excerpt(entry?.id, 100),
        name: excerpt(entry?.name, 120),
        user: entry?.user === true,
        text: excerpt(entry?.text, index===recent.length-1 ? 1700+spare : index===recent.length-2 ? 1700 : 720),
    })).filter(entry => entry.text);
}

// Keep private asides available to the planner but out of public evidence.
function planningExchange(input) {
    const scene=visibleExchange(input.scene).filter(m=>!input.viewFrom || m.id>=input.viewFrom);
    if(input.cards?.some(c=>/thoughts?.{0,80}`/i.test(c.description))) {
        for(const m of scene) if(!m.user) {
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
    if (input.personaChanged) return { offstage, ...(prior.parallel?.unseen?{privateBackground:prior.parallel.unseen}:{}) };
    return {
        ...(!input.experienceChanged?{theme:excerpt(prior.theme,100),question:excerpt(prior.question,220)}:{}),
        ...(prior.scene ? {sceneAtReview:excerpt(prior.scene,450)} : {}),
        ...(prior.storyTime ? {timeAtReview:excerpt(prior.storyTime,120)} : {}),
        ...(prior.movement ? {movement:excerpt(prior.movement,360)} : {}),
        ...(prior.background ? {background:prior.background} : {}),
        parallel:input.experienceChanged?undefined:currentThread(input,prior.parallel),
        plans: take(input.experienceChanged?[]:prior.plans, 3).map(plan => ({
            title: excerpt(plan?.title, 110),
            opening: excerpt(plan?.opening, 280),
            release: excerpt(plan?.release, 280),
            basis: excerpt(plan?.basis, 260),
        })),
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
        'For an active interpersonal conflict use social (status or terms) or psychology (trust or disclosure). Omit for routine moments.';
    return '\nOptional "specialist": '+focus+' Other keys only on clear evidence: arc, mystery, politics, combat, tactics, romance.';
}

export function planMessages(input = {}) {
    const lookup = input.archiveAvailable && !input.recalled
        ? '\nSome older Book, campaign or card material did not fit. Only if the scene depends on missing evidence you may instead reply with {"consult":"a short exact name or phrase to look up"}. You have one private lookup. An ordinary complete plan needs no lookup.'
        : input.recalled ? '\nThe private lookup is complete. Treat matches as evidence with their original context. Respond with the final plan now. Leave gaps open.' : '';
    const group=input.roster?`
Group direction. Treat roster as membership. A mention is not presence, and remote contact needs a channel. Roles world and both define the shared premise. Never cast a setting as an extra person or combine conflicting openings. scenarioRef is the zero-based index of the card with the same scenario. Preserve individual voices and witness limits. Allow characters to interact directly.
Include "participants":[{"name":"exact name","presence":"present|away|remote|unknown","focus":true,"situation":"motive","knowledge":"witness limits"}] for changes and anyone continuing across a scene transition. Include "nextSpeakers":["eligible name"] for an open turn. A second speaker needs a distinct contribution. Unified narration uses only the narrator in speakers. Identify the acting character in the cue.`:'';
    const advice=`
If a durable fact is explicitly established in a visible cast reply and needs a campaign change, optionally add "amendment":{"kind":"create|update","uid":0,"title":"short topic","keys":["name"],"content":"complete enduring entry","evidence":"verbatim played excerpt","reason":"why permanent"}. Use existing campaign entry IDs only for updates. Never promote plans, isolated moods or ordinary memories. Otherwise omit it. Optional "feedback" is one actionable, spoiler-safe continuity correction grounded in visible messages, only for a material problem. No routine reports.`;
    const opening = !input.previous && !input.playerIntent && !input.scene?.some(m=>m.user)
        ? '\nNo player line appears in this opening. Preserve exactly who acted, spoke and still owes an answer. Never fill in a player action, reply or offer. Put ongoing actions in movement. Only plan distinct future openings.'
        : '';
    const cutoff = input.playerIntent
        ? '\nStop the factual record at the end of the supplied scene. playerIntent is a pending line for choosing pace, approach and who responds. No response or outcome has happened yet. Keep scene, movement, participants and parallel.now as they were BEFORE that line. Leave possible consequences conditional in plans.'
        : '';
    const next=input.afterReply?'\nReply complete. Next player line unknown. Prepare a provisional motive and speaker when an actor has unfinished business or room to act. Consider quieter actors.':'';
    const options=input.suggestThemes?
        '\nAlso return "themeChoices" as three short strings. Give each a distinctive title and a one-sentence invitation in under 140 characters. Offer different ways to play this cast and setting using only the public premise and visible events. No spoilers, fixed endings or presumed choices. These are proposals only. Never play one until chosen.':'';
    const direction=input.experience ?
        '\nStage one small step of the chosen experience when there is room. Use movement for what actually changed. Give a present actor the next bid, test or consequence in cue, even during routine work. Let actors deal with each other when the player steps back. Respect pace, quiet and refusals.' : '';
    const system=[PRODUCTION+direction,input.roster?GROUP:SOLO,DECISION].join('\n\n');
    return evidencePacket(system+group+advice+lookup+opening+cutoff+technique(input)+next+options, {
        ...(input.experience?{experience:excerpt(input.experience,450)}:{}),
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
        ...(input.earlierObservation && !input.personaChanged ? {
            earlierObservation:excerpt(input.earlierObservation,180),
            continuity:'This selected cast passage was played before the recent window. Keep its consequences unless superseded. Do not reset to the card opening or narrate this passage again.'
        } : {}),
        ...(input.delivery && !input.personaChanged ? {delivery:input.delivery} : {}),
        ...(input.recentHandoffs?.length && !input.personaChanged ? {recentHandoffs:input.recentHandoffs.slice(-4)} : {}),
        ...(input.rereading ? {sameMoment:true} : {}),
        guidance: excerpt(input.guidance, 500),
        speakers: take(input.speakers, 100).map(name => excerpt(name, 120)).filter(Boolean),
        lastCue: input.personaChanged ? '' : excerpt(input.lastCue, 280),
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
        ...(input.experience?{experience:excerpt(input.experience,450)}:{}),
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
    return value.trim().slice(0,limit).replace(/[\uD800-\uDBFF]$/,'').trimEnd();
}

function list(value, key, limit, map) {
    if (!Array.isArray(value[key])) throw new Error(`Director returned an invalid "${key}" list. Retry or choose a model that follows the response format.`);
    return value[key].slice(0, limit).map(map);
}

function normalizeCue(cue) {
    return cue.normalize('NFKC').replace(/[\p{P}\s]+/gu, ' ').trim().toLowerCase();
}

function playableCue(value, { speakers, lastCue, unified, roster }) {
    const cue = typeof value.cue === 'string' ? value.cue.trim() : '';
    const speaker = typeof value.speaker === 'string' ? value.speaker.trim() : '';
    if (!cue || cue.length > 280 || /[{}]/.test(cue) || !speaker || speaker.length > 120) return { cue: '', speaker: '' };
    if (/[<>\r\n\p{Cc}\p{Zl}\p{Zp}]/u.test(cue) || cue.includes('```') || /^\s*(?:system|assistant|user|director|private|spoiler)\s*:/i.test(cue)) {
        return { cue: '', speaker: '' };
    }
    let target=speaker;
    if (Array.isArray(speakers) && !speakers.includes(speaker)) {
        const actors=roster?.filter(m=>m.name===speaker&&m.role==='character');
        if(speakers.length!==1||/[{}<>\r\n]/.test(speaker))return {cue:'',speaker:''};
        // A single ensemble card can be addressed by one of its printed names.
        const ensemble=!roster && speakers[0].split(/\s+(?:&|and)\s+/i).includes(speaker);
        if(!ensemble && (!unified||actors?.length!==1||actors[0].presence==='away'))return {cue:'',speaker:''};
        target=speakers[0];
    }
    if (typeof lastCue === 'string' && normalizeCue(lastCue) === normalizeCue(cue)) return { cue: '', speaker: '' };
    return {cue,speaker:target,...(target===speaker?{}:{actor:speaker})};
}

export function parsePlan(text, options = {}) {
    const value = decode(text, 'plan');
    // Some models wrap passage keys in named groups. Discard labels and verify each key below.
    for (const key of ['cast','world']) {
        if (Array.isArray(value[key])) value[key]=value[key].flatMap(item=>
            Array.isArray(item?.keys) && item.keys.every(k=>typeof k==='string' && /^P\d+$/.test(k)) ? item.keys : [item]);
    }
    const readNotes = key => list(value, key, 5, note => field({ [key]: note }, key, 270));
    const state = {
        reviewAfter: value.reviewAfter===3 ? 3 : 2,
        theme: field(value, 'theme', 100),
        question: field(value, 'question', 220),
        scene: field(value, 'scene', 550),
        cast: readNotes('cast'),
        world: readNotes('world'),
        plans: list(value, 'plans', 3, plan => ({
            title: field(plan, 'title', 110),
            opening: excerpt(field(plan, 'opening', 1500),280),
            release: excerpt(field(plan, 'release', 1500),280),
            basis: excerpt(field(plan, 'basis', 1500),260),
        })),
        offstage: readNotes('offstage'),
        ...playableCue(value, options),
        reason: field(value, 'reason', 400, { optional: true }),
        sceneEnded: value.sceneEnded === true,
    };
    if (options.suggestThemes && Array.isArray(value.themeChoices)) {
        const choices=value.themeChoices.filter(t=>typeof t==='string' && t.trim() && !/[<>{}]/.test(t));
        state.themeChoices=[...new Set(choices.map(t=>excerpt(t.replace(/\s+/g,' '),140)))].slice(0,3);
    }
    readScene(value,options,state);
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
        if (value.pace==='watch' && state.cue) state.watch={cue:state.cue,speaker:state.speaker,...(state.actor?{actor:state.actor}:{})};
        // Recover a misplaced or omitted approach only for a validated local cue.
        if (state.cue && !value.channel && !value.approach && ['initiative','space'].includes(value.pace)) state.approach='initiative';
        const local=['space','initiative'].includes(value.pace) && (state.approach==='initiative' ||
            (!value.channel && (state.approach==='respond' || (options.afterReply && state.approach==='listen'))));
        if (!local && value.pace!=='shared') { state.cue='';state.speaker=''; }
        state.pace=state.watch?'watch':!local && state.cue?'shared':'space';
        if(state.pace==='shared'){
            const channel=String(value.channel??'').trim().toLowerCase();
            if(['sight','sound','message','effect'].includes(channel))state.channel=channel;
            else Object.assign(state,{cue:'',speaker:'',pace:'space'});
        }
    } else if (!state.cue && value.watch?.cue) {
        const reserve=playableCue(value.watch,options);
        if(reserve.cue)state.watch=reserve;
    }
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
