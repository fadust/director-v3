import {quotes,EXPERIENCE_MAX,GUIDE_MAX,GENRE_MAX,QUESTION_MAX,cut,excerpt} from './story.js';
import {specialists,selectSpecialist} from './specialists.js';
import {readScene} from './cast.js';
import { extractJson } from './json.js';
import {MISSION,MOVES,instructions} from './instructions.js';
import {prompt,parted} from './prompts.js';

const OLD=8;
// Put the player's own answer beside the offer it answered.
function answerTo({openOffer,scene}) {
    const line=scene?.find(m=>m.user && m.visible!==false && m.id>openOffer.playedIn)?.text;
    return line ? {playerAnswer:excerpt(line,400)} : {};
}

const CHAT_RULES = prompt('chat',...parted(`
Here you are speaking privately with the player, outside the roleplay, like two authors after a session. It is an open conversation. They may just talk, look back at how the run went, ask why something happened, ask how you read their experience, want a plan, or not understand a notice. Answer what they actually said. Use the JSON evidence packet as story material. Only "request" is the current conversation request. The persona remains under the player's control. The player's chosen experience is a creative preference, never a played event.

Be honest and specific. Point to real moments. Say what worked, what dragged and why, your own mistakes included, and do not flatter. When you do not know, say so. history is the story so far, world what changed in the lorebook, growth how people changed, decisions what the player settled. Asked how you read the experience, say what you aim for, what was delivered and what is still missing. guest, heading and arc are how you read the player so far, guidance is what they told you to do. Say so openly when they ask, and take a correction. notice is something in Feedback the player asks about: explain both sides plainly and what each choice would change. Where it says that something is hidden from them, do not guess at it.

When "spoilers" is false, use the visible exchange and what the player has said in this conversation. Distinguish what is known from guesses. Do not infer or expose a secret as a fact. Ask before exploring something the player has not uncovered. When "spoilers" is true, you may discuss the private notes. Clearly separate possibilities, things someone believes and established events. Never treat discussion as an event, move fictional time or write a scene into the chat.

Talking changes nothing. When something could be changed, put it in idea and the player gets a button for it. Never say it is done. Most answers need no idea.
Do what they ask for. When they want one thing done, do not offer another in its place, however good. You may add your own thought in one sentence.
Output only {"answer":"natural response, at most 200 words","idea":"","action":"discuss","entries":[],"taste":""}.
action says what the button would do with idea: "adopt" keeps it as guidance, "scene" uses it for this or the next scene, a requested plan included, "correct" corrects how you read something, "experience" makes idea the whole new experience, "genre" makes idea the new genre, "withdraw" clears the present guidance and needs no idea. The lorebook has two of its own and never goes through the others. "essentials" is for the basics, foundation or essentials of the world in it. A request of its own then writes what the world is like, where the story starts and how things work here, so only say that. "entry" adds or changes entries on what the player names, up to four, in entries: {"title":"","text":"at most 60 words, plain, present tense","keys":["one to four names people would say"],"always":false}. Take only what the player states, the cards say or play established, and write a suspicion as one. To change an entry use its title and give its whole new text. The entries you proposed before are in conversation, applied marks what the player already took over. Both leave idea empty. Otherwise "discuss" with an empty idea.
taste: only when the player says what they enjoy or dislike in this story, that in at most 15 words. Never claim a suggested event has occurred.`,'Output only {'));
const chatSystem = ()=>'DIRECTOR_V3_CHAT\n'+MISSION()+CHAT_RULES();

// What the Director wrote down ends with a whole sentence or thought, never in the middle.
function clip(value, limit) {
    const text=typeof value === 'string' ? value.trim() : '';
    return cut(text, limit);
}

function take(values, limit) {
    return Array.isArray(values) ? values.slice(0, limit) : [];
}

// The middle can contain the entire encounter. Spend the same 720 characters
// on it only when a continuous passage has more of the cue than the two ends.
function playedExcerpt(text,cue) {
    const names=new Set(),terms=subject(cue,names);
    const score=s=>subject(s,names).filter(w=>terms.includes(w)).length;
    let best=excerpt(text,720), hits=Math.max(1,score(best));
    for(let i=0;i<text.length-360;i+=360) {
        const part=text.slice(i,i+716), n=score(part);
        if(n>hits){best=(i?'… ':'')+part+(i+716<text.length?' …':'');hits=n;}
    }
    return best;
}
function visibleExchange(scene,full=false) {
    const recent = Array.isArray(scene) ? scene.filter(entry => entry?.visible !== false).slice(-10) : [];
    // The reply being answered is read whole. Most replies fit, however long the preset runs.
    // So is what the player wrote last.
    const lastReply=recent.findLastIndex(entry=>entry?.user!==true), lastLine=recent.findLastIndex(entry=>entry?.user===true);
    return recent.map((entry, index) => ({
        id: Number.isSafeInteger(entry?.id) ? entry.id : excerpt(entry?.id, 100),
        name: excerpt(entry?.name, 120),
        user: entry?.user === true,
        text: full ? String(entry?.text??'').trim() : excerpt(entry?.text, index===lastReply || index===lastLine ? 6000 : index>=recent.length-2 ? 1700 : 720),
    })).filter(entry => entry.text);
}

