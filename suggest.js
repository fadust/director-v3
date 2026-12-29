// Ready words for the Cast form. They only save typing: every field stays open text.
export const CHOICES={
    pronouns:['she/her','he/him','they/them','she/they','he/they','it/its'],
    age:['early twenties','mid twenties','late twenties','thirties','forties','fifties','sixties','elderly','ageless, looks young','centuries old'],
    species:['human','half-elf','elf','dwarf','halfling','orc','half-orc','beastkin','fae','vampire','demon','dragonkin','spirit','android'],
};
export const ADD={
    look:{Build:['tall','short','slim','sturdy','muscular','soft build','stooped'],Hair:['short dark hair','long dark hair','blonde hair','red hair','grey hair','shaved head'],
        Face:['brown eyes','blue eyes','green eyes','freckles','weathered skin','a scar on one cheek','tired eyes'],Clothes:['plain work clothes','worn clothes','neat clothes','fine clothes','light armour']},
    core:{Warm:['kind','loyal','patient','protective','playful','generous'],Strong:['proud','stubborn','brave','ambitious','disciplined','blunt'],
        Guarded:['cautious','secretive','suspicious','shy','controlled','bitter'],Restless:['curious','impulsive','quick to anger','naive','anxious','cunning']},
    voice:{Sound:['soft','low','rough','bright','flat','hurried'],Manner:['few words','talks a lot','formal','blunt','teasing','polite even when angry','trails off when nervous','swears easily','country dialect']},
    change:{Closer:['Trusts more than before.','Asks for help now.','Has forgiven an old wrong.'],Stronger:['Stands up for themselves.','Less afraid than before.','Takes responsibility.'],
        Harder:['Trusts less than before.','Carries a grief.','No longer hides their anger.','Has lost faith in someone.']},
    now:{Body:['tired','hungry','lightly wounded','badly wounded','ill','drunk'],Mood:['frightened','angry','grieving','ashamed','relieved','hopeful','on guard']},
};
const TIES=['friend','partner','secret admirer','rival','mother','father','daughter','son','sister','brother','employer','employee','teacher','pupil','bodyguard','debtor'];
const own=name=>name+(/s$/i.test(name)?'’':'’s');
/** {group: [words]} for one field. Ties are made from the people in this story. */
export function additions(field,names=[]) {
    return field==='ties' ? Object.fromEntries(names.slice(0,10).map(n=>[n,TIES.map(t=>own(n)+' '+t+'.')])) : ADD[field];
}
const holds=(text,words)=>new RegExp('(?<![\\p{L}\\p{N}])'+words.replace(/\.$/,'').replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?![\\p{L}\\p{N}])','iu').test(text);
/** Why join gave nothing, for the player. */
export const refused=(text,words,max)=>holds(text,words) ? 'Already there.' : 'No room for this. The field holds '+max+' characters.';
/** The text with the chosen words added, or null when they are there already or do not fit. */
export function join(text,words,field,max) {
    const now=String(text??'').trim();
    if (!words || holds(now,words)) return null;
    const next=!now ? words : ['ties','change'].includes(field) ? now+(/[.!?…]$/.test(now)?' ':'. ')+words : now.replace(/[\s,;.]+$/,'')+', '+words;
    return next.length>max ? null : next;
}
