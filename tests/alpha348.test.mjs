// All scenes are fictional. Run from the extension root.
import test from 'node:test';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const load=name=>import(pathToFileURL(process.cwd()+'/'+name+'.js'));
const {parsePlan,planMessages,overnight}=await load('agent');
const {holdPreview,reading,direction}=await load('story');
const {applyChronicle}=await load('chronicle');
const {emptyLore}=await load('book');
const proof='The ferry office opens for evening service.';
const later='When evening service begins, a courier brings news of the missing deposit.';
const input={activity:4,answered:true,storyTime:'620/5/2 07:01',speakers:['Yard'],scene:[{name:'Yard',id:9,text:proof}]};
const read=(cue,options={})=>parsePlan(JSON.stringify({theme:'Late boat',scene:proof,evidence:proof,speaker:'Yard',cue,approach:'initiative',plans:[{title:'Mail',opening:later}],
 move:{kind:'event',because:'A letter has arrived.',changes:'The deposit is in doubt.'}}),{...input,...options});
test('A later opening remains in the plan. News, a player jump and an unknown clock are allowed.',()=>{
 const held=read(later);
 assert(!held.cue);assert.equal(held.plans[0].opening,later);
 for(const opts of [{storyTime:''},{storyTime:'620/5/2 18:15'},{playerIntent:'I work until evening service.'}])assert(read(later,opts).cue);
 for(const cue of ['At noon, the ferry leaves. A clerk needs the signature now.','The clerk reports a letter due tonight.'])assert(read(cue).cue);
});
test('Returning to a named place leaves the preview behind. Quoted trips and moving over to a person are still play.',()=>{
 const line=mes=>({chat:[{is_user:true,mes}]});
 const holds=mes=>holdPreview(line(mes),{afterReply:true,state:{}});
 assert(holds('“All right.” I match Jan’s pace back to the Quay.'));
 for(const mes of ['I go back to Jan at the desk.','I walk back to the counter.','"We walk back to the Quay tomorrow."'])assert(!holds(mes));
 assert.equal(direction(line('I head back to the Quay.')),'play');
});
test('A long dated break invites review without deciding it. A brief midnight crossing does not.',()=>{
 assert(overnight('620/5/2 21:00','620/5/3 05:00'));
 for(const pair of [['',''],['21:00','05:00'],['620/5/2 23:55','620/5/3 00:12'],['620/5/2 01:00','620/5/2 23:00']])assert(!overnight(...pair));
 const who='guest',before={who,keys:['old']},after={who,keys:['old','next']};
 const notes=['scene','repair','adopt'].map(mode=>({at:'old',mode,who,id:mode,text:mode}));
 const data={notes,receipts:[],messages:[],frames:[]};notes.push({who,at:'next',id:'end',text:'',mode:'scene'});
 assert(!reading(data,after).note.scene);assert(reading(data,after).note.repair);assert.match(reading(data,after).note.said,/standing/);assert(reading(data,before).note.scene);
});
test('A played encounter in the omitted middle is visible in the same space. Private thoughts cannot become passages.',()=>{
 const moment='Veda asks Milo about the ferry deposit.';
 const text='Rain falls on the yard. '.repeat(44)+'*She thought nobody would find her secret.* '+moment.repeat(5)+'The lamp burns low. '.repeat(62);
 const scene=[{id:4,text},{user:true,id:5,text:'I keep working.'},{id:6,text:'Milo returns.'}];
 const packet=o=>JSON.parse(planMessages({scene,openOffer:{cue:moment,playedIn:4},...o})[1].content);
 const take=packet({}),shown=Object.values(take.scene[0].passages).join('');
 assert(shown.length<=720);assert(shown.includes(moment));assert(!shown.includes('secret'));
 assert.equal(take.openOffer.playerAnswer,'I keep working.');assert(!packet({viewFrom:5}).scene.some(m=>m.id===4));
});
test('Lore diagnostics distinguish empty replies, bad proof, stale edits, protected entries and pending choices.',()=>{
 const run=(changes,extra={})=>{
  const report={},book={entries:{0:{uid:0,comment:'Pier',content:'Closed for repairs.'}}},lore=emptyLore('Pier','x','guest');
  const done=applyChronicle({chat:[{mes:proof}]},{at:'1',keys:['0','1']},lore,book,JSON.stringify({changes}),{id:()=>1,report,...extra});
  return {report,done,lore};
 };
 const edit={op:'edit',entry:0,find:'Closed for repairs.',put:proof,proof};
 assert.deepEqual(run([]).report,{});assert.equal(run([edit]).done.length,1);
 const x=run([{...edit,proof:'The ferry … service.'},{...edit,find:'Not there'},{...edit,entry:22},{...edit,sure:false}]);
 assert.equal(x.done.length,0);assert.equal(x.lore.asks.length,1);assert.equal(Object.keys(x.report).length,4);
 assert.equal(run([edit],{personal:new Set([0])}).done.length,0);
});
