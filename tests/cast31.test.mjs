import test from 'node:test';
import assert from 'node:assert/strict';
import {start,card,SEED,plan,pause} from './cast-host.mjs';
import {samePerson,seedUnits,FIELDS,OWN} from '../profiles.js';
import {planMessages} from '../agent.js';
import {position} from '../story.js';

test('a part of a name finds its one owner and never guesses between two',()=>{
    assert.equal(samePerson('Agnes',['Agnes Holt','Marlow Finch']),'Agnes Holt');
    assert.equal(samePerson('Lady Agnes Holt',['Agnes']),'Agnes');
    assert.equal(samePerson('Holt',['Agnes Holt','Tom Holt']),undefined);
    assert.equal(samePerson('Hugh',['Agnes Holt']),undefined);
});
test('card people come first, then the persona, then people met in the story',async()=>{
    const {h,log,people,who,say}=await start();
    await h.on();await say('I help.');await say('I pour the ale.');
    assert.deepEqual(people().map(p=>[p.name,p.group]),[['Agnes Holt','card'],['Marlow Finch','card'],['Guest','you'],['Hugh','story']]);
    assert.equal(log.seed.length,1,'the card is read once');
    assert.equal(who('Marlow Finch').profile.gender.value,'trans woman');
    assert.equal(who('Guest').profile,undefined);
    assert.equal(who('Agnes Holt').want,'keep the inn');
    assert.match(who('Agnes Holt').doing,/wipes the bar/);
    assert.equal(who('Marlow Finch').doing,'','a private thought is not an action');
    assert.equal(who('Hugh').doing,'Hugh spits on the floor.');
});
test('a review stays one request and its answer has no new fields',async()=>{
    const {h,log,say}=await start();
    await h.on();for(let i=0;i<3;i++)await say('I help '+i);
    assert.equal(log.review.length,h.data().frames.length);
    const first=log.review[0], last=log.review.at(-1), shape=m=>m[0].content.split('# Answer')[1].match(/^\{.*\}$/m)[0];
    assert.equal(shape(first),shape(last));
    assert.doesNotMatch(first[0].content,/- people: settled notes/);
    const notes=JSON.parse(last[1].content).people;
    assert.match(notes.join('\n'),/Marlow Finch · trans woman, she\/her, human · core: cheerful/);
    assert.ok(notes.join('').length<=1000);
    const base={persona:{name:'Guest'},scene:[],cards:[card],speakers:['The Copper Kettle']};
    assert.deepEqual(planMessages(base),planMessages({...base,people:[]}));
});
test('the story changes a profile only with words that were played',async()=>{
    const update=p=>({people:[
        {name:'Agnes',message:p.messages.at(-1).number,proof:'Agnes laughs',earlier:'',fields:{now:'amused',core:'silly',change:'trusts the guest'}},
        {name:'Marlow',message:1,proof:'words nobody ever said',earlier:'',fields:{ties:'nobody'}},
        {name:'Hugh',message:1,proof:'Hugh spits on the floor',earlier:'',fields:{gender:'man',look:'freckles'}},
        {name:'Guest',message:1,proof:'Agnes laughs',earlier:'',fields:{core:'brave'}}]});
    const {h,log,people,who,say}=await start({update,review:n=>plan({sceneEnded:n===4})});
    await h.on();for(let i=0;i<4;i++)await say('I help '+i);
    assert.equal(log.update.length,1,'at the end of the scene');
    assert.deepEqual(JSON.parse(log.update[0][1].content).newPeople,['Hugh']);
    const agnes=who('Agnes Holt').profile;
    assert.equal(agnes.now.value,'amused');
    assert.equal(agnes.core.value,'proud, guarded','a mood never replaces who someone is');
    assert.equal(agnes.change,undefined,'growth needs two moments');
    assert.equal(who('Marlow Finch').profile.ties,undefined);
    assert.equal(who('Hugh').profile.gender.value,'man');
    assert.equal(people().find(p=>p.group==='you').profile,undefined);
});
test('two separate moments can show growth, and undo keeps it from coming back',async()=>{
    const update={people:[{name:'Agnes',message:3,proof:'wipes the bar 2 times',earlier:'wipes the bar 1 times',fields:{change:'lets the guest help'}}]};
    let n=0;
    const {h,who,say}=await start({update,review:n=>plan({sceneEnded:n>=3}),speak:()=>'Agnes laughs and wipes the bar '+(++n)+' times.'});
    await h.on();for(let i=0;i<4;i++)await say('I help '+i);
    const entry=who('Agnes Holt').profile.change;
    assert.equal(entry.value,'lets the guest help');
    await h.action('undoProfile',entry.id);
    assert.equal(who('Agnes Holt').profile.change,undefined);
    for(let i=0;i<4;i++)await say('I stay '+i);
    assert.equal(who('Agnes Holt').profile.change,undefined);
});
test('a swiped reply takes its change with it',async()=>{
    const update=p=>({people:[{name:'Agnes',message:p.messages.at(-1).number,proof:'cuts her hair short',earlier:'',fields:{look:'short hair'}}]});
    let n=0;
    const {h,who,say}=await start({update,review:n=>plan({sceneEnded:n===2}),speak:()=>++n===2?'Agnes cuts her hair short.':'Agnes pours tea '+n+'.'});
    await h.on();await say('I sit.');await say('I wait.');
    assert.equal(who('Agnes Holt').profile.look.value,'short hair');
    await h.swipe();
    assert.equal(who('Agnes Holt').profile.look,undefined);
});
test('the player\'s wording outlives a refresh and a changed card',async()=>{
    const {h,log,who,say}=await start();
    await h.on();await say('I help.');
    await h.action('amend',{name:'Marlow Finch',field:'core',value:'  cheerful, <b>stubborn</b> '});
    assert.equal(who('Marlow Finch').profile.core.value,'cheerful, <b>stubborn</b>');
    assert.equal(who('Marlow Finch').profile.core.by,'you');
    await h.action('amend',{name:'Marlow Finch',field:'nonsense',value:'x'});
    await h.action('amend',{name:'Marlow Finch',field:'look',value:'x'.repeat(999)});
    assert.equal(who('Marlow Finch').profile.look.value.length,OWN.look);
    h.people[0].description+=' The roof leaks.';
    await say('I look up.');await say('I look down.');
    assert.equal(log.seed.length,2,'a changed card is read again');
    assert.equal(who('Marlow Finch').profile.core.value,'cheerful, <b>stubborn</b>');
    assert.equal(who('Agnes Holt').profile.core.value,'proud, guarded');
});
test('turned off, nothing is filled until the player asks',async()=>{
    const {h,log,who,say}=await start();
    await h.action('autoProfiles',false);
    await h.on();await say('I help.');
    assert.equal(log.seed.length,0);
    await h.action('fillProfiles');
    assert.equal(log.seed.length,1);
    assert.equal(who('Agnes Holt').profile.gender.value,'woman');
});
test('a failed fill never touches the story and waits before it tries again',async()=>{
    const {h,log,people,say}=await start({seed:new Error('offline')});
    await h.on();await say('I help.');
    assert.equal(log.seed.length,1);
    await say('I sit.');await say('I wait.');
    assert.equal(log.seed.length,1);
    assert.equal(h.view().error,'');
    assert.ok(people().some(p=>p.name==='Agnes'&&p.want),'motives still show');
});
test('an older chat without profiles or motives still opens',async()=>{
    const {h,people}=await start({chat:[{name:'Guest',is_user:true,mes:'Hello.'},{name:'The Copper Kettle',mes:'Agnes nods.'}]});
    assert.deepEqual(people().map(p=>p.name),['Guest']);
});
test('a motive shows what came before it',async()=>{
    const {h,who,say}=await start({review:n=>plan({wants:{Agnes:n<4?'keep the inn':'sell everything and leave town'}})});
    await h.on();for(let i=0;i<5;i++)await say('I help '+i);
    const agnes=who('Agnes Holt');
    assert.equal(agnes.want,'sell everything and leave town');
    assert.equal(agnes.before,'keep the inn');
    assert.ok(agnes.held>=1);
});
test('looks start from BaiBai Image, follow it, and give way to the player',async()=>{
    const list=[{name:'Marlow Finch',tag:'1boy, (long red hair:1.2), green eyes, flour-dusted apron'},{name:'Holt',tag:'grey bun'},{name:'Guest',tag:'1boy, short black hair'},{name:'Stranger',tag:'blue hat'}];
    globalThis.STBaiBaiImage={apiVersion:1,getCharacters:()=>({characters:structuredClone(list)})};
    try {
        const seed={people:[...SEED.people.slice(0,2).map(p=>({...p,look:'from the card'})),{name:'Tom Holt',look:'from the card'}]};
        const update=p=>({people:[{name:'Marlow',message:p.messages.at(-1).number,proof:'Agnes laughs',earlier:'',fields:{look:'bald'}}]});
        const {h,log,people,who,say}=await start({seed,update,review:n=>plan({sceneEnded:n===3})});
        await h.on();for(let i=0;i<3;i++)await say('I help '+i);
        const marlow=()=>who('Marlow Finch').profile;
        assert.equal(log.update.length,1);
        assert.equal(marlow().look.value,'(long red hair:1.2), green eyes, flour-dusted apron');
        assert.equal(marlow().look.by,'image');
        assert.equal(marlow().gender.value,'trans woman','an image tag is no gender');
        assert.equal(who('Agnes Holt').profile.look.value,'from the card','two people share that name');
        assert.equal(people().find(p=>p.group==='you').look,'short black hair');
        assert.equal(who('Stranger'),undefined);
        list[0].tag='1boy, short red hair';
        assert.equal(marlow().look.value,'short red hair');
        await h.action('amend',{name:'Marlow Finch',field:'look',value:'red braid'});
        assert.equal(marlow().look.value,'red braid');
        await h.action('amend',{name:'Marlow Finch',field:'look',value:''});
        assert.equal(marlow().look.value,'short red hair');
    } finally {delete globalThis.STBaiBaiImage;}
});
test('a missing, newer or broken BaiBai Image leaves the card looks in place',async()=>{
    const {h,who,say}=await start({seed:{people:[{name:'Agnes Holt',look:'from the card'}]}});
    await h.on();await say('I help.');
    try {
        for(const api of [undefined,{},{apiVersion:2,getCharacters:()=>({characters:[{name:'Agnes Holt',tag:'x'}]})},{apiVersion:1,getCharacters(){throw Error('no');}},{apiVersion:1,getCharacters:()=>({characters:[null,{name:'Agnes Holt',tag:'1girl'}]})}]){
            globalThis.STBaiBaiImage=api;
            assert.equal(who('Agnes Holt').profile.look.value,'from the card');
        }
    } finally {delete globalThis.STBaiBaiImage;}
});
test('the Director plans from who people are, also those elsewhere in its plans',async()=>{
    const seed={people:[...SEED.people.slice(0,2),{name:'Tom Reed',core:'jealous, patient',voice:'slow'},{name:'Ada Moss',core:'timid'}]};
    const plans=[{title:'The rival inn',opening:'Tom Reed buys up the ale',release:'',basis:'He lost the inn'}];
    const {h,log,say}=await start({seed,review:()=>plan({plans})});
    await h.on();await say('I help.');await say('I wait.');
    const last=log.review.at(-1), notes=JSON.parse(last[1].content).people;
    assert.deepEqual(notes.map(n=>n.split(' · ')[0]),['Agnes Holt','Marlow Finch','Tom Reed (elsewhere)']);
    assert.match(notes[2],/core: jealous, patient/);
    assert.doesNotMatch(notes[2],/voice/);
    assert.match(last[0].content,/- people: settled notes/);
    assert.doesNotMatch(log.review[0][0].content,/- people: settled notes/);
});

