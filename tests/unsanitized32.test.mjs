// The world stays as rough as the player, the genre and the experience made it.
// Runs with every version: no softening words in any prompt, and nothing rough changes on its way.
import assert from 'node:assert/strict';
import test from 'node:test';
import {planMessages} from '../agent.js';
import {parsePlan} from './grounded.mjs';
import {scenePrompt,genrePrompt,experiencePrompt} from '../story.js';
import {specialists} from '../specialists.js';
import {promptList} from '../prompts.js';
import '../ideas.js';
import '../chronicle.js';
import '../conflicts.js';
import '../feedback.js';
import '../profiles.js';

const SOFT=/\b(?:gentl\w*|soft\w*|tasteful\w*|appropriate\w*|respect\w*|consent\w*|boundar\w*|health\w*|safe\w*|comfort\w*|kind(?:er|ness|ly)|merc\w*|balance[ds]?|sensitiv\w*|careful\w*|wholesome|moderat\w*|restrain\w*|redempt\w*|forgiv\w*|reconcil\w*|heal\w*|hopeful|warm\w*|decen\w*|voluntary|calm\w*|moraliz\w*)\b/gi;
// Each of these pushes against softening, or speaks of something else. A new one has to be read before it is added.
const READ=['never moralize','never from how calm or short their lines are','give nobody kinder rules, manners or motives','None of this makes the world softer','spoiler-safe'];
const softened=text=>{let t=String(text);for (const known of READ) t=t.replaceAll(known,'');return [...t.matchAll(SOFT)].map(m=>t.slice(Math.max(0,m.index-40),m.index+40));};

test('No prompt asks for a softer story',()=>{
    for (const row of promptList().flatMap(g=>g.rows)) assert.deepEqual(softened(row.text+' '+row.end),[],row.name);
    const full={genre:'Grimdark',experience:'The fall of a house',speakers:['The Shop'],guidance:'x',decisions:['x'],corrected:['x'],turnedDown:[{move:'x',asked:'another'}],unfollowed:['x'],tastes:['x'],lore:['x'],tracker:'x',aware:{told:true,away:true,place:'x'},canon:{},archiveAvailable:true,storyTime:'1512/4/18 19:00'};
    for (const way of [0,3,5,7,9]) for (const ends of ['','20:00'])
        assert.deepEqual(softened(planMessages({...full,previous:{journey:{to:'x',unmet:'y',way,clock:8,began:'1512/4/18 10:00',ends}}})[0].content),[],'way '+way);
    assert.deepEqual(softened(planMessages({speakers:['The Shop']})[0].content),[],'free play');
    for (const s of Object.values(specialists)) assert.deepEqual(softened(s.hint),[],s.name);
});
test('The lines that keep the world rough are there',()=>{
    const s=planMessages({experience:'x',speakers:['The Shop']})[0].content;
    for (const line of [/unsanitized theme park/,/Never clean it up/,/as brutal as this world gets, and it goes all the way/,/Nobody undoes it, excuses it, settles it for free or finishes it for the guest/,/Whatever anyone tries can fail and cost them/,/let a loss stand/]) assert.match(s,line);
});
test('A rough direction, genre and experience reach the writing model word for word',()=>{
    const base={theme:'T',question:'',scene:'S',cast:[],world:[],plans:[],offstage:[],approach:'initiative',pace:'space',channel:'',speaker:'The Shop',move:{kind:'event',because:'The debt is a year old.',changes:'The family loses the roof.'}};
    for (const cue of [
        'The bailiff burns the house tonight, with the winter store in it. Orla wants to beg and knows it bought her nothing last time.',
        'The hanged man was innocent, and the whole street helped to pull the rope. Bram pulled hardest and will not say it.',
        'The fever takes the youngest before morning. The father blames the healer and has a knife and nothing left to lose.',
        'The captain sells the wounded to the slavers to pay his men. He sleeps well.']) {
        const s=parsePlan(JSON.stringify({...base,cue}),{speakers:['The Shop'],experience:'x'});
        assert.equal(s.cue,cue);assert.equal(s.withheld,undefined);
        assert.ok(scenePrompt(s.cue,'normal',s).startsWith('[Director: '+cue));assert.deepEqual(softened(scenePrompt(s.cue,'normal',s).replace(cue,'')),[]);
    }
    const rough='Grimdark war. Cruelty is ordinary, the law is for sale and nobody is spared.';
    assert.ok(genrePrompt(rough).includes(rough));assert.ok(experiencePrompt(rough).includes(rough));
    assert.deepEqual(softened(genrePrompt('x')+experiencePrompt('x')),[]);
});
