// What people know about the player and where they are: from BaiBai Book, open to edits.
import test from 'node:test';
import assert from 'node:assert/strict';
import {host} from './host.mjs';
import {known,amendKnown,fitting,apart} from '../known.js';

const plan=JSON.stringify({theme:'Supper',question:'',scene:'The inn is busy.',cast:[],world:[],plans:[{title:'Wren wants her wages',opening:'She asks.',release:'',basis:'Three weeks unpaid.'}],
    offstage:[],reviewAfter:2,participants:[],wants:{Wren:'her wages'},owed:[]});
const leaf=(id,knowledge,o={})=>({swipe_id:0,...o.m,extra:{bbs_leaf:{id,swipe:0,...o.leaf,delta:{knowledge}},...o.extra}});
const add=(subject,text)=>({op:'add',subject,text});
const pos={persona:{name:'Rowan'}}, names=['Agnes Holt','Wren'];
const ask=(chat,data={},list=names)=>known({chat,getCurrentChatId:()=>'chat'},pos,data,list);
const withBook=async(snapshot,go)=>{globalThis.STBaiBaiBook={getSnapshot:()=>snapshot,getHistory:({before})=>({before,text:'',chat:{id:'chat'},coverage:{missingAiFloors:[]}})};try{return await go();}finally{delete globalThis.STBaiBaiBook;}};