// ---- Groups: one card about one person, one with two, and one that joins later.
const GROUP=[{name:'Odile Marr',description:'Odile Marr, she/her, founded the fencing school. Her teacher Vesna Orlo is owed money.'},
    {name:'The Salt Hall',description:'Vesna Orlo, a trans woman, she/her, teaches here. Lucan Orlo, he/him, is her nephew.'}];
const PEOPLE={'Odile Marr':[{name:'Odile Marr',gender:'woman',pronouns:'she/her',core:'generous, forgetful'},{name:'Vesna Orlo',core:'wrong card'}],
    'The Salt Hall':[{name:'Vesna Orlo',gender:'trans woman',pronouns:'she/her',core:'quiet, exact'},{name:'Lucan Orlo',gender:'man',core:'boastful'}],
    'Vesna Orlo':[{name:'Vesna Orlo',gender:'trans woman',core:'has her own card now'}]};
const groupSeed=q=>({people:q.cards.flatMap(c=>(PEOPLE[c.name]??[]).filter(p=>c.name!=='Odile Marr'||p.name===c.name).map(p=>({card:c.card,...p})))});
const groupPlan=(o={})=>plan({participants:[{name:'Odile Marr',presence:'present',focus:true,situation:'leave before the bill comes up',knowledge:''}],wants:{'Vesna Orlo':'see the debt settled'},...o});
const groupTalk=(n,who)=>who.name==='Odile Marr'?'"Later, later." She hunts for her coat.':'Vesna straightens a foil. Lucan laughs. '+n;
const group=o=>start({cards:GROUP,members:true,seed:groupSeed,review:()=>groupPlan(),speak:groupTalk,...o});

