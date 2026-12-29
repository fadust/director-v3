// Connections of the Director's own. SillyTavern's server passes the request on, so
// the browser blocks nothing and no SillyTavern connection, preset or key is involved.
const GENERATE='/api/backends/chat-completions/generate', STATUS='/api/backends/chat-completions/status';
export const EFFORTS=['','none','minimal','low','medium','high','xhigh','max'];
export const PREFIX='channel:';
export const blank=()=>({id:'',name:'New channel',url:'',key:'',model:'',temperature:1,maxTokens:16384,timeout:300,stream:true,effort:'',exclude:''});

const number=(value,low,high,fallback)=>value!=='' && Number.isFinite(Number(value)) ? Math.min(high,Math.max(low,Number(value))) : fallback;
const line=(value,max)=>String(value??'').replace(/[\r\n]+/g,' ').trim().slice(0,max);
export function tidy(raw) {
    const start=blank();
    return {id:line(raw?.id,60),name:line(raw?.name,60)||start.name,url:line(raw?.url,500),key:line(raw?.key,2000),model:line(raw?.model,200),
        temperature:number(raw?.temperature,0,2,start.temperature),maxTokens:Math.round(number(raw?.maxTokens,256,200000,start.maxTokens)),
        timeout:Math.round(number(raw?.timeout,10,1800,start.timeout)),stream:!!raw?.stream,effort:EFFORTS.includes(raw?.effort)?raw.effort:'',
        exclude:line(raw?.exclude,300)};
}
/** The channel a connection setting points to. */
export const channelOf=(settings,value)=>String(value??'').startsWith(PREFIX) ? settings.channels?.find(x=>PREFIX+x.id===value) : undefined;
/** A whole endpoint is shortened to its base. A bare address gets /v1. Any other path stays. */
export function baseUrl(text) {
    let url;
    try {url=new URL(String(text??'').trim());} catch {throw Error('Enter the full API URL, such as https://api.example.com/v1.');}
    if (!/^https?:$/.test(url.protocol)) throw Error('The API URL must start with https:// or http://.');
    if (url.search || url.hash || url.username || url.password) throw Error('Enter the API URL without a key, ? or #. The key has a field of its own.');
    const path=url.pathname.replace(/\/+$/,'').replace(/\/chat\/completions$/i,'').replace(/\/models$/i,'');
    return url.origin+(path || '/v1');
}
const excluded=ch=>new Set(ch.exclude.split(',').map(x=>x.trim()).filter(Boolean));
/** Custom is the one source that takes any model and any effort. Its key goes into the
    header, also when it is empty, or SillyTavern would send the key of its own Custom
    connection to this address. These fields are read as YAML, and JSON is valid YAML. */