test('the notes are played back the way the Book does it',()=>{
    const chat=[leaf('a',[add('Agnes','Heard the protagonist say he owns the inn.'),add('Agnes','heard the protagonist say he owns the inn'),add('Wren','Saw the protagonist\'s ledger.')]),
        {is_user:true,mes:'x'},
        leaf('b',[{op:'update',id:'know:a#0',text:'Knows Rowan sold the inn.'},{op:'remove',id:'know:a#2'},add('Agnes','Heard a cart.'),{op:'remove',id:'nothing'},null,{op:'add',subject:'Agnes'}]),
        leaf('c',[add('Wren','From a page no longer shown.')],{m:{swipe_id:1}}),leaf('d',[add('Wren','From an aside.')],{extra:{bbs_omit:true}}),leaf('e',[add('Stranger','Nobody listed.')])];
    assert.deepEqual(ask(chat.slice(0,1)).people.get('Agnes Holt').knows,['Heard Rowan say he owns the inn.']);
    assert.deepEqual(ask(chat.slice(0,1)).people.get('Wren').knows,["Saw Rowan's ledger."]);
    const now=ask(chat).people;
    assert.deepEqual(now.get('Agnes Holt').knows,['Knows Rowan sold the inn.','Heard a cart.']);
    assert.equal(now.get('Wren'),undefined);assert.equal(now.size,1);
    assert.equal(ask(chat,{},['Agnes Holt','Agnes Reed']).people.size,0,'a name that fits two is nobody’s');
});
test('edits lie on top: new notes still come, a line taken out stays out',()=>{
    const chat=[leaf('a',[add('Agnes','One.'),add('Agnes','Two.')])], data={}, c={chat,getCurrentChatId:()=>'chat'};
    const set=(field,value,name='Agnes Holt')=>amendKnown(c,pos,data,names,{name,field,value}), knows=()=>ask(chat,data).people.get('Agnes Holt').knows;
    assert.equal(set('knows','One.\nTwo.'),false,'nothing changed');
    assert.equal(set('knows','Two.\nWren hides the key.'),true);
    assert.deepEqual(knows(),['Two.','Wren hides the key.']);
    chat.push(leaf('b',[add('Agnes','Three.'),add('Agnes','one')]));
    assert.deepEqual(knows(),['Two.','Three.','Wren hides the key.'],'also when the Book writes it again');
    chat.push(leaf('c',[add('Agnes','Wren hides the key.')]));
    assert.equal(knows().filter(t=>/key/.test(t)).length,1);
    assert.equal(set('knows','One.\nTwo.\nThree.\nWren hides the key.'),true);
    assert.ok(knows().includes('One.'),'put back');
    assert.equal(set('knows','x','Nobody'),false);assert.equal(set('core','x'),false);
    set('knows','<b>{{user}}</b> [x]');assert.doesNotMatch(knows().join(),/[<>{}\[\]]/);
});
test('a place set by hand holds until the Book sees them elsewhere',async()=>{
    const snap={chat:{id:'chat'},state:{location:'The Lantern Inn, taproom'},npcs:[{name:'Wren',location:'the mill'},{name:'Agnes',follow:true}]}, data={};
    const c={chat:[],getCurrentChatId:()=>'chat'}, where=()=>ask([],data).people.get('Wren').where;
    await withBook(snap,()=>{
        assert.equal(where(),'the mill');assert.equal(ask([]).people.get('Agnes Holt').where,'with Rowan');assert.equal(ask([]).place,'The Lantern Inn, taproom');
        amendKnown(c,pos,data,names,{name:'Wren',field:'where',value:'her sister’s farm'});assert.equal(where(),'her sister’s farm');
        amendKnown(c,pos,data,names,{name:'Wren',field:'where',value:'the mill'});assert.equal(data.known.Wren.where,undefined);
        amendKnown(c,pos,data,names,{name:'Wren',field:'where',value:''});assert.equal(where(),'');
        snap.npcs[0].location='the market';assert.equal(where(),'the market');
        snap.chat.id='another';assert.equal(ask([]).people.size,0,'never from another chat');
    });
    assert.equal(apart({where:'the taproom of The Lantern Inn'},'The Lantern Inn'),'');assert.equal(apart({where:'with Rowan'},'x'),'');assert.equal(apart({where:'the mill'},''),'the mill');
});
test('what fits the moment is picked before what is merely new',()=>{
    const p={knows:['Saw Rowan hide the ledger under the floor.',...Array.from({length:12},(_,i)=>'Small matter '+i+'.')]};
    const got=fitting(p,'The reader asks for the ledger.',300);
    assert.equal(got.length,4);assert.match(got[0],/ledger/);assert.match(got.at(-1),/matter 11/);
    assert.ok(fitting({knows:['word '.repeat(60)]},'',130).join('').length<=150);
    assert.deepEqual(fitting({knows:['x'.repeat(20)]},'',10),[]);
});
test('the Director is told, the cast hears only what the player added, and the card shows it',async()=>{
    const log=[], snap={chat:{id:'chat'},state:{location:'The Copper Kettle'},npcs:[{name:'Wren',location:'the mill, a day north'},{name:'Agnes',location:'The Copper Kettle'}]};
    await withBook(snap,async()=>{
        const h=await host({characters:[{name:'The Copper Kettle',description:'Agnes Holt runs the inn. Wren is her barmaid.'}],director:m=>{
            const s=m[0].content;
            if(/PROFILES\nRead/.test(s))return JSON.stringify({people:[{name:'Agnes Holt',gender:'woman',core:'blunt'},{name:'Wren',gender:'woman',core:'proud'}]});
            if(/PROFILES|LOREBOOK/.test(s.slice(0,40)))return '{"people":[],"entries":[],"changes":[]}';
            log.push(m);return plan;
        },speaker:()=>'Agnes laughs and wipes the bar.'});
        snap.chat.id=globalThis.SillyTavern?.getContext?.().getCurrentChatId?.()??snap.chat.id;
        await h.on();await h.say('Hi.');await h.settle();
        assert.doesNotMatch(log[0][0].content,/knows in people/,'no rule without notes');
        h.state.chat.at(-1).extra={...h.state.chat.at(-1).extra,bbs_leaf:{id:'z',swipe:h.state.chat.at(-1).swipe_id??0,delta:{knowledge:[add('Agnes','Heard the protagonist owes Wren wages.')]}}};
        await h.action('know',{name:'Agnes Holt',field:'knows',value:'Heard Guest owes Wren wages.\nWren took the cellar key.'});
        await h.say('And?');await h.settle();
        const [sys,user]=log.at(-1), q=JSON.parse(user.content), agnes=q.people.find(x=>x.startsWith('Agnes')), wren=q.people.find(x=>x.startsWith('Wren'));
        assert.match(sys.content,/knows in people is/);
        assert.match(agnes,/knows: .*owes Wren wages.*cellar key/);assert.doesNotMatch(agnes,/ · at:/);
        assert.match(wren,/ · at: the mill, a day north/);assert.match(sys.content,/journey that fits/);assert.equal(q.place,'The Copper Kettle');
        const sent=JSON.stringify(h.log.prompts.at(-1));
        assert.match(sent,/knows: Wren took the cellar key/);assert.doesNotMatch(sent,/knows:[^|]*owes Wren wages/);
        const p=h.view().people().find(x=>x.name==='Wren');assert.equal(p.where,'the mill, a day north');assert.deepEqual(p.knows,[]);
    });
});