test('a group lists people under their own card, whether it holds one or several',async()=>{
    const {h,log,people,who,say}=await group();
    await h.on();await say('Who pays the fees?');await say('I wait.');
    assert.equal(log.seed.length,1,'small cards share one request');
    assert.deepEqual(JSON.parse(log.seed[0][1].content).cards.map(c=>c.name),['Odile Marr','The Salt Hall']);
    assert.deepEqual(people().map(p=>[p.name,p.group,p.card]),[['Odile Marr','card','c0.png'],['Vesna Orlo','card','c1.png'],['Lucan Orlo','card','c1.png'],['Guest','you',undefined]]);
    assert.equal(who('Vesna Orlo').profile.gender.value,'trans woman');
    assert.equal(who('Odile Marr').sole,true);
    assert.equal(who('Vesna Orlo').sole,undefined);
    // Her own reply never names her.
    assert.equal(who('Odile Marr').doing,'She hunts for her coat.');
    assert.equal(who('Odile Marr').want,'leave before the bill comes up');
    assert.equal(who('Vesna Orlo').want,'see the debt settled');
    assert.equal(who('Lucan Orlo').want,undefined);
});
test('one-person cards add nothing to a group review. Shared cards add only wants',async()=>{
    const shape=m=>m[0].content.split('# Answer')[1].match(/^\{.*\}$/m)[0];
    const single=await group({cards:[GROUP[0],{name:'Lucan Orlo',description:'He boasts.'}],seed:q=>({people:q.cards.map(c=>({card:c.card,name:c.name,core:'x'}))})});
    await single.h.on();for(let i=0;i<3;i++)await single.say('I listen '+i);
    assert.equal(shape(single.log.review[0]),shape(single.log.review.at(-1)));
    assert.doesNotMatch(shape(single.log.review.at(-1)),/"wants"/);
    assert.match(single.log.review.at(-1)[0].content,/- people: settled notes/);
    const shared=await group();
    await shared.h.on();for(let i=0;i<3;i++)await shared.say('I listen '+i);
    const last=shared.log.review.at(-1), packet=JSON.parse(last[1].content);
    assert.equal(shape(last).replace('"wants":{"name":""},',''),shape(shared.log.review[0]));
    assert.match(packet.people.join('\n'),/Vesna Orlo \(card The Salt Hall\)(?: \(elsewhere\))? · trans woman, she\/her, human · core: quiet, exact/);
    assert.match(packet.people.join('\n'),/^Odile Marr · woman/m);
    assert.ok(packet.people.join('').length<=1500);
    assert.deepEqual(packet.previous.wants,{'Vesna Orlo':'see the debt settled'});
});
test('a cue for someone who shares a card goes to that card',async()=>{
    const {h,say}=await group({review:()=>groupPlan({speaker:'Vesna Orlo',cue:'Vesna opens her account book on the bench',evidence:'Her teacher Vesna Orlo is owed money',approach:'initiative',pace:'space',move:{kind:'clue',because:'the fees',changes:'the debt is known'},nextSpeakers:['Vesna Orlo']})});
    await h.on();await say('Who pays?');
    assert.equal(h.view().state.withheld,'Unknown actor','before the cards are read nobody can vouch for her');
    await say('I ask again.');
    const s=h.view().state;
    assert.equal(s.speaker,'The Salt Hall');assert.equal(s.actor,'Vesna Orlo');
    assert.deepEqual(s.nextSpeakers,['The Salt Hall']);
    await say('I look at her.');
    assert.ok(h.log.prompts.some(p=>p.some(m=>/Vesna opens her account book/.test(m.content))));
});
test('a card that joins is read alone. One that leaves takes its people along',async()=>{
    const {h,log,people,who,say}=await group();
    await h.on();await say('Hello.');
    h.people.push({avatar:'c2.png',name:'Vesna Orlo',description:'Vesna Orlo, now with a card of her own.',personality:'',scenario:'',first_mes:'',data:{}});
    h.state.groups[0].members.push('c2.png');
    await say('I look around.');await say('I sit.');
    assert.deepEqual(JSON.parse(log.seed.at(-1)[1].content).cards.map(c=>c.name),['Vesna Orlo']);
    assert.equal(log.seed.length,2);
    assert.equal(who('Vesna Orlo').card,'c2.png');
    h.state.groups[0].members.splice(1,1);
    assert.ok(!people().some(p=>p.name==='Lucan Orlo' && p.group==='card'));
    assert.equal(who('Vesna Orlo').profile.core.value,'has her own card now');
});
test('one name shared by two people names neither of them',async()=>{
    const cards=[{name:'Anna Reed',description:'A baker.'},{name:'Anna Holt',description:'A smith.'}];
    const {h,people,say}=await group({cards,seed:q=>({people:q.cards.map(c=>({card:c.card,name:c.name,core:c.text}))}),review:()=>plan(),speak:(n,who)=>who.name+' nods.\n\nAnna: "Morning."'});
    await h.on();await say('Hello.');await say('I wave.');
    assert.deepEqual(people().filter(p=>p.group!=='you').map(p=>[p.name,p.profile.core.value]),[['Anna Reed','A baker.'],['Anna Holt','A smith.']]);
});
test('a narrator or world card is no person, but people described on it are',async()=>{
    const {h,people,say}=await group({cards:[{name:'World of Salt',description:'A harbour. Bram keeps the gate.'},GROUP[0]],seed:q=>({people:[{card:1,name:'Bram',core:'strict'},{card:2,name:'Odile Marr',core:'generous'}]})});
    await h.on();await h.action('role',{avatar:'c0.png',value:'world'});await say('Hello.');
    assert.deepEqual(people().filter(p=>p.group==='card').map(p=>[p.name,p.sole]),[['Bram',undefined],['Odile Marr',true]]);
});
test('a long card gets its own request and a finished card is never paid for twice',async()=>{
    const pos={persona:{name:'Guest'},people:[{description:'a'.repeat(90000)},{description:'b'},{description:'c'}],cards:[{name:'Long',scenario:''},{name:'B',scenario:''},{name:'C',scenario:''}]};
    assert.deepEqual(seedUnits(pos,[0,1,2]).map(u=>[u.cards,u.requests.length]),[[[0],3],[[1,2],1]]);
    let calls=0;
    const cards=[{name:'Odile Marr',description:'Odile. '+'x'.repeat(39000)},{name:'The Salt Hall',description:'Vesna and Lucan. '+'y'.repeat(39000)}];
    const {h,log,who,say}=await group({cards,seed:q=>{if(++calls===2)throw Error('offline');return groupSeed(q);}});
    await h.on();await say('Hello.');
    assert.equal(who('Odile Marr').profile.core.value,'generous, forgetful');
    for(let i=0;i<5;i++)await say('I wait '+i);
    assert.deepEqual(log.seed.map(m=>JSON.parse(m[1].content).cards[0].name),['Odile Marr','The Salt Hall','The Salt Hall']);
    assert.equal(who('Vesna Orlo').profile.gender.value,'trans woman');
});
test('people on a card named after them stay there when another card shares the name',async()=>{
    const {h,people,say}=await group({cards:[{name:'Agnes & Pip',description:'Agnes cooks. Pip sweeps.'},{name:'Tamsin',description:'A lodger who owes Agnes rent.'}],
        seed:q=>({people:[{card:1,name:'Agnes',core:'proud'},{card:1,name:'Pip',core:'restless'},{card:2,name:'Tamsin',core:'sharp'},{card:2,name:'Agnes',core:'mentioned'}]}),review:()=>plan(),speak:(n,who)=>who.name+' nods.'});
    await h.on();await say('Hello.');await say('I wave.');
    assert.deepEqual(people().filter(p=>p.group==='card').map(p=>[p.name,p.card,p.profile.core.value]),[['Agnes','c0.png','proud'],['Pip','c0.png','restless'],['Tamsin','c1.png','sharp']]);
});