const route=(ch,url)=>({chat_completion_source:'custom',custom_url:url,custom_include_headers:JSON.stringify({Authorization:'Bearer '+ch.key})});
export function body(ch,messages,url=baseUrl(ch.url)) {
    const skip=excluded(ch), values={temperature:ch.temperature,max_tokens:ch.maxTokens};
    for (const k of Object.keys(values)) if (skip.has(k)) delete values[k];
    return {...route(ch,url),model:ch.model,messages,stream:ch.stream,...values,
        ...(ch.effort && !skip.has('reasoning_effort') ? {custom_include_body:JSON.stringify({reasoning_effort:ch.effort})} : {}),
        // Tells helpers that rewrite requests to leave this one alone. It is never passed on.
        tool_choice:'none'};
}
const hide=(text,key)=>key.length>3 ? String(text).split(key).join('•••') : String(text);
const PHRASES={unauthorized:401,forbidden:403,'not found':404,'method not allowed':405,'too many requests':429};
function problem(ch,detail,status) {
    const text=hide(typeof detail==='string' ? detail : detail?.message ?? '',ch.key).replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,140), low=text.toLowerCase();
    const code=Number(status) || PHRASES[low];
    const why=code===401||code===403 ? 'The API refused the key.' : code===404||code===405 ? 'The address or the model was not found.' :
        code===429 ? 'The API is busy or its limit is reached.' : 'The API answered with an error.';
    return Object.assign(Error('Director channel “'+ch.name+'” · '+why+(text && !PHRASES[low] ? ' '+text : '')),{code});
}
async function post(c,ch,path,payload,signal) {
    let response;
    try {response=await fetch(path,{method:'POST',headers:c.getRequestHeaders(),cache:'no-cache',body:JSON.stringify(payload),signal});}
    catch (e) {if (signal?.aborted) throw e;throw problem(ch,'SillyTavern could not be reached.');}
    if (!response.ok) {
        const text=await response.text().catch(()=>'');
        let detail=text;
        try {detail=JSON.parse(text).error ?? text;} catch {/* Not every error is JSON. */}
        throw problem(ch,detail,response.status);
    }
    return response;
}
function whole(ch,data) {
    // SillyTavern can report an error of the API with status 200.
    if (data?.error) throw problem(ch,data.error,data.quota_error?429:data.error.status);
    const choice=data?.choices?.[0], content=choice?.message?.content ?? choice?.text ?? '';
    return {text:Array.isArray(content) ? content.map(x=>x?.text??'').join('') : content,end:choice?.finish_reason};
}
async function streamed(ch,response) {
    const reader=response.body.getReader(), decoder=new TextDecoder();
    let rest='', text='', end='', plain='';
    const take=row=>{
        if (!row.startsWith('data:')) {plain+=row+'\n';return;}
        let part;
        try {part=JSON.parse(row.slice(5));} catch {return;}
        if (part.error) throw problem(ch,part.error,part.error.code);
        const choice=part.choices?.[0], piece=choice?.delta?.content ?? choice?.message?.content ?? choice?.text;
        if (typeof piece==='string') text+=piece;
        end=choice?.finish_reason || end;
    };
    for (;;) {
        const {done,value}=await reader.read();
        rest+=done ? decoder.decode() : decoder.decode(value,{stream:true});
        const rows=rest.split(/\r?\n/);
        rest=done ? '' : rows.pop();
        rows.forEach(row=>take(row.trim()));
        if (!done) continue;
        // Some answer in one piece although a stream was asked for.
        if (!text && plain.trim().startsWith('{')) {let data;try {data=JSON.parse(plain);} catch {return {text,end};}return whole(ch,data);}
        return {text,end};
    }
}
async function once(c,ch,messages,signal,url) {
    const response=await post(c,ch,GENERATE,body(ch,messages,url),signal);
    const {text,end}=ch.stream ? await streamed(ch,response) : whole(ch,await response.json());
    if (!text?.trim()) throw Error('Director channel “'+ch.name+'” · '+(end==='length' ?
        'It used all its tokens on thinking and had none left to answer. Raise Max token.' : 'The answer was empty.'));
    return text;
}
export function send(c,ch,messages,signal) {
    if (!ch.model) throw Error('Director channel “'+ch.name+'” · Choose a model first.');
    return once(c,ch,messages,signal,baseUrl(ch.url));
}
/** A short real request. When the address is wrong only by its /v1, the right one is returned. */
export async function check(c,ch,signal) {
    const url=baseUrl(ch.url), ask=[{role:'user',content:'Reply with the two letters ok.'}];
    if (!ch.model) throw Error('Choose a model first.');
    try {return {reply:(await once(c,ch,ask,signal,url)).trim().slice(0,40),url};}
    catch (e) {
        if (e.code!==404 && e.code!==405) throw e;
        const other=/\/v1$/i.test(url) ? url.slice(0,-3) : url+'/v1';
        // If neither works, the first answer names the real problem.
        try {return {reply:(await once(c,ch,ask,signal,other)).trim().slice(0,40),url:other};} catch {throw e;}
    }
}
export async function models(c,ch,signal) {
    const data=await (await post(c,ch,STATUS,route(ch,baseUrl(ch.url)),signal)).json();
    const list=(Array.isArray(data) ? data : data?.data ?? data?.models ?? []);
    const names=Array.isArray(list) ? [...new Set(list.map(m=>typeof m==='string' ? m : m?.id).filter(x=>typeof x==='string' && x))].sort() : [];
    if (!names.length) throw data?.error ? problem(ch,data.message ?? '') : Error('This API gave no list. Type the model’s name yourself.');
    return names.slice(0,2000);
}
