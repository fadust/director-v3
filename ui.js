const h = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const list = items => Array.isArray(items) && items.length ? '<ul>' + items.map(item => '<li>' + h(typeof item === 'string' ? item : JSON.stringify(item)) + '</li>').join('') + '</ul>' : '<p class="dv3-muted">Nothing here yet.</p>';
const localGet = (key, fallback = null) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const localSet = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} };

const options=(items,selected)=>Object.entries(items).map(([key,label])=>'<option value="'+h(key)+'" '+(key===selected?'selected':'')+'>'+h(label)+'</option>').join('');
function castPanel(v){
    const types={character:'Character',world:'World only',narrator:'Narrator',both:'World + narrator'};
    const presence={auto:'Auto',present:'Present',away:'Away',remote:'Remote'};
    return '<h3>Group presentation</h3><select data-setting="mode" aria-label="Presentation">'+options({auto:'Auto · unify with a narrator',individual:'Individual replies',unified:'Unified narrative'},v.mode)+'</select>'+
        '<p class="dv3-muted">Assign a world or narrator here. Keep the narrator unmuted. Use ST’s Swap character cards for large groups. Presence overrides last until you choose Auto.</p>'+
        (v.mode==='unified'&&!v.roster.some(m=>!m.muted&&['narrator','both'].includes(m.role))?'<p class="dv3-error">Assign an unmuted narrator first. Using individual replies.</p>':'')+
        v.roster.map(m=>'<article><strong>'+h(m.name)+'</strong> · '+h(m.presence)+(m.muted?' · muted':'')+
            (m.role==='character'&&m.suggest!=='character'?'<p>Suggested role · '+types[m.suggest]+'</p>':'')+
            '<div class="dv3-pair"><select aria-label="Role for '+h(m.name)+'" data-setting="role" data-avatar="'+h(m.id)+'">'+options(types,m.role)+'</select>'+
            '<select aria-label="Presence of '+h(m.name)+'" data-setting="presence" data-avatar="'+h(m.id)+'">'+options(presence,m.override)+'</select></div>'+
            (m.book?'<small>'+h(m.book)+'</small>':'')+'</article>').join('');
}
function feedbackPanel(v,reveal,spoilerButton) {
    const {file,missing=[],unbound=[],book,sources=[]}=v.campaign;
    const busy=v.busy?'disabled':'';
    const build=file?'Import new sources':'Create campaign copy';
    let html='<h2>Campaign feedback</h2><p class="dv3-muted">Campaign copies are separate World Info files. V3 uses yours only in this active chat. Keep it out of Global World Info.</p>';
    if(!v.available)return html+'<p>Open a chat first.</p>';
    html+=file?'<strong>'+h(file)+'</strong><p>'+(book?Object.keys(book.entries).length+' entries · '+book.dv3.active.length+' active revisions':'Turn on and resume to load the campaign.')+'</p>':'<p>'+sources.length+' source books. Snapshot them to keep future source updates separate.</p>';
    if(missing.length)html+='<p class="dv3-error">Import or reconnect missing books · '+h(missing.join(', '))+'</p>';
    if(unbound.length)html+='<p>New bindings · '+h(unbound.join(', '))+'</p>';
    html+='<details><summary>Sources</summary>'+list(sources)+'</details>';
    html+='<div class="dv3-actions"><button class="dv3-primary" data-tool="build" '+busy+'>'+build+'</button>'+
        (book&&v.enabled&&!v.paused?' <button data-tool="audit" '+busy+'>Audit 30 entries</button>':'')+'</div>';
    if(book)html+='<p class="dv3-muted">Audit sends one batch and recent scene text to the Director connection. '+h(v.auditStatus||'')+'</p>'+
        '<label>Campaign updates</label><select data-setting="policy">'+options({manual:'Manual · review every draft',assisted:'Assisted · exact new facts',automatic:'Automatic · also append exact facts'},v.policy)+'</select>'+
        '<p class="dv3-muted">Only verbatim cast evidence qualifies for automatic changes. Always review merges and rewrites.</p>';
    html+='<label><input type="checkbox" data-setting="checkDraft" '+(v.checkDraft?'checked':'')+'> Check serious consequences on Send</label><p class="dv3-muted">Optional extra Director request with your draft and recent visible messages. Cancel a warning to keep editing.</p>';
    html+=spoilerButton;
    if(!reveal)html+='<p class="dv3-muted">Reveal spoilers to compare campaign sources and review private recommendations.</p>';
    if(!v.items.length)html+='<p>No pending recommendations.</p>';
    for(const p of v.items){
        if(!reveal&&p.kind!=='critical')continue;
        html+='<article data-item="'+h(p.key)+'"><h3>'+h(p.kind)+' · '+h(p.title)+'</h3>';
        if(['update','create','merge'].includes(p.kind)){
            html+='<p>'+h(p.reason)+'</p>';
            for(const e of [p.original,p.second].filter(Boolean)){
                html+='<small>#'+e.uid+' · '+h(e.dv3?.map(r=>r.name+' #'+r.uid).join(', '))+'</small><p>'+h(e.content)+'</p>';
            }
            if(p.evidence)html+='<p>Message '+p.message+' · '+h(p.evidence)+'</p>';
            html+='<label>Proposed entry</label><textarea rows="5" data-copy>'+h(p.content)+'</textarea><label>Keys · one per line</label><textarea rows="2" data-keys>'+h(p.keys.join('\n'))+'</textarea>'+
                '<button data-tool="commit" '+busy+'>Apply to copy</button> ';
        }else html+='<p>'+h(p.content)+'</p>';
        html+='<button data-tool="discuss">Ask Director</button> <button data-tool="dismiss">Dismiss</button></article>';
    }
    if(reveal&&book)html+='<details><summary>Revision history</summary>'+list(book.dv3.revisions.filter(r=>book.dv3.active.includes(r.id)).reverse().map(r=>r.at.split('.')[0]+' · '+r.reason))+'</details>';
    if(reveal&&book?.dv3.active.length)html+='<button data-tool="undo" data-id="'+h(book.dv3.active.at(-1))+'" '+busy+'>Undo latest revision</button>';
    return html;
}

