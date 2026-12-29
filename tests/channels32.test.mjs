// Channels of the Director's own: what is sent, what comes back, and that a key never leaks.
import test from 'node:test';
import assert from 'node:assert/strict';
import {baseUrl,blank,body,check,models,send,tidy} from '../channels.js';
import {host} from './host.mjs';

const KEY='sk-test: #1 {x}', ch=(o={})=>tidy({...blank(),id:'a',name:'Mine',url:'https://api.example.com/v1',key:KEY,model:'m',...o});
const c={getRequestHeaders:()=>({})}, ask=[{role:'user',content:'Hi'}];
const reply=(content,o={})=>new Response(JSON.stringify({choices:[{message:{content},...o}]}),{headers:{'content-type':'application/json'}});
const events=(rows,size=7)=>new Response(new ReadableStream({start(s){const all=new TextEncoder().encode(rows.join('\n\n')+'\n\n');for(let i=0;i<all.length;i+=size)s.enqueue(all.slice(i,i+size));s.close();}}),{headers:{'content-type':'text/event-stream'}});
/** Answers each request in turn and keeps what was sent. */
function api(...answers) {
    const sent=[];
    globalThis.fetch=async(url,{body,signal})=>{sent.push({url,...JSON.parse(body)});const a=answers[Math.min(sent.length,answers.length)-1];return typeof a==='function'?a(signal):a;};
    return sent;
}
test('addresses are read the way people paste them',()=>{
    for(const [from,to] of [['https://api.example.com','https://api.example.com/v1'],['https://api.example.com/v1/','https://api.example.com/v1'],
        ['https://x.io/v2/coding/chat/completions','https://x.io/v2/coding'],[' http://127.0.0.1:5000/v1/models ','http://127.0.0.1:5000/v1']])assert.equal(baseUrl(from),to);
    for(const bad of ['','api.example.com','ftp://x.io','https://x.io/v1?key=1','https://me:pw@x.io'])assert.throws(()=>baseUrl(bad));
});
test('a request holds only what the channel says, and always its own key',()=>{
    const b=body(ch({effort:'max',temperature:.7}),ask);
    assert.equal(b.chat_completion_source,'custom');assert.equal(b.custom_url,'https://api.example.com/v1');
    assert.deepEqual(JSON.parse(b.custom_include_headers),{Authorization:'Bearer '+KEY});
    assert.deepEqual(JSON.parse(b.custom_include_body),{reasoning_effort:'max'});
    assert.deepEqual([b.model,b.temperature,b.max_tokens,b.stream],['m',.7,16384,true]);
    // Without a key SillyTavern would fall back to the one of its own Custom connection.
    assert.deepEqual(JSON.parse(body(ch({key:''}),ask).custom_include_headers),{Authorization:'Bearer '});
    const bare=body(ch({exclude:' temperature, max_tokens,reasoning_effort,custom_url',effort:'high'}),ask);
    assert.ok(!('temperature' in bare)&&!('max_tokens' in bare)&&!('custom_include_body' in bare));
    assert.equal(bare.custom_url,'https://api.example.com/v1','the address cannot be excluded');
    assert.ok(!('custom_include_body' in body(ch(),ask)),'auto sends no effort');
});
test('streamed and whole answers are both read, without the thinking',async()=>{
    api(events([': ping','data: {"choices":[{"delta":{"reasoning_content":"hm"}}]}','data: {"choices":[{"delta":{"content":"Café "}}]}','data: {"choices":[{"delta":{"content":"– open"},"finish_reason":"stop"}]}','data: [DONE]']),
        reply('whole'),reply([{type:'text',text:'parts'}]));
    assert.equal(await send(c,ch(),ask),'Café – open');
    assert.equal(await send(c,ch(),ask),'whole','an API that ignores streaming');
    assert.equal(await send(c,ch({stream:false}),ask),'parts');
});
test('errors say what to do and never show the key',async()=>{
    const fails=async(answer,o)=>{api(answer);try{await send(c,ch(o),ask);}catch(e){assert.ok(!e.message.includes(KEY),e.message);return e.message;}assert.fail('no error');};
    const json=(o,status=200)=>new Response(JSON.stringify(o),{status,headers:{'content-type':'application/json'}});
    assert.match(await fails(json({error:{message:'Unauthorized'}})),/^Director channel “Mine” · The API refused the key\.$/);
    assert.match(await fails(json({error:{message:'Not Found'}})),/address or the model/);
    assert.match(await fails(json({error:{message:'Bad key '+KEY}},401)),/refused the key\. Bad key •••/);
    assert.match(await fails(json({error:{message:'x'},quota_error:true})),/limit is reached/);
    assert.match(await fails(events(['data: {"error":{"message":"model overloaded"}}'])),/model overloaded/);
    assert.match(await fails(reply('',{finish_reason:'length'})),/Raise Max token/);
    assert.match(await fails(reply('')),/empty/);
    await assert.rejects(async()=>send(c,ch({model:''}),ask),/Choose a model/);
});
test('a test repairs a missing /v1, and models can be listed',async()=>{
    const wrong=()=>new Response('{"error":{"message":"Not Found"}}',{headers:{'content-type':'application/json'}});
    let sent=api(wrong(),reply('ok'));
    assert.deepEqual(await check(c,ch({url:'https://x.io/api'})),{reply:'ok',url:'https://x.io/api/v1'});
    assert.deepEqual(sent.map(s=>s.custom_url),['https://x.io/api','https://x.io/api/v1']);
    sent=api(new Response('{"error":{"message":"Unauthorized"}}',{headers:{'content-type':'application/json'}}));
    await assert.rejects(check(c,ch()),/refused the key/);assert.equal(sent.length,1,'no second try for a wrong key');
    sent=api(new Response('{"data":[{"id":"b"},{"id":"a"},{"id":"b"}]}'));
    assert.deepEqual(await models(c,ch({model:''})),['a','b']);
    assert.match(sent[0].url,/status$/);
    api(new Response('{"data":[]}'));await assert.rejects(models(c,ch()),/Type the model/);
});
const plan=JSON.stringify({theme:'Tides',question:'',scene:'The steps.',cast:[],world:[],offstage:[],plans:[],participants:[],wants:{},reviewAfter:9});
async function begin() {
    globalThis.toastr={info(){}};
    const viaST=[], h=await host({characters:[{name:'Mira',description:'x'}],speaker:()=>'She nods.',director:m=>{viaST.push(m[0].content.slice(0,32));return /PLAN/.test(m[0].content.slice(0,40))?plan:'{"people":[],"conflicts":[],"changes":[],"entries":[]}';}});
    const files=globalThis.fetch, own=[];
    globalThis.fetch=async(url,o)=>{
        if(!url.includes('chat-completions'))return files(url,o);
        const b=JSON.parse(o.body);own.push(b);
        return reply(/PLAN/.test(b.messages[0].content.slice(0,40))?plan:'{"people":[],"conflicts":[],"changes":[],"entries":[]}');
    };
    return {h,viaST,own};
}
test('the Director and the background each use the connection they were given',async()=>{
    const {h,viaST,own}=await begin(), pause=()=>new Promise(r=>setTimeout(r,60));
    await h.action('channel',{do:'save',channel:ch({id:''})});
    const [saved]=h.view().channels;
    assert.ok(saved.id&&saved.key===KEY);
    await h.action('background','channel:'+saved.id);
    await h.on();await h.say('Hi.');await pause();
    assert.ok(viaST.some(s=>/PLAN/.test(s))&&!viaST.some(s=>/PROFILES/.test(s)),'reviews stay on the SillyTavern profile');
    assert.ok(own.length&&own.every(b=>!/PLAN/.test(b.messages[0].content.slice(0,40))));
    const before=viaST.length;
    await h.action('profile','channel:'+saved.id);await h.action('prepare');await h.settle();await pause();
    assert.equal(viaST.length,before,'nothing goes through SillyTavern now');
    assert.ok(own.some(b=>/PLAN/.test(b.messages[0].content.slice(0,40))));
    assert.ok(!JSON.stringify(h.state.chatMetadata).includes('sk-test'),'a chat never holds the key');
    await h.action('channel',{do:'save',channel:{...saved,model:'n'}});
    assert.deepEqual(h.view().channels.map(x=>[x.id,x.model]),[[saved.id,'n']]);
    await h.action('channel',{do:'delete',channel:saved});
    assert.deepEqual([h.view().channels,h.view().profile,h.view().background],[[],'','']);
});
test('a failing channel is named, and the reply still comes',async()=>{
    const {h}=await begin();
    await h.action('channel',{do:'save',channel:ch({id:''})});
    await h.action('profile','channel:'+h.view().channels[0].id);
    const files=globalThis.fetch;
    globalThis.fetch=async(url,o)=>url.includes('chat-completions')?new Response('{"error":{"message":"Unauthorized"}}'):files(url,o);
    await h.on();
    assert.equal(await h.say('Hi.'),'She nods.');
    assert.match(h.view().error,/channel “Mine” · The API refused the key/);
});