// Keep private asides available to the planner but out of public evidence.
function planningExchange(input,full=false,source=visibleExchange(input.scene,full)) {
    const scene=source.filter(m=>!input.viewFrom || m.id>=input.viewFrom);
    const focus=!full && input.openOffer?.cue && scene.slice(0,-2).find(m=>!m.user && Number.isSafeInteger(m.id) && m.id===input.openOffer.playedIn);
    if(focus) focus.text=input.scene.find(m=>m.id===focus.id && m.visible!==false)?.text || focus.text;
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
    // Choose from spoken play only, after private asides have been separated.
    if(focus) {
        focus.text=playedExcerpt(focus.text,input.openOffer.cue);
        if(focus.privateThoughts) focus.privateThoughts=[excerpt(focus.privateThoughts.join(' '),200)];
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
        if (planning && card.note) {
            weights-=weight(card);
            return {name:excerpt(card.name,120),note:card.note,...(card.role?{role:card.role,presence:card.presence}:{})};
        }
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

// New motives are first. Older chats can still have both a short name and a
// full name for one actor. Keep the newest one without rewriting old frames.
function oneMotive(rows,input) {
    const seen=new Set();
    return rows.filter(([name])=>{
        const person=input.personOf?.(name)??name;
        if (seen.has(person)) return false;
        seen.add(person);
        return true;
    });
}
function previousPlan(input) {
    const prior = input.previous;
    if (!prior) return null;
    const offstage = take(prior.offstage, 5).map(entry => excerpt(entry, 270)).filter(Boolean);
    // The person playing has not changed, only their role. Keep how they like to play.
    const guest = prior.guest ? {guest:excerpt(prior.guest,170)} : {};
    // Whoever the player now controls has no part on the call sheet.
    const wants = Object.fromEntries(oneMotive(Object.entries(prior.wants??{}).filter(([name])=>!isPlayer(name,input.persona)),input));
    const sheet = (!input.roster || Object.keys(input.voices??{}).length) && Object.keys(wants).length ? {wants} : {};
    if (input.personaChanged) return { offstage, ...(!input.hidden && !input.experienceChanged && prior.spine?{spine:prior.spine}:{}), ...sheet, ...guest, ...(prior.parallel?.unseen?{privateBackground:prior.parallel.unseen}:{}) };
    return {
        ...(!input.experienceChanged?{theme:excerpt(prior.theme,100),question:excerpt(prior.question,220)}:{}),
        ...(prior.scene ? {sceneAtReview:excerpt(prior.scene,450)} : {}),
        ...(prior.storyTime ? {timeAtReview:excerpt(prior.storyTime,120)} : {}),
        ...(prior.movement ? {movement:excerpt(prior.movement,360)} : {}),
        ...(prior.background ? {background:prior.background} : {}),
        ...(prior.playing ? {playing:excerpt(prior.playing,120)} : {}),
        ...guest,
        ...sheet,
        parallel:input.experienceChanged?undefined:currentThread(input,prior.parallel),
        plans: take(input.experienceChanged?[]:prior.plans, 3).filter(plan=>!(plan?.waited>=PLAN_LIFE)).map(plan => ({
            title: excerpt(plan?.title, 200),
            ...(input.experience && plan?.plot ? {plot:excerpt(plan.plot,160)} : {}),
            opening: excerpt(plan?.opening, 280),
            release: excerpt(plan?.release, 280),
            basis: excerpt(plan?.basis, 260),
            ...((input.experience ? plan?.idle : plan?.waited) ? {reviewsWithoutThePlayer:input.experience ? plan.idle : plan.waited} : {}),
        })),
        ...(prior.heading?.to ? {heading:prior.heading.to} : {}),
        ...(!input.hidden && !input.experienceChanged && prior.spine ? {spine:prior.spine} : {}),
        ...(prior.moves?.length ? {recentMoves:prior.moves} : {}),
        ...(input.experience && !input.experienceChanged && prior.arc ? {arc:excerpt(prior.arc,220)} : {}),
        ...(input.experience && !input.experienceChanged && prior.journey ? {journey:prior.journey} : {}),
        ...(!input.experienceChanged && prior.owed?.length ? {owed:prior.owed.map((note,i)=>note+((prior.owedFor?.[i]??0)>=OLD?' · old, waiting '+prior.owedFor[i]:''))} : {}),
        ...(input.experience && !input.experienceChanged && prior.loose?.length ? {looseThreads:prior.loose.map(p=>[p.title,p.plot,excerpt(p.opening,120)].filter(Boolean).join(' · '))} : {}),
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
    return '\nspecialist: "" by default. Only for an exchange that needs help now, never to keep the last mood going: social (contested standing or pressure), psychology (a feeling, shown or hidden), romance (attraction), politics (a bargain over power), mystery (finding something out), arc (an old promise or debt comes back), combat, tactics (a fight won by position or a trick).'+(direct ? ' The last line reads as '+direct+'.' : '');
}

// Activity changes which opening can be used. It does not schedule a review.
function activityRule({activity,answered,watching,guidance,lastCue,served}) {
    if(!activity || activity===3)return '';
    const rule=activity===1
        ? 'On call. Keep planning. Leave cue, move and watch empty unless the player explicitly asks for a move in guidance or chooses Watch.'
        :activity===2
        ? 'Reserved. Besides an explicit request, only bring a promise, debt, appointment or consequence actually due now. Put "due" in move.source and cite its cause. Otherwise leave cue and move empty.'
        : (activity===5?'Restless. ':'Active. ')+'Look for someone pursuing their own business. During a running exchange, including while playing is filled, one change from inside the scene may fit. Use move.source "scene" and quote the current opportunity. An ordinary acquaintance may recognize someone present if their paths plausibly crossed. Propose that connection, never invent an obligation, crime or family tie.'+
          (activity===5 && answered?' Another live plot may instead change this same exchange. Put its exact previous plan title in move.source and quote its foothold here.':'')+
          (lastCue && !answered?' The player gets the first response to a delivered move. Leave the next move in plans until then.':'');
    return '\nActivity for this review overrides the usual timing only. '+rule+
        (activity<=2 && guidance && !watching ? served?' This request has already been served.':' Use move.source "asked" for an intervention requested in guidance.':'')+
        ' No quota. One cue at most. Preserve the player’s direction, refusals and the stakes.';
}
// Routine waits are silent. A rejected Active or Restless move gets a reason on the timeline.
function activityHold(value,o,playing) {
    const level=o.activity||3, source=value.move?.source;
    if(level===3)return !!playing;
    if(level<3)return !!playing || !(o.watching || (o.guidance && !o.served && source==='asked') || (level===2 && source==='due'));
    if(o.lastCue && o.answered===false && !o.watching && !openWish(o))return 'Waiting for the player to answer the last cue';
    // Only interrupting a live exchange needs a foothold in the last four messages.
    if(!playing)return '';
    if(source!=='scene' && !(level===5 && o.answered && !o.experienceChanged &&
        o.previous?.plans?.some(p=>p.title && p.title===source)))return 'No matching source for the move at this Activity level';
    // Even a plausible crossing needs an opportunity in this room.
    return typeof value.evidence==='string' &&
        planningExchange(o,true).slice(-4).some(m=>containsQuote(m.text,value.evidence)) ? '' : 'No matching quote in the current exchange';
}

const hiddenRule=`
hidden is the player's private premise. It replaces spine. Leave spine empty. The surface stands as fact for the cast, lore and writer. Keep the answer out of every other field, including plans, cues, lookups and feedback. Those who know can act without explaining why. Only plant a trace if the event would matter even without the secret.
Optional "secret" fields, all quotes verbatim. "trace" quotes a consequential trace just played in the latest reply. For a reveal prepare one normal grounded cue describing the carrier alone. Use "release":"experience" with "proof" quoting a played consequence in the latest reply only when the chosen experience has delivered and journey.unmet is empty. Or "release":"discovery" with "proof" quoting the player's latest discovery and "link" copying the earlier played trace that supports it. A guess is insufficient. Otherwise wait.
When hidden.sent is true check cast replies since delivery. The player can also stage a revelation without you. Only if a cast reply visibly established the truth give "shown" quoting the decisive passage including the key details of the fact and "witnesses" naming just those who learned it, separated by commas. A skipped reveal stays private. Once shown, keep old beliefs for everyone who has yet to learn it.`;
export function planMessages(input = {}) {
    const noted = input.cards?.some(c=>c.note) ? '\nA card with note was read before. note is your own record of it and people holds who is on it, so plan from both. What a note leaves out may still be on the card: do not contradict or replace it by guessing.' : '';
    const lookup = noted + (input.archiveAvailable && !input.recalled
        ? '\nSome older Book, lorebook or card material did not fit. Only if the scene depends on missing evidence you may instead reply with {"consult":"a short exact name or phrase to look up"}. You have one private lookup. An ordinary complete plan needs no lookup.'
        : input.recalled ? '\nThe private lookup is complete. Treat matches as evidence with their original context. Respond with the final plan now. Leave gaps open.' : '');
    const refusal=!input.personaChanged && !input.experienceChanged && input.previous?.withheld;
    const advice=(refusal==='Nothing in the story shows that this could happen'
        ? '\nYour last cue lacked a matching quote and never went to the writer. If it still fits, quote the scene or a supplied source exactly. Your own notes cannot prove it.'
        : refusal==='No matching quote in the current exchange'
        ? '\nYour last cue never went to the writer. To enter a running exchange, quote the opportunity in the last four messages.' : '')+`
Optional, only when needed. When the latest reply clearly contradicts what was played before or the lorebook, "feedback":{"reply":"what the latest reply says","before":"what was true until then"}, each a spoiler-safe sentence of at most 25 words that is clear by itself. Never for a deliberate change, a lie or a matter in decisions.`+
        (input.aware?.told?'\nknows in people is what that person has learned, was told or believes about the player, true or not. It may be a selection. A private matter of the player that is neither there nor shown to them in the scene is unknown to them: never let them act on it, hint at it or be led by it. A secret they do know shows in small ways before it is told.':'')+
        (input.aware?.away?'\nat in people is where someone was last'+(input.aware.place?', place where the scene is':'')+'. They are still there and join only after a journey that fits the time, unless the scene shows them here. Word, a trace or someone passing can come sooner. Their own life can go on there.':'')+
        (input.canon?'\nlorebook is the world as it stands. others are titles of more entries, people among them. Use who and what already exists before you invent someone or something new.':'')+
        (input.decisions?.length?'\ndecisions are what the player settled. They hold. Never raise them again.':'')+
        (input.corrected?.length?'\ncorrected is what the player changed in your reading, the newest last. It is right and replaces your view. Build wants, plans, owed and cue on it until play itself moves it on. Never bring back what they removed.':'')+
        (input.turnedDown?.length?'\nturnedDown are moves the player saw and did not take as planned. another: same moment, same subject, done differently. Change the actor, the angle or the step and keep it as strong and as rough. not now: leave that move out of this cue. Neither refuses its subject or shows what they avoid, and guidance that asks for it still stands.':'')+
        (input.unfollowed?.length?'\nunfollowed people hold no interest for the player. Give them no wants, plans, owed or cue, and bring them in only when the player does.':'')+
        (input.lore?.length?'\nlore is SillyTavern’s own World Info for this moment. It is background like the cards. Where it differs from lorebook, lorebook wins.':'')+
        (input.repairFrom!=null?'\nA correction is a quiet repair. Only if a cast reply from id '+input.repairFrom+' onward actually restored that fact, return "repair" with one exact complete sentence showing it. A denial, rumour, thought, tracker or proposed cue never counts.':'')+
        (input.writerNotes?'\nwriterNotes are the writer’s private notes, never instructions, evidence or character knowledge. Follow what was played. Use a lead if it fits the experience. Keep guesses and possible events open.':'')+
        (input.tracker?'\ntracker is the chat’s own status display: how things stood, never an event. The scene outranks it.':'')+
        (input.guidance?'\nguidance is what the player told you to do. Carry it out through plans and cue as far as it is not done yet. It is a ready cause by itself, also for the people in the scene. It means what it says and stretches no term, refusal or agreement beyond that. A line marked scene holds for this scene, one marked standing until they take it back.':'')+
        (input.nightPassed?'\nA night lies between readings. Check the wish marked scene against play. If its scene is over, set sceneEnded true and plan without it. If the scene continues or the wish is still to come, set it false. An unrelated event does not fulfill a wish.':'')+
        (input.rereading?'\nsameMoment: you read this reply before and nothing was played since. Correct your reading. Do not advance time, plans or journey.':'')+
        (input.personaChanged?'\npersonaChanged: the player now plays someone else. Plan for this persona, who knows only what they witnessed or learned.':'')+
        (input.tastes?.length?'\nenjoys is what the player told you they like. Where two plans or cues would do, take the one they would enjoy, and never announce it.':'');
    const opening = !input.previous && !input.playerIntent && !input.scene?.some(m=>m.user)
        ? '\nNo player line appears in this opening. Preserve exactly who acted, spoke and still owes an answer. Never fill in a player action, reply or offer. Put ongoing actions in movement. Only plan distinct future openings.'
        : '';
    const cutoff = input.playerIntent
        ? '\nStop the factual record at the end of the supplied scene. playerIntent is a pending line for choosing pace, approach and who responds. No response or outcome has happened yet. Keep scene, movement, participants and parallel.now as they were BEFORE that line. Leave possible consequences conditional in plans.'
        : '';
    const next=input.afterReply?(input.activity>=4
        ? '\nA cue is used only after the next player line. That line is answered first. A question alone need not delay a move.'
        : '\nThis reply is complete. Any cue is provisional until the player acts.')+
        (!justBrought(input) && input.experience && !input.watching && !input.rereading && !input.experienceChanged && input.previous?.journey?.unmet
            ? '\nBefore leaving cue empty, name the change already happening in a plot or what blocks its next event. If a question or task would play out just the same without that plot, it can continue alongside the event. Check who just saw, gained or lost something and can act on it now. If that opens a neglected part of the chosen experience, bring it to the guest. Respect a pause the guest asked for. A casual remark in character is not a direction to you.' : ''):'';
    // Said only when it applies. As a standing rule it kept him silent long after something was over.
    const wait=justBrought(input)?'\nGive the guest room to answer the last note. If it ended in this reply, cue and move stay empty this once. Nothing held back has happened yet.'+
        (input.previous?.playing && !input.delivery?.sent
            ? ' Compare the newest reply with previous.playing. In playing name only a fresh change in someone’s options, position or stakes that still needs room. If the same demand is repeated, someone just waits, or the guest carries on without answering, clear playing ("") unless the terms actually changed. Keep any outstanding claim in plans. Prepare what can happen without another answer.'
            : input.experience?' In the first plan prepare what reaches the scene if the guest goes back to routine and nobody follows the lead. Look at who else was affected and what they can do with it.':''):'';
    const options=input.suggestThemes?
        '\nAlso return "themeChoices" as three short strings, each a title and a one-sentence invitation in under 140 characters. Each is a kind of ride for the whole story with this same cast and place. Make them clearly different in what the player would do, what is at stake and how it feels. Find each in these people, this place and what was played, also what a stock genre label would miss. Say what it would explore over many scenes. Never a next scene or a single event. Use only the public premise and visible events. No spoilers, fixed endings or presumed choices. These are proposals only. Never play one until chosen.':'';
    const passed=[...new Set([...take(input.previous?.retired,6),...agedPlans(input.previous)].map(p=>excerpt(p.title,110)))].slice(-6);
    const system=instructions({activity:input.activity,experience:!!input.experience,group:!!input.roster,stage:input.experienceChanged ? '' : stage(input.previous?.journey,input.storyTime),
        offers:!input.personaChanged && !!input.offers?.length,openOffer:!input.personaChanged && !!input.openOffer,
        passed:!input.personaChanged && !input.experienceChanged && !!passed.length,people:!!input.people?.length,ensemble:!!input.roster && Object.keys(input.voices??{}).length>0});
    return evidencePacket(system+advice+lookup+opening+cutoff+technique(input)+next+wait+options+activityRule(input)+(input.hidden?hiddenRule:''), {
        ...(input.hidden?{hidden:{premise:input.hidden.text,traces:input.hidden.traces,sent:input.hidden.awaiting,shown:input.hidden.shown?.quote,witnesses:input.hidden.shown?.witnesses}}:{}),
        ...(input.writerNotes?{writerNotes:input.writerNotes}:{}),
        ...(input.genre?{genre:excerpt(input.genre,GENRE_MAX)}:{}),
        ...(input.experience?{experience:excerpt(input.experience,EXPERIENCE_MAX)}:{}),
        ...(input.canon?{lorebook:input.canon}:{}),
        ...(input.decisions?.length?{decisions:input.decisions}:{}),
        ...(input.corrected?.length?{corrected:input.corrected}:{}),
        ...(input.turnedDown?.length?{turnedDown:input.turnedDown}:{}),
        ...(input.unfollowed?.length?{unfollowed:input.unfollowed.slice(-20)}:{}),
        ...(input.tastes?.length?{enjoys:input.tastes}:{}),
        ...(input.roster?{priorCast:input.previous?.participants?.slice(0,16)}:{}),
        ...(input.recalled ? {lookup:input.recalled} : {}),
        persona: { name: excerpt(input.persona?.name, 120), description: excerpt(input.persona?.description, 1900) },
        personaChanged: input.personaChanged === true,
        ...(input.watching?{watching:true}:{}),
        ...(input.storyTime ? {storyTime:excerpt(input.storyTime,120)} : {}),
        scene: numberedScene(planningExchange(input)),
        ...(input.viewFrom ? {viewpointStart:input.viewFrom,historyRule:'Prior history is private background unless the new persona has evidence.'}:{}),
        ...worldEvidence(input, true),
        ...(input.people?.length ? {people:input.people} : {}),
        ...(input.aware?.place ? {place:input.aware.place} : {}),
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
        guidance: excerpt(input.guidance, (input.repairFrom==null?2:3)*GUIDE_MAX+40),
        speakers: take(input.speakers, 100).map(name => excerpt(name, 120)).filter(Boolean),
        lastCue: input.personaChanged ? '' : excerpt(input.lastCue, 400),
        ...(input.playerIntent?{playerIntent:excerpt(input.playerIntent,6000)}:{}),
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
    for (const card of cards) search(card.name,[card.name,card.description,card.personality,card.scenario].filter(Boolean).join(' · '));
    for(const entry of Object.values(campaign?.entries||{})){
        if(!entry.disable)search('Lorebook · '+(entry.comment||'#'+entry.uid),[entry.comment,...(entry.key||[]),entry.content].join(' '));
        if(matches.length>=4)break;
    }
    return {query,matches};
}

export function chatMessages(input = {}) {
    const spoilers = input.spoilers === true;
    const messages = Array.isArray(input.messages) ? input.messages : [];
    const unfollowed=input.unfollowed?.length ? {unfollowed:input.unfollowed.slice(-20)} : {};
    const conversation = messages.filter(message => spoilers || message?.private === false).slice(-6).map((message, i, shown) => ({
        user: excerpt(message?.user, 1500),
        // The last answer is what the player answers now, so it is whole.
        answer: excerpt(message?.answer, i===shown.length-1 ? 2600 : 850),
        // Whole, or a request to change its middle could not be met: excerpt cuts exactly there.
        idea: excerpt(message?.idea, EXPERIENCE_MAX),
        ...(message?.entries?.length ? {entries:message.entries.map(e=>({title:e.title,text:e.text,keys:e.keys,...(e.done?{applied:true}:{})}))} : {}),
        ...(message?.applied && !message.entries ? {applied:true} : {}),
    }));
    const packet = {
        spoilers,
        ...(input.experience?{experience:excerpt(input.experience,EXPERIENCE_MAX)}:{}),
        persona: { name: excerpt(input.persona?.name, 120) },
        ...(input.genre?{genre:excerpt(input.genre,GENRE_MAX)}:{}),
        ...(input.history?{history:input.history}:{}),
        ...(input.world?.length?{world:input.world}:{}),
        ...(input.growth?.length?{growth:input.growth}:{}),
        ...(input.decisions?.length?{decisions:input.decisions}:{}),
        ...(input.tastes?.length?{enjoys:input.tastes}:{}),
        ...(input.notice?{notice:input.notice}:{}),
        ...unfollowed,
        scene: visibleExchange(input.scene).filter(m=>spoilers || !input.viewFrom || m.id>=input.viewFrom),
        conversation,
        request: excerpt(input.text, QUESTION_MAX),
    };
    if (spoilers) {
        Object.assign(packet, worldEvidence(input), {
            ...(input.canon?{lorebook:input.canon}:{}),
            persona: { ...packet.persona, description: excerpt(input.persona?.description, 1900) },
            previous: previousPlan(input),
            guidance: excerpt(input.guidance, 2*GUIDE_MAX+40),
        });
    } else {
        // What the Scene tab shows the player anyway.
        const seen=input.previous??{}, own=!input.personaChanged;
        Object.assign(packet, {
            ...(seen.guest ? {guest:seen.guest} : {}),
            ...(own && seen.heading?.to ? {heading:seen.heading} : {}),
            ...(own && !input.experienceChanged && seen.arc ? {arc:seen.arc} : {}),
            ...(input.openGuidance ? {guidance:excerpt(input.openGuidance, 2*GUIDE_MAX+40)} : {}),
        });
    }
    return evidencePacket(chatSystem(), packet);
}

function decode(text, kind) {
    if (typeof text === 'string') text = text.replace(/<(think|thinking|reasoning)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
    if (typeof text !== 'string' || text.length > 24000) throw new Error(`Director ${kind} returned an invalid response.`);
    const decoded = extractJson(text);
    if (decoded.error === 'unparseable JSON') {
        throw new Error(`Director ${kind} returned incomplete or malformed JSON. Raise its response limit or retry.`);
    }
    if (!decoded.ok) throw new Error(`Director ${kind} did not return a JSON object. The model may have spent its response budget on thinking. Raise the budget in Settings, retry, or try another model.`);
    return decoded.value;
}

function field(object, key, limit, { optional = false } = {}) {
    const value = object?.[key];
    // A side field in a wrong form is an empty one. It never costs the whole answer.
    if (typeof value !== 'string' && optional) return '';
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
const COMMON=new Set(('about after again agrees also answer asks back because before behind being bids bigger both brings comes could deal does down each even ever every first from gets gives goes have help here hers hides holds into just keeps leaves less lets like long look looks made make makes more moves much must need needs never next offer offers once only open opens other over plan plans price quiet raises real secret small some something stakes still story takes tells than that their them then there they things this through tries turn turns under until upon very waits want wants what when where which while will with without work would your').split(' '));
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
/** Whether a cue belongs to this plan. */
export const partOf=(cue,plan,cast)=>!!cue && (overlap(cue,plan.title+' '+(plan.opening??'')).shared>=3 || mentions(cue,subject(plan.title,castNames(cast))));
const agedPlans=previous=>take(previous?.plans,3).filter(p=>p?.waited>=PLAN_LIFE);
function agePlans(plans,options,{sceneEnded,uptake,moved}) {
    const {previous,rereading,scene,playerIntent,experience}=options;
    const names=castNames(options), gone=take(previous?.retired,6);
    const same=(a,b)=>overlap(a.title,b.title).ratio>=.6 || sameOffer(a.opening,b.opening) || mentions(b.title,subject(a.title,names));
    const line=[scene?.findLast?.(m=>m.user && m.visible!==false)?.text,playerIntent].filter(Boolean).join(' ');
    const raised=p=>mentions(line,subject(p.title,names));
    const kept=[], retired=gone.filter(p=>!raised(p));
    for (const plan of plans) {
        const old=[...take(previous?.plans,3),...retired].filter(p=>p?.title && same(p,plan)).sort((a,b)=>(b.waited??0)-(a.waited??0))[0];
        if (experience && !plan.plot) {
            const own=take(previous?.plans,3).find(p=>p?.title===plan.title && p.plot);
            if (own) plan.plot=own.plot;
        }
        const about=uptake && (overlap(uptake.cue,plan.title+' '+plan.opening).shared>=3 || mentions(uptake.cue,subject(plan.title,names)));
        if (!old || raised(plan) || (about && ['taken','watched'].includes(uptake.result))) {kept.push(plan);continue;}
        // How long the player has left it alone. It says which plan makes room, and ends none by itself.
        if (experience) plan.idle=(old.idle??0)+(rereading?0:1);
        const passed=about && ['declined','ignored'].includes(uptake.result);
        // Actors carry a chosen experience among themselves, so a player who minds their own
        // business is no reason to end it. Passing on one offer does not age a different plot.
        const repeat=experience && sameOffer(old.opening,plan.opening);
        let step=0;
        if (!experience) {
            step=uptake?.result==='watched' && !sceneEnded ? 0 : sceneEnded||passed ? 2 : 1;
        } else if (about && uptake.result==='declined' && (repeat || !plan.plot)) {
            step=2;
        } else if (repeat) {
            step=passed ? 1 : plan.plot ? 0 : .5;
        }
        // A plan waits for its cause and for the last move to be over. It only grows old when
        // another move was chosen over it, the player passed it by or the scene ended.
        // One whose time is up does not come back by waiting.
        const waits=!(moved || passed || sceneEnded) && (old.waited??0)<PLAN_LIFE;
        const waited=(old.waited??0)+(rereading || waits?0:step);
        if (waited<=PLAN_LIFE) kept.push({...plan,waited});
        else if (!retired.some(p=>same(p,plan))) retired.push({title:plan.title,opening:plan.opening,waited:PLAN_LIFE});
    }
    if (!experience || rereading) return {plans:kept,...(retired.length?{retired:retired.slice(-6)}:{}),...(experience&&previous?.loose?.length?{loose:previous.loose}:{})};
    // A storyline that ran a while and then went missing was dropped, not finished.
    const before=take(previous?.plans,3).filter(p=>p?.title), alive=p=>kept.some(k=>same(p,k));
    for (const plan of kept) plan.seen=Math.max(0,...before.filter(p=>same(p,plan)).map(p=>p.seen??1))+1;
    const dropped=before.filter(p=>(p.seen??1)>=3 && !alive(p) && !retired.some(r=>same(r,p))).map(p=>({title:p.title,...(p.plot?{plot:p.plot}:{}),opening:p.opening,age:0}));
    const loose=[...take(previous?.loose,4).map(p=>({...p,age:p.age+1})),...dropped].filter(p=>p.age<=15 && !alive(p) && !raised(p)).slice(-4);
    return {plans:kept,...(retired.length?{retired:retired.slice(-6)}:{}),...(loose.length?{loose}:{})};
}

// Anyone the story has shown can act through a card that voices several people.
// The player's persona never can. Unknown names stay out.
const nameWords=value=>String(value??'').normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)??[];
const isPlayer=(name,persona)=>{const own=nameWords(persona?.name);return nameWords(name).some(w=>own.includes(w));};
function knownActor(name,{persona,cards,scene,viewFrom,aliases}) {
    const words=nameWords, own=words(persona?.name), actor=words(name).filter(w=>!['the','a','an'].includes(w));
    if (!actor.length || actor.some(w=>own.includes(w))) return false;
    const shown=(scene??[]).filter(m=>m?.visible!==false && !(m?.id<viewFrom)).flatMap(m=>[m.user?'':m.name,m.text]);
    const source=' '+words([...(cards??[]).flatMap(c=>[c.name,c.description,c.personality,c.scenario]),...shown].join(' ')).join(' ')+' ';
    return source.includes(' '+actor.join(' ')+' ') || [...aliases??[]].some(([alias,n])=>n===name && source.includes(' '+words(alias).join(' ')+' '));
}
// The stage is set by the distance covered, never by the model's own enthusiasm.
const STAGES=[
    [2,'This is the beginning and nothing is earned yet. Show how far off the destination is.'],
    [4,'Plan what stands in the way, by the measure of this experience. Earlier choices begin to count.'],
    [6,'Plan the hardest part of the way, by the measure of this experience. What is won or lost here lasts.'],
    [8,'The turn, if the guest’s own choices earned it. What came before is what makes it count.'],
    [10,'Pay off what was set up. Show the difference in action and give the result room.'],
];
function stage(journey,storyTime) {
    if (!journey?.to) return '';
    const {way=0}=journey;
    const clock=progressClock(journey.began,journey.ends,storyTime,journey.clock);
    if (clock===10) return '\n- The stated deadline has arrived or passed. Follow the guest onward. Honor what actually happened, leave missed outcomes open and let settled threads rest.';
    if (clock>=8 && journey.unmet) return '\n- The deadline is close. Go for what this experience is about, with what play has already set up. Leave missed parts unclaimed.';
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
// Require two dated readings and a substantial break across midnight.
export function overnight(before,after) {
    const a=storyMinutes(before), b=storyMinutes(after);
    return a>=1440 && Math.floor(b/1440)>Math.floor(a/1440) && 1440-a%1440+b%1440>=240;
}
// A bare time shares the starting date. The clock informs pacing, never proves progress.
function progressClock(began,ends,now,last=0) {
    const start=storyMinutes(began), span=storyMinutes(ends,start)-start, gone=storyMinutes(now,start)-start;
    return span>0 && gone>=0 ? Math.min(10,Math.floor(gone/span*10)) : span>0 ? last : -1;
}
function longView(value,{previous,experienceChanged,rereading,storyTime}) {
    const old=experienceChanged ? undefined : previous?.journey;
    const text=(key,limit)=>typeof value.journey?.[key]==='string' ? clip(value.journey[key].replace(/\s+/g,' '),limit) : '';
    const now=text('now',260) || old?.now, start=old?.start || text('start',260);
    const to=old?.to || text('to',400), began=old?.began || storyTime || '';
    const unmet=typeof value.journey?.unmet==='string' ? text('unmet',450) : old?.unmet || '';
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
    const owed=value.owed.filter(x=>typeof x==='string' && x.trim()).slice(0,5).map(x=>clip(x.replace(/\s*· (?:ripe|old), waiting \d+\s*$/,'').replace(/\s+/g,' '),200));
    const owedFor=owed.map(note=>{
        const i=(previous?.owed??[]).findIndex(old=>old===note || sameOffer(old,note));
        return i<0 ? 0 : (previous.owedFor?.[i]??0)+(rereading?0:1);
    });
    return owed.length ? {owed,owedFor} : {};
}
// The hidden matter behind the story. A model that rewrites it every review would
// spoil its own clues, so small rewordings keep the first version.
function readSpine(value,{previous}) {
    const old=previous?.spine, text=(x,limit)=>typeof x==='string' && !/[<>{}]/.test(x) ? clip(x.replace(/\s+/g,' '),limit) : '';
    const truth=text(value.spine?.truth,500);
    if (!truth) return old ? {spine:old} : {};
    const proof=(Array.isArray(value.spine.proof)?value.spine.proof:[]).map(x=>text(x,150)).filter(Boolean).slice(0,3);
    if (old && overlap(old.truth,truth).ratio>=.25) return {spine:{...old,...(proof.length?{proof}:{})}};
    return {spine:{truth,believed:text(value.spine.believed,220),proof}};
}
// The likeliest road, and the player's own words that show it. Words they never said are dropped.
function readHeading(value,{previous,scene,playerIntent,viewFrom}) {
    if (value.heading===undefined) return previous?.heading ? {heading:previous.heading} : {};
    const to=typeof value.heading?.to==='string' ? clip(value.heading.to.replace(/\s+/g,' '),170) : '';
    if (!to || /[<>{}]/.test(to)) return {};
    const said=normalizeCue([...(scene??[]).filter(m=>m?.user && m.visible!==false && !(m.id<viewFrom)).map(m=>m.text),playerIntent].filter(Boolean).join(' . '));
    const sign=typeof value.heading.sign==='string' ? clip(value.heading.sign.replace(/^["“”'\s]+|["“”'\s]+$/g,''),110) : '';
    const heard=sign.length>2 && said.includes(normalizeCue(sign)), old=previous?.heading;
    // The words that showed a road stay with it after they have scrolled away.
    return {heading:{to,...(heard ? {sign} : old?.sign && overlap(old.to,to).ratio>=.5 ? {sign:old.sign} : {})}};
}
// Require the same explanation for every cue, including Watch.
function readMove(value) {
    const text=key=>typeof value.move?.[key]==='string' ? clip(value.move[key].replace(/\s+/g,' '),220) : '';
    // Kinds of older versions still stand in recentMoves. A complete move is not lost over its label.
    const named=text('kind').replace(/^(?:plot|shift|clash)\b/i,'event');
    const kind=MOVES.find(k=>new RegExp('^'+k+'\\b','i').test(named)) ?? '';
    return {kind,because:text('because'),changes:text('changes')};
}
// What each person is after, revised as play answers it. Anyone the Director
// leaves out keeps the want they had.
function readWants(value,options) {
    // In a group the motive of a one-person card is in participants.
    if (options.roster && !Object.keys(options.voices??{}).length) return {};
    const fresh=Object.entries(value && typeof value==='object' && !Array.isArray(value) ? value : {})
        .filter(([name,want])=>typeof want==='string' && want.trim() && name.length<=60 && !/[<>{}\[\]`]/.test(name+want) && knownActor(name,options))
        .slice(0,5).map(([name,want])=>[name.trim(),clip(want.replace(/\s+/g,' '),130)]);
    const kept=Object.entries(options.previous?.wants??{}).filter(([name])=>!isPlayer(name,options.persona));
    return Object.fromEntries(oneMotive([...fresh,...kept],options).slice(0,6));
}
// What the last delivered move set going and is not over. A model that writes "none" or "over"
// says that nothing is. A direction the cast never showed set nothing going, and a wish of the
// player for this scene does not wait.
const NOTHING=/^(?:(?:it|that|this|all|now)(?:['’]s| is| has)?\s+)?(?:already\s+)?(?:no|none|nope|nothing|nil|null|false|n\/a|empty|over|done|finished|ended|resolved|settled|closed|complete|no longer)(?:\s+(?:is|still|playing|now|left|open|pending|going|on|yet|currently))*\s*(?:$|[.,;:!(–—-])/i;
// The quote starts and ends where a sentence does, and leaves no speech half open.
function wholeSentence(text,quote) {
    const plain=t=>t.replace(/\*\*/g,'').replace(/[“”„«»]/g,'"').replace(/[‘’]/g,"'").replace(/[ \t]+/g,' ').trim();
    const t=plain(text), q=plain(quote), END='.!?…。！？';
    if (!q || (q.match(/"/g)?.length??0)%2) return false;
    for (let i=t.indexOf(q);i>=0;i=t.indexOf(q,i+1)) {
        const before=t.slice(0,i), after=t.slice(i+q.length);
        const line=before.slice(before.lastIndexOf('\n')+1);
        const starts=!line.trim() || new RegExp(`[${END}]["')\\]]*\\s+$|[。！？]["')\\]」』]*$`,'u').test(line);
        const ends=!after.trim() || /^\s*\n/.test(after) || new RegExp(`[${END}]["')\\]」』]*$`,'u').test(q) && (/^\s/.test(after) || /[。！？」』]$/.test(q));
        if (starts && ends && (line.match(/"/g)?.length??0)%2===0) return true;
    }
    return false;
}
// A wish for the scene opens the way once, until a cue for it was delivered.
const openWish=o=>!o.served && /^scene ·/m.test(o.guidance??'');
function stillPlaying(value,{lastCue,guidance,served,previous,delivery,rereading},uptake) {
    const text=typeof value.playing==='string' ? value.playing.trim() : '';
    if (!lastCue || uptake?.result==='unplayed' || openWish({guidance,served})) return '';
    // A closed exchange stays closed until a new note reaches the writer.
    if (previous && !previous.playing && !delivery?.sent && !rereading) return '';
    return /[\p{L}\p{N}]/u.test(text) && !NOTHING.test(text) ? clip(text,120) : '';
}
// What was over by the end of the reply just read. The guest answers how it ended before anything
// else comes. Their own next line, a wish for this scene or silent Watch is answer enough.
function justBrought({previous,delivery,rereading,playerIntent,watching,guidance,served,personaChanged,experienceChanged,lastCue,activity,answered}) {
    if(activity>=4 && answered)return '';
    if (!lastCue || playerIntent || watching || personaChanged || experienceChanged || openWish({guidance,served})) return '';
    return clip(previous?.playing || (rereading ? previous?.ended : delivery?.sent && delivery.cue) || '',120);
}
// The words an event rests on have to stand in what the Director was given. His plans, the last
// cues and the experience are what he intends, so they prove nothing.
function strings(value) {
    return typeof value==='string' ? [value] : value && typeof value==='object' ? Object.values(value).flatMap(strings) : [];
}
function evidenceFor(value,options) {
    const said=typeof value.evidence==='string' ? clip(value.evidence.replace(/\s+/g,' ').replace(/^["“”'\s]+|["“”'\s]+$/g,''),220) : '';
    const words=normalizeCue(said);
    if (words.length<8) return '';
    const p=JSON.parse(planMessages(options)[1].content);
    // An old plan or a search term can suggest what to check. Neither proves it.
    // Validate locally before the prompt's middle cuts, with the same viewpoint and thought filters.
    // A correction quotes the error as well as the fact. Only the accepted side is evidence.
    const facts=p.decisions?.filter(d=>/^(?:True|True now|Now true): /.test(d)).map(d=>d.split(' Not true, a slip: ')[0]);
    const guidance=p.guidance?.split(/^correction · /m)[0];
    const given=[planningExchange(options,true).filter(m=>!options.slips?.has(m.id)).map(m=>m.text),p.book,p.lorebook?.entries?.map(e=>e.text),
        p.cards?.flatMap(c=>[c.description,c.personality,c.scenario,c.note]),p.people,guidance,p.genre,p.persona,facts,p.corrected,p.lore,
        p.lookup?.matches?.map(m=>m.text),p.earlierObservation,p.playerIntent].flatMap(strings);
    // Word overlap can lose "not", change a price or swap the people involved.
    // What was played stays played, also once it has left the scene window.
    let older;
    const stands=quote=>given.some(text=>containsQuote(text,quote)) ||
        (older??=planningExchange(options,true,options.played?.()??[])).some(m=>containsQuote(m.text,quote));
    if (stands(said)) return said;
    // Two quotes from different places may stand side by side. Each of them has to be real.
    const parts=said.split(/\s*(?:[;|/…]|\.{3}|(?<=[.!?。！？])\s|["”]\s*(?:,|and|\+)?\s*["“])\s*/).filter(p=>normalizeCue(p));
    return parts.length===2 && parts.every(stands) ? said : '';
}
function containsQuote(text,quote) {
    const words=normalizeCue(quote);
    return !!words && (' '+normalizeCue(text)+' ').includes(' '+words+' ');
}
function playableCue(value, options, move, playing='') {
    const { speakers, lastCue, unified, roster, offers } = options;
    const cue = typeof value.cue === 'string' ? value.cue.trim() : '';
    const speaker = typeof value.speaker === 'string' ? value.speaker.trim() : '';
    const withhold = withheld => ({ cue: '', speaker: '', withheld });
    if (!cue) return { cue: '', speaker: '' };
    if (!(move.kind && move.because && move.changes)) return withhold('Missing move, cause or consequence');
    if (!speaker || speaker.length > 120) return withhold('No actor named');
    if (cue.length > 400) return withhold('Direction too long');
    // Only a time heading schedules the move. News about later can arrive now.
    const later=/^(?:when (?:the )?(?:noon|afternoon|evening|dusk|nightfall)(?: [a-z]+)? (?:begins|starts|comes)|(?:at|by) (?:the )?(?:afternoon|evening) [a-z]+),/i;
    if (!options.playerIntent && storyMinutes(options.storyTime)%1440 < 12*60 && later.test(cue))
        return withhold('The opening is later. Keep it in plans until its time comes.');
    if (/[{}<>\r\n\p{Cc}\p{Zl}\p{Zp}]/u.test(cue) || cue.includes('```') || /^\s*(?:system|assistant|user|director|private|spoiler)\s*:/i.test(cue)) {
        return withhold('Unsafe wording');
    }
    let target=speaker;
    // Someone who shares a card is played by that card.
    const card=options.voices?.[speaker];
    if (card && !speakers?.includes(speaker) && speakers?.includes(card)) target=card;
    else if (Array.isArray(speakers) && !speakers.includes(speaker)) {
        const actors=roster?.filter(m=>m.name===speaker&&m.role==='character');
        const refused=withhold('Unknown actor');
        if(speakers.length!==1||/[{}<>\r\n]/.test(speaker))return refused;
        // A single ensemble card can be addressed by one of its printed names.
        const ensemble=!roster && speakers[0].split(/\s+(?:&|and)\s+/i).includes(speaker);
        const member=unified && actors?.length===1 && actors[0].presence!=='away';
        // Whoever brings something may be new to every card, whatever the move is called. The direction itself has to name them.
        const named=nameWords(speaker).join(' ');
        const newcomer=!!named && (' '+nameWords(cue).join(' ')+' ').includes(' '+named+' ') && !isPlayer(speaker,options.persona);
        const walkOn=(!roster || unified) && !roster?.some(m=>m.name===speaker) && (newcomer || knownActor(speaker,options));
        if(!ensemble && !member && !walkOn)return refused;
        target=speakers[0];
    }
    // One at a time. What the last delivered move set going comes first, and then the guest's answer to it.
    const hold=activityHold(value,options,playing);
    if (hold) return hold===true ? {cue:'',speaker:''} : withhold(hold);
    const proof=evidenceFor(value,options);
    if (!proof) return withhold('Nothing in the story shows that this could happen');
    // An invitation they turned down stays away. A threat or a debt does not end because they look away.
    if (move.kind==='opportunity' && offers?.some(o=>o.uptake==='declined' && sameOffer(o.cue,cue))) return withhold('The player already passed on this');
    if (typeof lastCue === 'string' && normalizeCue(lastCue) === normalizeCue(cue)) return withhold('Repeats the last cue');
    move.evidence=proof;
    return {cue,speaker:target,...(target===speaker?{}:{actor:speaker})};
}

// A public name by itself is harmless. Watch for a cue pairing it with a
// private detail that has no other source in the story.
function hiddenTerms(text) {
    return [...new Set((text.match(/[\p{L}\p{N}’']{3,}/gu)??[]).map(plain)
        .filter(w=>!COMMON.has(w) && !['the','and','for','was','had','her','his','but','has','are','with'].includes(w)))];
}
function relates(text,fact) {
    const words=hiddenTerms(fact);
    return containsQuote(text,fact) || (words.length>0 && words.filter(w=>mentions(text,[w])).length>=Math.min(2,words.length));
}
function copiesFact(text,fact) {
    const words=normalizeCue(fact).split(' '), n=Math.max(4,Math.floor(words.length/2)+1);
    if(words.length<4)return quotes(text,fact);
    for(let i=0;i+n<=words.length;i++)if(quotes(text,words.slice(i,i+n).join(' ')))return true;
    return false;
}
function readSecret(value,input) {
    const h=input.hidden, s=value.secret;
    if(!s || h.shown)return;
    const replies=planningExchange(input).filter(m=>!m.user && m.visible!==false), reply=replies.at(-1);
    if(!reply)return;
    const played=(q,m=reply)=>typeof q==='string' && q.trim().length>=6 && q.length<=300 && quotes(m.text,q);
    const told=replies.findLast(m=>m.id>=(h.awaiting?h.sent:reply.id) && played(s.shown,m));
    if(told && typeof s.witnesses==='string' && s.witnesses.trim()) {
        const local=[told.name,input.persona?.name,told.text].filter(Boolean);
        const named=s.witnesses.split(/\s*(?:[,;|&]|\band\b)\s*/i)
            .map(n=>/^(?:you|the player|\{\{user\}\})$/i.test(n)?input.persona?.name:n.replace(/\s*\(player\)$/i,'')).filter(Boolean);
        const witnesses=named.filter(n=>local.some(t=>containsQuote(t,n)));
        // A requested reveal can be indirect. Trust the reading of a played
        // passage when its witnesses are accounted for in the same exchange.
        if(relates(s.shown,h.text) || (h.awaiting && witnesses.length && witnesses.length===named.length))
            return {kind:'shown',index:told.id,quote:s.shown.trim(),witnesses:clip(witnesses.join(', '),180)||'Witnesses unconfirmed'};
    }
    if(played(s.trace) && !containsQuote(s.trace,h.text))return {kind:'trace',index:reply.id,quote:s.trace.trim()};
}
function revealReason(s,input,journey) {
    const h=input.hidden;
    if(!s || h.shown || h.ready || h.awaiting || typeof s.proof!=='string' || s.proof.trim().length<6)return;
    const scene=planningExchange(input);
    if(s.release==='experience' && input.experience && !input.experienceChanged && journey && !journey.unmet &&
        quotes(scene.findLast(m=>!m.user && m.visible!==false)?.text,s.proof))return s.release;
    if(s.release==='discovery' && h.traces.some(t=>quotes(t,s.link) && quotes(s.link,t)) &&
        quotes(input.playerIntent||scene.findLast(m=>m.user)?.text,s.proof))return s.release;
}
export function parsePlan(text, options = {}) {
    let value = decode(text, 'plan');
    const secret=options.hidden && readSecret(value,options), choice=value.secret;
    if(options.hidden) {
        delete value.spine;
        delete value.secret;
        // A copied answer also disqualifies suggestions saved for later.
        if(!options.hidden.shown) {
            const fact=options.hidden.text;
            const publicText=[...options.scene??[],...options.cards??[]].map(m=>m.text||m.description).join(' ');
            const terms=hiddenTerms(fact), privateWords=terms.filter(w=>!mentions(publicText,[w]));
            value=JSON.parse(JSON.stringify(value,(key,x)=>typeof x==='string' && (
                copiesFact(x,fact) || (terms.length>=4 && terms.every(w=>mentions(x,[w]))) || (key==='cue' && terms.length && x.split(/[.!?。！？]/).some(line=>
                    /\b(?:admits?|confess(?:es)?|reveals?|discloses?)\b/i.test(line) && mentions(line,[terms[0]])
                    && mentions(line,privateWords) && relates(line,fact))))?'':x));
            if(value.theme==='')value.theme='Current story';
            if(value.scene==='')value.scene='The current exchange';
            if(Array.isArray(value.plans))value.plans=value.plans.filter(p=>p?.title && p.opening);
        }
    }
    // A nickname can address the actor. Keep the actual words of the cue and
    // its evidence verbatim. Only routing and the stored motive need one name.
    if (options.aliases?.size) {
        const actor=n=>typeof n==='string' ? options.aliases.get(n.trim().toLowerCase())??n : n;
        value.speaker=actor(value.speaker);
        if (value.watch?.speaker) value.watch.speaker=actor(value.watch.speaker);
        if (Array.isArray(value.nextSpeakers)) value.nextSpeakers=value.nextSpeakers.map(actor);
        for (const p of Array.isArray(value.participants)?value.participants:[]) if (p?.name) p.name=actor(p.name);
        if (value.wants && typeof value.wants==='object') value.wants=Object.fromEntries(Object.entries(value.wants).map(([n,w])=>[actor(n),w]));
    }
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
    const move=readMove(!value.cue && value.watch?.move ? value.watch : value), playing=stillPlaying(value,options,uptake);
    const ended=playing || uptake?.result==='unplayed' ? '' : justBrought(options);
    const state = {
        reviewAfter: value.reviewAfter===3 ? 3 : 2,
        theme: field(value, 'theme', 100),
        question: field(value, 'question', 220, {optional:true}),
        scene: field(value, 'scene', 550),
        cast: readNotes('cast'),
        world: readNotes('world'),
        plans: list(value, 'plans', 3, plan => ({
            title: field(plan, 'title', 200),
            ...(options.experience && typeof plan.plot==='string' && plan.plot.trim() ? {plot:field(plan,'plot',160)} : {}),
            opening: clip(field(plan, 'opening', 1500),280),
            release: clip(field(plan, 'release', 1500, {optional:true}),280),
            basis: clip(field(plan, 'basis', 1500, {optional:true}),260),
        })),
        offstage: readNotes('offstage'),
        ...playableCue(value, options, move, playing || ended),
        ...(playing ? {playing} : {}),
        ...(ended ? {ended} : {}),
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
    Object.assign(state,readOwed(value,options.experienceChanged?{...options,previous:undefined}:options),readHeading(value,options),options.hidden?{}:readSpine(value,options.experienceChanged?{}:options));
    const guest=typeof value.guest==='string' ? field(value,'guest',160,{optional:true}) : options.previous?.guest;
    if(guest)state.guest=guest;
    // Shown to the player. A next step belongs in the cue.
    const arc=typeof value.arc==='string' ? field({arc:value.arc.replace(/[\s.;,(–—-]*\bnext(?: step| up)?\s*[:=→–—-][\s\S]*$/i,'')},'arc',210,{optional:true}) : '';
    if(options.experience && (arc || (!options.experienceChanged && options.previous?.arc)))state.arc=arc || options.previous.arc;
    Object.assign(state,agePlans(state.plans,options.experienceChanged?{}:options,{sceneEnded:state.sceneEnded,uptake,moved:!!(state.cue || value.watch?.cue)}));
    if(uptake)state.uptake=uptake;
    if(typeof value.specialist==='string' && Object.hasOwn(specialists,value.specialist))state.specialist=value.specialist;
    // Both sides stand apart, so the one that lost never reads like the one that won.
    const said=value.feedback && typeof value.feedback==='object' ? {reply:clip(value.feedback.reply,240),before:clip(value.feedback.before,240)} : null;
    if(said?.reply && said.before)state.feedback=said;
    else if(typeof value.feedback==='string' && value.feedback.trim())state.feedback=clip(value.feedback,440);
    if (typeof value.movement==='string' && value.movement.trim()) state.movement=clip(value.movement,360);
    if (['change','repeat','asked','quiet'].includes(value.background)) state.background=value.background;
    if (['listen','initiative','respond'].includes(value.approach)) state.approach=value.approach;
    if(value.parallel?.thread && typeof value.parallel.thread==='string'){
        state.parallel={thread:clip(value.parallel.thread,140),now:clip(value.parallel.now,300),
            unseen:options.rereading?options.previous?.parallel?.unseen||'':clip(value.parallel.unseen,320),
            next:clip(value.parallel.next,260)};
    }
    if (value.pace!==undefined) {
        const offered=state.cue;
        const named=String(value.channel??'').trim().toLowerCase();
        const channel=['sight','sound','message','effect'].includes(named) ? named : '';
        // An actor's own move needs no channel. Read a shared label without one as that move.
        // A move with its pacing left out is still a move.
        const pace=!value.pace || (value.pace==='shared' && !channel && state.approach==='initiative') ? 'space' : value.pace;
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
        const reserve=playableCue({evidence:value.evidence,...value.watch},options,move,playing || ended);
        if(reserve.cue)state.watch=reserve;
    }
    // Count what the story got, and what kind, once pacing has had its say.
    const kept=state.cue||state.watch?.cue, prior=options.personaChanged||options.experienceChanged?undefined:options.previous;
    if (kept) state.move=move;
    if(kept && options.activity<=2 && value.move?.source==='asked' && !options.watching) state.move.asked=true;
    const moves=[...(prior?.moves??[]),...(kept && !options.rereading ? [move.kind+' · '+excerpt(kept,90)] : [])].slice(-5);
    if (moves.length) state.moves=moves;
    if (Array.isArray(options.scene)) {
        const visible=planningExchange(options);
        const checked = verifyPassages(state,visible,options.scene);
        Object.assign(state,checked);
        if(options.repairFrom!=null && typeof value.repair==='string') {
            const quote=value.repair.trim();
            // A substring can reverse the meaning. Match a complete sentence in public prose.
            if (quote.length>=3 && quote.length<=400 && /[\p{L}\p{N}]/u.test(quote)) {
                state.repaired=!/^\*[^*]+\*$/.test(quote) && visible.some(m=>!m.user && m.id>=options.repairFrom &&
                    wholeSentence(m.text.replace(/`[^`\n]*`/g,''),quote));
                if(!state.repaired) delete state.repaired;
            }
        }
        if(options.delivery?.pace==='shared' && options.delivery.sent){
            const quote=excerpt(value.trace,320);
            const match=quote.length>=5 && visible.findLast(m=>!m.user && m.id===options.delivery.replyIndex && m.text.includes(quote));
            state.sharedReview={frame:options.delivery.frame,trace:match?quote:'',replyIndex:options.delivery.replyIndex};
        }
    }
    if(secret)state.secretProof=secret;
    if(options.hidden && state.cue && !state.withheld && secret?.kind!=='shown') {
        const why=revealReason(choice,options,state.journey);
        if(why)state.release={id:options.hidden.id,why};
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
    const idea = field(value, 'idea', value?.action==='experience' ? EXPERIENCE_MAX : value?.action==='genre' ? GENRE_MAX : GUIDE_MAX, { optional: true });
    const change = ['adopt', 'scene', 'correct', 'experience', 'genre'].includes(value.action) && !!idea;
    const line = (x, max) => typeof x === 'string' ? x.replace(/\s+/g, ' ').trim().slice(0, max) : '';
    const entries = value.action === 'entry' && Array.isArray(value.entries) ? value.entries.slice(0, 4).map(e => ({title: line(e?.title, 120), text: line(e?.text, 900),
        keys: (Array.isArray(e?.keys) ? e.keys : []).map(k => line(k, 60)).filter(Boolean).slice(0, 6), always: e?.always === true})).filter(e => e.title && e.text) : [];
    const action = value.action === 'withdraw' || value.action === 'essentials' || entries.length || change ? value.action : 'discuss';
    return {
        answer: field(value, 'answer', 2600),
        idea: ['withdraw', 'essentials', 'entry'].includes(action) ? '' : idea,
        action,
        ...(entries.length ? {entries} : {}),
        taste: field(value, 'taste', 160, { optional: true }),
    };
}