const backgroundReading = value => {
    const label = {change:'New development',repeat:'Familiar detail repeated',asked:'Player asked about it',quiet:'Stayed out of the reply'}[value];
    return label ? '<p class="dv3-muted">Background in this reply · '+h(label)+'</p>' : '';
};
const castDirection = value => {
    const label = {listen:'Listen and leave room',initiative:'Act on a motive',respond:'Follow the exchange'}[value];
    return label ? '<p class="dv3-muted">Next reply · '+h(label)+'</p>' : '';
};

function experienceSummary(v) {
    if(!v.enabled)return '';
    const {theme,choices=[]}=v.experience||{};
    const label=theme?'Edit experience':choices.length?'Choose experience · '+choices.length+' ideas':'Choose experience';
    return '<div class="dv3-experience"><div><small>Experience for this chat</small><div>'+h(theme||'Free play')+'</div>'+
        (theme&&v.state?.arc?'<div class="dv3-muted dv3-arc">So far · '+h(v.state.arc)+'</div>':'')+'</div>'+
        '<button data-experience="open">'+label+'</button></div>'+
        // Shown openly so a wrong read can be corrected.
        (v.state?.guest||v.state?.heading?'<p class="dv3-muted dv3-guest">'+(v.state.guest?'How the Director reads your play · '+h(v.state.guest):'')+
            (v.state.heading?(v.state.guest?'<br>':'')+'Where you seem to be heading · '+h(v.state.heading.to)+(v.state.heading.sign?' (“'+h(v.state.heading.sign)+'”)':''):'')+' <button data-correct>Correct this</button></p>':'');
}
const uptakeLabel = value => ({taken:'You took it up',watched:'You watched it play out',declined:'You turned it down',ignored:'You went another way',unplayed:'The cast did not play it'}[value] ?? '');
function experienceEditor(v,draft) {
    const {theme,choices=[]}=v.experience||{};
    const locked=v.busy||v.generating||v.watching;
    const ideas=choices.map((pitch,i)=>'<li><span>'+h(pitch)+'</span><div>'+
        '<button data-pitch="'+i+'" aria-label="Use idea '+(i+1)+'">Use</button> <button data-pitch="'+i+'" data-append aria-label="Add idea '+(i+1)+'">Add</button></div></li>').join('');
    return '<button data-back-scene>← Scene</button><h2>Choose your experience</h2>'+
        '<p>Use an idea, add another or write your own. You decide where the story goes.</p>'+
        '<div class="dv3-chooser"><div><h3>Director’s ideas</h3>'+
        (ideas?'<ul class="dv3-pitches">'+ideas+'</ul>':'<p class="dv3-muted">No suggestions yet. You can set a custom theme now.</p>')+
        '<button data-experience="ideas" '+(locked||v.paused?'disabled':'')+'>Ask for new ideas</button> <small class="dv3-muted">Runs a Director review.</small></div>'+
        '<div><label for="dv3-experience">Your theme</label><textarea id="dv3-experience" maxlength="1200" rows="6" placeholder="A household rivalry with dry humor and surprising alliances">'+h(draft)+'</textarea>'+
        '<div class="dv3-actions"><button class="dv3-primary" data-experience="save" '+(locked||!draft.trim()?'disabled':'')+'>Set experience</button> '+
        '<button data-experience="clear" '+(locked?'disabled':'')+'>Free play</button></div>'+
        '<p class="dv3-muted">'+(locked?'Wait for the current turn to finish.':theme?'Changes take effect on your next turn.':'Free play leaves the theme open.')+'</p></div></div>';
}

