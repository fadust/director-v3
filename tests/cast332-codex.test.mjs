// Field and request checks on synthetic transcripts. No server or provider.
import test from 'node:test';
import assert from 'node:assert/strict';
import {position,trimBranch} from '../story.js';
import {syncCast} from '../book.js';
import {amend,profiles,applyUpdate,castEntries,planningPeople,castBaseline,castList,castFacts,updateRequest,CAST,useSpellings} from '../profiles.js';

const name='Cora Bell', old='Cora Bell works for the ferryman.', partner='co-owner of the ferry';
function setup() {
    const c={chatId:'probe',name1:'Ren',chat:[],characters:[{avatar:'yard',name:'Riverside'}],characterId:0,chatMetadata:{}};
    const data={profiles:[],frames:[]}, at=()=>position(c), profile=()=>profiles(data,at()).get(name);
    const post=(mes,when=Date.now()+60000)=>c.chat.push({mes,name:'Riverside',send_date:new Date(when).toISOString()})-1;
    const edit=(field,value)=>amend(data,at(),{name,field,value});
    const update=(item,memory)=>applyUpdate(c,at(),data,JSON.stringify({people:[{name,...item}]}),[],memory);
    const say=(message,fields,earlier='')=>update({message,proof:c.chat[message].mes,earlier,fields});
    post(old,10000);post('Cora Bell signs as a witness.',20000);edit('ties',partner);
    const rows=()=>castEntries(data,at(),{owners:new Map(),aliases:new Map()});
    const writer=()=>castBaseline(c,at(),data,{}), director=()=>planningPeople(c,at(),data,{}).people.join(' ');
    return {c,data,at,profile,post,edit,update,say,rows,writer,director};
}

test('Old text and undated summaries fail only on corrected fields, including after later play',()=>{
    const {data,say,post,update,profile,rows,director,writer}=setup();
    const lore={changes:[],locks:[],next:3},sync=()=>syncCast(lore,rows(),()=>String(lore.next));
    sync();assert.equal(say(0,{ties:'employee',look:'dark hair'}),1);
    assert.equal(profile().look.value,'dark hair');
    assert.equal(update({proof:'Cora works under him',fields:{ties:'employee'}},{history:'Cora works under him.'}),0);
    assert.equal(profile().ties.value,partner);
    assert.equal(say(post('Cora Bell sells her share.'),{ties:'former partner'}),1);
    data.profiles=structuredClone(data.profiles);
    assert.equal(say(0,{ties:'employee'}),0);
    sync();assert.deepEqual(lore.changes.map(e=>e.uid),[3]);
    for(const text of [director(),lore.changes[0].entry.content,writer().selected.get(name).fallback,writer().selected.get(name).changes.join()]){
        assert.match(text,/former partner/);assert.doesNotMatch(text,/employee|co-owner/);
    }
});
test('Both parts of a lasting change must postdate the correction, including for Book evidence',()=>{
    const {say,c,post,edit,update,profile}=setup();
    edit('core','wary');edit('change','trusts Ren');
    const id=post('Cora Bell signs the new deed alone.'),fields={core:'independent',change:'trusts only herself'};
    assert.equal(say(id,fields,old),0);
    assert.equal(update({message:id,proof:c.chat[id].mes,earlier:'an older rumour',fields},{history:'an older rumour'}),0);
    assert.equal(say(post('Cora Bell refuses to share the helm.'),fields,c.chat[id].mes),2);
    assert.equal(profile().core.value,'independent');
});
test('An in-flight reply cannot undo an edit. Fallback without timestamps accepts only later messages',()=>{
    const {say,c,post,profile}=setup(),id=post('Cora Bell accepts the job.');
    c.chat[id].gen_started=new Date(20000).toISOString();
    assert.equal(say(id,{ties:'employee'}),0);
    delete c.chat[0].send_date;
    assert.equal(say(0,{ties:'employee'}),0);
    const newer=post('Cora Bell bids the ferryman farewell.');delete c.chat[newer].send_date;
    assert.equal(say(newer,{ties:'travelling alone'}),1);assert.equal(profile().ties.value,'travelling alone');
});
test('Legacy edits are protected on opening and can develop after a rewind',()=>{
    const {data,c,at,say,post,edit,profile}=setup();
    const e=data.profiles.at(-1);delete e.time;delete e.through;
    trimBranch(data,at(),'probe');
    assert.equal(say(1,{ties:'witness'}),0);
    c.chat.length=0;
    assert.equal(say(post('Cora Bell resigns as owner.'),{ties:'former partner'}),1);
    edit('ties','');assert.equal(profile().ties.value,'');
    assert.equal(say(post('Cora Bell takes up the lease.'),{ties:'tenant'}),1);
});
test('Book proof needs a single, complete new source range. Its creation time cannot date an older event',()=>{
    const {post,profile,update}=setup();
    const text='Cora earns the lease on the other bank.', end=post('Cora Bell signs a new contract.');
    const item={proof:text,fields:{ties:'independent tenant'}};
    const run=nodes=>update(item,{history:text,nodes});
    const node={text,floorStart:end,floorEnd:end,createdAt:Date.now()+5000};
    for(const nodes of [[{...node,floorStart:0}], [node,node], [{text}], [{...node,floorEnd:end+10}]]) {
        assert.equal(run(nodes),0);assert.equal(profile().ties.value,partner);
    }
    assert.equal(run([node]),1);assert.equal(profile().ties.value,'independent tenant');
});
test('Two quotes from the same Book range count once',()=>{
    const {post,profile,edit,update}=setup();
    edit('age','31');
    const id=post('Cora Bell starts a new year.'), later=post('The birthday supper begins.');
    const earlier='Her thirty-second birthday.',proof='The party marks year thirty-two.',history=earlier+'\n'+proof;
    const item={proof,earlier,fields:{age:'32'}};
    assert.equal(update(item,{history,nodes:[{text:history,floorStart:id,floorEnd:later}]}),0);
    assert.equal(update(item,{history,nodes:[{text:earlier,floorStart:id,floorEnd:id},{text:proof,floorStart:later,floorEnd:later}]}),1);
    assert.equal(profile().age.value,'32');
});

