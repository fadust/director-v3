import {EXPERIENCE_MAX,GUIDE_MAX,GENRE_MAX,QUESTION_MAX} from './story.js';
import {ENTRY_MAX} from './book.js';
import {CHECK_LIMIT} from './feedback.js';
import {blank} from './channels.js';
import {OWN,GENDERS,READING} from './profiles.js';
import {KNOWS} from './known.js';
import {CHOICES,additions,join,refused} from './suggest.js';
const h = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const list = items => Array.isArray(items) && items.length ? '<ul>' + items.map(item => '<li>' + h(typeof item === 'string' ? item : JSON.stringify(item)) + '</li>').join('') + '</ul>' : '<p class="dv3-muted">Nothing here yet.</p>';
const localGet = (key, fallback = null) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const localSet = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} };

const options=(items,selected)=>Object.entries(items).map(([key,label])=>'<option value="'+h(key)+'" '+(key===selected?'selected':'')+'>'+h(label)+'</option>').join('');
function castPanel(v){
    return '<h3>Group presentation</h3><select data-setting="mode" aria-label="Presentation">'+options({auto:'Auto · unify with a narrator',individual:'Individual replies',unified:'Unified narrative'},v.mode)+'</select>'+
        '<p class="dv3-muted">Assign a world or narrator here. Keep the narrator unmuted. Use ST’s Swap character cards for large groups. Presence overrides last until you choose Auto.</p>'+
        (v.mode==='unified'&&!v.roster.some(m=>!m.muted&&['narrator','both'].includes(m.role))?'<p class="dv3-error">Assign an unmuted narrator first. Using individual replies.</p>':'');
}
// The role and presence of one group card, beside the people it plays.
function cardControls(m) {
    const types={character:'Character',world:'World only',narrator:'Narrator',both:'World + narrator'};
    const presence={auto:'Auto',present:'Present',away:'Away',remote:'Remote'};
    return (m.role==='character'&&m.suggest!=='character'?'<p>Suggested role · '+types[m.suggest]+'</p>':'')+
        '<div class="dv3-pair"><select aria-label="Role for '+h(m.name)+'" data-setting="role" data-avatar="'+h(m.id)+'">'+options(types,m.role)+'</select>'+
        '<select aria-label="Presence of '+h(m.name)+'" data-setting="presence" data-avatar="'+h(m.id)+'">'+options(presence,m.override)+'</select></div>'+
        (m.book?'<small>'+h(m.book)+'</small>':'');
}
// Both sides of a disagreement. The entry can hold secrets, so it waits for spoilers.
function conflictPart(p,reveal) {
    return '<div class="dv3-conflict" data-notice="'+h(p.key)+'"><p><strong>'+h(p.label)+'</strong>'+(reveal?' · '+h(p.reason):' · The lorebook says something else.')+'</p>'+
        '<p>Cast · '+h(p.cast)+'</p>'+
        (reveal?'<p>Lorebook · “'+h(p.quote)+'” <small class="dv3-muted">· '+h(p.entry)+'</small></p>'+
            (p.editable?'<label>Change the entry to</label><textarea rows="2" data-fixed>'+h(p.fixed||p.quote)+'</textarea>':''):'')+
        '<div class="dv3-actions">'+(reveal&&p.editable?'<button class="dv3-primary" data-choice="cast">Keep Cast, change entry</button> ':'')+
        (reveal&&p.lore?'<button data-choice="lore">Use lorebook · '+h(p.lore)+'</button> ':'')+'<button data-choice="fine">Both are fine</button></div></div>';
}
const LEVELS={always:'Always',named:'On a trigger word',stays:'',off:'Never'};
const levelText=(l,n)=>l==='stays'?'On a trigger word + '+(n||4)+' messages':LEVELS[l];
const levelPick=(attr,level,stay,levels=Object.keys(LEVELS))=>'<label class="dv3-level">Active in the story<select '+attr+'>'+levels.map(l=>'<option value="'+l+'" '+(l===level?'selected':'')+'>'+h(levelText(l,stay))+'</option>').join('')+'</select></label>';
const changeText=ch=>ch.op==='add'?ch.entry?.content:ch.op==='edit'?(ch.find?'“'+ch.find+'” becomes “'+ch.put+'”':ch.put):ch.op==='set'?(ch.by==='you'?(ch.fields?.constant===undefined?'You edited it':'You set it to active · '+levelText(ch.fields.constant?'always':ch.fields.sticky?'stays':'named',ch.fields.sticky)):ch.fields?.content?'Rewritten · '+ch.fields.content:ch.fields?.constant?'Always active from now on':'Active only on a trigger word from now on'):ch.op==='drop'?'You removed it':ch.op==='off'?'Switched off':'Switched on again';
function feedbackPanel(v,reveal) {
    let html='<h2>Feedback</h2><p class="dv3-muted">Only what needs your decision. Nothing here stops the play, and each notice says what holds until you decide.</p>';
    if(!v.available)return html+'<p>Open a chat first.</p>';
    if(!v.items.length)html+='<p>Nothing needs you right now.</p>';
    for(const p of v.items){
        const hidden=p.secret&&!reveal;
        html+='<article class="dv3-notice" data-notice="'+h(p.key)+'"><h3>'+h(hidden&&p.kind==='ask'?'An entry of yours':p.title)+'</h3>'+
            (p.parts?p.parts.map(x=>conflictPart(x,reveal)).join('')+'<p class="dv3-muted">Until you decide, Cast counts.</p>':
                '<p>'+h(p.content)+'</p>'+(p.change?(hidden?'<p class="dv3-muted">It can hold spoilers. <button class="dv3-more" data-reveal>Show spoilers</button></p>':'<p>'+h(changeText(p.change))+'</p>'+(p.change.proof?'<p class="dv3-muted">Message '+h(p.change.message)+' · “'+h(p.change.proof)+'”</p>':'')):'')+
                '<p class="dv3-muted">'+h(p.holds)+'</p>')+
            '<div class="dv3-actions">'+(p.choices||[]).map(([id,label,main])=>'<button data-choice="'+id+'" '+(main?'class="dv3-primary"':'')+'>'+h(label)+'</button>').join(' ')+' <button data-discuss="'+h(p.key)+'">Discuss</button></div></article>';
    }
    if(v.later)html+='<p class="dv3-muted">'+v.later+' more after these.</p>';
    if(v.decisions?.length)html+='<details class="dv3-log"><summary>What you settled · '+v.decisions.length+'</summary><p class="dv3-muted">The Director holds to these. Forget one and it is open again.</p>'+v.decisions.map(t=>'<div class="dv3-line"><span>'+h(t)+'</span><button data-unsettle="'+h(t)+'">Forget</button></div>').join('')+'</details>';
    return html+'<details><summary>Lorebook against Cast</summary><div class="dv3-actions"><button data-command="compareLore" '+(v.comparing||!v.enabled||v.paused?'disabled':'')+'>'+(v.comparing?'Comparing…':'Compare lorebook with Cast')+'</button></div>'+
        '<p class="dv3-muted">Runs by itself when a profile or an entry about someone changes. '+h(v.compared||'')+'</p></details>';
}
const ORIGIN={card:'from the card',start:'written by the Director at the start',story:'from the story',you:'yours'};
const short=(text,max)=>text.length>max ? text.slice(0,max).replace(/\s+\S*$/,'')+'…' : text;
function lorebookPanel(v,reveal,editing,filter,opened) {
    const b=v.lorebook?.(), off=!v.enabled||v.paused?'disabled':'';
    let html='<h2>Lorebook</h2>';
    if(!b)return html+'<p>'+(v.enabled?'It is made with your next message, or right now.':'Turn the Director on, and this chat gets a lorebook of its own. The books of your cards are copied into it and never changed.')+'</p>'+(v.enabled&&!v.paused?'<button class="dv3-primary" data-lore="make">Make it now</button>':v.enabled||!v.available?'':'<button class="dv3-primary" data-command="enable">Turn on</button>');
    if(b.left)return html+'<p>This chat uses the original lorebooks. Its own one is kept.</p><button class="dv3-primary" data-lore="use">Use this chat’s lorebook again</button>';
    const used=b.entries.filter(e=>!e.off).length;
    html='<div class="dv3-title"><h2>Lorebook</h2><button data-lore="update" title="Reads what was played since the last update" '+(v.updating||v.founding?'disabled':off)+'>'+(v.updating?'Reading the story…':'Update now')+'</button> <button data-lore="fill" title="Writes what the world is like, where the story starts and how things work here. Only what is missing" '+(v.updating||v.founding?'disabled':off)+'>'+(v.founding&&!b.rebuild?'Writing…':'Write essentials')+'</button> <button data-lore="new">Add entry</button></div>'+
        '<p class="dv3-muted">'+used+(used===1?' entry':' entries')+' in use · '+b.always.count+' always active, about '+b.always.tokens+' tokens'+(off?' · not updated while the Director is '+(v.paused?'paused':'off'):' · follows the story by itself')+'</p>'+
        (b.missing.length?'<p class="dv3-error">Not found · '+b.missing.map(h).join(', ')+'</p>':'')+
        (v.founding?'<p role="status">'+(b.rebuild?'Writing the lorebook anew from BaiBai Book’s memory… You can keep playing.':'Writing the essentials… You can keep playing.')+'</p>':v.loreNews?'<p role="status">'+h(v.loreNews)+'</p>':'');
    const form=e=>'<article class="dv3-entry dv3-form" data-entry="'+h(e.uid)+'"><label>Title<input data-entry-title maxlength="120" value="'+h(e.title)+'"></label><label>Text<textarea rows="5" data-entry-text maxlength="'+ENTRY_MAX+'">'+h(e.text)+'</textarea></label>'+
        '<label>Trigger words, separated by commas<input data-entry-keys value="'+h(e.keys.join(', '))+'"></label>'+(e.uid==='new'?levelPick('data-entry-level','named',4,['always','named','stays']):levelPick('data-entry-level',e.level,e.stay))+
        '<div class="dv3-actions"><button class="dv3-primary" data-lore="save">Save</button> <button data-lore="close">Cancel</button></div><p class="dv3-muted">An entry you write is locked. The story then asks before it changes it.</p></article>';
    if(editing==='entry:new')html+=form({uid:'new',title:'',text:'',keys:[]});
    // An entry that is hidden below is hidden here as well.
    const told=b.changes.filter(ch=>reveal||!ch.secret), veiled=b.changes.length-told.length;
    if(b.changes.length)html+='<details class="dv3-log"><summary>What changed · '+b.changes.length+'</summary>'+(veiled?'<p class="dv3-muted">'+(veiled===1?'1 change to an entry that can hold secrets is':veiled+' changes to entries that can hold secrets are')+' hidden. <button class="dv3-more" data-reveal>Show spoilers</button></p>':'')+told.map(ch=>'<article class="dv3-change'+(ch.undone?' dv3-undone':'')+'"><p><strong>'+h(ch.title)+'</strong> · '+h(short(changeText(ch)||'',240))+'</p>'+
        '<p class="dv3-muted">'+(ch.by==='you'?h(ch.reason||'By you'):ch.memory?'From BaiBai Book’s memory'+(ch.proof?' · “'+h(ch.proof)+'”':''):ch.by==='start'?'Starter entry':ch.op==='set'?'From how often it comes up now':'Message '+h(ch.message??'')+(ch.proof?' · “'+h(ch.proof)+'”':''))+(ch.op==='drop'&&b.entries.every(e=>e.uid!==ch.uid)&&!ch.undone?'':' <button data-lore="undo" data-id="'+h(ch.id)+'">'+(ch.undone?'Bring back':'Undo')+'</button>')+'</p></article>').join('')+'</details>';
    // Below the list, so the entries come first and nothing moves under the hand.
    let after='<details class="dv3-log"><summary>'+(b.refused.length?'Kept out · '+b.refused.length:'Keep a topic out')+'</summary><p class="dv3-muted">Topics that are not recorded, whether true or not. The story can still play with them.</p>'+
        b.refused.map(x=>'<div class="dv3-line"><span>'+h(x.title)+'</span><button data-lore="allow" data-id="'+h(x.id)+'">'+(x.entry?'Bring back':'Allow again')+'</button></div>').join('')+
        '<div class="dv3-inline"><input data-lore-topic maxlength="80" placeholder="A topic you do not need recorded" aria-label="Topic to keep out"><button data-lore="refuse">Keep out</button></div></details>';
    after+='<details class="dv3-log"><summary>More</summary><p><strong>'+h(b.name)+'</strong>'+(b.sources.length?'<br><span class="dv3-muted">copied from '+b.sources.map(h).join(', ')+'</span>':'')+'</p><div class="dv3-actions"><button data-lore="open">Open in World Info</button> <button data-lore="leave">Use the original lorebooks</button></div>'+
        '<p class="dv3-muted">This lorebook stays with the chat, also when the Director is off. You can go back to the originals at any time, nothing is deleted.</p></details>';
    const secret=b.entries.filter(e=>!['you','story'].includes(e.origin)).length;
    const find=filter.trim().toLowerCase();
    const shown=b.entries.filter(e=>(reveal||['you','story'].includes(e.origin))&&(!find||(e.title+' '+e.text+' '+e.keys.join(' ')).toLowerCase().includes(find)));
    if(b.entries.length>8)html+='<input type="search" id="dv3-lore-filter" placeholder="Find an entry" aria-label="Find an entry" value="'+h(filter)+'">';
    if(!reveal&&secret)html+='<p class="dv3-muted">'+(secret===1?'1 entry that can hold secrets is':secret+' entries that can hold secrets are')+' hidden. <button class="dv3-more" data-reveal>Show spoilers</button></p>';
    // Whoever searches wants to see where it was found.
    const open=e=>!!find||opened.has(e.uid)!==(shown.length<=3);
    const row=e=>editing==='entry:'+e.uid?form(e):'<article class="dv3-entry dv3-row" data-entry="'+e.uid+'"><div class="dv3-actor-head">'+opener('entry',e.uid,e.title,open(e),e.text)+
        levelPick('data-lore-level aria-label="When '+h(e.title)+' is active" title="When the speaking model reads this"',e.level,e.stay)+'<button data-lore="refuse" title="Take it out and never record this topic again. You can bring it back.">Remove</button></div>'+(!open(e)?'':
        '<p class="dv3-entry-text">'+h(e.text)+'</p><p class="dv3-muted">'+(e.always?'':'Trigger words · '+(e.keys.length?e.keys.map(h).join(', '):'nothing yet')+' · ')+[ORIGIN[e.origin],...(e.who.length&&e.who.length<3&&v.group?[e.who.join(', ')]:[])].map(h).join(' · ')+'</p>'+
        '<div class="dv3-entry-tools"><button data-lore="edit">Edit</button> <button data-lore="lock" data-on="'+(e.locked?'':'1')+'" title="A locked entry is not changed without asking you">'+(e.locked?'Unlock':'Lock')+'</button>'+(e.locked?' <small class="dv3-muted">Locked · the story asks before it changes this</small>':'')+'</div>')+'</article>';
    for(const [label,list] of [['Always active',shown.filter(e=>e.always&&!e.off)],['Active on a trigger word',shown.filter(e=>!e.always&&!e.off)],['Switched off',shown.filter(e=>e.off)]])
        if(list.length)html+='<h3 class="dv3-group">'+label+' · '+list.length+'</h3>'+list.slice(0,60).map(row).join('')+(list.length>60?'<p class="dv3-muted">'+(list.length-60)+' more. Use the search.</p>':'');
    if(find&&!shown.length&&b.entries.length)html+='<p>No entry matches.</p>';
    if(!b.entries.length)html+='<p>'+(v.founding?'The Director is writing what the world is like.':b.starter?'Empty for now. The story will fill it.':'Empty for now. After your first message the Director adds what the world is like, where the story starts and how things work here.')+'</p>';
    return html+after;
}
const EFFORTS={'':'auto',none:'none',minimal:'minimal',low:'low',medium:'medium',high:'high',xhigh:'xhigh',max:'max'};
/** The Director's own channels and SillyTavern's profiles, in one list. */
function connections(v,chosen,first) {
    const row=(id,name)=>'<option value="'+h(id)+'" '+(id===chosen?'selected':'')+'>'+h(name)+'</option>', group=(label,rows)=>rows.length?'<optgroup label="'+label+'">'+rows.join('')+'</optgroup>':'';
    return '<option value="">'+first+'</option>'+group('Director’s own channels',(v.channels||[]).map(x=>row('channel:'+x.id,x.name)))+group('SillyTavern profiles',(v.profiles||[]).map(p=>row(p.id,p.name)));
}
function channelList(v) {
    const list=v.channels||[], use=x=>[...(v.profile==='channel:'+x.id?['Director']:[]),...(v.background==='channel:'+x.id?['Background']:[])];
    return '<section class="dv3-channels"><div class="dv3-actor-head"><h3>Director’s own channels</h3><button data-channel="add">+ Add channel</button></div>'+
        '<p class="dv3-muted">An API of its own, apart from SillyTavern’s connections. Add one, then choose it above under Director connection or Background connection.</p>'+
        list.map(x=>'<article class="dv3-entry"><div class="dv3-actor-head"><h4>'+h(x.name)+'</h4><small class="dv3-muted">'+h([x.model,...use(x).map(t=>'used for '+t)].join(' · '))+'</small><button data-channel="edit" data-id="'+h(x.id)+'">Edit</button></div></article>').join('')+'</section>';
}
/** The Director's own instructions: a list, one part to edit, or what was sent last. */
const levels=['','On call','Reserved','Balanced','Active','Restless'];
const activityHint=['','Intervene when you ask. Cast and lore tracking continue.',
    'Bring due promises, debts and consequences.',
    'Let a flowing scene play. Bring a move when there’s an opening.',
    'Let a grounded connection change an exchange in progress.',
    'After you respond, another live plot can change this same exchange.'];
