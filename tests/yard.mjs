// A small shipyard with Mira in it, for the tests of the fix being built. Messages carry dates the way SillyTavern writes them.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const {host}=await import(pathToFileURL(process.cwd()+'/tests/host.mjs').href);
export const pause=(ms=30)=>new Promise(r=>setTimeout(r,ms));
const plan=JSON.stringify({theme:'T',question:'',scene:'The yard.',cast:[],world:[],offstage:[],plans:[],participants:[],wants:{},reviewAfter:2});
export const OPEN='Mira laughs. "Sam, my little brother, still late," says Mira.', SECOND='Mira kicks the crate. "I trust nobody here," says Mira.';
export const now=()=>new Date().toISOString();

export async function yard({older=true,by='story',worldInfo=l=>l}={}) {
    globalThis.toastr={info(){}};delete globalThis.STBaiBaiBook;
    const x={passes:0,asked:[],people:[],lines:[OPEN,SECOND],wait:null};
    const h=x.h=await host({persona:{name:'Sam',description:''},characters:[{name:'The Yard',description:'A shipyard.'}],worldInfo,
        director:async m=>{
            if (/^DIRECTOR_V3_PROFILES\s+Read these/.test(m[0].content)) return '{"people":[],"notes":[]}';
            if (/^DIRECTOR_V3_PROFILES/.test(m[0].content)) {x.passes++;x.asked.push(JSON.parse(m[1].content));const people=x.people;x.people=[];if (x.wait) await x.wait;return JSON.stringify({people});}
            return /^DIRECTOR_V3_CONFLICTS/.test(m[0].content) ? '{"conflicts":[]}' : /LOREBOOK_START/.test(m[0].content) ? '{"genre":"","entries":[]}' : plan;
        },speaker:()=>x.lines.shift()??'Rain falls on the yard.'});
    // A message gets its dates once. A swipe is a new version with dates of its own.
    x.date=()=>h.state.chat.forEach(m=>{m.send_date??=now();if (!m.is_user) m.gen_started??=m.send_date;});
    x.say=async(mes,...reply)=>{x.lines.unshift(...reply);await h.say(mes);x.date();await pause();};
    x.swipe=async reply=>{x.lines.unshift(reply);const m=h.state.chat.at(-1);await h.swipe();m.send_date=m.gen_started=now();await pause();};
    x.write=async(field,value,name='Mira')=>{await pause(8);await h.action('amend',{name,field,value});await pause(8);};
    /** Cast is brought up to date, and the model answers with this. */
    x.pass=async(...people)=>{x.people=people.map(p=>({name:'Mira',...p}));const n=x.passes;await h.action('fillProfiles');await pause();assert.equal(x.passes,n+1,'the update really ran');};
    x.row=()=>Object.values(h.books[h.data().lore?.name]?.entries??{}).find(e=>e.dv3?.cast==='Mira')?.content??'';
    x.cast=async(field,name='Mira')=>(await h.view().people().find(p=>p.name===name))?.profile?.[field]?.value??'';
    // What the Director itself is sent, without the small requests about people and lorebooks.
    x.review=async()=>{await h.action('prepare');await h.settle();return h.log.director.filter(m=>!/^DIRECTOR_V3_(PROFILES|CONFLICTS)/.test(m[0].content)&&!/LOREBOOK_START/.test(m[0].content)).at(-1).map(m=>m.content).join('\n');};
    x.file=()=>JSON.stringify(h.books[h.data().lore?.name]??{});
    x.sent=()=>h.log.prompts.at(-1).map(m=>m.content).join('\n');
    h.state.chatMetadata.x=1;
    await h.on();h.data();
    await x.say('I sit down.');await x.say('I nod.');
    const d=h.data();
    if (older) d.lore.changes.push({id:'old',at:'0',op:'add',uid:d.lore.next++,by,entry:{comment:'Mira',key:['Mira'],content:older===true?'Mira grew up in the ropewalk.':older}});
    d.profiles=[['core','stern'],['ties','Sam’s sister'],['voice','loud']].map(([field,value],i)=>({id:'p'+i,at:'0',name:'Mira',field,value,by:'story',proof:''}));
    return x;
}
export const at=(x,text)=>x.h.state.chat.findIndex(m=>m.mes.includes(text));
