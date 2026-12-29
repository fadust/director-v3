// One inn card with two people, as the Cast tests use it.
import {host} from './host.mjs';

export const card={name:'The Copper Kettle',description:'Agnes Holt runs the inn, a proud widow. Marlow Finch is her cook, a trans woman, she/her.'};
export const SEED={people:[{name:'Agnes Holt',gender:'woman',core:'proud, guarded'},{name:'Marlow Finch',gender:'trans woman',pronouns:'she/her',core:'cheerful'},{name:'Guest',gender:'man'}]};
export const plan=(o={})=>JSON.stringify({theme:'Supper',question:'',scene:'The inn is busy.',cast:[],world:[],offstage:[],plans:[],wants:{Agnes:'keep the inn'},reviewAfter:2,...o});
export const pause=()=>new Promise(r=>setTimeout(r,25));
export async function start({seed=SEED,update={people:[]},review=()=>plan(),speak,cards=[card],chat=[],members}={}) {
    const log={seed:[],update:[],review:[],lore:[]};
    let n=0;
    const h=await host({characters:cards,chat,members,director:m=>{
        const system=m[0].content;
        if(/^DIRECTOR_V3_PROFILES\nRead/.test(system)){log.seed.push(m);if(seed instanceof Error)throw seed;return JSON.stringify(typeof seed==='function'?seed(JSON.parse(m[1].content)):seed);}
        if(/^DIRECTOR_V3_PROFILES\nKeep/.test(system)){log.update.push(m);return JSON.stringify(typeof update==='function'?update(JSON.parse(m[1].content)):update);}
        if(/^DIRECTOR_V3_LOREBOOK/.test(system)){log.lore.push(m);return JSON.stringify({entries:[],changes:[]});}
        log.review.push(m);return review(log.review.length);
    },speaker:(p,who)=>speak?.(++n,who)??'Agnes laughs and wipes the bar '+(++n)+' times.\n\nHugh: "Pay up."\n\nHugh spits on the floor. Marlow: `I hate him.`'});
    const people=()=>h.view().people(), who=name=>people().find(p=>p.name===name);
    return {h,log,people,who,say:async line=>{const r=await h.say(line);await pause();return r;}};
}
