import test from 'node:test';
import assert from 'node:assert/strict';
import {position,record,reading,add,trimBranch,playable,evidence,remember,timeline} from '../story.js';
import {chatMessages,planMessages} from '../agent.js';
import {reviewContext,scenePrompt,playerReminder,pacingPrompt} from '../story.js';
const setup=()=>{
    const c={characters:[{name:'Mara',avatar:'m.png'},{name:'Lea',avatar:'l.png'}],characterId:0,name1:'Guest',chatId:'Day',
        chatMetadata:{integrity:'root'},chat:[{name:'Mara',mes:'Good morning.'}]};
    const d=record(c), p=position(c);
    trimBranch(d,p,'root'); d.enabled=true;
    add(d.frames,p,{id:1,basis:p.basis,state:{speaker:'Mara',cue:'The oven is warm.',offstage:['Shop keys changed hands.']}});
    return {c,d,p};
};
test('retire a played Shared image but allow a new consequence, an ignored cue or a direct question',()=>{
    const {c,d,p}=setup();
    const state=d.frames[0].state={background:'quiet',pace:'space',approach:'initiative',sharedReview:{frame:'a',trace:''}};
    assert.match(pacingPrompt(c,p,d,null),/Stay with the foreground/);
    state.sharedReview.trace='Another chair was stacked.';
    const after=pacingPrompt(c,p,d,null);
    assert.match(after,/already played/);
    assert.match(after,/player asks/);
    assert.doesNotMatch(after,/chair/);
    assert.match(pacingPrompt(c,p,d,{state:{cue:'key exchange'}}),/new consequence/);
    state.sharedReview=undefined;
    state.background='change';
    assert.match(pacingPrompt(c,p,d,null),/already played/);
    state.background='repeat';
    assert.match(pacingPrompt(c,p,d,null),/already played/);
});
test('a personal pause keeps Watch local unless a new cue is actually offered',()=>{
    const {c,d,p}=setup();
    d.frames[0].state={approach:'listen',background:'quiet'};
    assert.match(pacingPrompt(c,p,d,null),/Continue locally/);
    assert.doesNotMatch(pacingPrompt(c,p,d,{state:{cue:'New arrival'}}),/Continue locally/);
    c.chat.push({name:'Guest',is_user:true,mes:'What happened outside?'});
    assert.doesNotMatch(pacingPrompt(c,position(c),d,null),/Continue locally/);
});
test('a repetitive opening earns a style reminder without quoting chat or counting hidden replies',()=>{
    const {c,d}=setup();
    const lines=['Mara wipes the board.','<bbs_start>05:40</bbs_start> *Mara checks the tray.*','Mara nods.'];
    function addLine(mes,is_system=false){
        c.chat.push({name:'Guest',mes:'I wait.',is_user:true},{name:'Mara',mes,is_system});
        const p=position(c);
        remember(d,p,{id:c.chat.length,basis:p.basis,state:{approach:'respond'}});
        return pacingPrompt(c,p,d,null);
    }
    addLine(lines[0]);
    assert.doesNotMatch(addLine(lines[1]),/start alike/);
    assert.doesNotMatch(addLine('Mara hidden.',true),/start alike/);
    const varied=addLine(lines[2]);
    assert.match(varied,/start alike/);
    assert.doesNotMatch(varied,/Mara|tray|board|hidden/);
    assert.doesNotMatch(addLine('“Not quite.”'),/start alike/);
});
test('tone varies independently of the presence of a cue and keeps private context out',()=>{
    const {c,d,p}=setup();
    for(const [approach,phrase] of [['listen',/Give the moment room/],['initiative',/motive of their own/],['respond',/Answer in character/]]){
        d.frames[0].state={approach,pace:'space',parallel:{unseen:'Mara knows the buyer.'},reason:'Private doubt'};
        assert.equal(playable(c,p,d),null);
        assert.equal(timeline(d,p)[0].approach,approach);
        const guidance=pacingPrompt(c,p,d,null);
        assert.match(guidance,phrase);
        assert.doesNotMatch(guidance,/buyer|doubt/);
        assert.match(guidance,/No routine closing description/);
        assert.match(pacingPrompt(c,p,d,{state:{cue:'Closing'}}),phrase);
    }
});
test('pacing covers cast improvisation and Watch without naming what to avoid',()=>{
    const {c,d,p}=setup();
    d.frames[0].state={background:'repeat',pace:'space',parallel:{thread:'The crane',unseen:'Cargo seized'}};
    const quiet=pacingPrompt(c,p,d,null);
    assert.match(quiet,/immediate exchange/);
    assert.doesNotMatch(quiet,/crane|Cargo/);
    assert.match(quiet,/player asks/);
    assert.equal(timeline(d,p)[0].background,'repeat');
    c.chat.push({name:'Guest',is_user:true,mes:'How much?'});
    assert.equal(pacingPrompt(c,position(c),d,null),quiet);
    assert.match(pacingPrompt(c,position(c),d,{state:{cue:'new sign'}}),/new consequence/);
    d.frames[0].state.background='quiet';
    assert.match(pacingPrompt(c,position(c),d,null),/continue offstage/);
    assert.doesNotMatch(pacingPrompt(c,position(c),d,null),/Cargo seized/);
    d.paused=true;
    assert.equal(pacingPrompt(c,position(c),d,null),'');
    d.paused=false;
    c.name1='Another';
    assert.equal(pacingPrompt(c,position(c),d,null),'');
    c.name1='Guest';
    c.chat.push({name:'Mara',mes:'One dollar.'});
    assert.equal(pacingPrompt(c,position(c),d,null),'');
});
test('a short history can recover only a performed public detail from this scene',()=>{
    const {c,d}=setup();
    const cue='The music stops.';
    c.chat.push({name:'Guest',is_user:true,mes:'I order a drink.'},{name:'Mara',mes:cue+' <tracker>Hidden news.</tracker>'});
    const p=position(c);
    remember(d,p,{id:2,basis:p.basis,state:{background:'change',world:['Hidden news.','Invented outcome.',cue],parallel:{unseen:'The agent left.'}}});
    const read=()=>pacingPrompt(c,position(c),d,null);
    const extend=(n,end=false)=>{
        for(let i=0;i<n;i++)c.chat.push({name:'Mara',mes:'Later '+i});
        const pos=position(c);
        remember(d,pos,{id:d.frames.length+1,basis:pos.basis,state:{background:'quiet',sceneEnded:end}});
    };
    extend(9);
    assert.doesNotMatch(read(),/music stops/);
    extend(1);
    assert.match(read(),/music stops/);
    const older=reviewContext(c,position(c),d);
    assert.equal(older.rereading,true);
    c.chat.push({name:'Mara',mes:'Later still.'});
    const review=reviewContext(c,position(c),d);
    assert.equal(review.earlierObservation,cue);
    assert.equal(JSON.parse(planMessages(review)[1].content).earlierObservation,cue);
    assert.equal(JSON.parse(planMessages({...review,personaChanged:true})[1].content).earlierObservation,undefined);
    c.chat.pop();
    assert.doesNotMatch(read(),/Hidden|Invented|agent left/);
    assert.doesNotMatch(pacingPrompt(c,{...position(c),group:{id:3}},d,null),/music stops/);
    c.chat[2].is_system=true;
    assert.doesNotMatch(read(),/music stops/);
    c.chat[2].is_system=false;
    c.chat[2].swipe_id=2;
    assert.doesNotMatch(read(),/music stops/);
    delete c.chat[2].swipe_id;
    extend(1,true);
    assert.doesNotMatch(read(),/music stops/);
    c.chat.push({name:'Guest',is_user:true,mes:'Did the band finish?'});
    assert.match(read(),/Prior visit, historical evidence only.*music stops/);
    assert.doesNotMatch(read(),/Hidden|Invented|agent left/);
    c.chat[2].is_system=true;
    assert.doesNotMatch(read(),/music stops/);
    c.chat[2].is_system=false;
    c.name1='Another visitor';
    assert.doesNotMatch(read(),/music stops/);
});
test('Shared delivery and trace stay with the performed reply after a swipe',()=>{
    const {c,d}=setup();
    const frame=d.frames[0];
    Object.assign(frame.state,{pace:'shared',channel:'sound',cue:'oven bell'});
    c.chat.push({name:'Guest',is_user:true,mes:'I label jars.'});
    assert.match(playerReminder(c,'normal'),/latest player/);
    assert.equal(playerReminder(c,'watch'),'');
    assert.equal(playerReminder(c,'normal',false),'');
    assert.match(scenePrompt('oven bell','normal',frame.state),/sound: oven bell.*blocks the source/);
    c.chat.push({name:'Mara',mes:'The oven rings.'});
    assert.equal(playerReminder(c,'normal'),'');
    const after=position(c);
    add(d.receipts,after,{mode:'normal',frame:frame.id,cue:frame.state.cue});
    const delivered=reviewContext(c,after,d).delivery;
    assert.equal(delivered.replyIndex,2);
    assert.equal(delivered.channel,'sound');
    remember(d,after,{id:2,basis:after.basis,state:{sharedReview:{frame:frame.id,trace:'oven rings'}}});
    assert.equal(timeline(d,after).at(-1).review.trace,'oven rings');
    c.chat.at(-1).swipe_id=1;
    assert.equal(timeline(d,position(c)).at(-1).review,undefined);
});
test('Watch reserve only reaches a silent turn and delivery follows the selected reply',()=>{
    const {c,d,p}=setup();
    const watch={cue:'Mara opens the shop',speaker:'Mara'};
    d.frames[0].state={cue:'',speaker:'',watch};
    assert.equal(playable(c,p,d),null);
    assert.equal(playable(c,p,d,'watch').state.cue,watch.cue);
    assert.equal(reviewContext(c,p,d).rereading,true);
    c.chat.push({name:'Guest',is_user:true,mes:'I leave.'});
    assert.equal(playable(c,position(c),d,'watch'),null);
    c.chat.pop();
    c.chat.push({name:'Mara',mes:'Mara takes a break.'});
    const after=position(c);
    add(d.receipts,after,{mode:'watch',frame:1,cue:watch.cue});
    assert.equal(reviewContext(c,after,d).delivery.sent,true);
    assert.equal(timeline(d,after)[0].mode,'watch');
    c.chat.at(-1).swipe_id=1;
    assert.equal(reviewContext(c,position(c),d).delivery.sent,false);
    assert.equal(timeline(d,position(c))[0].sent,false);
});
test('an unused reserve stays out of the player reply and a later Watch is recorded separately',()=>{
    const {c,d}=setup();
    d.frames[0].state={cue:'',speaker:'',watch:{cue:'Keys',speaker:'Mara'}};
    c.chat.push({is_user:true,name:'Visitor',mes:'I ask for bread.'});
    assert.equal(playable(c,position(c),d),null);
    c.chat.push({name:'Mara',mes:'Here you go.'});
    let p=position(c);
    const state={cue:'',speaker:'',watch:{cue:'Mara / last orders',speaker:'Mara'}};
    remember(d,p,{id:2,basis:p.basis,state});
    remember(d,p,{id:3,basis:p.basis,state});
    const selected=playable(c,p,d,'watch');
    c.chat.push({name:'Mara',mes:'Closing up soon.'});
    p=position(c);
    add(d.receipts,p,{frame:selected.id,cue:selected.state.cue,mode:'watch'});
    assert.deepEqual(reviewContext(c,p,d).recentHandoffs,[
        {playerLine:true,cueSent:false,throughMessage:3},{playerLine:false,cueSent:true,throughMessage:4}
    ]);
    c.chat.at(-1).swipe_id=1;
    assert.equal(reviewContext(c,position(c),d).recentHandoffs.at(-1).cueSent,false);
});
test('A selected reply and alternate swipe restore their own plan; prior world facts survive',()=>{
    const {c,d}=setup();
    c.chat.push({name:'Mara',mes:'Bread is ready.'});
    add(d.frames,position(c),{id:2,basis:position(c).basis,state:{cue:''}});
    c.chat[1].swipe_id=1;
    assert.equal(reading(d,position(c)).frame.state.offstage.length,1);
    c.chat[1].swipe_id=0;
    assert.equal(reading(d,position(c)).frame.id,2);
    c.chat.pop();
    assert.equal(reading(d,position(c)).frame.id,1);
});
test('A fork discards later consultation, guidance and plans even on retyping',()=>{
    const {c,d,p}=setup();
    add(d.messages,p,{user:'before'});
    const m={mes:'Turn around.'};
    c.chat.push(m);
    for (const k of ['messages','frames','notes','receipts']) add(d[k],position(c),{id:'later'});
    c.chat.pop();trimBranch(d,position(c),'fork');c.chat.push(m);
    assert.equal(reading(d,position(c)).messages.length,1);
    assert.equal(reading(d,position(c)).frame.id,1);
    assert.ok(!reading(d,position(c)).note && !reading(d,position(c)).receipt);
});
test('A private idea, old theme and unused cue stay with their persona',()=>{
    const {c,d,p}=setup();
    add(d.messages,p,{user:'private'});add(d.notes,p,{id:'note'});
    const r=reading(d,position(c,'other.png'));
    assert.equal(r.frame,null);assert.equal(r.messages.length,0);assert.equal(r.note,undefined);
    assert.equal(r.latest.state.offstage.length,1);
    assert.equal(playable(c,p,d),null);
});
test('a new viewpoint can consult only its own messages while earlier history stays available to the planner',()=>{
    const {c,d}=setup();
    c.chat[0].mes='Good morning.';
    c.name1='Visitor';
    const p=position(c), state={theme:'Distance',scene:'A visitor arrives.',offstage:[]};
    remember(d,p,{id:'new',state,basis:p.basis});
    c.chat.push({name:'Mara',mes:'Public broadcast'});
    const pos=position(c), r=reading(d,pos);
    const input={...evidence(c,pos,null,[]),book:'A private recording',viewFrom:r.viewFrom};
    assert.equal(input.viewFrom,1);
    const chat=chatMessages(input)[1].content;
    assert.doesNotMatch(chat,/Good morning|private recording/);
    assert.match(chat,/Public broadcast/);
    const plan=planMessages(input)[1].content;
    assert.match(plan,/private recording/);
    assert.doesNotMatch(plan,/Good morning/);
    assert.equal(timeline(d,pos).length,1);
});
test('ninety turns keep bounded, recoverable chapter anchors without replaying expired cues',()=>{
    const {c,d}=setup();
    for(let i=1;i<=90;i++) {
        c.chat.push({name:'Mara',mes:'Morning '+i});
        const pos=position(c);
        remember(d,pos,{id:'frame-'+i,basis:pos.basis,state:{theme:'Trust',sceneEnded:i%10===0,scene:'Morning '+i,cue:'An unused detail',speaker:'Mara'}});
        if(i===31)d.receipts.push({frame:'frame-30',at:pos.at,who:pos.who});
    }
    assert.equal(d.frames.length,24);
    assert.ok(d.milestones.length>=6 && d.milestones.length<=12);
    c.chat.length=41;
    d.receipts=[];
    const pos=position(c);
    trimBranch(d,pos,'earlier');
    assert.equal(reading(d,pos).frame.id,'frame-40');
    assert.equal(playable(c,pos,d),null);
    assert.ok(timeline(d,pos).every(item=>item.index<=41));
    assert.equal(timeline(d,pos)[0].cue,'An unused detail');
    assert.equal(timeline(d,pos).find(p=>p.scene==='Morning 30').sent,true);
});
test('Only the addressed speaker can use a cue once on the next exchange',()=>{
    const {c,d,p}=setup();
    c.chat.push({is_user:true,mes:'Hello'});
    assert.equal(playable(c,position(c),d).id,1);
    add(d.receipts,position(c),{frame:1});
    assert.equal(playable(c,position(c),d),null);
    c.characterId=1;assert.equal(playable(c,position(c),d),null);
    c.characterId=0;c.chat[0].mes='Good night.';assert.notEqual(position(c).at,p.at);
    assert.equal(playable(c,position(c),d),null);
});
test('Book compression preserves anchors, private trackers stay separate, no alternate greetings',()=>{
    const {c,d,p}=setup();
    c.chat[0].is_system=true;
    c.chat[0].mes+='<bbs_items>flour</bbs_items>';
    assert.equal(reading(d,position(c)).frame.id,1);
    c.chat.push({mes:'<think>unpublished</think>Hello<tracker>Door locked</tracker>',swipes:['','Secret greeting']});
    const ev=evidence(c,position(c),{text:'history',coverage:{missingAiFloors:[0]}},[]);
    assert.equal(ev.scene[0].text,'Hello');assert.match(ev.tracker,/Door locked/);
    assert.match(ev.book,/Good morning/);assert.doesNotMatch(JSON.stringify(ev),/unpublished|Secret greeting/);
});
test('a story time jump is visible to the planner while Book markup stays out of the scene',()=>{
    const {c}=setup();
    c.chat.push({name:'Mara',mes:'<bbs_start>Saturday, 12:00</bbs_start>The hall is empty.<bbs_end>Saturday, 13:00</bbs_end>'});
    const ev=evidence(c,position(c),null,[]);
    const input={...ev,previous:{scene:'Waiting by the river.',storyTime:'Last winter'}};
    const packet=JSON.parse(planMessages(input)[1].content);
    assert.equal(packet.storyTime,'Saturday, 13:00');
    assert.equal(packet.previous.timeAtReview,'Last winter');
    assert.equal(packet.previous.sceneAtReview,'Waiting by the river.');
    assert.equal(Object.values(packet.scene.at(-1).passages).join(''),'The hall is empty.');
    const newRole=JSON.parse(planMessages({...input,personaChanged:true})[1].content);
    assert.equal(newRole.previous.sceneAtReview,undefined);
});
test('a new boundary suppresses provisional guidance only',async()=>{
 const {holdPreview}=await import('../story.js');
 for(const mes of ["I'd like a little quiet","Actually, leave that alone","I'm sorry","Next morning, we leave"]){
 const c={chat:[{is_user:true,mes}]};
 assert.equal(holdPreview(c,{afterReply:true}),true);
 assert.equal(holdPreview(c,{}),false);
 }
});
test('distinguish leaving a scene from leaving the evening open',async()=>{
 const {holdPreview}=await import('../story.js');
 const held=mes=>holdPreview({chat:[{is_user:true,mes}]},{afterReply:true});
 assert.equal(held('I leave the rest of the evening unplanned.'),false);
 assert.equal(held('We leave the house.'),true);
 assert.equal(held('I leave.'),true);
});
