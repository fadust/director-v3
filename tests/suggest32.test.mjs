// Ready words in the Cast form save typing and never replace the player's own.
import test from 'node:test';
import assert from 'node:assert/strict';
import {CHOICES,ADD,additions,join,refused} from '../suggest.js';
import {FIELDS} from '../profiles.js';

test('words are added to what is there, once, and only when they fit',()=>{
    assert.equal(join('','proud','core',150),'proud');
    assert.equal(join('proud, blunt.','kind','core',150),'proud, blunt, kind');
    assert.equal(join('Proud','proud','core',150),null);
    assert.equal(join('known for her kindness','kind','core',150),'known for her kindness, kind');
    assert.equal(join('Runs the inn','Rowan’s friend.','ties',240),'Runs the inn. Rowan’s friend.');
    assert.equal(join('Rowan’s friend.','Tom (old)’s rival.','ties',240),'Rowan’s friend. Tom (old)’s rival.');
    assert.equal(join('Rowan’s friend. ','Rowan’s friend.','ties',240),null);
    assert.equal(join('x'.repeat(148),'proud','core',150),null);assert.equal(join('a','','core',150),null);
});
test('ties are made from the people of this story, and every choice fits its field',()=>{
    const ties=additions('ties',['Rowan','Silas']);
    assert.deepEqual(Object.keys(ties),['Rowan','Silas']);
    assert.ok(ties.Rowan.includes('Rowan’s sister.'));assert.ok(ties.Silas.includes('Silas’ sister.'));
    assert.deepEqual(additions('ties',[]),{});
    for(const [f,list] of Object.entries(CHOICES))for(const x of list)assert.ok(x.length<=FIELDS[f],f+' '+x);
    for(const [f,groups] of Object.entries(ADD)){const all=Object.values(groups).flat();assert.equal(new Set(all).size,all.length,f);assert.ok(all.every(x=>x.length<=FIELDS[f]));}
});
test('a word that cannot be added says why',()=>{
    assert.equal(refused('proud, kind','kind',400),'Already there.');
    assert.match(refused('x'.repeat(395),'stubborn',400),/holds 400 characters/);
});
