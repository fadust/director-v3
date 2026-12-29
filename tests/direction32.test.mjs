import assert from 'node:assert/strict';
import test from 'node:test';
import {planMessages} from '../agent.js';
import {parsePlan} from './grounded.mjs';
import {scenePrompt} from '../story.js';

const base={theme:'T',question:'',scene:'The shop is quiet.',cast:[],world:[],plans:[],offstage:[],approach:'initiative',pace:'space',channel:''};
const move={kind:'arrival',because:'He paid for the news this morning.',changes:'The house has a stranger in it.'};
const read=(v,o={})=>parsePlan(JSON.stringify({...base,move,...v}),{speakers:['The Shop'],persona:{name:'Robin Vale'},cards:[{name:'The Shop',description:'A shop.'}],scene:[{id:1,name:'The Shop',text:'Nobody comes in.'}],...o});

test('Whoever arrives may be new to every card, as long as the direction names them',()=>{
    const cue='Tobias Renn comes in from the harbour, looking for the owner. He wants his money back, but he cannot afford a scene.';
    const s=read({speaker:'Tobias Renn',cue});
    assert.equal(s.cue,cue);assert.equal(s.speaker,'The Shop');assert.equal(s.actor,'Tobias Renn');
    for (const kind of ['event','clue','challenge','payoff']) assert.equal(read({speaker:'Tobias Renn',cue,move:{...move,kind}}).cue,cue,'someone new can bring anything, not only himself');
    assert.equal(read({speaker:'a runner',cue:'A runner comes from the harbour with news.',move:{...move,kind:'event'}}).cue,'A runner comes from the harbour with news.');
    assert.equal(read({speaker:'Tob',cue}).cue,'','a piece of a name names nobody');
    assert.equal(read({speaker:'Tobias Renn',cue:'A stranger comes in from the harbour.'}).cue,'');
    assert.equal(read({speaker:'Robin Vale',cue:'Robin Vale comes in from the harbour.'}).cue,'','never the player');
});
test('A direction has room for what comes in and whom it rests on',()=>{
    const cue='Word of the short weight has reached the guild. '+'It rests on Pim, who wants to stay honest and fears for his place. '.repeat(4).trim();
    assert.ok(cue.length>280&&cue.length<400);assert.equal(read({speaker:'The Shop',cue}).cue,cue);
    assert.equal(read({speaker:'The Shop',cue:'x'.repeat(401)}).cue,'');
});
test('The writing model gets it as a direction and keeps the scene',()=>{
    const s=scenePrompt('Word of the short weight has reached the guild.','normal',{pace:'space',approach:'initiative'});
    assert.match(s,/^\[Director: Word of the short weight has reached the guild\. The player’s line is answered first\./);
    assert.match(s,/How this comes about, who says what and how it looks is yours\. What it tells you about them shows and is never spoken\.\]$/);
    assert.match(scenePrompt('News comes in.','normal',{pace:'space',approach:'initiative',actor:'Agnes'}),/^\[Director: News comes in/,'the words stand alone, whoever is behind them');
    assert.doesNotMatch(s,/Then this happens|It ends where/);assert.equal(scenePrompt('','normal',{}),'');
});
test('The five rules are said once each, and guidance of the player is a cause of its own',()=>{
    const s=planMessages({experience:'Rain',guidance:'let it storm',speakers:['The Shop']})[0].content;
    for(const rule of [/Leave the obvious next step to the writer/,/Lean down when a cause is ready in the story/,/- playing, before anything else/,/entered only by what concerns it, by its payoff or by its consequences/,/- cue: at most 45 words/,/guidance not yet carried out is a cause by itself/,/Once the people have parted or the time has passed, it is over/,/What the experience still lacks is no cause/])
        assert.equal(s.split(rule).length,2,String(rule));
});
test('While the last move is still playing the next one waits, also when the model sends one anyway',()=>{
    const v={speaker:'The Shop',cue:'Word of the short weight has reached the guild.',playing:'The buyer waits for an answer on the price.'};
    const s=read(v,{lastCue:'The buyer names a price.'});
    assert.equal(s.cue,'');assert.equal(s.playing,v.playing);assert.equal(s.move,undefined);assert.equal(s.withheld,undefined,'waiting is no error');
    assert.equal(read({...v,playing:''},{lastCue:'The buyer names a price.'}).cue,v.cue);
    assert.equal(read(v).cue,v.cue,'nothing was brought yet, so nothing can be playing');
    assert.equal(read(v,{lastCue:'The buyer names a price.',guidance:'scene · Let the guild come.'}).cue,v.cue,'the player asked for it');
    assert.equal(read(v,{lastCue:'The buyer names a price.',guidance:'standing · Keep it rough.'}).cue,'','a standing wish asks for no move');
    assert.match(planMessages({speakers:['The Shop']})[0].content,/"playing":"","reason":"","approach":"listen\|initiative\|respond","evidence":"","speaker":"","cue":""/);
});
test('Saying that nothing is playing holds nothing back',()=>{
    const v={speaker:'The Shop',cue:'Word of the short weight has reached the guild.'}, o={lastCue:'The buyer names a price.'};
    for (const playing of ['','none','None.','nothing','Nothing is playing','over','It is over','it’s over','Over, the buyer left','n/a','N/A','-','—','no','no longer playing','done','settled now','null'])
        {const s=read({...v,playing},o);assert.equal(s.cue,v.cue,playing);assert.equal(s.playing,undefined,playing);}
    for (const playing of ['the buyer waits for an answer','Nothing has been said about the price yet, and he stands there','Over the price they still argue','No answer from the buyer yet','the open question of the price'])
        {const s=read({...v,playing},o);assert.equal(s.cue,'',playing);assert.equal(s.playing,playing);}
});
test('What still plays is kept for the player to see, also when the model already left the move out',()=>{
    assert.equal(read({speaker:'',cue:'',playing:'the buyer waits'},{lastCue:'The buyer names a price.'}).playing,'the buyer waits');
    assert.equal(read({speaker:'',cue:'',playing:'the buyer waits'}).playing,undefined,'nothing was brought yet');
});
test('A direction the cast never showed holds nothing back',()=>{
    const v={speaker:'The Shop',cue:'Word of the short weight has reached the guild.',playing:'the buyer waits'}, o={lastCue:'The buyer names a price.',openOffer:{cue:'The buyer names a price.',at:'1.a',playedIn:'x'}};
    assert.equal(read({...v,uptake:'unplayed'},o).cue,v.cue);
    for (const uptake of ['taken','watched','ignored','declined']) assert.equal(read({...v,uptake},o).cue,'',uptake);
});
test('When something ends, the guest answers before the next one comes',()=>{
    const v={speaker:'The Shop',cue:'Word of the short weight has reached the guild.',playing:''}, lastCue='The buyer names a price.';
    const first=read({...v,cue:'',speaker:'',playing:'the buyer waits'},{lastCue});
    const over=read(v,{lastCue,previous:first});
    assert.equal(over.cue,'');assert.equal(over.ended,'the buyer waits');assert.equal(over.move,undefined);assert.equal(over.withheld,undefined,'waiting is no error');
    assert.equal(read(v,{lastCue,previous:over}).cue,v.cue,'answered, so the next one may come');
    assert.equal(read(v,{lastCue,previous:over,rereading:true}).cue,'','reading the same reply again is no answer');
    assert.equal(read(v,{lastCue,delivery:{sent:true,cue:lastCue}}).cue,'','it came and went in one reply');
    assert.equal(read(v,{lastCue,delivery:{sent:false,cue:''}}).cue,v.cue);
    assert.equal(read(v,{lastCue,previous:first,playerIntent:'i count the money'}).cue,v.cue,'their answer is already here');
    assert.equal(read(v,{lastCue,previous:first,guidance:'scene · Let the guild come.'}).cue,v.cue,'the player asked for it');
    assert.equal(read(v,{lastCue,previous:first,watching:true}).cue,v.cue,'who watches has nothing to answer');
    assert.equal(read({...v,uptake:'unplayed'},{lastCue,delivery:{sent:true,cue:lastCue},openOffer:{cue:lastCue,at:'1.a',playedIn:'x'}}).cue,v.cue,'nobody saw it');
    for (const changed of ['personaChanged','experienceChanged']) assert.equal(read(v,{lastCue,previous:first,[changed]:true}).cue,v.cue,changed);
    const told=o=>/Give the guest room to answer the last note/.test(planMessages({speakers:['The Shop'],afterReply:true,lastCue,...o})[0].content);
    assert.ok(told({previous:first}));assert.ok(!told({previous:over}),'said once, never as a standing rule');assert.ok(!told({}));
    assert.equal(JSON.parse(planMessages({speakers:['The Shop'],previous:first})[1].content).previous.playing,'the buyer waits');
});
test('A plan that waits does not grow old. One that was passed over does',()=>{
    const plans=[{title:'The missing seal',opening:'The clerk finds the ledger page gone',release:'',basis:'the audit'}];
    const after=(n,v,o={})=>{let s;for(let i=0;i<n&&(!s||s.plans.length);i++)s=read({plans,...v(i)},{previous:s,...o});return s;};
    const hold=()=>({speaker:'',cue:'',playing:'the buyer waits'}), quiet=()=>({speaker:'',cue:''});
    const other=i=>({speaker:'The Shop',cue:['Rain floods the cellar.','A cousin writes from the coast.','The bell cracks at noon.','Bread is short this week.'][i%4]});
    for (const experience of ['A slow reckoning','']) {
        for (const wait of [hold,quiet]) {const s=after(40,wait,{experience,lastCue:'The buyer names a price.'});assert.equal(s.plans.length,1);assert.equal(s.retired,undefined);}
        const s=after(40,other,{experience});assert.equal(s.plans.length,0,'others were chosen over it again and again');assert.equal(s.retired[0].title,'The missing seal');
        const back=read({plans,...hold()},{previous:s,experience,lastCue:'The buyer names a price.'});
        assert.equal(back.plans.length,0,'and it does not come back while something else plays');assert.equal(back.retired.length,1);
    }
});
test('Near a deadline the Director is told what any story could use',()=>{
    const s=planMessages({experience:'Rain',speakers:['The Shop'],storyTime:'1512/4/18 19:00',previous:{journey:{to:'x',unmet:'y',way:3,clock:8,began:'1512/4/18 10:00',ends:'20:00'}}})[0].content;
    assert.match(s,/The deadline is close\. Go for what this experience is about/);assert.doesNotMatch(s,/voluntary act|affected actor/);
});