// ---- Cards are read once. After that a note stands in for them.
const LONG={name:'The Copper Kettle',description:'Agnes Holt runs the inn, a proud widow. '+'The inn has many rooms and many rules. '.repeat(250)+'The cellar key is iron. Marlow Finch is her cook.',scenario:'SCENARIOTEXT The guest has just bought the inn.'};
const NOTED={...SEED,notes:[{card:1,note:'Setting: a river inn.\nHidden: Agnes owes the miller 40 silver.'}]};
const cardsIn=m=>JSON.parse(m[1].content).cards;
test('after the first reading a long card is not sent again',async()=>{
    const {h,log,say}=await start({cards:[LONG],seed:NOTED});
    await h.on();await say('I help.');
    assert.match(cardsIn(log.review[0])[0].description,/runs the inn/);
    await say('I wait.');
    const last=log.review.at(-1);
    assert.deepEqual(cardsIn(last),[{name:'The Copper Kettle',note:NOTED.notes[0].note}]);
    assert.doesNotMatch(last[1].content,/many rules|SCENARIOTEXT/);
    assert.match(last[0].content,/A card with note was read before/);
    assert.match(last[0].content,/"consult"/,'a detail can still be looked up');
    // Everyone on the card stays known, also someone the scene has not met.
    assert.deepEqual(JSON.parse(last[1].content).people.map(p=>p.split(' · ')[0]),['Agnes Holt','Marlow Finch']);
    assert.ok(last[1].content.length<log.review[0][1].content.length*.4);
    assert.ok(!h.log.prompts.some(p=>p.some(m=>/40 silver/.test(m.content))),'the note never reaches the cast');
});
test('a lookup finds what the note left out, once',async()=>{
    let asked=0;
    const {h,log,say}=await start({cards:[LONG],seed:NOTED,review:n=>n===3&&!asked++?JSON.stringify({consult:'cellar key'}):plan()});
    await h.on();await say('I help.');await say('I look for the cellar.');await say('I wait.');
    const answered=log.review.find(m=>/private lookup is complete/.test(m[0].content));
    assert.match(answered[1].content,/The cellar key is iron/);
    assert.doesNotMatch(cardsIn(answered)[0].description??'',/./);
});
test('an edited card goes out in full until it is read again. A short card always does',async()=>{
    const {h,log,say}=await start({cards:[{...LONG}],seed:NOTED});
    await h.on();await say('I help.');await say('I wait.');
    assert.ok(cardsIn(log.review.at(-1))[0].note);
    h.people[0].description+=' A flood took the cellar.';
    await say('I look down.');
    assert.match(cardsIn(log.review.at(-1))[0].description,/A flood took the cellar/);
    await say('I sigh.');
    assert.ok(cardsIn(log.review.at(-1))[0].note);
    const short=await start({seed:NOTED});
    await short.h.on();for(let i=0;i<3;i++)await short.say('I help '+i);
    assert.match(cardsIn(short.log.review.at(-1))[0].description,/Agnes Holt runs the inn/);
});
test('the player can change a note and get the first one back. A missing note keeps the card',async()=>{
    const {h,log,say}=await start({cards:[LONG],seed:NOTED});
    await h.on();await say('I help.');
    await h.action('amendNote',{card:'c0.png',value:'Setting: a mountain inn.'});
    assert.deepEqual(h.view().cardNotes(),[{id:'c0.png',name:'The Copper Kettle',text:'Setting: a mountain inn.',yours:true}]);
    await say('I wait.');
    assert.equal(cardsIn(log.review.at(-1))[0].note,'Setting: a mountain inn.');
    await h.action('amendNote',{card:'c0.png',value:''});
    assert.equal(h.view().cardNotes()[0].text,NOTED.notes[0].note);
    const none=await start({cards:[LONG]});
    await none.h.on();await none.say('I help.');await none.say('I wait.');
    assert.match(cardsIn(none.log.review.at(-1))[0].description,/runs the inn/);
    assert.deepEqual(none.h.view().cardNotes(),[]);
});
test('in a group every long card is replaced by its own note',async()=>{
    const long=GROUP.map(c=>({...c,description:c.description+' filler words here.'.repeat(300)}));
    const seed=q=>({...groupSeed(q),notes:q.cards.map(c=>({card:c.card,note:'Note on '+c.name}))});
    const {h,log,say}=await group({cards:long,seed});
    await h.on();await say('Hello.');await say('I wait.');
    const cards=cardsIn(log.review.at(-1));
    assert.deepEqual(cards.map(c=>c.note).sort(),['Note on Odile Marr','Note on The Salt Hall']);
    assert.ok(cards.every(c=>c.description===undefined&&c.role==='character'));
    assert.match(log.review.at(-1)[1].content,/Lucan Orlo/);
});
test('someone speaking for themselves is shown by what they did, or by a whole line',async()=>{
    for(const [reply,shown] of [['"Eight silver a month. And you fix the shutters."','"Eight silver a month. And you fix the shutters."'],
        ['"Later. Not now." She pulls on her coat. "Go."','She pulls on her coat.'],['She shrugs.\n\n"Fine. Have it."','She shrugs.']]){
        const {h,who,say}=await group({speak:(n,x)=>x.name==='Odile Marr'?reply:'Vesna nods.'});
        await h.on();await say('Well?');
        assert.equal(who('Odile Marr').doing,shown);
    }
});