function gapPass(x,entries=[],memory=null) {
    const {c,at,data}=x,job={};
    const messages=updateRequest(c,at(),data,entries,memory,false,job);
    return {request:JSON.parse(messages[1].content),messages,
        answer:guess=>applyUpdate(c,at(),data,JSON.stringify({people:[{name,guess}]}),entries,memory,job)};
}
const shown=x=>castList(x.c,x.at(),x.data,{}).find(p=>p.name===name).profile;
test('Only active missing details are provisional. The planner, comparison and saved book are identical',()=>{
    const x=setup();
    x.edit('core','shrewd');
    const earlier=[x.director(),JSON.stringify([...castFacts(x.data,x.at())]),x.rows().get(name).content];
    const {request,answer}=gapPass(x);
    assert.deepEqual(request.gaps[name].sort(),['age','look','voice']);
    assert.equal(answer({ties:'employee',voice:'gravelly',core:'genial',now:'asleep',age:'early forties',gender:'woman'}),2);
    assert.equal(shown(x).voice.by,'guess');assert.equal(shown(x).core.value,'shrewd');
    assert.equal(shown(x).gender,undefined);assert.equal(shown(x).now,undefined);
    assert.deepEqual([x.director(),JSON.stringify([...castFacts(x.data,x.at())]),x.rows().get(name).content],earlier);
    assert.match(x.writer().line,/gravelly/);assert.match(x.writer().selected.get(name).fallback,/gravelly/);
    assert.ok(!JSON.stringify(gapPass(x).messages).includes('gravelly'));
    assert.equal(gapPass(x).request.gaps,undefined);
    assert.ok(CAST.includes('guesses'));
});
test('A guess can be accepted unchanged, cleared permanently or replaced by one genuine age statement',()=>{
    const x=setup();
    gapPass(x).answer({age:'late twenties',voice:'dry',look:'close-cropped hair'});
    assert.ok(x.edit('voice','dry'));assert.ok(x.edit('look',''));
    assert.equal(shown(x).voice.by,'you');assert.equal(shown(x).look.value,'');
    assert.equal(x.say(x.post('Cora Bell marks her forty-first birthday.'),{age:'41'}),1);
    assert.equal(shown(x).age.value,'41');assert.doesNotMatch(x.writer().line,/late twenties|close-cropped/);
    assert.equal(gapPass(x).request.gaps,undefined);
});
test('A read still running during a correction or a swipe discards its guesses',()=>{
    const x=setup(), read=gapPass(x);
    x.edit('ties','runs her own yard');assert.equal(read.answer({core:'arrogant'}),0);
    const retry=gapPass(x);
    x.c.chat.at(-1).mes='Cora Bell packs her bags.';
    assert.equal(retry.answer({core:'arrogant'}),0);
    assert.equal(shown(x).core,undefined);
});
test('A skipped gap does not cost another automatic request. An explicit refresh can retry it',()=>{
    const x=setup(),read=gapPass(x);
    read.answer(undefined);assert.equal(gapPass(x).request.gaps,undefined);
    const request=updateRequest(x.c,x.at(),x.data,[],null,true);
    assert.ok(JSON.parse(request[1].content).gaps[name].includes('voice'));
});
test('Reversing the correction needs two later moments. Live Date objects retain milliseconds',()=>{
    const x=setup(), before='independent tenant';
    x.edit('ties',before);
    const time=x.data.profiles.at(-1).time;
    const n=x.post('Cora Bell has a share again.');
    x.c.chat[n].gen_started=new Date(time+1);
    assert.equal(x.say(n,{ties:partner}),0);
    assert.equal(x.say(x.post('The ferry is theirs together.'),{ties:partner},x.c.chat[n].mes),1);
    assert.equal(x.profile().ties.value,partner);
});
test('Player macro resolves consistently across the book, planner and fallback',()=>{
    const x=setup();x.edit('ties','{{user}}’s neighbour');
    for(const line of [x.rows().get(name).content,x.director(),x.writer().selected.get(name).fallback]) assert.match(line,/Ren’s neighbour/);
});
test('The background prompt still distinguishes summaries, worsening relationships and repeated change',()=>{
    const {messages}=gapPass(setup()), prompt=messages[0].content;
    assert.match(prompt,/ledger shut.*angry at the guild/);
    assert.match(prompt,/for better or worse/);
    assert.match(prompt,/Both moments must show the same shift/);
    assert.match(prompt,/Once is not yet a change/);
    assert.match(prompt,/Keep guesses out of fields and proof/);
});
test('A new Book fact beats an old suggestion without adding extra profile data to the planner',t=>{
    const x=setup();gapPass(x).answer({age:'early thirties'});
    globalThis.STBaiBaiBook={getSnapshot:()=>({npcs:[{name,age:'52',desc:'auburn hair'}]})};
    t.after(()=>{delete globalThis.STBaiBaiBook;});
    assert.equal(shown(x).age.by,'book');
    assert.doesNotMatch(x.writer().line,/early thirties/);assert.match(x.director(),/52/);
    assert.doesNotMatch(JSON.stringify(gapPass(x,[],{history:'Cora arrives.'}).request.gaps??{}),/age|look/);
});
test('A group nickname keeps a single edit and no more than three active profiles request guesses',t=>{
    const x=setup(), names=[name,'Piers','Dale','Noor','Quin'];
    x.c.groupId='g';x.c.characters=names.map((name,i)=>({name,avatar:i+'.png'}));
    x.c.groups=[{id:'g',members:x.c.characters.map(a=>a.avatar)}];
    useSpellings(()=>({}),()=>new Map([['coco',{alias:'Coco',name}]]));
    t.after(()=>useSpellings(()=>({})));
    x.post('Coco, Piers, Dale and Noor arrive. Quin follows.');
    for (const who of names.slice(1)) amend(x.data,x.at(),{name:who,field:'ties',value:'crew'});
    assert.ok(amend(x.data,x.at(),{name:'Coco',field:'voice',value:'flat'}));
    assert.equal(x.profile().voice.value,'flat');assert.equal(x.rows().size,names.length);
    const pass=gapPass(x);assert.equal(Object.keys(pass.request.gaps).length,3);
    assert.ok(!pass.request.gaps[name].includes('voice'));
    assert.match(x.director(),/Coco/);assert.match(x.writer().line,/Coco/);
});
