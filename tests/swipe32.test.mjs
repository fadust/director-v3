import assert from 'node:assert/strict';
import test from 'node:test';
import {steadySwipes} from '../swipe.js';

// A page of older messages above one last reply, with the scrolling rules of a browser.
function page({above:older=2000,reply=900,view=700,scroll}) {
    const above=()=>typeof older==='function' ? older() : older;
    const el={text:'The old reply.',content:reply,style:{minHeight:''},// A message with a least height of its own is squeezed to it, unless it may not shrink.
        get offsetHeight(){const least=parseFloat(this.style.minHeight);return !least ? this.content : this.style.flexShrink==='0' ? Math.max(this.content,least) : least;},
        querySelector:()=>({textContent:el.text}),getBoundingClientRect:()=>({top:above()-chat.scrollTop})};
    let at=0;
    const chat={clientHeight:view,querySelector:()=>el,getBoundingClientRect:()=>({top:0}),get scrollHeight(){return above()+el.offsetHeight;},
        get scrollTop(){return at=Math.min(at,Math.max(0,this.scrollHeight-view));},set scrollTop(v){at=Math.max(0,Math.min(v,this.scrollHeight-view));}};
    chat.scrollTop=scroll??1e9;
    const empty=()=>{el.text='...';el.content=110;void chat.scrollTop;};
    let late;const steady=steadySwipes(chat,{later:fn=>{late=fn;},cancel:()=>{late=undefined;}});
    return {el,chat,empty,steady,later:()=>late?.(),bottom:()=>{chat.scrollTop=1e9;return chat.scrollTop;}};
}
test('A new swipe shows its start and no older messages, and scrolling to the bottom moves nothing',async ()=>{
    const p=page({});assert.equal(p.chat.scrollTop,2200);
    p.steady.look();p.empty();assert.equal(p.chat.scrollTop,1410,'what SillyTavern does by itself');
    await p.steady.hold();
    assert.equal(p.chat.scrollTop,2000,'the reply starts at the top of the view');assert.equal(p.bottom(),2000);
    p.el.content=500;assert.equal(p.bottom(),2000,'text comes in and nothing moves');
    p.el.content=1000;assert.equal(p.bottom(),2300,'once it fills the view the page follows as always');
});
test('A reply whose start is in view does not move at all',async ()=>{
    for (const [reply,scroll] of [[400],[900,1800]]) {
        const p=page({reply,scroll}), was=p.chat.scrollTop;
        p.steady.look();p.empty();await p.steady.hold();
        assert.equal(p.chat.scrollTop,was);assert.equal(p.bottom(),was);
    }
});
test('A saved swipe keeps the page still until its picture is there',async ()=>{
    const swap=async (o,first,then)=>{const p=page(o);p.steady.look();p.el.content=first;void p.chat.scrollTop;await p.steady.hold();const at=p.chat.scrollTop;p.el.content=then;p.later();return [p,at];};
    let [p,at]=await swap({},300,900);assert.equal(at,2200);assert.equal(p.chat.scrollTop,2200,'same size, nothing moved');assert.equal(p.el.style.minHeight,'');
    [p]=await swap({},300,1200);assert.equal(p.chat.scrollTop,2500,'who was at the bottom stays there, with the arrows in view');
    [p]=await swap({},300,500);assert.equal(p.chat.scrollTop,1800);
    [p]=await swap({scroll:1500},300,1200);assert.equal(p.chat.scrollTop,1500,'who reads higher up is left alone');
});
test('A page nobody touched is left alone, and the room goes when the story goes on',async ()=>{
    const untouched=page({});untouched.empty();await untouched.steady.hold();assert.equal(untouched.el.style.minHeight,'');
    const p=page({});p.steady.look();p.empty();await p.steady.hold();assert.notEqual(p.el.style.minHeight,'');
    p.steady.free();assert.equal(p.el.style.minHeight,'');assert.equal(p.el.style.flexShrink,'');
});
test('Styles kept in the newest message may leave with its text: the page is measured once they are back',async ()=>{
    // Without its styles every older message is shorter, until the other extension puts them back.
    let styled=true;const p=page({above:()=>styled ? 60000 : 48000});assert.equal(p.chat.scrollTop,60200);
    p.steady.look();styled=false;p.empty();Promise.resolve().then(()=>{styled=true;});
    await p.steady.hold();
    assert.equal(p.chat.scrollTop,60000,'the start of the new reply, not an older message');assert.equal(p.bottom(),60000);
});
