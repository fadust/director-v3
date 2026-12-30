// Every instruction the Director is sent, in one place, so the player can read and change it.
// The texts stay beside the code that sends them. Each has three parts: a fixed first line that
// names the task, a body that can be edited, and a fixed end with the answer format, because a
// reply in another form could not be read. {{tokens}} are lines the code adds only when needed.
const known=new Map();
let custom=()=>({});
/** Tells this file where the player's own versions are kept. */
export const usePrompts=read=>{custom=read;};
const LIMIT=20000;
const mark=text=>{let n=5381;for (const c of text) n=(n*33^c.codePointAt(0))>>>0;return n.toString(36);};

// Order and words of the list in Settings.
const PARTS=[
    ['Planning the story','Sent with every review, in this order. The experience or free play, a single card or a group, whichever applies.',[
        ['purpose','Purpose','Who the Director is and what it is for. Also opens the private chat.'],
        ['job','The job','How it decides whether the story needs it, and what it leaves to the writer.'],
        ['world','What holds','What counts as true, who knows what, and what wins when things pull apart.'],
        ['guest','The guest','Your freedom, and how it reads what you want.'],
        ['experience','With an experience','How it works towards the experience you chose.'],
        ['free','Free play','When no experience is chosen.'],
        ['plan','The long thread','Plans, hidden matters, what is owed and what goes on elsewhere.'],
        ['solo','Single card','One card, which may voice several people.'],
        ['group','Group chat','Several cards, who is present and who speaks next.'],
        ['people','Working from Cast','How it uses the people in Cast.'],
        ['move','Leaning down','When it sends a direction, and what a good one looks like.'],
        ['record','What it writes down','Its notes after each reply.']]],
    ['Talking with you','Sent when you ask.',[
        ['chat','Private chat','How it answers in the Chat tab.'],
        ['ideas','Experience ideas','What makes a good suggestion.']]],
    ['Lorebook and Cast','Background work.',[
        ['start','First lorebook entries','What it writes when a story begins.'],
        ['update','Lorebook updates','What is worth recording as you play.'],
        ['memory','Lorebook from memory','Rewriting every entry after a reset.'],
        ['read','Reading a card','People and private notes from a card.'],
        ['keep','Keeping profiles','What changes in Cast as you play.'],
        ['compare','Comparing both','Where the lorebook and Cast disagree.']]],
    ['Before you send','Only with “Check serious consequences on Send” switched on in Settings.',[
        ['check','Checking your draft','When a draft deserves a warning.']]],
];
const TOKENS={passed:'plans you passed on or dropped',offers:'how you answered earlier offers',openOffer:'an offer still waiting for your answer',stage:'how far the experience has come',timing:'when the selected Activity level lets an event enter',people:'the part “Working from Cast”',ensemble:'cards that voice several people',pairs:'people with a tie between them'};

/** Registers a text. Returns a function that gives the version in use, with its tokens filled in. */
export function prompt(id,text,{first='',end=''}={}) {
    known.set(id,{text,first,end});
    return (fill={})=>promptText(id,fill);
}
const mine=id=>{const own=custom()?.[id];return typeof own?.text==='string' && own.text.trim() ? own : null;};
export function promptText(id,fill={}) {
    const {text,first,end}=known.get(id);
    return first+(mine(id)?.text ?? text).replace(/\{\{(\w+)\}\}/g,(all,name)=>name in TOKENS ? fill[name] || '' : all)+end;
}
/** Splits a text at the line that starts the answer format. */
export function parted(text,from) {
    const top=text.indexOf('\n')+1, at=text.lastIndexOf(from);
    if (at<top) throw Error('No answer format in '+text.slice(0,30));
    return [text.slice(top,at).replace(/\n$/,''),{first:text.slice(0,top),end:'\n'+text.slice(at)}];
}
/** Saves the player's version. The original, or nothing, puts the original back. */
export function keepPrompt(store,id,text) {
    if (!known.has(id)) return store;
    const own=String(text??'').replace(/\r\n?/g,'\n').trim().slice(0,LIMIT), next={...store};
    if (!own || own===known.get(id).text.trim()) delete next[id];
    // Which original it was made from, so an update that brings a new one can say so.
    else next[id]={text:own,from:mark(known.get(id).text)};
    return next;
}
const tokens=text=>Math.round(text.length/4.2);
/** What Settings shows. */
export function promptList() {
    return PARTS.map(([group,about,rows])=>({group,about,rows:rows.map(([id,name,hint])=>{
        const {text,end}=known.get(id), own=mine(id);
        return {id,name,hint,text:own?.text ?? text,original:text,end:end.trim(),changed:!!own,outdated:!!own && own.from!==mark(text),tokens:tokens(own?.text ?? text),
            holes:[...new Set([...text.matchAll(/\{\{(\w+)\}\}/g)].map(m=>m[1]))].map(name=>({name,about:TOKENS[name]}))};
    })}));
}