/** Mount the Director window. The caller owns state and all model operations. */
export function mount(get, action) {
    const root = document.createElement('div');
    root.id = 'dv3-root';
    root.innerHTML = '<button id="dv3-launcher" title="Open Director V3" aria-label="Open Director V3">✦</button><section id="dv3-window" aria-label="Director V3" hidden><header id="dv3-handle"><span class="dv3-mark">✦</span><strong>Director V3</strong><span id="dv3-persona"></span><button id="dv3-settings" title="Settings" aria-label="Settings">⚙</button><button id="dv3-minimize" title="Minimize" aria-label="Minimize">−</button><button id="dv3-close" title="Close" aria-label="Close">×</button></header><nav id="dv3-tabs" aria-label="Director sections"></nav><div id="dv3-content" aria-live="polite"></div><footer><div id="dv3-guidance"></div><label for="dv3-chat-input">Private Director chat</label><div class="dv3-compose"><textarea id="dv3-chat-input" rows="2" placeholder="Ask a question or share an idea"></textarea><button id="dv3-ask">Send</button></div></footer></section>';
    document.body.append(root);
    const q = selector => root.querySelector(selector), win = q('#dv3-window'), launcher = q('#dv3-launcher');
    const icon = '<svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M3 10h18v10H3zM3 10 2 6l18-4 1 4zM7 5l4 3m2-4 4 3M3 14h18"/></svg>';
    launcher.innerHTML = q('.dv3-mark').innerHTML = icon;
    q('#dv3-minimize').textContent = '−';
    const handle = q('#dv3-handle'), content = q('#dv3-content'), input = q('#dv3-chat-input');
    const drafts = new Map();
    let scope = '', view = 'Scene', reveal = false, themeDraft = '';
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
    const open = () => { win.hidden = false; launcher.hidden = true; requestAnimationFrame(fit); refresh(); };
    const close = () => { win.hidden = true; launcher.hidden = false; reveal = false; fitLauncher(); };
    q('#dv3-minimize').onclick = close;
    q('#dv3-close').onclick = close;
    q('#dv3-settings').onclick = () => { view = 'Settings'; refresh(); };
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
    input.addEventListener('input', () => drafts.set(scope, input.value));
    const invoke = (name, value) => { try { Promise.resolve(action(name, value)).catch(console.error); } catch (e) { console.error(e); } };
    const send = async () => {
        const text = input.value.trim();
        if (!text || get().consulting || !get().enabled) return;
        drafts.set(scope, ''); input.value = '';
        const before=get().messages.at(-1), original=scope;
        view = 'Chat';
        await action('ask', {text, spoilers:reveal});
        if(get().messages.at(-1)===before && !drafts.get(original)) {
            drafts.set(original,text);
            if(scope===original) input.value=text;
        }
        refresh();
    };
    q('#dv3-ask').onclick = send;
    input.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send(); } });

    function refresh() {
        const v = get(), nextScope = String(v.scope ?? '') + '\n' + String(v.persona ?? '');
        if (scope !== nextScope) {
            themeDraft='';
            drafts.set(scope, input.value); scope = nextScope; input.value = drafts.get(scope) ?? ''; reveal = false; view = 'Scene';
        }
        q('#dv3-persona').textContent = v.persona || 'Current story';
        // The closed window still shows when the Director is reading or needs attention.
        const signal=v.error?'error':v.reviewing?'busy':'';
        launcher.dataset.signal=signal;
        launcher.title='Open Director V3'+(signal==='error'?' · '+v.error:signal==='busy'?' · Reviewing the scene':'');
        q('#dv3-ask').disabled = !v.available || !v.enabled || v.consulting;
        input.disabled=!!v.v2Active;
        if (v.v2Active) {
            q('#dv3-tabs').replaceChildren();
            q('#dv3-guidance').replaceChildren();
            content.innerHTML='<h2>Narrator V2 is active</h2><p>Director V3 is standing by for this chat. Open an ordinary card to playtest V3, or use <code>/director off</code> in the main chat and reopen this window.</p>';
            return;
        }
        const tabs = ['Scene','Cast','World','Plans','Feedback','Chat'];
        q('#dv3-tabs').innerHTML = tabs.map(t => '<button data-tab="'+t+'" aria-pressed="'+(view===t)+'">'+t+(t==='Feedback'&&v.items.length?' · '+v.items.length:'')+'</button>').join('');
        q('#dv3-guidance').innerHTML = v.guidance ? '<span>Guidance · '+(v.guidancePrivate && !reveal?'Hidden with spoilers':h(v.guidance))+'</span> <button data-command="withdraw">Withdraw</button>' : '';
        const s = v.state || {}, waiting = '<p class="dv3-muted">Prepare the Director to begin developing this story.</p>';
        const status = '<div class="dv3-status"><span class="dv3-dot '+(v.busy?'busy':v.enabled?'on':'')+'"></span>'+h(v.status || (v.enabled ? 'Ready' : 'Off'))+'</div>'+(v.error ? '<p class="dv3-error" role="alert">'+h(v.error)+'</p>' : '');
        const spoilerButton = '<button id="dv3-reveal" aria-pressed="'+reveal+'">'+(reveal?'Hide spoilers':'Reveal spoilers')+'</button>';
        let html = '';
        if (view === 'Experience') html = experienceEditor(v,themeDraft);
        if (view === 'Scene') html = status + experienceSummary(v) + '<h2>'+(s.theme ? h(s.theme) : 'Your story')+'</h2>'+(s.question?'<p class="dv3-question">'+h(s.question)+'</p>':'')+(s.scene?'<h3>'+(v.current?'Current scene':'Last reviewed scene')+'</h3><p>'+h(s.scene)+'</p>':waiting)+'<div class="dv3-actions"><button data-command="enable">'+(v.enabled?'Turn off':'Turn on')+'</button> '+(v.enabled?'<button data-command="pause">'+(v.paused?'Resume':'Pause')+'</button> <button class="dv3-primary" data-command="prepare" '+(v.busy || v.paused?'disabled':'')+'>Prepare story</button>':'')+(v.reviewing?' <button data-command="skip">Skip review</button>':'')+(v.consulting?' <button data-command="cancel">Cancel chat</button>':'')+'</div>'+(v.last?'<h3>Recent activity</h3><p>'+h(v.last)+'</p>':'');
        if (view === 'Cast'||view==='World') {
            const key=view.toLowerCase(), entries=s.sources?s[key]:[];
            const hidden=s.sources?s.unverified:[...(s.cast??[]),...(s.world??[])];
            html='<h2>'+view+'</h2><p class="dv3-muted">From the selected conversation</p>';
            html+=entries.length?entries.map((line,i)=>'<article><small>'+h(s.sources[key+(i+1)])+'</small><p>'+h(line)+'</p></article>').join(''):'<p>No verified excerpts in this reading.</p>';
            html+=spoilerButton;
            if(reveal && hidden?.length) html+='<h3>Unverified observations</h3>'+list(hidden);
            if(reveal && view==='World') html+='<h3>Offstage</h3>'+list(s.offstage);
        }
        if (view==='Cast'&&v.group)html=castPanel(v)+html;
        if (view==='Feedback')html=feedbackPanel(v,reveal,spoilerButton);
        if (view === 'Plans') html = '<h2>Future plans</h2><p class="dv3-muted">Private possibilities can change as the story unfolds.</p>'+spoilerButton+(reveal?(Array.isArray(s.plans)&&s.plans.length?s.plans.map(p=>'<article><h3>'+h(p.title)+'</h3><p>'+h(p.opening)+'</p>'+(p.release?'<p class="dv3-muted">'+h(p.release)+'</p>':'')+(p.basis?'<details><summary>Why this fits</summary><p>'+h(p.basis)+'</p></details>':'')+'</article>').join(''):'<p>There are no plans yet.</p>')+(s.journey?'<h3>The long view · '+h(s.journey.way??0)+' of 10</h3><p>'+h(s.journey.now)+'</p>'+(s.journey.next?'<p class="dv3-muted">Next · '+h(s.journey.next)+'</p>':''):'')+(s.spine?'<h3>Behind the story</h3><p>'+h(s.spine.truth)+'</p>'+(s.spine.believed?'<p class="dv3-muted">What people believe · '+h(s.spine.believed)+'</p>':'')+(s.spine.proof?.length?'<p class="dv3-muted">What could show it</p>'+list(s.spine.proof):''):'')+(s.owed?'<h3>Not forgotten</h3>'+list(s.owed):'')+(s.wants?'<h3>What they are after</h3>'+Object.entries(s.wants).map(([name,want])=>'<p><strong>'+h(name)+'</strong> · '+h(want)+'</p>').join(''):'')+(s.cue?'<h3>Next story move'+(s.move?' · '+h(s.move.kind):'')+'</h3><p>'+h(s.cue)+'</p>'+(s.move?.because?'<p class="dv3-muted">Grows from · '+h(s.move.because)+'</p>':'')+(s.move?.changes?'<p class="dv3-muted">Would change · '+h(s.move.changes)+'</p>':''):'')+(s.reason?'<p class="dv3-muted">'+h(s.reason)+'</p>':''):'');
        if (view === 'Chat') html = '<h2>Private conversation</h2>'+spoilerButton+((v.messages||[]).map((m,i)=>'<article>'+(m.private&&!reveal?'<p class="dv3-muted">Private conversation hidden.</p>':'<h3>You</h3><p>'+h(m.user)+'</p><h3>Director</h3><p>'+h(m.answer)+'</p>'+(m.idea?'<label for="dv3-idea-'+i+'">Idea to adopt</label><textarea id="dv3-idea-'+i+'" rows="2">'+h(m.idea)+'</textarea><button data-adopt="'+i+'">Use this idea</button>':''))+'</article>').join('')||'<p>Talk to the Director about the story, tone or an idea.</p>');
        if (view === 'Settings') html = '<h2>Settings</h2><label for="dv3-profile">Director connection</label><select id="dv3-profile"><option value="">Current connection</option>'+(v.profiles||[]).map(p=>'<option value="'+h(p.id)+'" '+(p.id===v.profile?'selected':'')+'>'+h(p.name)+'</option>').join('')+'</select><label for="dv3-budget">Response budget</label><input id="dv3-budget" type="number" min="512" max="16384" step="128" value="'+h(v.budget||8192)+'"><p class="dv3-muted">BaiBai Book · '+h(v.book||'Unavailable')+'</p><details><summary>Diagnostics</summary>'+list(v.diagnostics)+'</details>';
        if(view==='Scene') {
            if(v.enabled && v.available && !v.paused) {
                if (!v.current && !v.busy && !v.watching) {
                    html+='<div class="dv3-pace"><strong>Background review</strong><span>'+(v.due?'Reviewed when you write your next line · '+h(v.due):'Completed replies are reviewed before the next turn.')+'</span></div>';
                }
                if(v.current&&s.pace&&!v.busy&&!v.watching) {
                    const wording=s.pace==='watch'?'A detail is reserved for Watch. Your next line takes priority.':
                        s.pace==='shared'?'Shared · A background detail is ready if it fits. Your action comes first.':
                        s.approach==='initiative'&&s.cue?'Character initiative · An optional motive is ready.':'The cast has room to respond without a cue.';
                    html+='<div class="dv3-pace"><strong>Next beat</strong><span>'+wording+'</span></div>';
                }
                html+='<div class="dv3-watch"><button class="dv3-primary" data-command="watch" '+(v.busy||v.watching?'disabled':'')+'>'+(v.watching?'Watching…':'Watch next beat')+'</button><span>Let the cast act without a message from you. '+(v.group?'One group round.':'One reply.')+'</span></div>';
            }
            if(!v.available) html=status+'<h2>Choose a story</h2><p>Open a character or group and choose a persona. The card supplies the setting and cast.</p>';
            else if (!v.enabled) html+='<p class="dv3-muted">Turning on starts a review using your selected connection. Private plans and conversations are saved in this chat’s metadata and can travel with exported chats.</p>';
            else html+='<p class="dv3-muted">BaiBai Book · '+h(v.book)+'</p>';
            if(v.available && v.history?.length) html+='<button class="dv3-history-toggle">Story timeline · '+v.history.length+' readings</button>';
        }
        if(view==='Plans' && reveal && v.current && s.watch) html+='<h3>Reserved for Watch</h3><p>'+h(s.watch.cue)+'</p>';
        if(view==='World' && reveal) html+=backgroundReading(s.background)+castDirection(s.approach);
        if(view==='World' && reveal && s.parallel) {
            const thread=s.parallel;
            html+='<article><small>In the background · private</small><h3>'+h(thread.thread)+'</h3>'+
                (thread.now?'<p>'+h(thread.now)+'</p>':'')+
                (thread.unseen?'<strong>Offstage · Director only</strong><p>'+h(thread.unseen)+'</p>':'')+
                (thread.next?'<strong>Possible next change</strong><p>'+h(thread.next)+'</p>':'')+'</article>';
        }
        if(view==='World' && reveal && s.movement) html+='<h3>What changed</h3><p>'+h(s.movement)+'</p>';
        if(view==='Timeline') {
            html='<button data-back-scene>← Scene</button><h2>Story timeline</h2><p class="dv3-muted">This persona · current branch · latest first</p>'+spoilerButton;
            for(const point of v.history) {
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
            if(!v.history.length) html+='<p>Prepare this persona to start a timeline.</p>';
        }
        if(view==='Settings') html+='<p class="dv3-muted">This profile handles private consultation and background review. Check its model and billing before turning on.</p><button id="dv3-reset">Reset window</button>';
        if(view==='Settings') html+='<label><input type="checkbox" id="dv3-protect" '+(v.protectPlayer!==false?'checked':'')+'> Respect player actions</label><p class="dv3-muted">Remind the cast who agreed to do what, even when there is no story cue. Applies to player messages while the Director is active.</p>';
        if (view!=='Scene' && (v.busy||v.error)) html=status+html;
        const oldTop = content.scrollTop;
        const previous = content.dataset.view;
        content.dataset.view=view;
        content.innerHTML = html;
        content.scrollTop = view==='Chat' ? content.scrollHeight : previous===view ? oldTop : 0;
    }
    q('#dv3-tabs').addEventListener('click', e => { if (e.target.dataset.tab) { view = e.target.dataset.tab; content.scrollTop = 0; refresh(); } });
    root.addEventListener('click', e => {
        const target = e.target.closest('button'); if (!target) return;
        if(target.dataset.tool){
            const tool=target.dataset.tool, article=target.closest('article'),key=article?.dataset.item;
            if(tool==='undo'){invoke(tool,target.dataset.id);return;}
            if(tool==='discuss'){
                const item=get().items.find(p=>p.key===key);
                if(item){input.value='What should I change about '+item.title+'? '+item.content;input.dispatchEvent(new Event('input'));input.focus();}
                return;
            }
            if(tool==='commit'){
                const keys=article.querySelector('[data-keys]').value.split('\n').map(k=>k.trim()).filter(Boolean);
                invoke(tool,{key,keys,content:article.querySelector('[data-copy]').value});return;
            }
            invoke(tool,key);return;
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
        if (target.dataset.experience) {
            const command=target.dataset.experience;
            if(command==='ideas'){invoke('themes');return;}
            if(command==='open'){
                themeDraft=get().experience?.theme||'';
                view='Experience';refresh();return;
            }
            if(command==='save'||command==='clear'){
                view='Scene';invoke('experience',command==='save'?themeDraft:'');return;
            }
        }
        if(target.matches('.dv3-history-toggle')) {view='Timeline';refresh();return;}
        if(target.matches('[data-back-scene]')) {view='Scene';refresh();return;}
        if (target.id==='dv3-reset') {win.removeAttribute('style');preferred=null;launcher.removeAttribute('style');localSet(launcherKey,{});fit();saveWindow();}
        if (target.id === 'dv3-reveal') { reveal = !reveal; refresh(); }
        if (target.dataset.command === 'enable') invoke('enable', !get().enabled);
        if (target.dataset.command === 'pause') invoke('pause', !get().paused);
        if (target.dataset.command === 'prepare') invoke('prepare');
        if (target.dataset.command === 'watch') invoke('watch');
        if (target.dataset.command === 'cancel') invoke('cancel');
        if (target.dataset.command === 'skip') invoke('skip');
        if (target.dataset.command === 'withdraw') invoke('guide', '');
        if (target.dataset.adopt !== undefined) { const idea = q('#dv3-idea-'+target.dataset.adopt); if (idea) invoke('guide', {text:idea.value,private:!!get().messages[target.dataset.adopt]?.private}); }
    });
    content.addEventListener('input',e=>{
        if(e.target.id!=='dv3-experience')return;
        themeDraft=e.target.value;
        const v=get();
        q('[data-experience="save"]').disabled=!themeDraft.trim()||v.busy||v.generating||v.watching;
    });
    content.addEventListener('change', e => {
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

