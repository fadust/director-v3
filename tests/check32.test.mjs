// The check on Send never holds a message back for good, whatever the connection does.
import test from 'node:test';
import assert from 'node:assert/strict';
import {installCheck,CHECK_LIMIT} from '../feedback.js';

test('26: a connection that never answers and ignores the stop still lets the message go',async t=>{
    t.mock.timers.enable({apis:['setTimeout']});
    let click,sent=0,asked='';
    const box={value:'I burn the letter.',focus(){}}, d={enabled:true,checkDraft:true};
    const button={title:'Send',classList:{add(){},remove(){}},click(){click(event());}};
    const event=()=>{const e={stopped:false,target:{closest:()=>button},preventDefault(){},stopImmediatePropagation(){e.stopped=true;}};queueMicrotask(()=>{if(!e.stopped)sent++;});return e;};
    globalThis.document={addEventListener:(name,fn)=>{if(name==='click')click=fn;},querySelector:s=>s==='#send_textarea'?box:s==='#send_but'?button:null};
    globalThis.window={confirm:text=>{asked=text;return true;}};
    installCheck(()=>({chat:[],chatMetadata:{story_director_v3:d}}),()=>({available:true,scope:'a',at:'0'}),()=>new Promise(()=>{}),()=>{});
    button.click();button.click();
    await new Promise(setImmediate);assert.equal(sent,0);
    t.mock.timers.tick(CHECK_LIMIT);
    for(let i=0;i<5;i++)await new Promise(setImmediate);
    assert.match(asked,/within 60 seconds/);assert.equal(sent,1);
    delete globalThis.document;delete globalThis.window;
});