function activitySlider(v) {
    const n=v.activity??3;
    return '<div class="dv3-activity"><label for="dv3-activity">Director activity · <strong>'+n+' · '+levels[n]+'</strong></label>'+
        '<input type="range" min="1" max="5" step="1" value="'+n+'" id="dv3-activity" data-setting="activity" aria-valuetext="'+levels[n]+'" aria-describedby="dv3-level-hint" '+(v.generating?'disabled':'')+'>'+
        '<small id="dv3-level-hint">'+activityHint[n]+'</small></div>';
}
function promptPage(v,editing,drafts) {
    const groups=v.prompts(), rows=groups.flatMap(g=>g.rows), id=editing.split(':')[1], x=rows.find(r=>r.id===id);
    const back='<button data-prompt="'+(id?'list':'close')+'">← '+(id?'All prompts':'Settings')+'</button>';
    if (id==='sent') {
        const m=v.lastSent;
        return '<div class="dv3-title"><h2>What was sent last</h2>'+back+'</div>'+(m?'<p class="dv3-muted">'+(m.kind==='plan'?'A review of the story':'A private question')+' · '+new Date(m.when).toLocaleTimeString()+' · about '+Math.round(m.messages.reduce((n,p)=>n+p.content.length,0)/4.2)+' tokens. It holds spoilers.</p>'+
            ['Instructions','Story data'].map((label,i)=>'<label>'+label+'<textarea readonly rows="14" class="dv3-prompt">'+h(i?JSON.stringify(JSON.parse(m.messages[1].content),null,2):m.messages[0].content)+'</textarea></label>').join(''):'<p>Nothing was sent in this chat since the page was loaded.</p>');
    }
    if (x) {
        const draft=drafts.get(id);
        return '<div data-prompt-form="'+h(id)+'"><div class="dv3-title dv3-stuck"><h2>'+h(x.name)+'</h2><button data-prompt="reset" '+(x.changed||draft!==undefined?'':'disabled')+'>Reset to original</button> <button class="dv3-primary" data-prompt="save">Save</button> '+back+'</div><p class="dv3-muted">'+h(x.hint)+'</p>'+
            (x.outdated?'<p class="dv3-error">An update brought a new original since you changed this. Compare them below.</p>':'')+
            '<label>Instructions<textarea rows="'+Math.max(6,Math.min(18,(draft??x.text).split('\n').reduce((n,l)=>n+Math.ceil((l.length+1)/88),2)))+'" class="dv3-prompt" data-prompt-text spellcheck="false" maxlength="20000">'+h(draft??x.text)+'</textarea></label>'+
            '<p class="dv3-muted" data-prompt-state>'+(draft!==undefined?'Not saved yet. About '+Math.round(draft.length/4.2)+' tokens':'About '+x.tokens+' tokens'+(x.changed?' · changed by you':' · the original'))+'</p>'+
            (x.holes.length?'<p class="dv3-muted">Filled in by the Director when it applies, so keep these where they are:<br>'+x.holes.map(o=>'<code>{{'+h(o.name)+'}}</code> '+h(o.about)).join('<br>')+'</p>':'')+
            (x.changed?'<details><summary>The original</summary><textarea readonly rows="12" class="dv3-prompt" aria-label="The original">'+h(x.original)+'</textarea></details>':'')+
            (x.end?'<details><summary>Answer format · always added, cannot be changed</summary><p class="dv3-prompt">'+h(x.end)+'</p></details>':'')+'</div>';
    }
    const planned=rows.filter(r=>['purpose','job','world','guest','plan','people','move','record'].includes(r.id)).reduce((n,r)=>n+r.tokens,0), of=k=>rows.find(r=>r.id===k).tokens;
    const most=planned+Math.max(of('experience'),of('free'))+Math.max(of('solo'),of('group'));
    return '<div class="dv3-title"><h2>Director prompts</h2>'+back+'</div><p>What the Director is told. Your changes count in every chat, from the next request on. You can always go back to the original.</p>'+
        '<p class="'+(most>4500?'dv3-error':'dv3-muted')+'">A review carries up to about '+most+' tokens of these'+(most>4500?'. Long instructions are followed less well, so shorten what you can.':'.')+'</p>'+
        groups.map(g=>'<h3 class="dv3-group">'+h(g.group)+'</h3>'+g.rows.map(r=>'<div class="dv3-line"><span><strong>'+h(r.name)+'</strong>'+(drafts.has(r.id)?' <small class="dv3-yours">not saved</small>':r.outdated?' <small class="dv3-yours">changed · new original</small>':r.changed?' <small class="dv3-yours">changed</small>':'')+'<br><small class="dv3-muted">'+h(r.hint)+'</small></span><button data-prompt="open" data-id="'+h(r.id)+'">Open</button></div>').join('')).join('')+
        '<h3 class="dv3-group">Check it</h3><div class="dv3-line"><span><strong>What was sent last</strong><br><small class="dv3-muted">The finished message of the last review or question, with spoilers</small></span><button data-prompt="open" data-id="sent">Open</button></div>';
}
function channelForm(saved) {
    const x=saved||blank(), field=(k,label,more='')=>'<label>'+label+'<input data-ch="'+k+'" value="'+h(x[k])+'" autocomplete="off" spellcheck="false" '+more+'></label>';
    return '<div data-channel-form="'+h(x.id)+'"><h2>'+(saved?'Edit channel':'Add channel')+'</h2>'+field('name','Channel name','maxlength="60"')+field('url','API URL','placeholder="Such as https://api.openai.com/v1" inputmode="url"')+
        '<div class="dv3-channel-row">'+field('key','API key','type="password" placeholder="Leave empty if none is needed"')+'<button data-channel="eye">Show</button></div>'+
        '<div class="dv3-channel-row">'+field('model','Model','placeholder="Model name"')+'<button data-channel="models">Get models</button></div><select data-channel-models aria-label="Models of this API" hidden></select>'+
        '<div class="dv3-channel-grid">'+field('temperature','Temperature','type="number" min="0" max="2" step="0.05"')+field('maxTokens','Max token','type="number" min="256" max="200000" step="1"')+field('timeout','Timeout (s)','type="number" min="10" max="1800" step="1"')+
        '<label>Reasoning effort<select data-ch="effort">'+Object.entries(EFFORTS).map(([k,t])=>'<option value="'+k+'" '+(k===x.effort?'selected':'')+'>'+t+'</option>').join('')+'</select></label></div>'+
        '<p class="dv3-muted">Auto sends no effort, so the model decides. Thinking counts towards Max token. A reply never waits longer than 90 seconds, whatever the timeout.</p>'+
        '<label><input type="checkbox" data-ch="stream" '+(x.stream?'checked':'')+'> Streaming</label><p class="dv3-muted">Keeps a long answer from being cut off on its way. Switch it off if the API does not support it.</p>'+
        field('exclude','Exclude params','placeholder="Such as temperature, max_tokens"')+'<p class="dv3-muted">Left out of the request, for an API that refuses them. Separate names with commas.</p>'+
        '<p data-channel-result role="status" class="dv3-muted"></p><div class="dv3-actions"><button class="dv3-primary" data-channel="save">Save</button> <button data-channel="test">Test channel</button> <button data-channel="close">Cancel</button>'+(saved?' <button data-channel="delete">Delete</button>':'')+'</div>'+
        '<p class="dv3-muted">The key is kept unencrypted in SillyTavern’s settings file and its backups. A test sends one short request, which your API may charge for.</p></div>';
}
function genreField(v) {
    const {text='',read=''}=v.genre||{};
    return v.available?'<div class="dv3-genre"><label for="dv3-genre">Genre</label><textarea id="dv3-genre" rows="1" maxlength="'+GENRE_MAX+'" placeholder="'+h(read?read+' · read from the card':'High school drama, urban horror, slow comedy…')+'">'+h(text)+'</textarea>'+
        '<small class="dv3-muted">What kind of world this is. It guides the plans, the cast and the lorebook. Leave it empty and the Director reads it from the card. Genre and Experience also reach the writing model while the Director is paused or off.</small></div>':'';
}

const backgroundReading = value => {
    const label = {change:'New development',repeat:'Familiar detail repeated',asked:'Player asked about it',quiet:'Stayed out of the reply'}[value];
    return label ? '<p class="dv3-muted">Background in this reply · '+h(label)+'</p>' : '';
};
const castDirection = value => {
    const label = {listen:'Listen and leave room',initiative:'Act on a motive',respond:'Follow the exchange'}[value];
    return label ? '<p class="dv3-muted">Next reply · '+h(label)+'</p>' : '';
};

