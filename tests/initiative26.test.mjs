import assert from 'node:assert/strict';
import test from 'node:test';
import {planMessages,parsePlan} from '../agent.js';
import {position,record,remember,pacingPrompt,turnBoundary,evidence} from '../story.js';
const state={theme:'Trust',question:'Whose order?',scene:'Bakery',cast:[],world:[],plans:[],offstage:[],approach:'initiative',pace:'space',speaker:'Mara',cue:'Mara offers Theo the till to test his accuracy'};
const packet=input=>JSON.parse(planMessages(input)[1].content);
const joined=m=>Object.values(m.passages).join('');
const read=(input,keys)=>parsePlan(JSON.stringify({...state,cast:keys}),input);

test('short turn leaves room for the actual choice in the middle of a long cast reply',()=>{
 const scene=Array.from({length:8},(_,id)=>({id,text:'Old. '.repeat(250)}));
 const last='Mara stacks fresh bread. '.repeat(43)+'She writes one heading. '+'Theo makes a note by the door. '.repeat(38);
 scene.push({id:8,text:'I step aside.',user:true},{id:9,text:last});
 const messages=packet({scene}).scene;
 assert.equal(joined(messages.at(-1)),last.trim());
 assert.ok(messages.map(joined).join('').length<=8*720+3400);
 assert.equal(joined(messages.at(-2)),scene.at(-2).text);
});
test('gaps in long messages never become quoted evidence',()=>{
 const input={scene:[{id:5,name:'Mara',text:'f'.repeat(6200)}]};
 const text=joined(packet(input).scene[0]);
 assert.ok(text.includes(' … '));
 const x=read(input,['P1']);
 assert.deepEqual(x.cast,[]);assert.deepEqual(x.unverified,['P1']);
});
test('empty lines do not get their own evidence ID and real dialogue survives',()=>{
 const text='Mara opens the till.\n\n\nTheo counts the coins.\n\n';
 const input={scene:[{id:0,name:'Theo',text}]};
 const m=packet(input).scene[0];
 assert.equal(joined(m),text.trim());
 assert.deepEqual(Object.keys(m.passages),['P1','P2']);
 assert.deepEqual(read(input,['P2']).cast,['Theo counts the coins.']);
});
test('a marked thought remains private even if a model offers its exact text as public evidence',()=>{
 const input={cards:[{name:'Mara & Theo',description:'Put internal thoughts in `backticks`.'}],scene:[{id:0,name:'Mara & Theo',text:'Mara: "It balances."\n\nTheo: `She hides the other key.`\n\nHe shuts the drawer.'}]};
 const m=packet(input).scene[0];
 assert.match(m.privateThoughts[0],/other key/);
 assert.doesNotMatch(joined(m),/other key/);
 const x=read(input,['She hides the other key.']);
 assert.deepEqual(x.unverified,['She hides the other key.']);
 assert.deepEqual(x.cast,[]);
 assert.doesNotMatch(joined(packet({...input,cards:[]}).scene[0]),/other key/);
 assert.match(packet({...input,cards:[]}).scene[0].privateThoughts[0],/other key/);
 assert.equal(packet({...input,viewFrom:1}).scene.length,0);
});
test('a marked Book warning never becomes a played event or displaces a real reply',()=>{
 const chat=[{name:'Theo',mes:'I shut the till.',extra:{bbs_omit:true}},
  {name:'BaiBai Book',mes:'Blocked. Missing summaries.',extra:{bbs_internal_notice:'backlog',bbs_omit:true}},
  {name:'Guest',is_user:true,mes:'Let me help.'}];
 const {scene}=evidence({chat},{people:[]},null,[]);
 assert.deepEqual(scene.map(x=>x.id),[0,2]);
 assert.equal(scene[0].text,'I shut the till.');
});
test('chosen experience does not leak to the speaker or replace quiet and Watch instructions',()=>{
 const c={chatMetadata:{},characters:[{name:'Mara',avatar:'x'}],characterId:0,name1:'Guest',chatId:'Shop',chat:[{name:'Mara',mes:'One loaf left.'}]};
 const data=record(c);data.enabled=true;data.experience={id:'test',theme:'A private surprise'};
 const p=position(c);
 remember(data,p,{id:'test',basis:p.basis,state,afterReply:true});
 c.chat.push({is_user:true,name:'Guest',mes:'I step aside.'});
 const msg=pacingPrompt(c,position(c),data,data.frames[0])+turnBoundary(c,'normal',false);
 assert.doesNotMatch(msg,/private surprise/i);assert.match(msg,/recap/);
 assert.match(turnBoundary(c,'normal',true),/silent response/);
 assert.match(turnBoundary(c,'watch',false),/Only non-player/);
});
