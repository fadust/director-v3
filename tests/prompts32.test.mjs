// The Director's instructions can be read, changed and put back. The answer format cannot.
import test from 'node:test';
import assert from 'node:assert/strict';
import {start} from './cast-host.mjs';
import {usePrompts,keepPrompt,promptList,promptText} from '../prompts.js';
import {instructions} from '../instructions.js';
import {chatMessages,planMessages} from '../agent.js';
import '../chronicle.js';import '../profiles.js';import '../ideas.js';import '../conflicts.js';import '../feedback.js';

const rows=()=>promptList().flatMap(g=>g.rows), row=id=>rows().find(r=>r.id===id);
test('every instruction is listed, whole, with its answer format apart',()=>{
    usePrompts(()=>undefined);
    assert.equal(rows().length,21);
    for (const r of rows()) {
        assert.ok(r.text.length>100,r.id);assert.ok(!r.changed);assert.doesNotMatch(r.text,/undefined|\$\{|DIRECTOR_V3_|Return only JSON|Output only \{/,r.id);
        for (const x of r.holes) assert.ok(x.about,r.id+' '+x.name);
    }
    for (const id of ['chat','ideas','start','update','memory','read','keep','compare','check']) assert.match(row(id).end,/JSON: \{|Output only \{/,id);
    assert.doesNotMatch(instructions({experience:true,group:true,people:true,ensemble:true}),/\{\{/);
});
test('a changed part is sent, its tokens are filled and the format stays',()=>{
    let kept=keepPrompt(undefined,'move','# The next move\nMY RULE costs $& and {{user}} stays.');usePrompts(()=>kept);
    const sent=instructions({});
    assert.match(sent,/MY RULE costs \$& and \{\{user\}\} stays\./);assert.match(sent,/Return one compact JSON object/);assert.match(sent,/^DIRECTOR_V3_PLAN/);
    kept=keepPrompt(kept,'purpose','You are my stage manager.');
    assert.match(chatMessages({text:'x',scene:[]})[0].content,/^DIRECTOR_V3_CHAT\nYou are my stage manager\.\nHere you are/);
    kept=keepPrompt(kept,'keep','Short.');assert.match(promptText('keep'),/^DIRECTOR_V3_PROFILES\nShort\.\nReturn only JSON/);
    assert.ok(row('move').changed);assert.ok(!row('move').outdated);
    kept.move.from='older';assert.ok(row('move').outdated,'an update brought a new original');
    kept=keepPrompt(kept,'move','');assert.ok(!row('move').changed);assert.match(instructions({}),/Leave the obvious next step to the writer/);
    kept=keepPrompt(kept,'purpose',row('purpose').original);assert.ok(!row('purpose').changed,'the original is no change');
    assert.equal(keepPrompt(kept,'nothing','x'),kept);usePrompts(()=>undefined);
});
test('saved in Settings it reaches the next review, and Undo and reset take it back',async()=>{
    const s=await start();await s.h.on();await s.say('a');
    const first=()=>s.log.review.at(-1)[0].content;
    const done=await s.h.action('prompt',{id:'solo',text:'# Solo\nSPEAK SOFTLY.{{people}}'});
    await s.say('b');await s.say('c');assert.match(first(),/SPEAK SOFTLY\.\n- people: settled notes/);
    assert.equal(s.h.view().lastSent.messages[0].content,first(),'what was sent last is shown as it was sent');
    done.undo();await s.say('d');await s.say('e');assert.doesNotMatch(first(),/SPEAK SOFTLY/);
    await s.h.action('prompt',{id:'solo',text:'X'});await s.h.action('prompt',{id:'solo',text:''});
    assert.ok(!s.h.view().prompts().flatMap(g=>g.rows).some(r=>r.changed));
});
test('the Director is told what everything it receives is for',()=>{
    const people=['Bas · smith'],previous={theme:'T',question:'Q',scene:'S',still:1,run:0,guest:'g',heading:{to:'x',sign:'y'},spine:{truth:'t',believed:'b',proof:[]},plans:[{title:'P',opening:'o',release:'r',basis:'b',waited:2}],owed:['a debt'],owedFor:[9],moves:['shift · x'],loose:[{title:'L',opening:'o'}],journey:{to:'home',unmet:'a meal',way:1,start:'s',now:'n',next:'x',ends:''},arc:'A.',wants:{Bas:'coin'},offstage:['h'],movement:'m',background:'quiet',parallel:{thread:'T',now:'n',unseen:'',next:'x'}};
    const base={experience:'Home',genre:'Drama',guidance:'let Bas answer',tastes:['humor'],decisions:['Now true: x'],corrected:['c'],turnedDown:[{move:'m',asked:'another'}],unfollowed:['Vera'],people,previous,cards:[{name:'Inn',description:'An inn.'}],persona:{name:'Mia',description:'Owner.'},speakers:['Inn'],scene:[{id:1,name:'Inn',text:'Bas waits.'}],canon:{entries:[{title:'Inn',text:'x'}],others:['Road']},lastCue:'c',tracker:'Bas · tired',lore:['The road floods.']};
    // Plain facts explain themselves by their name. Everything else needs a rule.
    const plain=['persona','persona.name','storyTime','cards','book','history','previous.sceneAtReview','previous.timeAtReview','personaChanged','previous.privateBackground'];
    for (const extra of [{},{rereading:true},{personaChanged:true}]) {
        const [system,user]=planMessages({...base,...extra}), packet=JSON.parse(user.content), names=[...Object.keys(packet),...Object.keys(packet.previous||{}).map(k=>'previous.'+k),...(packet.previous?.plans?.[0]?Object.keys(packet.previous.plans[0]):[])];
        for (const name of names) if (!plain.includes(name)) assert.match(system.content,new RegExp('\\b'+name.split('.').at(-1)+'\\b'),name+' has no rule');
    }
    const system=planMessages(base)[0].content;
    for (const field of ['plans','parallel','owed','cue']) assert.match(system.split('# The experience')[1].split('\n#')[0],new RegExp('\\b'+field+'\\b'),'the experience reaches '+field);
    assert.doesNotMatch(planMessages({...base,experience:''})[0].content,/\bunmet\b/);
});
test('the prompt follows the order a director thinks in, and Settings shows the same order',()=>{
    const heads=[...instructions({experience:true,people:true}).matchAll(/^# (.+)$/gm)].map(m=>m[1]);
    assert.deepEqual(heads,['What holds','The guest','The experience','The long thread','Solo','Leaning down','What you write down','Answer']);
    assert.deepEqual(promptList()[0].rows.map(r=>r.id),['purpose','job','world','guest','experience','free','plan','solo','group','people','move','record']);
});
test('every planned move reaches the writing model as direction, not wording',async()=>{
    const {scenePrompt}=await import('../story.js');
    for(const state of [{pace:'space',approach:'initiative'},{pace:'space',approach:'respond'},{pace:'space',approach:'listen'},{pace:'shared'},{}])
        for(const mode of ['normal','watch']){
            const sent=scenePrompt('Agnes locks the till',mode,state);
            assert.match(sent,mode==='watch'?/^\[Director: The cast goes on by itself\. Agnes/:/^\[Director: Agnes/);
            assert.match(sent,state.pace==='shared'?/Only in the background/:/How this comes about, who says what and how it looks is yours/);
            // Only a player's change of direction can displace an otherwise valid provisional cue.
            assert.ok(sent.length<270,sent);
            if (mode==='normal'&&state.pace!=='shared')assert.match(sent,/The player’s line is answered first\. A line that moves the story to another place or time leaves this move behind/);
            else assert.doesNotMatch(sent,/only if|\bif\b|unless|let it go|omit|boundary/i);
            assert.ok(sent.includes('Agnes locks the till')&&sent.endsWith(']'));
        }
});