// ---- What the speaking model learns about people.
const baseline=h=>h.direction().match(/\[Cast baseline[^\]]*\]/)?.[0]??'';
const TWO=[{name:'Mira',description:'Mira is 23. A lighthouse keeper.'},{name:'Tomas',description:'Tomas is 21. A pilot. No family.'}];
const twoSeed=q=>({people:q.cards.map(c=>({card:c.card,name:c.name,gender:c.name==='Mira'?'trans woman':'man',pronouns:c.name==='Mira'?'she/her':'he/him',age:c.name==='Mira'?'23':'21',
    look:'dark coat',core:'patient',voice:'soft',ties:'CARDTIE'})),notes:q.cards.map(c=>({card:c.card,note:'NOTESECRET'}))});
const two=o=>group({cards:TWO,seed:twoSeed,review:()=>plan({participants:[],wants:{}}),speak:(n,who)=>who.name+' nods.',...o});
test('people in the scene come with a baseline. Motives and notes stay with the Director',async()=>{
    const {h,say}=await group();
    await h.on();await say('Who pays?');await say('I turn to Vesna.');
    const line=baseline(h);
    assert.match(line,/Vesna Orlo · trans woman, she\/her · core: quiet, exact/);
    assert.match(line,/Odile Marr · woman, she\/her · core: generous, forgetful/);
    assert.doesNotMatch(line,/see the debt settled|before the bill/);
    assert.doesNotMatch(line,/Let looks|Ties hold|grown is/,'rules only when they apply');
    const b=await two();
    await b.h.on();await b.say('Hello.');await b.say('I wave.');
    assert.match(baseline(b.h),/Mira · trans woman, she\/her, age 23 · look: dark coat · core: patient · ties: CARDTIE · voice: soft/);
    assert.ok(!b.h.log.prompts.some(p=>p.some(m=>/NOTESECRET/.test(m.content))));
});
test('someone called by the player or the Director brings their baseline. Someone long gone does not',async()=>{
    let cue=false;
    const {h,say}=await start({cards:[LONG],seed:{people:[{card:1,name:'Agnes Holt',core:'proud'},{card:1,name:'Marlow Finch',pronouns:'he/him',core:'sly'}]},
        speak:()=>'Agnes wipes the bar.',review:()=>cue?plan({speaker:'Marlow Finch',cue:'Marlow Finch carries in a cracked bell',evidence:'Agnes wipes the bar',approach:'initiative',pace:'space',move:{kind:'clue',because:'supper',changes:'the bell needs mending'}}):plan()});
    await h.on();await say('I help.');await say('I wait.');
    assert.match(baseline(h),/Agnes Holt · core: proud/);
    assert.doesNotMatch(baseline(h),/Marlow/);
    await say('"Marlow! Come out here."');
    assert.match(baseline(h),/Marlow Finch · he\/him · core: sly/);
    for(let i=0;i<4;i++)await say('I wait '+i);
    assert.doesNotMatch(baseline(h),/Marlow/);
    cue=true;await say('I sit.');await say('I look up.');
    if(/cracked bell/.test(h.direction()))assert.match(baseline(h),/Marlow Finch · he\/him/);
    else assert.fail(JSON.stringify(h.view().state));
});
test('a card that gets the turn brings its people, also before anyone named them',async()=>{
    const {h,say}=await group({cards:[GROUP[1],GROUP[0]],review:()=>plan({participants:[],wants:{}}),speak:()=>'"Fine."'});
    await h.on();await say('Hello.');await say('Hm.');
    assert.match(h.log.prompts.at(-1).map(m=>m.content).join('\n'),/only as The Salt Hall/);
    assert.match(baseline(h),/Vesna Orlo · trans woman.*Lucan Orlo · man/);
    assert.doesNotMatch(baseline(h),/Odile/);
});
test('growth outranks the core the card gave',async()=>{
    const update=p=>({people:[{name:'Agnes Holt',message:p.messages.at(-1).number,proof:'Agnes laughs',earlier:p.messages.filter(m=>/wipes the bar/.test(m.text)).length>1?'wipes the bar 1 times':'',fields:{change:'lets others help'}}]});
    const {h,say,who}=await start({update,review:n=>plan({sceneEnded:n===4})});
    await h.on();for(let i=0;i<7;i++)await say('I help '+i);
    assert.equal(who('Agnes Holt').profile.change?.value,'lets others help');
    assert.match(baseline(h),/grown is real change and outranks core/);
    assert.match(baseline(h),/grown: lets others help/);
});
test('a written tie is marked for the Director and holds for both people',async()=>{
    const {h,log,say}=await two();
    await h.on();await say('Hello.');
    await h.action('amend',{name:'Mira',field:'ties',value:"Tomas's older sister, raised him. Secretly in love with [the traveller] {{user}}"});
    await say('I sit down.');await say('I listen.');
    assert.match(baseline(h),/Ties hold for both people.*Mira · trans woman, she\/her, age 23 · ties: Tomas's older sister, raised him\. Secretly in love with the traveller Guest · look/s);
    const notes=JSON.parse(log.review.at(-1)[1].content).people;
    assert.match(notes.find(n=>/^Mira/.test(n)),/ties set by the player: Tomas's older sister, raised him/);
    assert.match(notes.find(n=>/^Tomas/.test(n)),/ · ties: CARDTIE/);
    await h.action('amend',{name:'Mira',field:'ties',value:''});
    await say('I stand up.');
    assert.doesNotMatch(baseline(h),/Ties hold|older sister/);
});
test('a tie the story changed is sent as it stands now, and undo restores yours',async()=>{
    const update=p=>({people:[{name:'Marlow',message:p.messages.at(-1).number,proof:'Agnes laughs',earlier:'',fields:{ties:'Agnes\'s former wife'}}]});
    const {h,who,say}=await start({update,review:n=>plan({sceneEnded:n===4})});
    await h.on();await say('I help.');
    await h.action('amend',{name:'Marlow Finch',field:'ties',value:'Agnes\'s wife'});
    await say('I wait.');
    assert.match(baseline(h),/Marlow Finch · .*ties: Agnes's wife/);
    await say('I sit.');await say('I look.');await say('I nod.');
    assert.match(baseline(h),/ties: Agnes's former wife/);
    await h.action('undoProfile',who('Marlow Finch').profile.ties.id);
    await say('I smile.');
    assert.match(baseline(h),/ties: Agnes's wife/);
});
test('a written age wins for the cast and the Director',async()=>{
    const {h,log,say}=await two();
    await h.on();await say('Hello.');await say('I wave.');
    assert.doesNotMatch(baseline(h),/Tomas/);
    await say('Tomas, come here!');
    assert.match(baseline(h),/Tomas · man, he\/him, age 21/);
    await h.action('amend',{name:'Tomas',field:'age',value:'40'});
    await h.action('amend',{name:'Tomas',field:'ties',value:"Mira's teacher"});
    await say('I listen.');
    assert.match(baseline(h),/Let looks, experience, work and past fit the ages here/);
    assert.match(baseline(h),/Tomas · man, he\/him, age 40 · ties: Mira's teacher/);
    const notes=JSON.parse(log.review.at(-1)[1].content).people;
    assert.match(notes.find(n=>/^Tomas/.test(n)),/40 \(age set by the player\).*ties set by the player: Mira's teacher/);
    await h.action('amend',{name:'Tomas',field:'age',value:''});
    await say('I stand.');
    assert.doesNotMatch(baseline(h),/age 40|Let looks/);
});
test('a crowded scene stays within its room and never cuts what the player wrote',async()=>{
    const cards=Array.from({length:14},(_,i)=>({name:'Person'+i,description:'x'}));
    const {h,say}=await group({cards,seed:q=>({people:q.cards.map(c=>({card:c.card,name:c.name,pronouns:'they/them',look:'l'.repeat(200),core:'c'.repeat(100)}))}),review:()=>plan({participants:[],wants:{}}),speak:(n,who)=>who.name+' nods.'});
    await h.on();await say('Hello.');
    await say('I wave to '+cards.map(c=>c.name).join(', '));
    assert.ok(baseline(h).length<3300);
    for(let i=0;i<14;i++)await h.action('amend',{name:'Person'+i,field:'ties',value:'y'.repeat(300)});
    await say('I wave to '+cards.map(c=>c.name).join(', '));
    const line=baseline(h);
    assert.ok(line.length<4100,String(line.length));
    assert.ok((line.match(/ties: y+/g)??[]).length>=6);
    assert.ok(line.match(/ties: y+/g).every(x=>x.length===306));
});
test('a baseline replaces the raw excerpt of another card, unless a narrator voices everyone',async()=>{
    const profiles=h=>JSON.parse(h.direction().match(/^\{"inContact".*\}$/m)[0]).profiles;
    const present=()=>plan({participants:['Mira','Tomas'].map(name=>({name,presence:'present',focus:true,situation:'talks',knowledge:''})),wants:{}});
    for(const [seed,sent] of [[Error('offline'),true],[twoSeed,false]]){
        const {h,say}=await two({seed,review:present});
        await h.on();await say('Tomas, hello.');await say('Mira, hello.');await say('Mira, what now?');
        assert.match(h.log.prompts.at(-1).at(-1).content,/only as Mira/);
        assert.equal(/Tomas is 21/.test(JSON.stringify(profiles(h))),sent);
        assert.equal(/Tomas · man, he\/him/.test(baseline(h)),!sent);
    }
    const n=await two({cards:[{name:'The Teller',description:'A narrator.'},...TWO],seed:q=>({people:twoSeed(q).people.filter(p=>p.name!=='The Teller')})});
    await n.h.on();await n.h.action('role',{avatar:'c0.png',value:'narrator'});
    await n.say('Mira, hello.');await n.say('Tomas, come here!');await n.say('Mira, Tomas!');
    assert.match(baseline(n.h),/Tomas · man/);
    assert.match(JSON.stringify(profiles(n.h)),/Tomas is 21/);
});
test('what the player writes is kept whole, reaches the Director whole and pushes nobody out',async()=>{
    const {h,log,who,say}=await start();
    await h.on();await say('I help.');
    const now='hurt that her sister suspected and said nothing, withdrawn behind the kitchen curtain, flour on her fingers, listening for the door and for her sister on the stairs';
    const core='Keeps every promise she makes, hates owing anyone, jokes when frightened, and would sooner lose the inn than ask the guild for help. '.repeat(3).slice(0,390).trim();
    await h.action('amend',{name:'Agnes Holt',field:'now',value:now});await h.action('amend',{name:'Agnes Holt',field:'core',value:core});
    assert.ok(now.length>FIELDS.now && core.length>FIELDS.core);
    assert.equal(who('Agnes Holt').profile.now.value,now);assert.equal(who('Agnes Holt').profile.core.value,core);
    await say('I pour the ale.');await say('I wipe the table.');
    const people=JSON.parse(log.review.at(-1)[1].content).people, agnes=people.find(p=>p.startsWith('Agnes Holt'));
    assert.ok(agnes.includes('now: '+now),agnes);assert.ok(agnes.includes('core: '+core));
    assert.ok(people.some(p=>p.startsWith('Marlow Finch') && p.includes('core: cheerful')),people.join('\n'));
});
test('a state of mind on the card lands in now, never in personality, and the story can move it on',async()=>{
    const seed={people:[{card:1,name:'Agnes Holt',core:'proud, guarded',now:'grieving her husband',change:'softer now'}],notes:[]};
    const {h,log,who,say}=await start({seed:()=>seed});
    await h.on();await say('I help.');
    assert.equal(who('Agnes Holt').profile.now.value,'grieving her husband');assert.equal(who('Agnes Holt').profile.now.by,'card');
    assert.equal(who('Agnes Holt').profile.core.value,'proud, guarded');assert.equal(who('Agnes Holt').profile.change,undefined,'nothing has been played yet');
    assert.match(log.seed[0][0].content,/no trait and belongs in now/);assert.match(log.seed[0][0].content,/"now":""/);
    await say('I pour the ale.');await say('I wipe the table.');
    assert.match(JSON.parse(log.review.at(-1)[1].content).people.join('\n'),/Agnes Holt .*now: grieving her husband/);
});
