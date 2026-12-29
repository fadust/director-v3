import {readReply} from './story.js';
import {roster} from './cast.js';
export function selectTurns(c,pos,state,mode,current){
    const available=roster(c,pos,state).filter(m=>pos.eligible.some(e=>e.id===m.id)&&m.presence!=='away');
    if(!available.length)return [];
    if(pos.unified)return [pos.lead.id];
    const direct=available.find(m=>m.direct);
    if(direct)return [direct.id];
    const named=name=>available.find(m=>m.name===name);
    const cue=named(mode==='watch'?state?.watch?.speaker||state?.speaker:state?.speaker);
    const picks=state?.nextSpeakers?.map(named).filter(Boolean)||[];
    const present=available.filter(m=>m.presence==='present'||m.presence==='remote');
    const pool=present.length?present:available;
    const last=c.chat.findLast(m=>!m.is_user&&!m.is_system)?.original_avatar;
    const hold=state?.approach==='listen'||(state?.pace==='space'&&state?.approach!=='initiative');
    // Whoever has a move prepared gets a turn to make it.
    const prepared=mode==='watch'?state?.watch?.cue||state?.cue:state?.cue;
    const first=(hold||prepared&&!picks.includes(cue)?cue:null)||picks[0]||cue||pool.find(m=>m.id===current)||pool.find(m=>m.id!==last)||pool[0];
    return hold?[first.id]:[first,...picks.filter(m=>m!==first)].slice(0,picks.length||1).map(m=>m.id);
}
// ST drafts the native round first. Decline unwanted drafts before the
// provider call; request missing speakers after ST releases its wrapper.
export function rounds(ctx,here,report){
    let batch,forced,manual=false;
    function start({type}) {
        const pos=here(), d=ctx().chatMetadata?.story_director_v3;
        if(forced||!pos.available||!pos.group||!d?.enabled||d.paused||!['normal',null,undefined,'auto'].includes(type))return;
        batch={scope:pos.scope,basis:pos.basis,queue:null,done:[],blocked:false};
    }
    function draft(c,pos,state,mode,anchor,abort){
        const b=batch,avatar=c.characters[c.characterId]?.avatar;
        if(!b||b.scope!==pos.scope||b.basis!==pos.basis||manual&&!forced)return;
        if(b.done.length&&globalThis.document?.querySelector('#send_textarea')?.value)b.blocked=true;
        if(!b.queue){
            b.queue=selectTurns(c,pos,state,mode,avatar);
            b.anchor=anchor.at;b.mode=mode;b.at=pos.at;
        }
        if(b.blocked||b.inProgress||b.queue[0]!==avatar||b.at!==pos.at){
            if(!b.queue.length&&!b.done.length)report('No available speaker. Check Cast presence and group mutes.');
            abort(true);return {skip:true};
        }
        b.inProgress=avatar;
        return {anchor:b.anchor,mode:b.mode};
    }
    function received(pos,message){
        const b=batch;
        if(!b?.inProgress||pos.scope!==b.scope||message?.is_user||message?.is_system)return;
        b.done.push(b.queue.shift()); b.inProgress=null;b.at=pos.at;
        // Give a question or a demand for player action room to land.
        const spoken=readReply(message?.mes).text.replace(/<(bbi_image|bbs_\w+)\b[^>]*>[\s\S]*?<\/\1>/gi,'');
        if(/[?？][”"'’*]*\s*$/.test(spoken))b.queue=[];
    }
    async function finish(){
        if(forced)return;
        const b=batch;
        if(!b)return;
        try {
            while(batch===b && !b.blocked && !b.inProgress && b.queue?.length){
                const c=ctx(),pos=here(c),d=c.chatMetadata?.story_director_v3;
                if(!d?.enabled||d.paused||pos.scope!==b.scope||b.at!==pos.at||b.basis!==pos.basis||
                    document.querySelector('#send_textarea')?.value||!pos.eligible?.some(m=>m.id===b.queue[0]))break;
                const index=c.characters.findIndex(ch=>ch.avatar===b.queue[0]);
                if(index<0)break;
                forced=b;
                const n=b.done.length;
                await c.generate('normal',{automatic_trigger:true,force_chid:index});
                if(b.done.length===n)break;
            }
        }catch{report('Group turn stopped. Check the conversation before continuing.');}
        finally{forced=null;if(batch===b)batch=null;}
    }
    return {start,draft,received,finish,get continuing(){return !!forced;},
        setManual(value){manual=value;},stop(){if(batch)batch.blocked=true;},clear(){batch=null;manual=false;}};
}