const APPLY={scene:'Use for this scene',correct:'Apply the correction',experience:'Set as experience',genre:'Set as genre',withdraw:'Clear the guidance',essentials:'Write the essentials'};
/** Lorebook entries the private chat proposes. Each is the player's to change, add or ignore. */
function proposals(m,i,v,reveal) {
    const own=v.lorebook?.()?.entries??[], old=e=>own.find(x=>x.title.trim().toLowerCase()===e.title.trim().toLowerCase());
    // An entry that is there already: the player sees what it says and what becomes of it.
    const present=(e,x)=>!x?'':'<p class="dv3-muted">In the lorebook now · '+(reveal||['you','story'].includes(x.origin)?h(x.text):'It can hold spoilers. <button class="dv3-more" data-reveal>Show spoilers</button>')+'</p>'+
        '<label>What happens to that text<select data-propose="put"><option value="replace" '+(m.private?'selected':'')+'>Replace it with the new text</option><option value="add" '+(m.private?'':'selected')+'>Keep it and add the new text</option></select></label>';
    return m.entries.map((e,n)=>e.done?'<p class="dv3-muted">'+(e.done==='changed'?'Changed':'Added')+' in the lorebook · '+h(e.title)+'</p>':
    '<div class="dv3-proposal" data-proposal="'+h(m.id)+':'+n+'"><label>Entry<input data-propose="title" maxlength="120" value="'+h(e.title)+'"></label><label>Text<textarea rows="3" data-propose="text" maxlength="'+ENTRY_MAX+'">'+h(e.text)+'</textarea></label>'+present(e,old(e))+
    '<label>Trigger words, separated by commas<input data-propose="keys" value="'+h((e.keys||[]).join(', '))+'"></label><label><input type="checkbox" data-propose="always" '+(e.always||old(e)?.always?'checked':'')+'> Always active</label>'+
    '<button class="dv3-primary" data-propose-add="'+i+':'+n+'">'+(old(e)?'Change the entry':'Add to lorebook')+'</button></div>').join('');
}
function experienceSummary(v) {
    if(!v.available)return '';
    const {theme,choices=[]}=v.experience||{};
    const label=theme?'Edit experience':choices.length?'Choose experience · '+choices.length+' ideas':'Choose experience';
    return '<div class="dv3-experience"><div><small>Experience for this chat</small>'+(theme?.length>420?'<details><summary><span class="dv3-clamp">'+h(theme)+'</span><span class="dv3-unfold dv3-muted"></span></summary></details>':'<div>'+h(theme||'Free play')+'</div>')+
        (theme&&v.state?.arc?'<div class="dv3-muted dv3-arc">So far · '+h(v.state.arc)+'</div>':'')+'</div>'+
        '<button data-experience="open">'+label+'</button></div>'+
        // Shown openly so a wrong read can be corrected.
        (v.state?.guest||v.state?.heading?'<p class="dv3-muted dv3-guest">'+(v.state.guest?'How the Director reads your play · '+h(v.state.guest):'')+
            (v.state.heading?(v.state.guest?'<br>':'')+'Where you seem to be heading · '+h(v.state.heading.to)+(v.state.heading.sign?' (“'+h(v.state.heading.sign)+'”)':''):'')+' <button data-correct>Correct this</button></p>':'');
}
const uptakeLabel = value => ({taken:'You took it up',watched:'You watched it play out',declined:'You turned it down',ignored:'You went another way',unplayed:'The cast did not play it'}[value] ?? '');
const ago=n=>n===0?'in the latest reply':n===1?'1 reply ago':n+' replies ago';
const LABELS={gender:'Gender',pronouns:'Pronouns',age:'Age',species:'Race or species',role:'Job or role',look:'Appearance',core:'Core personality',voice:'Voice',ties:'Ties',change:'Changed in play',now:'For now'};
const LONG=['look','core','voice','ties','change','now'];
const bare=(p,t)=>t.startsWith(p.name+' · ')?t.slice(p.name.length+3):t;
const READ_LABELS={want:'Wants',threads:'Storyline',owed:'Still unsettled'};
/** What a person knows and where they are, from BaiBai Book with the player's changes on top. */
function knownFields(p) {
    return '<h4>What they know and where they are</h4><div class="dv3-fields"><label class="dv3-wide">Knows, one per line<textarea rows="5" data-known-field="knows" maxlength="12000">'+h((p.knows??[]).join('\n'))+'</textarea></label>'+
        '<label>Where<input list="dv3-list-where" data-known-field="where" maxlength="'+KNOWS.where+'" value="'+h(p.where??'')+'"></label></div>'+
        '';
}
function knownRows(p) {
    const all=p.knows??[], shown=all.slice(-3), more=all.length-shown.length;
    return (all.length?'<p><strong>Knows</strong> · '+shown.map(h).join(' · ')+(more?' <small class="dv3-muted">· '+more+' older, see Edit</small>':'')+'</p>':'')+
        (p.where?'<p><strong>Where</strong> · '+h(p.where)+(p.placed?' <small class="dv3-muted">· yours</small>':'')+'</p>':'');
}
/** The Director's reading of a person, open to correction like the profile. */
function readingFields(p,v,reveal) {
    let html='<h4>The Director’s reading</h4>';
    if (!reveal) return html+'<p class="dv3-muted">Wants, Storyline and Still unsettled can hold spoilers. <button class="dv3-more" data-reveal>Show spoilers</button></p>';
    if (!v.state) return html+'<p class="dv3-muted">There is none for this scene yet. It comes with the next review.</p>';
    const now={want:p.want??'',threads:(p.threads??[]).join('\n'),owed:(p.owed??[]).map(t=>bare(p,t)).join('\n')};
    html+='<div class="dv3-fields">'+Object.entries(READ_LABELS).map(([f,label])=>'<label>'+label+(f==='want'?'':', one per line')+'<textarea rows="'+(f==='want'?2:4)+'" data-reading-field="'+f+'" maxlength="'+(f==='want'?READING.want:READING[f]*5)+'">'+h(now[f])+'</textarea></label>').join('')+'</div>';
    return html+(p.direction?'<p><strong>Last direction</strong> · '+h(p.direction.cue)+'<br><small class="dv3-muted">Already sent to the story, so it stays as it was.</small></p>':'')+
        '<p class="dv3-muted">The Director takes this over and builds on it from its next review. It can still move on when the story does. A storyline or matter that names others is theirs as well. Empty a line to drop it.</p>';
}
/** One line that opens: a name, what matters at a glance, and what can be done with it. */
const opener=(kind,id,title,open,glance='')=>'<button class="dv3-open" data-open="'+kind+'" data-id="'+h(id)+'" aria-expanded="'+open+'"><span class="dv3-name">'+h(title)+'</span>'+(glance&&!open?'<span class="dv3-glance">'+h(glance)+'</span>':'')+'</button>';
function actorCard(p,v,reveal,editing,open) {
    const s=v.state||{}, get=f=>p.profile?.[f]?.value||'';
    const unfold=open(p.name);
    if (p.group==='you') return '<article class="dv3-actor dv3-row" data-actor="'+h(p.name)+'"><div class="dv3-actor-head">'+opener('actor',p.name,p.name,unfold,p.look||'')+'<small class="dv3-muted">You</small></div>'+(!unfold?'':
        (p.look?'<p><strong>Appearance</strong> · '+h(p.look)+' <small class="dv3-muted">· from BaiBai Image</small></p>':'')+
        '<p class="dv3-muted">The Director never decides what you do or want. How it reads your play is on Scene.</p>')+'</article>';
    if (editing===p.name) return '<article class="dv3-actor" data-actor="'+h(p.name)+'"><div class="dv3-actor-head dv3-stuck"><h3>'+h(p.name)+'</h3><small class="dv3-muted">Saved as you go</small><button data-person="remove">Remove</button><button class="dv3-primary" data-actor-done>Done</button></div><div class="dv3-fields">'+
        Object.entries(LABELS).map(([f,label])=>{
            if (p.profile?.[f]?.by==='guess') label+=' · Guess';
            if (f==='role') return '<label>'+label+'<input data-actor-field="role" maxlength="'+OWN.role+'" placeholder="Harbour pilot" value="'+h(get(f))+'"></label>';
            if (!LONG.includes(f)) return '<label>'+label+'<input list="dv3-list-'+f+'" data-actor-field="'+f+'" maxlength="'+OWN[f]+'" value="'+h(get(f))+'"></label>';
            const groups=Object.entries(additions(f,p.others)??{});
            return '<div class="dv3-pick"><label>'+label+'<textarea rows="'+Math.max(2,Math.min(8,Math.ceil(get(f).length/38)))+'" '+(f==='ties'?'placeholder="Agnes’s younger sister. Tomas’s friend." ':'')+'data-actor-field="'+f+'" maxlength="'+OWN[f]+'">'+h(get(f))+'</textarea></label>'+
                (groups.length?'<select data-actor-add="'+f+'" aria-label="Add to '+label+'"><option value="">+ Add</option>'+groups.map(([g,list])=>'<optgroup label="'+h(g)+'">'+list.map(w=>'<option value="'+h(w)+'">'+h(f==='ties'?w.slice(g.length+1).replace(/^s? /,'').replace(/\.$/,''):w.replace(/\.$/,''))+'</option>').join('')+'</optgroup>').join('')+'</select>':'')+'</div>';
        }).join('')+
        '</div>'+knownFields(p)+readingFields(p,v,reveal)+
        (p.aliases?.length?'<p class="dv3-muted">Also called '+h(p.aliases.join(', '))+' · Lorebook</p>':'')+
        (p.spelled??[]).map(n=>'<div class="dv3-line"><span>Also written '+h(n)+'</span><button data-person="split" data-name="'+h(n)+'" title="They are two people after all">Separate</button></div>').join('')+
        (p.others?.length?'<label>Same person as<select data-person-join><option value="">Nobody else</option>'+p.others.filter(n=>!p.persona?.includes(n)).map(n=>'<option>'+h(n)+'</option>').join('')+'</select></label><p class="dv3-muted">For one person under two spellings. The name you choose is kept and wins, '+h(p.name)+' fills what is missing there.</p>':'')+
        '<details class="dv3-log"><summary>How these are used</summary><p class="dv3-muted">Your wording becomes the new base and wins over the card. It reaches the speaking model while they are in the scene. For now goes to the Director, who plans with it. What you write there stays until you change or empty it, and new moods from the story appear beside it as Lately. Age and Ties you write are always sent, so cards that never met can be family, teacher and pupil, or lovers here. Writing a tie on one side is enough.</p>'+
        '<p class="dv3-muted">BaiBai Book writes what they know and where they are, and new notes keep coming. Nobody acts on what they do not know. To take a line away from the speaking model as well, remove it in BaiBai Book. A place you set holds until the story moves them.</p></details></article>';
    const known=Object.keys(p.profile??{}).length>0;
    const row=f=>{
        const e=p.profile?.[f];
        if (!e?.value) return '';
        return '<p><strong>'+(LABELS[f]??'Lately')+'</strong> · '+h(e.value)+(['you','image','book'].includes(e.by)?' <small class="dv3-muted">· '+(e.by==='you'?'yours':e.by==='image'?'from BaiBai Image':'from BaiBai Book')+'</small>':'')+
            (e.by==='guess'?'<small class="dv3-muted"> · Guess</small> <button data-actor-keep="'+h(f)+'" data-value="'+h(e.value)+'">Keep</button>':'')+
            (e.by==='story'?'<br><small class="dv3-muted">'+(e.memory?'BaiBai Book’s memory':'Message '+h(e.message))+' · “'+h(e.proof)+'” <button data-actor-undo="'+h(e.id)+'">Undo</button></small>':'')+'</p>';
    };
    const identity=[get('gender')||'Gender not stated',get('pronouns'),p.profile?.age?.by==='guess'?'':get('age'),get('species')||'Human'].filter(Boolean).map(h).join(' · ');
    // Identity shares one line, so a change from the story shows its reason below it.
    const learned=['gender','pronouns','age','species'].filter(f=>['story','guess'].includes(p.profile?.[f]?.by)&&get(f)).map(row).join('');
    const uptake=uptakeLabel(p.direction?.uptake);
    const differ=(v.items||[]).filter(x=>x.kind==='conflict'&&x.name===p.name).flatMap(x=>x.parts.map(y=>y.label));
    const glance=get('role')||(get('core') && (p.profile.core.by==='guess'?'Guess · ':'')+get('core'))||
        [get('gender'),get('age') && (p.profile.age.by==='guess'?'Guess · ':'')+get('age')].filter(Boolean).join(' · ')||'No profile yet';
    return '<article class="dv3-actor dv3-row" data-actor="'+h(p.name)+'"><div class="dv3-actor-head">'+opener('actor',p.name,p.name,unfold,glance)+
        (differ.length?'<small class="dv3-error">Lorebook differs</small>':'')+'<small class="dv3-muted">'+(p.ago===undefined?(p.heard===undefined?'Not seen yet':'Only spoken of, '+ago(p.heard)):'Seen '+ago(p.ago))+'</small>'+
        '<button data-actor-edit aria-label="Edit '+h(p.name)+'">Edit</button><button data-person="remove" aria-label="Remove '+h(p.name)+'" title="Take them out of Cast. You can bring them back.">Remove</button></div>'+(!unfold?'':
        (known?'<p class="dv3-muted">'+identity+'</p>'+learned:'<p class="dv3-muted">No profile yet. Press Edit to write one, or Refresh profiles to read it from the story.</p>')+
        (differ.length?'<p class="dv3-error">Lorebook differs · '+differ.map(h).join(', ')+' <button data-tab="Feedback">Compare</button></p>':'')+
        (p.doing?'<p class="dv3-doing">'+h(p.doing)+'</p>':'')+
        ['role','look','core','voice','ties','change','now','lately'].map(row).join('')+knownRows(p)+
        (reveal?'<div class="dv3-motive"><p><strong>Wants</strong> · '+(p.want?h(p.want)+(p.held>=12?' <small class="dv3-muted">· unchanged for '+p.held+' replies</small>':''):'No motive recorded yet')+'</p>'+
            (p.before?'<p class="dv3-muted">Before · '+h(p.before)+(p.want&&p.held!==undefined?' · changed '+(p.held?ago(p.held):'just now'):'')+'</p>':'')+
            (p.threads?.length?'<p><strong>Storyline</strong> · '+p.threads.map(h).join(' · ')+'</p>':'')+
            (p.owed?.length?'<p><strong>Still unsettled</strong> · '+p.owed.map(t=>h(bare(p,t))).join(' · ')+'</p>':'')+
            (p.direction?'<p><strong>Last direction</strong> · '+h(p.direction.cue)+(uptake?' <small class="dv3-muted">· '+h(uptake)+'</small>':'')+'</p>':'')+'</div>':''))+'</article>';
}
// What the Director plans from once a card was read. It can hold secrets.
function cardNotes(v,editing) {
    const notes=v.cardNotes?.()??[];
    return notes.length?'<h3 class="dv3-group">What the Director keeps from '+(notes.length>1?'the cards':'the card')+'</h3><p class="dv3-muted">Read once, then used instead of the full card text. Short cards are still sent as they are.</p>'+notes.map(n=>'<article class="dv3-note" data-card-note="'+h(n.id)+'"><div class="dv3-actor-head"><h3>'+h(n.name)+'</h3>'+(n.yours?'<small class="dv3-muted">yours</small>':'')+
        (editing==='note:'+n.id?'</div><textarea rows="12" maxlength="3900" data-note-field aria-label="Note for '+h(n.name)+'">'+h(n.text)+'</textarea><p class="dv3-muted">Saved when you leave the field. Empty it to bring back what was read.</p><button class="dv3-primary" data-actor-done>Done</button>':
            '<button data-note-edit aria-label="Edit the note for '+h(n.name)+'">Edit</button></div><p class="dv3-note-text">'+h(n.text)+'</p>')+'</article>').join(''):'';
}
function actorPanel(v,reveal,editing,opened) {
    const people=v.people?.()??[], others=people.filter(p=>p.group!=='you').length;
    // A few people are shown in full at once. A longer list is one line each.
    const open=name=>opened.has(name)!==(others<=3);
    const row=list=>list.map(p=>actorCard(editing===p.name?{...p,others:[...people.filter(x=>x.group==='you'),...people.filter(x=>x.group!=='you')].map(x=>x.name).filter(n=>n!==p.name),persona:people.filter(x=>x.group==='you').map(x=>x.name)}:p,v,reveal,editing,open)).join('');
    const options=(id,list)=>'<datalist id="dv3-list-'+id+'">'+list.map(g=>'<option value="'+h(g)+'">').join('')+'</datalist>';
    const part=(label,list)=>list.length?'<h3 class="dv3-group">'+label+'</h3>'+row(list):'';
    const from=group=>people.filter(p=>p.group===group);
    // A card about one person needs no heading of its own.
    const cards=v.group?'<h3 class="dv3-group">From the cards</h3>'+[...v.roster].sort((a,b)=>a.index-b.index).map(m=>{
        const mine=from('card').filter(p=>p.card===m.id), alone=mine.length===1&&mine[0].sole;
        return '<section class="dv3-card">'+(alone?'':'<div class="dv3-actor-head"><h3>'+h(m.name)+'</h3><small class="dv3-muted">Card'+(mine.length>1?' · '+mine.length+' people':'')+'</small></div>')+
            row(mine)+'<p class="dv3-muted dv3-card-state">'+h(m.presence[0].toUpperCase()+m.presence.slice(1))+(m.muted?' · muted':'')+'</p>'+cardControls(m)+'</section>';
    }).join(''):part('From the card',from('card'));
    return '<div class="dv3-title"><h2>Cast</h2><button data-command="fillProfiles" title="Reads what is known of everyone from the story" '+(v.filling||!v.enabled||v.paused?'disabled':'')+'>'+(v.filling?'Filling profiles…':'Refresh profiles')+'</button> <button data-person="new">Add person</button></div>'+(v.group?castPanel(v):'')+
        (editing==='person:new'?'<div class="dv3-inline dv3-form"><input data-person-name maxlength="60" placeholder="Name of the person" aria-label="Name of the person"><button class="dv3-primary" data-person="add">Add</button><button data-actor-done>Cancel</button></div>':'')+
        (v.castNews?'<p role="status">'+h(v.castNews)+'</p>':'')+
        options('gender',GENDERS)+Object.entries(CHOICES).map(([f,list])=>options(f,list)).join('')+options('where',[...new Set(people.map(p=>p.where).filter(Boolean))].slice(0,30))+
        cards+part('Met in the story',from('story').sort((a,b)=>(a.ago??1e9)-(b.ago??1e9)))+part('Your persona',from('you'))+(others?'':'<p class="dv3-muted">'+(v.enabled?'People appear here as soon as the Director has read the card.':'Turn the Director on and it reads who is on the card. Whoever you meet in the story joins by themselves.')+'</p>')+
        // Below the list, so nothing moves under the hand when someone is taken out.
        (v.gone?.length?'<details class="dv3-log"><summary>Removed · '+v.gone.length+'</summary>'+v.gone.map(n=>'<div class="dv3-line"><span>'+h(n)+'</span><button data-person="back" data-name="'+h(n)+'">Bring back</button></div>').join('')+'</details>':'')+(reveal?cardNotes(v,editing):'');
}
const room=text=>text.length.toLocaleString('en')+' of '+EXPERIENCE_MAX.toLocaleString('en')+' characters';
function hiddenEditor(v,draft) {
    const info=v.hidden?.(), locked=v.generating||v.watching?'disabled':'';
    const state=info?.shown?'Revealed in play':info?.ready?'Queued for the next eligible reply':info?.sent!==undefined?'Sent · no reveal confirmed':info?'Waiting':'Optional';
    return '<button data-back-scene>← Scene</button><h2>Hidden truth · '+state+'</h2>'+
        '<p>The Director can leave traces that matter now. The surface holds until your experience has played out, you uncover the truth from a trace, or you choose Reveal now. Only a played reveal counts.</p>'+
        '<label for="dv3-hidden">Private premise for this chat</label><textarea id="dv3-hidden" rows="5" maxlength="500" placeholder="One full sentence about a fact the world has yet to discover">'+h(draft)+'</textarea>'+
        '<small class="dv3-muted">Plain text, up to 500 characters. Stored in this chat and sent to the Director model. The writer receives it at reveal time.</small>'+
        '<div class="dv3-actions"><button class="dv3-primary" data-hidden="save" '+locked+'>Save truth</button>'+
        (info && !info.shown?'<button data-hidden="'+(info.ready?'cancel':'reveal')+'" '+locked+'>'+(info.ready?'Cancel reveal':'Reveal now')+'</button>':'')+
        (info?'<button data-hidden="clear" '+locked+'>Clear truth</button>':'')+'</div>'+
        (info?.shown?'<p>'+h(info.shown.quote)+' · '+h(info.shown.witnesses)+'</p>':'')+
        (info?.traces.length?'<h3>Played traces</h3>'+list(info.traces):'');
}
function experienceEditor(v,draft) {
    const {theme,choices=[]}=v.experience||{};
    const locked=v.generating||v.watching;
    const ideas=choices.map((pitch,i)=>'<li><span>'+h(pitch)+'</span><div>'+
        '<button data-pitch="'+i+'" aria-label="Use idea '+(i+1)+'">Use</button> <button data-pitch="'+i+'" data-append aria-label="Add idea '+(i+1)+'">Add</button></div></li>').join('');
    return '<button data-back-scene>← Scene</button><h2>Choose your experience</h2>'+
        '<p>What you want to live through in this story. The Director steers towards it, you decide how.</p>'+
        '<div class="dv3-chooser"><div><h3>Director’s ideas</h3>'+
        (ideas?'<ul class="dv3-pitches">'+ideas+'</ul>':'<p class="dv3-muted">None yet. Ask for some, or write your own.</p>')+
        (v.ideaError?'<p class="dv3-error" role="alert">'+h(v.ideaError)+'</p>':'')+
        '<button data-experience="ideas" '+(v.ideating||v.paused?'disabled':'')+'>'+(v.ideating?'Thinking of ideas…':'Ask for new ideas')+'</button> <small class="dv3-muted">'+
        (v.paused?'The Director is paused.':v.ideating?'You can keep playing. They appear here.':'One request. Changes nothing in the story.')+'</small></div>'+
        '<div><label for="dv3-experience">Your experience</label><textarea id="dv3-experience" maxlength="'+EXPERIENCE_MAX+'" rows="'+(draft.length>500?14:6)+'" placeholder="A household rivalry with dry humor and surprising alliances">'+h(draft)+'</textarea><p class="dv3-muted dv3-count" data-experience-count>'+room(draft)+'</p>'+
        '<div class="dv3-actions"><button class="dv3-primary" data-experience="save" '+(locked||!draft.trim()?'disabled':'')+'>Set experience</button> '+
        '<button data-experience="clear" '+(locked?'disabled':'')+'>Free play</button></div>'+
        '<p class="dv3-muted">'+(locked?'Wait for the current turn to finish.':theme?'Changes take effect on your next turn.':'Free play leaves it open.')+'</p></div></div>';
}

