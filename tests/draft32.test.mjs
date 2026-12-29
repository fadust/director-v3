import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chatMessages} from '../agent.js';
import {EXPERIENCE_MAX} from '../story.js';

test('the private chat sees the whole of a long draft it wrote',()=>{
    const draft='START '+'a'.repeat(1100)+' MIDDLE '+'b'.repeat(1100)+' END';
    assert.ok(draft.length<=EXPERIENCE_MAX);
    const [,packet]=chatMessages({text:'change the middle',scene:[],messages:[{user:'write one',answer:'Here.',idea:draft,action:'experience',private:false}]});
    assert.equal(JSON.parse(packet.content).conversation[0].idea,draft);
});

test('a class that adds its own words is never used on a button that has words',()=>{
    const ui=readFileSync(new URL('../ui.js',import.meta.url),'utf8'), css=readFileSync(new URL('../style.css',import.meta.url),'utf8');
    const adds=[...css.matchAll(/\.(dv3-[\w-]+)::(?:after|before)\s*\{[^}]*content:\s*'[^']*\w[^']*'/g)].map(m=>m[1]);
    assert.ok(adds.includes('dv3-unfold'));
    for(const name of adds)assert.doesNotMatch(ui,new RegExp('<button[^>]*class="[^"]*\\b'+name+'\\b'),name);
});