/** Mount the Director window. The caller owns state and all model operations. */
export function mount(get, action) {
    const root = document.createElement('div');
    root.id = 'dv3-root';
    root.innerHTML = '<button id="dv3-launcher" title="Open Director V3" aria-label="Open Director V3">✦</button><section id="dv3-window" aria-label="Director V3" hidden><header id="dv3-handle"><span class="dv3-mark">✦</span><strong>Director V3</strong><span id="dv3-persona"></span><button id="dv3-refresh" title="Refresh · stops what is stuck and tries again" aria-label="Refresh">↻</button><button id="dv3-settings" title="Settings" aria-label="Settings">⚙</button><button id="dv3-minimize" title="Minimize" aria-label="Minimize">−</button><button id="dv3-close" title="Close" aria-label="Close">×</button></header><nav id="dv3-tabs" aria-label="Director sections"></nav><div id="dv3-content" aria-live="polite"></div><footer><div id="dv3-guidance"></div><div id="dv3-undo" role="status" hidden><span></span><button data-undo>Undo</button><button data-undo-close aria-label="Close">×</button></div><div class="dv3-compose"><textarea id="dv3-chat-input" rows="1" aria-label="Private Director chat" maxlength="'+QUESTION_MAX+'" placeholder="Ask the Director privately"></textarea><button id="dv3-ask">Send</button></div></footer></section>';
    document.body.append(root);
    const q = selector => root.querySelector(selector), win = q('#dv3-window'), launcher = q('#dv3-launcher');
    const icon = '<svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M3 10h18v10H3zM3 10 2 6l18-4 1 4zM7 5l4 3m2-4 4 3M3 14h18"/></svg>';
    launcher.innerHTML = q('.dv3-mark').innerHTML = icon;
    q('#dv3-minimize').textContent = '−';
    const handle = q('#dv3-handle'), content = q('#dv3-content'), input = q('#dv3-chat-input');
    const drafts = new Map(), themes = new Map();
    let themeFrom = '';
    let scope = '', view = 'Scene', reveal = false, themeDraft = '', secretDraft = null, editing = '', loreFilter = '', about = null, late = false, picking = null, moved = null;
    // Rows the player opened, or closed where they start open.
    const people = new Set(), entries = new Set();
    let undo=null, undoTimer, tookOut=0, switched=0;
    /** Takes something out and offers to take that back. */
    const takeOut = async (name,value) => {
        // The next row moves up under the pointer. A double click takes out one, not two.
        if (Date.now()-tookOut<700) return;
        tookOut=Date.now();
        const done=await action(name,value);
        clearTimeout(undoTimer);
        undo=done?.undo??null;q('#dv3-undo').hidden=!done?.text;q('#dv3-undo [data-undo]').hidden=!undo;
        if (done?.text) {q('#dv3-undo span').textContent=done.text;undoTimer=setTimeout(()=>{undo=null;q('#dv3-undo').hidden=true;},undo?15000:6000);}
    };
    const stored = localGet('director-v3-window');
    if (stored) Object.assign(win.style, stored);
    const saveWindow = () => localSet('director-v3-window', {left:win.style.left, top:win.style.top, width:win.style.width, height:win.style.height, right:'auto'});
    const fit = () => {
        if (win.hidden) return;
        const r = win.getBoundingClientRect();
        win.style.left = Math.max(0, Math.min(window.innerWidth - Math.min(r.width, window.innerWidth), r.left)) + 'px';
        win.style.top = Math.max(0, Math.min(window.innerHeight - r.height, r.top)) + 'px';
        win.style.right = 'auto';
    };
    const open = () => { win.hidden = false; launcher.hidden = true; requestAnimationFrame(fit); if (!editing && view!=='Chat') content.scrollTop=0; refresh(); };
    const close = () => { secretDraft=null;if(view==='Truth'){view='Scene';content.replaceChildren();} win.hidden = true; launcher.hidden = false; fitLauncher(); };
    q('#dv3-minimize').onclick = close;
    q('#dv3-close').onclick = close;
    q('#dv3-refresh').onclick = () => takeOut('unstick');
    q('#dv3-settings').onclick = () => { if (view==='Settings') editing=''; view = 'Settings'; refresh(); };
    window.addEventListener('resize', fit);
    new ResizeObserver(() => { if (!win.hidden) { fit(); saveWindow(); } }).observe(win);
    // Keep the opposite edge fixed when resizing from the left or top.
    for(const side of ['n','ne','e','se','s','sw','w','nw']) {
        const grip=document.createElement('div');
        grip.className='dv3-grip dv3-'+side;
        grip.style.cursor=side+'-resize';
        grip.onpointerdown=e=>{
            e.preventDefault();
            const r=win.getBoundingClientRect();
            grip.setPointerCapture(e.pointerId);
            grip.onpointermove=ev=>{
                const dx=ev.clientX-e.clientX, dy=ev.clientY-e.clientY;
                const width=Math.max(Math.min(330,innerWidth),Math.min(side.includes('w')?r.right:innerWidth-r.left,r.width+(side.includes('w')?-dx:dx)));
                const height=Math.max(Math.min(350,innerHeight),Math.min(side.includes('n')?r.bottom:innerHeight-r.top,r.height+(side.includes('n')?-dy:dy)));
                if(/[ew]/.test(side)) win.style.width=width+'px';
                if(/[ns]/.test(side)) win.style.height=height+'px';
                if(side.includes('w')) win.style.left=(r.right-width)+'px';
                if(side.includes('n')) win.style.top=(r.bottom-height)+'px';
            };
            grip.onlostpointercapture=()=>{grip.onpointermove=null;saveWindow();};
        };
        win.append(grip);
    }
    handle.addEventListener('pointerdown', e => {
        if (e.target.closest('button')) return;
        const rect = win.getBoundingClientRect(), dx = e.clientX - rect.left, dy = e.clientY - rect.top;
        handle.setPointerCapture(e.pointerId);
        const move = ev => { win.style.left = ev.clientX - dx + 'px'; win.style.top = ev.clientY - dy + 'px'; fit(); };
        const done = () => { handle.removeEventListener('pointermove', move); saveWindow(); };
        handle.addEventListener('pointermove', move);
        handle.addEventListener('lostpointercapture', done, {once:true});
    });
    // Only drag coordinates are preferences. Old clicks saved empty left/top
    // with right/bottom set to auto, placing the button below the document.
    const launcherKey = 'director-v3-launcher';
    const saved = localGet(launcherKey);
    const pixels = value => typeof value==='string' && /^-?\d+(?:\.\d+)?px$/.test(value) && Number.isFinite(parseFloat(value));
    let preferred = pixels(saved?.left) && pixels(saved?.top)
        ? {left:parseFloat(saved.left), top:parseFloat(saved.top)} : null;
    if (!preferred && saved) localSet(launcherKey,{});
    const viewport = window.visualViewport;
    function fitLauncher() {
        if (launcher.hidden) return;
        // Let CSS anchor the default again after a small viewport expands.
        if (!preferred) launcher.removeAttribute('style');
        const r=launcher.getBoundingClientRect();
        if (!r.width || !r.height) return;
        const x=viewport?.offsetLeft ?? 0, y=viewport?.offsetTop ?? 0;
        const width=viewport?.width ?? document.documentElement.clientWidth;
        const height=viewport?.height ?? document.documentElement.clientHeight;
        const left=Math.max(x,Math.min(preferred?.left ?? r.left,x+width-r.width));
        const top=Math.max(y,Math.min(preferred?.top ?? r.top,y+height-r.height));
        if (!preferred && left===r.left && top===r.top) return;
        Object.assign(launcher.style,{left:left+'px',top:top+'px',right:'auto',bottom:'auto'});
    }
    let dragged = false;
    launcher.addEventListener('pointerdown', e => {
        if (!e.isPrimary || e.button!==0) return;
        const rect = launcher.getBoundingClientRect(), dx = e.clientX - rect.left, dy = e.clientY - rect.top, sx = e.clientX, sy = e.clientY;
        dragged = false; launcher.setPointerCapture(e.pointerId);
        const move = ev => {
            if (ev.pointerId!==e.pointerId || (!dragged && Math.hypot(ev.clientX-sx,ev.clientY-sy)<=5)) return;
            dragged=true;
            preferred={left:ev.clientX-dx, top:ev.clientY-dy};
            fitLauncher();
        };
        const done = ev => {
            if (ev.pointerId!==e.pointerId) return;
            launcher.removeEventListener('pointermove',move);
            launcher.removeEventListener('lostpointercapture',done);
            if (!dragged) return;
            const {left,top}=launcher.style;
            if (!pixels(left) || !pixels(top)) return;
            preferred={left:parseFloat(left), top:parseFloat(top)};
            localSet(launcherKey,{left,top});
        };
        launcher.addEventListener('pointermove', move);
        launcher.addEventListener('lostpointercapture',done);
    });
    launcher.onclick = e => { if (!dragged || e.detail===0) open(); dragged=false; };
    window.addEventListener('resize',fitLauncher);
    viewport?.addEventListener('resize',fitLauncher);
    viewport?.addEventListener('scroll',fitLauncher);
    fitLauncher();
    new ResizeObserver(fitLauncher).observe(launcher);
    // One line until there is more to say.
    const grow = () => { input.style.height='auto'; if (input.value) input.style.height=Math.min(120,input.scrollHeight+2)+'px'; };
    input.addEventListener('input', () => { drafts.set(scope, input.value); grow(); });
    const invoke = (name, value) => { try { Promise.resolve(action(name, value)).catch(console.error); } catch (e) { console.error(e); } };
    const send = async () => {
        const text = input.value.trim();
        if (!text || get().consulting || !get().enabled) return;
        drafts.set(scope, ''); input.value = ''; grow();
        const original=scope, spoilers=bared().has(view);
        // Asked where secrets show, so the answer may show them too.
        if (spoilers) bared().add('Chat');
        view = 'Chat';
        const answered=await action('ask', {text, spoilers, about:about?.key});
        about=null;
        // Also when the player went to another chat meanwhile. It waits in the box where it was asked.
        if(!answered && !drafts.get(original)) {
            drafts.set(original,text);
            if(scope===original) {input.value=text;grow();}
        }
        refresh();
    };
    q('#dv3-ask').onclick = send;
    input.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send(); } });

    // Leaving a field saves it and draws the window anew. Between pressing and letting go
    // that would take the button away from under the mouse, and the click with it.
    let pressing=0;
    // Spoilers are shown tab by tab, and stay that way for this chat. Reading the lorebook does not give the plans away.
    const bare=new Map(), bared=()=>bare.get(scope)??bare.set(scope,new Set()).get(scope);
    const released=()=>{if (!pressing) return;pressing=0;if (late) refresh();};
    // A dropdown swallows the release, and has a guard of its own.
    root.addEventListener('pointerdown',e=>{if (!e.target.closest?.('select')) {pressing=Date.now();setTimeout(()=>{if (Date.now()-pressing>=3000) released();},3000);}},true);
    root.addEventListener('click',()=>{pressing=0;},true);
    for (const end of ['pointerup','pointercancel']) window.addEventListener(end,()=>setTimeout(released,0),true);
    function refresh() {
        if (pressing && Date.now()-pressing<3000) {late=true;return;}
        const v = get(), nextScope = String(v.scope ?? '') + '\n' + String(v.persona ?? '');
        if (scope !== nextScope) {
            // An experience that was typed and not set waits for the player in its own chat.
            secretDraft=null;themes.set(scope,{draft:themeDraft,from:themeFrom});
            ({draft:themeDraft,from:themeFrom}=themes.get(nextScope)??{draft:'',from:''});
            drafts.set(scope, input.value); scope = nextScope; input.value = drafts.get(scope) ?? ''; grow(); view = 'Scene'; editing = ''; loreFilter = ''; about = null; people.clear();entries.clear();undo=null;q('#dv3-undo').hidden=true;
        }
        reveal=bared().has(view);
        q('#dv3-settings').setAttribute('aria-pressed',String(view==='Settings'));
        q('#dv3-persona').textContent = v.persona || 'Current story';
        // The closed window still shows when the Director is reading or needs attention.
        const signal=v.error?'error':v.reviewing?'busy':'';
        launcher.dataset.signal=signal;
        launcher.title='Open Director V3'+(signal==='error'?' · '+v.error:signal==='busy'?' · Reviewing the scene':'');
        q('#dv3-ask').disabled = !v.available || !v.enabled || v.consulting;
        input.disabled=!!v.v2Active;
        input.placeholder=v.available&&!v.enabled?'Turn the Director on to talk to it':'Ask the Director privately, or share an idea (Ctrl+Enter sends)';
        if (v.v2Active) {
            q('#dv3-tabs').replaceChildren();
            q('#dv3-guidance').replaceChildren();
            content.innerHTML='<h2>Narrator V2 is active</h2><p>Director V3 is standing by for this chat. Open an ordinary card to playtest V3, or use <code>/director off</code> in the main chat and reopen this window.</p>';
            return;
        }
        const tabs = ['Scene','Cast','Lorebook','Plans','Feedback','Chat'];
        q('#dv3-tabs').innerHTML = tabs.map(t => '<button data-tab="'+t+'" aria-pressed="'+(view===t)+'">'+t+(t==='Feedback'&&v.items.length?' · '+v.items.length:'')+'</button>').join('')+
            (['Scene','Settings','Experience','Truth'].includes(view)?'':'<button id="dv3-reveal" aria-pressed="'+reveal+'" title="Only for this tab">'+(reveal?'Hide spoilers':'Show spoilers')+'</button>');
        q('#dv3-guidance').innerHTML = v.guidance ? '<span>Guidance · '+(v.guidancePrivate && !bared().has('Chat')?'Hidden with spoilers':h((v.guidanceDisplay||v.guidance).replace(/\n/g,' · ')))+'</span> <button data-command="withdraw">Withdraw</button>' : '';
        const s = v.state || {}, waiting = '<p class="dv3-muted">'+(!v.enabled?'Say what you want from this story, or leave both open. Then turn the Director on.':v.busy?'The Director is reading the story now.':v.played>2?'The Director has not read this scene yet. It does so when you write your next line, or right away with Review now.':'The Director reads along from your first line. Review now lets it think ahead at once.')+'</p>';
        const status = '<div class="dv3-status"><span class="dv3-dot '+(v.busy?'busy':v.enabled?'on':'')+'"></span>'+h(v.status || (v.enabled ? 'Ready' : 'Off'))+'</div>', problem = v.error ? '<p class="dv3-error" role="alert">'+h(v.error)+(v.canRetry?' <button data-command="retry">Try again</button>':'')+' <button data-command="dismiss">Dismiss</button></p>' : '';
        const sceneButtons='<div class="dv3-actions">'+(v.enabled?'<button '+(!v.state||(!v.current&&v.due)?'class="dv3-primary" ':'')+'data-command="prepare" title="Reads the scene and plans ahead. It also happens by itself as you play" '+(v.busy || v.paused?'disabled':'')+'>Review now</button> <button data-command="pause" title="'+(v.paused?'Reviews and updates go on':'No reviews, updates or cues until you resume. You can still ask the Director')+'">'+(v.paused?'Resume':'Pause')+'</button> ':'')+(v.enabled?'<button data-command="enable" title="No Director requests in this chat. Its lorebook and Cast stay in use">Turn off</button>':v.state?'<button class="dv3-primary" data-command="enable">Turn on</button>':'')+(v.reviewing?' <button data-command="skip">Skip review</button>':'')+(v.consulting?' <button data-command="cancel">Cancel chat</button>':'')+'</div>';
        let html = '';
        if (view === 'Truth') html=hiddenEditor(v,secretDraft);
        else if (view === 'Experience') html = experienceEditor(v,themeDraft);
        // What is going on comes first, what was chosen beforehand after it. Before the start it is the other way round.
        if (view === 'Scene') html = '<div class="dv3-top">'+status+sceneButtons+'</div>'+(v.error?problem:'')+'<h2>'+(s.theme ? h(s.theme) : v.enabled?'Your story':'Choose your story')+'</h2>'+(s.question?'<p class="dv3-question">'+h(s.question)+'</p>':'')+(s.scene?'<p>'+(v.current?'':'<span class="dv3-muted">Last scene read · </span>')+h(s.scene)+'</p>':waiting)+(v.last?'<p class="dv3-muted">'+h(v.last)+'</p>':'');
        if (view==='Cast')html=actorPanel(v,reveal,editing,people);
        if (view==='Feedback')html=feedbackPanel(v,reveal);
        if (view==='Lorebook')html=lorebookPanel(v,reveal,editing,loreFilter,entries);
        if (view === 'Plans') {
            const plans=Array.isArray(s.plans)?s.plans:[], thread=s.parallel, seen=s.sources?['cast','world'].flatMap(k=>(s[k]??[]).map((line,i)=>[s.sources[k+(i+1)],line])):[], loose=s.sources?s.unverified:[...(s.cast??[]),...(s.world??[])];
            const drop=(what,title)=>' <button data-drop="'+what+'" data-title="'+h(title)+'" title="The Director lets go of it">Drop</button>', turn=title=>v.enabled&&!v.paused?' <button data-about="'+h(title)+'" title="Tell the Director what you want instead">Change</button>':'';
            html='<h2>Plans</h2>';
            if (!v.state) html+='<p>None yet. They come with the Director’s first reading of the story.</p>';
            else if (!reveal) html+='<p>'+(plans.length?'The Director holds '+plans.length+(plans.length===1?' plan':' plans'):'The Director holds no plan right now')+(thread?', and something goes on in the background':'')+'.</p><button class="dv3-primary" data-reveal>Show spoilers</button>';
            else {
                if (s.journey) html+='<h3>The long view · '+h(s.journey.way??0)+' of 10</h3><p>'+h(s.journey.now)+'</p>'+(s.journey.next?'<p class="dv3-muted">'+(/^open\.?$/i.test(s.journey.next)?'The next step is open.':'Already unfolding · '+h(s.journey.next))+'</p>':'');
                html+='<p class="dv3-muted">Plans change as you play. You can redirect or drop any of them.</p>'+(plans.length?plans.map(p=>'<article><div class="dv3-actor-head"><h3>'+h(p.title)+'</h3>'+turn(p.title)+drop('plan',p.title)+'</div>'+(p.plot?'<p><strong>Plot</strong> · '+h(p.plot)+'</p>':'')+'<p>'+(p.plot?'<strong>Plan</strong> · ':'')+h(p.opening)+'</p>'+(p.release?'<p class="dv3-muted">'+(p.plot?'What could change · ':'')+h(p.release)+'</p>':'')+(p.basis?'<details><summary>Why this fits</summary><p>'+h(p.basis)+'</p></details>':'')+'</article>').join(''):'<p>No plan right now.</p>');
                if (thread) html+='<article><small class="dv3-muted">In the background</small><div class="dv3-actor-head"><h3>'+h(thread.thread)+'</h3>'+turn(thread.thread)+drop('thread',thread.thread)+'</div>'+(thread.now?'<p>'+h(thread.now)+'</p>':'')+(thread.unseen?'<p><strong>Unseen</strong> · '+h(thread.unseen)+'</p>':'')+(thread.next?'<p><strong>Could come next</strong> · '+h(thread.next)+'</p>':'')+'</article>';
                const can=v.current&&v.enabled&&!v.paused&&!v.busy;
                if (editing==='cue'&&can) html+='<article class="dv3-form"><h3>Next story move</h3><label>What should happen in the next reply<textarea rows="3" data-cue-text maxlength="400">'+h(s.cue||'')+'</textarea></label><div class="dv3-actions"><button class="dv3-primary" data-cue="save">Use this</button> <button data-cue="close">Cancel</button></div></article>';
                else html+=(s.cue||can||!v.current?'<div class="dv3-actor-head"><h3>'+(v.current?'Next story move':'Last story move')+(s.cue&&s.move?' · '+h(s.move.kind):'')+'</h3>'+(!can?'':(s.cue?'<button data-drop="another" title="Same direction, a different move, just as strong">Another</button> ':'')+'<button data-cue="edit">'+(s.cue?'Edit':'Write one')+'</button>'+(s.cue?' <button data-drop="cue" title="Not now. The next reply goes on without it, and its subject may come back">Drop</button>':''))+'</div>':'')+
                    (!v.current&&v.enabled&&!v.paused?'<div class="dv3-line"><span class="dv3-muted">'+(v.busy?'The Director is reading your latest reply. The next move follows.':'From an earlier reply. The next one is not planned yet.')+'</span>'+(v.busy?'':'<button class="dv3-primary" data-command="prepare" title="Reads your latest reply and plans the next move. Then you can change it">Plan the next move</button>')+'</div>':'')+
                    (s.cue?'':can?'<p class="dv3-muted">None. The cast plays on by itself.</p>'+(s.playing?'<p class="dv3-muted">The next one waits. Still playing · '+h(s.playing)+'</p>':s.ended?'<p class="dv3-muted">The next one waits for your answer. Just over · '+h(s.ended)+'</p>':''):'');
                html+=(s.cue&&editing!=='cue'?'<p>'+h(s.cue)+'</p>'+(s.move?.because?'<p class="dv3-muted">Grows from · '+h(s.move.because)+'</p>':'')+(s.move?.evidence?'<p class="dv3-muted">Evidence · '+h(s.move.evidence)+'</p>':'')+(s.move?.changes?'<p class="dv3-muted">Would change · '+h(s.move.changes)+'</p>':''):'')+(s.reason?'<p class="dv3-muted">Why · '+h(s.reason)+'</p>':'')+
                    (v.current && s.watch?'<h3>Reserved for Watch</h3><p>'+h(s.watch.cue)+'</p>':'')+
                    (s.owed?.length?'<h3>Not forgotten</h3>'+s.owed.map(t=>'<div class="dv3-line"><span>'+h(t)+'</span>'+drop('owed',t)+'</div>').join(''):'')+
                    // Each plot and its plan are shown together above.
                    (s.spine?'<h3>Behind the story</h3><p>'+h(s.spine.truth)+'</p>'+(s.spine.believed?'<p class="dv3-muted">What people believe · '+h(s.spine.believed)+'</p>':'')+(s.spine.proof?.length?'<p class="dv3-muted">What could show it</p>'+list(s.spine.proof):''):'')+
                    (s.offstage?.length?'<h3>Offstage</h3>'+list(s.offstage):'')+
                    (s.movement?'<h3>What changed last</h3><p>'+h(s.movement)+'</p>':'')+backgroundReading(s.background)+castDirection(s.approach);
            }
            if (seen.length || (reveal && loose?.length)) html+='<details class="dv3-log"><summary>What it took from the story</summary>'+seen.map(([from,line])=>'<p><small class="dv3-muted">'+h(from)+'</small><br>'+h(line)+'</p>').join('')+(reveal&&loose?.length?'<h3>Not found word for word</h3>'+list(loose):'')+'</details>';
        }
        if (view === 'Chat') html = '<h2>Private conversation</h2>'+(v.consulting?'<button data-command="cancel">Cancel chat</button>':'')+((v.messages||[]).map((m,i)=>'<article>'+(m.private&&!reveal?'<p class="dv3-muted">Private conversation hidden.</p>':'<div class="dv3-actor-head"><h3>You</h3><button data-unsay="'+h(m.id)+'">Delete</button></div><p>'+h(m.user)+'</p><h3>Director</h3><p>'+h(m.answer)+'</p>'+(m.entries?proposals(m,i,v,reveal):m.applied?'<p class="dv3-muted">Applied · '+h(m.action==='essentials'?'the essentials, see Lorebook':m.idea||'guidance cleared')+'</p>':m.idea||m.action==='withdraw'||m.action==='essentials'?(m.idea?'<div class="dv3-suggestion"><label for="dv3-idea-'+i+'">Suggestion</label><textarea id="dv3-idea-'+i+'" rows="2" maxlength="'+(m.action==='experience'?EXPERIENCE_MAX:m.action==='genre'?GENRE_MAX:GUIDE_MAX)+'">'+h(m.idea)+'</textarea></div>':'')+'<button data-adopt="'+i+'">'+(APPLY[m.action]||'Use as guidance')+'</button>':''))+'</article>').join('')||'<p>Talk about anything: how the run went, why someone did something, a plan for tonight, how the Director reads your experience. Talking changes nothing. A suggestion only counts once you apply it. You can also ask for lorebook entries here.</p>')+
            (v.tastes.length?'<details><summary>What the Director knows you like · '+v.tastes.length+'</summary>'+v.tastes.map(t=>'<p>'+h(t)+' <button data-forget="'+h(t)+'">Forget</button></p>').join('')+'</details>':'')+(about?'<p class="dv3-muted dv3-about">About · '+h(about.title)+' <button data-about-clear>Clear</button></p>':'');
        if (view === 'Settings') html = '<h2>Settings</h2><label for="dv3-profile">Director connection</label><select id="dv3-profile">'+connections(v,v.profile,'Current SillyTavern connection')+'</select>'+
            '<p class="dv3-muted">Plans the story and answers your private questions. Check its model and billing before turning on.</p>'+
            (String(v.profile||'').startsWith('channel:')?'<p class="dv3-muted">This channel uses its own max token and timeout.</p>':'<label for="dv3-budget">Response budget, in tokens</label><input id="dv3-budget" type="number" min="512" max="65536" step="128" value="'+h(v.budget||8192)+'"><p class="dv3-muted">The most one answer may use, thinking included. Raise it when a thinking model comes back empty.</p>');
        if(view==='Scene') {
            if(v.enabled && v.available && !v.paused) {
                if (!v.current && !v.busy && !v.watching && v.due && v.state) {
                    html+='<div class="dv3-pace"><strong>Next</strong><span>Reads the new part when you write your next line · '+h(v.due)+'</span></div>';
                }
                if(v.current&&s.pace&&!v.busy&&!v.watching) {
                    const wording=s.pace==='watch'?'A detail is reserved for Watch. Your next line takes priority.':
                        s.pace==='shared'?'Shared · A background detail is ready if it fits. Your action comes first.':
                        !s.cue?'The cast has room to respond without a cue.':s.yours?'Your own move is ready for the next reply.':
                        s.approach==='initiative'?'Character initiative · An optional motive is ready.':'A motive is ready and can shape the answer.';
                    html+='<div class="dv3-pace"><strong>Next beat</strong><span>'+wording+'</span></div>';
                }
                html+='<div class="dv3-watch"><button data-command="watch" '+(v.busy||v.watching?'disabled':'')+'>'+(v.watching?'Watching…':'Watch next beat')+'</button><span>Let the cast act without a message from you. '+(v.group?'One group round.':'One reply.')+'</span></div>';
            }
            if(v.available) html+=activitySlider(v)+(v.enabled?'<h3>What you want from it</h3>':'')+experienceSummary(v)+genreField(v)+'<button data-hidden="open">Hidden truth · spoilers</button>';
            if(!v.available) html=status+'<h2>Choose a story</h2><p>Open a character or group and choose a persona. The card supplies the setting and cast.</p>';
            // The last step comes last.
            else if (!v.enabled && !v.state) html+='<label for="dv3-profile">Director connection</label><select id="dv3-profile">'+connections(v,v.profile,'Current SillyTavern connection')+'</select><p class="dv3-muted">The model that plans the story. It can differ from the one that writes it.</p><div class="dv3-watch"><button class="dv3-primary" data-command="enable">Turn on</button><span>The Director reads the card and the scene, in a few requests over this connection. Its plans are saved in this chat and travel with it when you export it.</span></div>';
            else html+='<p class="dv3-muted">BaiBai Book · '+h(v.book)+'</p>';
            if(v.available && (v.played||v.history?.length)) html+='<button class="dv3-history-toggle">Story timeline</button>';
        }
        if(view==='Timeline') {
            html='<button data-back-scene>← Scene</button><h2>Story timeline</h2><p class="dv3-muted">This persona · current branch · latest first</p>';
            const chapters=v.chapters?.()??[];
            for(const [i,chapter] of chapters.entries()) {
                const {first,last,time,theme,rows}=chapter;
                const title=(reveal&&theme)||rows.find(r=>r.text&&r.speaker!=='You')?.text.slice(0,68)||rows[0].text.slice(0,68)||'Missing passage';
                html+='<details class="dv3-reading" data-chapter="'+first+'"'+(i||content.dataset.view===view?'':' open')+'><summary>Chapter '+(chapters.length-i)+' · '+h(title)+'</summary>'+
                    '<p class="dv3-muted">Messages '+(first+1)+'–'+(last+1)+(time&&title!==time?' · '+h(time):'')+'</p>';
                for(const r of rows) {
                    const result=uptakeLabel(r.uptake);
                    html+='<p><small>'+h(r.speaker)+' · '+(r.index+1)+'</small><br>'+h(r.text||'No playable text available here.').replace(/\n+/g,'<br>')+'</p>';
                    if(r.sent) html+='<p class="dv3-muted">Cue sent · '+(result||'Uptake unconfirmed')+'</p>';
                    if(reveal&&r.cue) html+='<p><strong>Direction sent</strong> · '+h(r.cue)+'</p>';
                    if(reveal&&r.secret) html+='<p>'+ (r.secret.kind==='shown'?'Revealed to '+h(r.secret.witnesses):'Trace')+' · '+h(r.secret.quote)+'</p>';
                    if(reveal&&r.change) html+='<p><strong>Director’s reading</strong> · '+h(r.change)+'</p>';
                }
                html+='</details>';
            }
            if(!chapters.length) html+='<p>No played messages here yet.</p>';
            if(reveal && v.history.length) html+='<h3>Recent Director readings</h3>';
            if(reveal) for(const point of v.history) {
                const receipt=point.sent?(point.shared?'Shared · Cue sent':point.mode==='watch'?'Watch · Cue sent':point.approach==='initiative'?'Character initiative · Cue sent':'Cue reached the prompt'):point.reserved?'Watch only · unsent':point.cue?(point.approach==='initiative'&&!point.shared?'Character initiative · Unsent':'Proposed only'):'No cue';
                html+='<article class="dv3-reading"><small>Message '+point.index+' · '+receipt+'</small><h3>'+h(point.theme)+'</h3><p class="dv3-question">'+h(point.question)+'</p><p>'+h(point.scene)+'</p>';
                if(uptakeLabel(point.uptake)) html+='<p class="dv3-muted">'+uptakeLabel(point.uptake)+'</p>';
                if(reveal && point.withheld) html+='<p class="dv3-muted">Direction withheld · '+h(point.withheld)+'</p>';
                for(const skill of point.skills??[]) html+='<p class="dv3-muted">Reply '+skill.index+' · '+h(skill.name)+'</p>';
                if(reveal) html+=backgroundReading(point.background)+castDirection(point.approach);
                if(reveal && point.movement) html+='<strong>What changed</strong><p>'+h(point.movement)+'</p>';
                if(reveal && point.cue) html+='<strong>'+(point.move?'Story move · '+h(point.move.kind):'Optional detail')+'</strong><p>'+h(point.cue)+'</p>';
                if(reveal && point.review) html+=point.review.trace?
                    '<strong>Passage selected from reply '+(point.review.replyIndex+1)+'</strong><p>'+h(point.review.trace)+'</p>':
                    '<p class="dv3-muted">No matching passage was confirmed in the reply.</p>';
                if(reveal && point.reason) html+='<p class="dv3-muted">'+h(point.reason)+'</p>';
                html+='</article>';
            }

        }
        if(view==='Settings') html+='<label for="dv3-background">Background connection</label><select id="dv3-background">'+connections(v,v.background,'Same as the Director')+'</select><p class="dv3-muted">Updates the lorebook, reads cards, keeps profiles and compares them. Your replies never wait for it. A small, fast model is enough.</p>';
        if(view==='Settings') html+=channelList(v);
        if(view==='Settings') html+='<label><input type="checkbox" id="dv3-protect" '+(v.protectPlayer!==false?'checked':'')+'> Respect player actions</label><p class="dv3-muted">Remind the cast who agreed to do what, and never to write your words, thoughts or decisions. Your preset decides how much of your movement a reply may show. Applies to player messages while the Director is active.</p>';
        if(view==='Settings'&&v.available) html+='<label><input type="checkbox" data-setting="checkDraft" '+(v.checkDraft?'checked':'')+'> Check serious consequences on Send, in this chat</label><p class="dv3-muted">One extra Director request with your draft and the recent messages, before it is sent. It takes at most '+CHECK_LIMIT/1000+' seconds, so a model that thinks for long may not finish. You can then send anyway. Cancel a warning to keep editing.</p>';
        if(view==='Settings') html+='<label><input type="checkbox" id="dv3-auto-profiles" '+(v.autoProfiles?'checked':'')+'> Update profiles automatically</label><p class="dv3-muted">Reads each card once, then the story at the end of a scene or after about ten reviews. Each is one small request in the background. After that a long card is not sent again, only a short note on it. With this off, reviews keep sending card text. You can always edit a profile in Cast.</p>';
        if(view==='Settings'&&v.available&&(v.state||v.history?.length||v.enabled||v.hasLore)) {
            const wait=v.generating||v.watching?'disabled':'', book=v.hasLore&&!v.lorebook?.()?.left;
            html+='<h3>Start again in this chat</h3><div class="dv3-actions"><button data-over="director" '+wait+'>Start the Director over</button>'+(book?' <button data-over="lorebook" '+wait+'>Reset the lorebook</button>':'')+' <button data-over="cast" '+wait+'>Reset the Cast</button></div>'+
                '<p class="dv3-muted">Starting the Director over clears its reading, plans, notices and private chat. '+(book?'Resetting the lorebook brings back the entries this chat started with, then writes it anew from BaiBai Book’s memory and the latest reply. ':'')+'Resetting the Cast clears every profile and your edits there, then reads the card and the story again. Your story, Experience and Genre stay.</p>';
        }
        if(view==='Settings') {const n=v.prompts().flatMap(g=>g.rows).filter(r=>r.changed).length;html+='<h3>Director prompts</h3><button data-prompt="list">Read and edit</button><p class="dv3-muted">The instructions behind the Director'+(n?' · '+n+' changed by you':'')+'.</p>';}
        if(view==='Settings') html+='<h3>Window</h3><button id="dv3-reset">Reset window position</button><details><summary>Diagnostics</summary>'+list(v.diagnostics)+'</details>';
        if (view==='Settings' && editing.startsWith('channel:')) html=channelForm((v.channels||[]).find(x=>'channel:'+x.id===editing));
        else if (view==='Settings' && editing.startsWith('prompt')) html=promptPage(v,editing,promptDrafts);
        else if (view!=='Scene' && (v.busy||v.error)) html=status+problem+html;
        // A background update never takes a field away while the player is editing.
        const form=editing && ['Cast','Lorebook','Settings'].includes(view) ? editing+'|'+reveal+'|'+scope+'|'+loreFilter : '';
        const active=content.contains(document.activeElement)?document.activeElement:null, same=content.dataset.view===view;
        if (same && form && content.dataset.form===form && ((view==='Settings' && /^(channel|prompt):/.test(editing)) || active?.closest('.dv3-fields,.dv3-form,[data-note-field]'))) {late=true;return;}
        // An open dropdown would close under the player's hand.
        if (same && picking && active===picking.el && Date.now()<picking.until) {late=true;return;}
        late=false;picking=null;
        const kept=same?keepHands(active):null;
        content.dataset.form=form;
        const oldTop = content.scrollTop;
        const previous = content.dataset.view;
        content.dataset.view=view;
        const talk=(v.messages||[]).at(-1)?.id, talked=content.dataset.talk!==String(talk);
        content.dataset.talk=String(talk);
        content.innerHTML = html;
        fillForm();
        giveBack(kept);
        content.scrollTop = view==='Chat' && (talked || previous!==view) ? content.scrollHeight : previous===view ? oldTop : 0;
        if (moved && view==='Lorebook') {
            const card=q('#dv3-content [data-entry="'+moved.uid+'"]');
            if (v.error) moved=null;
            else if (card?.querySelector('[data-lore-level]')?.value===moved.level) {
                const r=card.getBoundingClientRect(), box=content.getBoundingClientRect();
                if (r.top<box.top || r.bottom>box.bottom) card.scrollIntoView({block:'center'});
                moved=null;
            }
        }
    }
    // The window is drawn anew whenever something changes, also in the background. What the
    // player has open, is typing or stands on is found again by its name and its place.
    const placed=el=>JSON.stringify([el.tagName,el.id,Object.entries(el.dataset).filter(([k])=>k!=='on'),
        Object.entries(el.closest('[data-entry],[data-actor],[data-notice],[data-card-note],[data-proposal]')?.dataset??{}),el.tagName==='DETAILS'&&el.dataset.chapter===undefined?el.querySelector('summary')?.textContent.replace(/ · \d+$/,''):'']);
    const TYPED='textarea,input:not([type=checkbox]):not([type=search])', SAVED='#dv3-genre,[data-actor-field],[data-known-field],[data-reading-field],[data-note-field],#dv3-experience,#dv3-budget';
    const settled=new WeakSet();
    content.addEventListener('keydown',e=>{
        if(e.key!=='Enter'||e.isComposing||!e.target.matches('[data-person-name],[data-lore-topic]'))return;
        e.preventDefault();e.target.parentElement.querySelector('button').click();
    });
    // Escape leaves a form. What was typed into a saved field is kept.
    root.addEventListener('keydown',e=>{
        if(e.key!=='Escape'||e.isComposing||!editing||editing.startsWith('channel:'))return;
        e.stopPropagation();e.target.blur?.();leaveForm();refresh();
    });
    function keepHands(active) {
        const typed=[...content.querySelectorAll(TYPED)].filter(el=>el===active ? el.value!==el.defaultValue : el.value!==el.defaultValue && !settled.has(el));
        const chosen=[...content.querySelectorAll('[data-entry-level],[data-propose="put"]')].filter(el=>[...el.options].some(o=>o.selected!==o.defaultSelected));
        return {open:[...content.querySelectorAll('details[open]')].map(placed),typed:[...typed,...chosen].map(el=>[placed(el),el.value,el.scrollTop]),
            active:active&&{at:placed(active),from:active.selectionStart,to:active.selectionEnd,top:active.scrollTop}};
    }
    function giveBack(kept) {
        if (!kept) return;
        const all=new Map();
        for (const el of content.querySelectorAll('details,input,textarea,select,button,summary')) {const at=placed(el);if (!all.has(at)) all.set(at,el);}
        for (const at of kept.open) if (all.get(at)) all.get(at).open=true;
        for (const [at,value,top] of kept.typed) if (all.get(at)) Object.assign(all.get(at),{value,scrollTop:top});
        const el=kept.active && all.get(kept.active.at);
        if (!el) return;
        el.focus({preventScroll:true});el.scrollTop=kept.active.top;
        try {if (kept.active.from!=null) el.setSelectionRange(kept.active.from,kept.active.to);} catch {/* Not a text field. */}
    }
    content.addEventListener('pointerdown',e=>{
        const el=e.target.closest('select');
        if (el && picking?.el!==el) {picking={el,until:Date.now()+20000};setTimeout(()=>{if (late) refresh();},20100);}
        else picking=null;
    });
    content.addEventListener('focusout',()=>{picking=null;if (late) setTimeout(()=>{if (late) refresh();},0);});
    content.addEventListener('input',e=>{
        settled.delete(e.target);
        if(e.target.id==='dv3-activity'){
            const n=e.target.value;
            e.target.setAttribute('aria-valuetext',levels[n]);
            q('.dv3-activity strong').textContent=n+' · '+levels[n];
            q('#dv3-level-hint').textContent=activityHint[n];
        }
    });
    // A form with a Save button keeps what was typed when the player looks at another tab
    // or chat. Only in memory, and gone with Save, Cancel or Escape.
    const formDrafts=new Map(), FIELD=/^data-(?:ch|entry-(?:title|text|keys|level))$/;
    const openForm=()=>q('#dv3-content [data-channel-form],#dv3-content .dv3-form'), draftKey=()=>(editing.startsWith('channel:')?'':scope)+'|'+editing;
    const formFields=form=>[...form.querySelectorAll('input,textarea,select')].map(el=>[[...el.attributes].filter(a=>FIELD.test(a.name)).map(a=>a.name+'='+a.value)[0],el]).filter(([k])=>k);
    const keepForm=()=>{const form=openForm();if (form && editing) formDrafts.set(draftKey(),formFields(form).map(([k,el])=>[k.startsWith('data-ch=')?k:k.split('=')[0],el.type==='checkbox'?el.checked:el.value]));};
    function fillForm() {
        const form=editing && openForm(), draft=form && formDrafts.get(draftKey());
        if (!draft) return;
        const typed=new Map(draft);
        for (const [k,el] of formFields(form)) {const v=typed.get(k.startsWith('data-ch=')?k:k.split('=')[0]);if (v===undefined) continue;if (el.type==='checkbox') el.checked=v;else el.value=v;}
    }
    const leaveForm=()=>{formDrafts.delete(draftKey());editing='';};
    for (const type of ['input','change']) content.addEventListener(type,e=>{if (e.target.closest('[data-channel-form],.dv3-form')) keepForm();});
    // Under a field, why nothing more goes in.
    function tell(field,text) {
        let line=field.parentElement.querySelector('.dv3-full');
        if (!text) {line?.remove();return;}
        if (!line) {line=document.createElement('small');line.className='dv3-full';line.setAttribute('role','status');field.after(line);}
        line.textContent=text;
    }
    content.addEventListener('input',e=>{
        const el=e.target;
        const each=el.dataset.knownField==='knows'?KNOWS.line:['threads','owed'].includes(el.dataset.readingField)?READING[el.dataset.readingField]:0;
        if (each) {const over=Math.max(...el.value.split('\n').map(t=>t.trim().length));tell(el,over>each?'One line holds '+each+' characters. The longest has '+over+' and is cut there.':'');}
        else if (el.closest('.dv3-fields,.dv3-form,.dv3-suggestion') && el.maxLength>0) tell(el,el.value.length>=el.maxLength ? 'Full. This field holds '+el.maxLength+' characters.' : '');
    });
    const promptDrafts=new Map();
    content.addEventListener('input',e=>{
        if(!e.target.matches('[data-prompt-text]'))return;
        const id=q('[data-prompt-form]').dataset.promptForm, now=get().prompts().flatMap(g=>g.rows).find(r=>r.id===id).text;
        if(e.target.value===now)promptDrafts.delete(id);else promptDrafts.set(id,e.target.value);
        q('[data-prompt-state]').textContent=(promptDrafts.has(id)?'Not saved yet. ':'')+'About '+Math.round(e.target.value.length/4.2)+' tokens';
        q('[data-prompt="reset"]').disabled=false;
    });
    function promptButton(what,target) {
        const id=q('[data-prompt-form]')?.dataset.promptForm;
        if(what==='save'||what==='reset') {
            const text=what==='save'?q('[data-prompt-text]').value:'';
            promptDrafts.delete(id);editing='prompts';
            tookOut=0;void takeOut('prompt',{id,text});
        }
        else editing=what==='open'?'prompt:'+target.dataset.id:what==='list'?'prompts':'';
        content.scrollTop=0;refresh();
    }
    async function channelButton(what,target) {
        if(what==='add'||what==='edit') {editing='channel:'+(what==='add'?'new':target.dataset.id);content.scrollTop=0;refresh();q('[data-ch="name"]')?.focus();return;}
        if(what==='close') {leaveForm();refresh();return;}
        if(what==='eye') {const key=q('[data-ch="key"]');key.type=key.type==='password'?'text':'password';target.textContent=key.type==='password'?'Show':'Hide';return;}
        const box=q('[data-channel-form]'), channel={id:box.dataset.channelForm}, result=q('[data-channel-result]');
        for(const el of box.querySelectorAll('[data-ch]'))channel[el.dataset.ch]=el.type==='checkbox'?el.checked:el.value;
        const say=(text,bad)=>{if(!box.isConnected)return;result.textContent=text;result.className=bad?'dv3-error':'dv3-muted';};
        if(what==='delete'&&!window.confirm('Delete the channel “'+channel.name+'”? Its key is removed with it.'))return;
        if(what==='save'||what==='delete') {
            if(what==='save'&&(!channel.url.trim()||!channel.model.trim())) {say('Fill in the API URL and the model first.',true);return;}
            leaveForm();invoke('channel',{do:what,channel});return;
        }
        target.disabled=true;say(what==='test'?'Testing… A thinking model can take a while.':'Asking for the models…');
        try{
            const got=await action('channel',{do:what,channel});
            if(!box.isConnected)return;
            if(what==='test') {
                const url=box.querySelector('[data-ch="url"]'), moved=url.value.trim().replace(/\/+$/,'')!==got.url;
                url.value=got.url;say('It works. Answer · '+got.reply+(moved?' · Address set to '+got.url:''));
            }else{
                const pick=q('[data-channel-models]');
                pick.innerHTML='<option value="">Choose from '+got.length+' models</option>'+got.map(m=>'<option>'+h(m)+'</option>').join('');
                pick.hidden=false;say(got.length+' models found.');
            }
        }catch(e){say(e.message||'That did not work.',true);}
        finally{target.disabled=false;}
    }
    root.addEventListener('click', e => {
        const target = e.target.closest('button'); if (!target) return;
        // The conversation opens at its newest message, every other tab at the top.
        if(target.dataset.tab){view=target.dataset.tab;if(view!=='Chat')content.scrollTop=0;refresh();return;}
        if(target.dataset.choice) {
            const notice=target.closest('[data-notice]');
            invoke('decide',{key:notice.dataset.notice,choice:target.dataset.choice,text:notice.querySelector('[data-fixed]')?.value});return;
        }
        if(target.dataset.discuss) {
            about=get().items.find(p=>p.key===target.dataset.discuss)||null;
            view='Chat';refresh();
            if(!input.value.trim()){input.value='Explain this to me. What would each choice change?';input.dispatchEvent(new Event('input'));}
            input.focus();return;
        }
        if(target.matches('[data-about-clear]')) {about=null;refresh();return;}
        if(target.dataset.channel) {void channelButton(target.dataset.channel,target);return;}
        if(target.dataset.over) {
            const lore=target.dataset.over==='lorebook';
            if(target.dataset.over==='cast') {
                if(window.confirm('Reset the Cast of this chat?\n\nProfiles, your own edits, removed people and joined names are cleared. The Director restores people from the original cards and lorebooks. Others can return when they take part in new play.\n\nYour story, plans and lorebook stay. You can undo this for 15 seconds.')) {editing='';view='Cast';void takeOut('startOver','cast');}
                return;
            }
            if(window.confirm(lore?
                'Reset the lorebook of this chat?\n\nIt goes back to the entries it started with. Story updates, starter entries and your own edits are removed. Original lorebooks are not touched. The Director then writes it anew from BaiBai Book’s memory and the latest reply, in one request.'+(get().enabled&&!get().paused?'':'\n\nThe Director is off, so it writes once you turn it on and play.')+'\n\nThis cannot be undone.':
                'Start the Director over in this chat?\n\nIts reading, plans, World notes, notices and private chat are cleared, and it reads the scene again. Your story, Experience, Genre, Cast and lorebook stay.\n\nThis cannot be undone.')) {
                if(!lore)about=null;
                // Where the result shows up.
                editing='';view=lore?'Lorebook':'Scene';invoke('startOver',target.dataset.over);
            }
            return;
        }
        if(target.dataset.forget) {invoke('forget',target.dataset.forget);return;}
        if(target.dataset.prompt) {promptButton(target.dataset.prompt,target);return;}
        if(target.dataset.unsettle) {void takeOut('unsettle',target.dataset.unsettle);return;}
        if(target.dataset.unsay) {void takeOut('unsay',target.dataset.unsay);return;}
        if(target.dataset.cue) {
            const what=target.dataset.cue, text=what==='save'?q('[data-cue-text]').value.trim():'';
            if (what==='save'&&!text) {q('[data-cue-text]').focus();return;}
            editing=what==='edit'?'cue':'';refresh();
            if (what==='edit') q('[data-cue-text]')?.focus();
            if (what==='save') void takeOut('recue',text);
            return;
        }
        if(target.dataset.drop) {void takeOut('drop',{what:target.dataset.drop,title:target.dataset.title});return;}
        if(target.dataset.undo!==undefined || target.dataset.undoClose!==undefined) {
            const back=undo;undo=null;clearTimeout(undoTimer);q('#dv3-undo').hidden=true;
            if(target.dataset.undo!==undefined)void back?.();
            return;
        }
        if(target.dataset.open) {
            const set=target.dataset.open==='actor'?people:entries, id=target.dataset.open==='actor'?target.dataset.id:Number(target.dataset.id);
            if(!set.delete(id))set.add(id);
            refresh();return;
        }
        if(target.dataset.person) {
            const what=target.dataset.person, name=target.dataset.name??target.closest('[data-actor]')?.dataset.actor;
            if(what==='new') {editing='person:new';content.scrollTop=0;refresh();q('[data-person-name]')?.focus();return;}
            if(what==='add') {
                const box=q('[data-person-name]');
                if(!box.value.trim()) {box.focus();return;}
                void action('person',{do:'add',name:box.value}).then(done=>{
                    if(!done) {box.setCustomValidity('Use a plain name that is not your own persona.');box.reportValidity();box.setCustomValidity('');return;}
                    editing=done;refresh();q('#dv3-content [data-actor-field]')?.focus({preventScroll:true});q('#dv3-content [data-actor]:has([data-actor-field])')?.scrollIntoView({block:'start'});
                });return;
            }
            if(what==='remove'&&editing===name)editing='';
            void (['remove','split'].includes(what)?takeOut('person',{do:what,name}):action('person',{do:what,name}));return;
        }
        if(target.dataset.lore) {
            const what=target.dataset.lore, card=target.closest('[data-entry]'), entry=card&&card.dataset.entry!=='new'?Number(card.dataset.entry):undefined;
            if(what==='new'||what==='edit') {editing='entry:'+(what==='new'?'new':entry);refresh();q('#dv3-content [data-entry-title]')?.focus();return;}
            if(what==='close') {
                leaveForm();refresh();
                q(entry==null?'[data-lore="new"]':'[data-entry="'+entry+'"] [data-lore="edit"]')?.focus();
                return;
            }
            if(what==='save') {
                const fields={title:card.querySelector('[data-entry-title]').value,text:card.querySelector('[data-entry-text]').value,keys:card.querySelector('[data-entry-keys]').value,level:card.querySelector('[data-entry-level]')?.value};
                if(!fields.title.trim()||!fields.text.trim()) {card.querySelector(fields.title.trim()?'[data-entry-text]':'[data-entry-title]').focus();return;}
                // Refused, such as without a trigger word: the form comes back as it was.
                const form=editing, key=draftKey();
                keepForm();editing='';
                Promise.resolve(action('lorebook',entry===undefined?{do:'add',fields}:{do:'edit',uid:entry,fields})).then(()=>{
                    if (!get().error) formDrafts.delete(key);
                    else if (!editing && draftKey()===key.slice(0,key.lastIndexOf('|')+1)) {editing=form;view='Lorebook';refresh();}
                }).catch(console.error);
                return;
            }
            if(what==='refuse') {
                const topic=card?undefined:q('[data-lore-topic]');
                if(topic&&!topic.value.trim()) {topic.focus();return;}
                const title=topic?.value;
                if(topic)topic.value='';
                void takeOut('lorebook',{do:what,uid:entry,title});return;
            }
            invoke('lorebook',{do:what,uid:entry,id:target.dataset.id,on:!!target.dataset.on});return;
        }
        if (target.dataset.pitch!==undefined) {
            const pitch=get().experience?.choices?.[Number(target.dataset.pitch)];
            const editor=q('#dv3-experience');
            if(!pitch||!editor)return;
            const text=target.hasAttribute('data-append') && themeDraft.trim()?themeDraft.trim()+'\n'+pitch:pitch;
            if(text.length>editor.maxLength){
                editor.setCustomValidity('Shorten your draft before adding another idea.');
                editor.reportValidity();editor.setCustomValidity('');
                return;
            }
            editor.value=text;
            editor.dispatchEvent(new Event('input',{bubbles:true}));
            editor.focus();
            return;
        }
        if (target.dataset.correct!==undefined) {
            const s=get().state;
            input.value=s?.heading?'You think I am heading for "'+s.heading.to+'". Correct that. ':'You read my play as "'+(s?.guest||'')+'". Correct that. ';
            input.dispatchEvent(new Event('input'));input.focus();return;
        }
        if(target.dataset.hidden){
            const cmd=target.dataset.hidden, info=get().hidden?.();
            if(cmd==='open'){secretDraft??=info?.text||'';view='Truth';refresh();q('#dv3-hidden')?.focus();return;}
            if(get().generating||get().watching)return;
            const text=secretDraft.trim();
            if(cmd==='save' && (!text || /[<>{}]/.test(text))){q('#dv3-hidden').setCustomValidity('Enter a plain fact without tags or braces.');q('#dv3-hidden').reportValidity();return;}
            if(cmd==='reveal' && text!==info?.text){q('#dv3-hidden').setCustomValidity('Save your edits before revealing.');q('#dv3-hidden').reportValidity();return;}
            if(cmd==='reveal' && !window.confirm('Give this fact to the writer on the next eligible reply?'))return;
            if(cmd==='clear'&&!window.confirm('Clear this private premise? Events already played remain in the story.'))return;
            view='Scene';secretDraft=null;invoke('hidden',cmd==='save'?{text}:cmd);refresh();return;
        }
        if (target.dataset.experience) {
            const command=target.dataset.experience;
            if(command==='ideas'){invoke('themes');return;}
            if(command==='open'){
                // A draft that was not set yet is still there.
                const theme=get().experience?.theme||'';
                if(!themeDraft.trim()||themeDraft===themeFrom)themeDraft=theme;
                themeFrom=theme;
                view='Experience';refresh();q('#dv3-experience')?.focus();return;
            }
            if(command==='save'||command==='clear'){
                // The page may be older than the reply that is being written. The draft stays.
                if(get().generating||get().watching){refresh();return;}
                const text=command==='save'?themeDraft:'';
                view='Scene';themeDraft='';invoke('experience',text);return;
            }
        }
        if(target.matches('[data-actor-edit]')) {
            editing=target.closest('[data-actor]').dataset.actor;refresh();
            q('#dv3-content [data-actor-field]')?.focus({preventScroll:true});q('#dv3-content [data-actor]:has([data-actor-field])')?.scrollIntoView({block:'start'});return;
        }
        if(target.matches('[data-note-edit]')) {
            editing='note:'+target.closest('[data-card-note]').dataset.cardNote;refresh();
            q('#dv3-content [data-note-field]')?.focus();return;
        }
        // Remove can come to lie where Done was.
        if(target.matches('[data-actor-done]')) {
            const actor=target.closest('[data-actor]')?.dataset.actor;
            const note=target.closest('[data-card-note]')?.dataset.cardNote;
            tookOut=Date.now();editing='';refresh();
            const row=[...content.querySelectorAll('[data-actor],[data-card-note]')].find(el=>
                (actor && el.dataset.actor===actor) || (note && el.dataset.cardNote===note));
            (row?.querySelector('[data-actor-edit],[data-note-edit]') ?? q('[data-person="new"]'))?.focus();
            return;
        }
        if(target.dataset.actorKeep) {invoke('amend',{name:target.closest('[data-actor]').dataset.actor,field:target.dataset.actorKeep,value:target.dataset.value});return;}
        if(target.dataset.actorUndo) {invoke('undoProfile',target.dataset.actorUndo);return;}
        if(target.matches('.dv3-history-toggle')) {view='Timeline';refresh();q('[data-back-scene]')?.focus();return;}
        if(target.matches('[data-back-scene]')) {
            const from=view;
            view='Scene';refresh();
            q(from==='Truth'?'[data-hidden="open"]':from==='Experience'?'[data-experience="open"]':'.dv3-history-toggle')?.focus();
            return;
        }
        if (target.id==='dv3-reset') {win.removeAttribute('style');preferred=null;launcher.removeAttribute('style');localSet(launcherKey,{});fit();saveWindow();}
        if (target.id === 'dv3-reveal' || target.dataset.reveal!==undefined) { const on=bared(); on.has(view)?on.delete(view):on.add(view); refresh(); return; }
        if (target.dataset.about!==undefined) {
            input.value=(input.value.trim()?input.value.trimEnd()+'\n':'')+'About “'+target.dataset.about+'”: ';drafts.set(scope,input.value);grow();input.focus();input.setSelectionRange(input.value.length,input.value.length);return;
        }
        // Turn off appears where Turn on was. A double click means it once.
        if (target.dataset.command === 'enable' && Date.now()-switched>900) {switched=Date.now();invoke('enable', !get().enabled);}
        if (target.dataset.command === 'pause') invoke('pause', !get().paused);
        if (target.dataset.command === 'prepare') invoke('prepare');
        if (target.dataset.command === 'watch') invoke('watch');
        if (target.dataset.command === 'fillProfiles') invoke('fillProfiles');
        if (target.dataset.command === 'compareLore') invoke('compareLore');
        if (target.dataset.command === 'cancel') invoke('cancel');
        if (target.dataset.command === 'skip') invoke('skip');
        if (target.dataset.command === 'dismiss') invoke('dismiss');
        if (target.dataset.command === 'retry') takeOut('unstick');
        if (target.dataset.command === 'withdraw') invoke('guide', '');
        if (target.dataset.proposeAdd) {
            const [i,index]=target.dataset.proposeAdd.split(':').map(Number), card=target.closest('[data-proposal]'), get1=k=>card.querySelector('[data-propose="'+k+'"]');
            takeOut('apply',{id:get().messages[i].id,index,fields:{title:get1('title').value,text:get1('text').value,keys:get1('keys').value,always:get1('always').checked,put:get1('put')?.value}});return;
        }
        if (target.dataset.adopt !== undefined) {const m=get().messages[target.dataset.adopt];if(m.action==='essentials')view='Lorebook';void takeOut('apply',{id:m.id,text:q('#dv3-idea-'+target.dataset.adopt)?.value??''}).catch(console.error);return;}
    });
    content.addEventListener('input',e=>{
        if(e.target.id==='dv3-lore-filter') {
            loreFilter=e.target.value;const at=e.target.selectionStart;refresh();
            const box=q('#dv3-lore-filter');box?.focus();box?.setSelectionRange(at,at);return;
        }
        if(e.target.id==='dv3-hidden'){secretDraft=e.target.value;e.target.setCustomValidity('');return;}
        if(e.target.id!=='dv3-experience')return;
        themeDraft=e.target.value;
        q('[data-experience-count]').textContent=room(themeDraft);
        const v=get();
        q('[data-experience="save"]').disabled=!themeDraft.trim()||v.generating||v.watching;
    });
    content.addEventListener('change', e => {
        picking=null;
        if(e.target.matches(SAVED))settled.add(e.target);
        if(e.target.dataset.noteField!==undefined){
            invoke('amendNote',{card:e.target.closest('[data-card-note]').dataset.cardNote,value:e.target.value});
            return;
        }
        if(e.target.dataset.loreLevel!==undefined){
            // It moves to another group. The view follows it there.
            moved={uid:Number(e.target.closest('[data-entry]').dataset.entry),level:e.target.value};
            invoke('lorebook',{do:'level',...moved});
            return;
        }
        if(e.target.matches('[data-person-join]')) {
            const name=e.target.closest('[data-actor]').dataset.actor, into=e.target.value;
            if(into) {editing='';people.add(into);void takeOut('person',{do:'join',name,into});}
            return;
        }
        if(e.target.dataset.actorAdd){
            const pick=e.target, f=pick.dataset.actorAdd, box=q('#dv3-content [data-actor-field="'+f+'"]'), word=pick.value, next=join(box.value,word,f,OWN[f]);
            pick.value='';
            tell(box,next===null&&word?refused(box.value,word,OWN[f]):'');
            if(next!==null) {box.value=next;box.scrollTop=box.scrollHeight;invoke('amend',{name:pick.closest('[data-actor]').dataset.actor,field:f,value:next});}
            return;
        }
        if(e.target.dataset.knownField){
            invoke('know',{name:e.target.closest('[data-actor]').dataset.actor,field:e.target.dataset.knownField,value:e.target.value});return;
        }
        if(e.target.dataset.readingField){
            invoke('rethink',{name:e.target.closest('[data-actor]').dataset.actor,field:e.target.dataset.readingField,value:e.target.value});
            return;
        }
        if(e.target.dataset.actorField){
            invoke('amend',{name:e.target.closest('[data-actor]').dataset.actor,field:e.target.dataset.actorField,value:e.target.value});
            return;
        }
        if(e.target.matches('[data-channel-models]')) {if(e.target.value)q('[data-ch="model"]').value=e.target.value;keepForm();return;}
        if(e.target.id==='dv3-genre') {invoke('genre',e.target.value);return;}
        if(e.target.id==='dv3-background') {invoke('background',e.target.value);return;}
        if(e.target.id==='dv3-auto-profiles') invoke('autoProfiles',e.target.checked);
        if(e.target.dataset.setting){
            const {setting,avatar}=e.target.dataset;
            invoke(setting,avatar?{avatar,value:e.target.value}:e.target.type==='checkbox'?e.target.checked:e.target.value);
            return;
        }
        if(e.target.id==='dv3-protect') invoke('protectPlayer',e.target.checked);
        if (e.target.id === 'dv3-profile') invoke('profile', e.target.value);
        if (e.target.id === 'dv3-budget') invoke('budget', Number(e.target.value));
    });
    const menu = document.querySelector('#extensionsMenu, #extensions_menu');
    if (menu) {
        const entry = document.createElement('div'); entry.id='dv3-menu-entry'; entry.className='list-group-item flex-container flexGap5 interactable'; entry.tabIndex=0; entry.textContent='✦ Director V3';
        entry.onclick = open; entry.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } };
        menu.append(entry);
    }
    refresh();
    return refresh;
}

