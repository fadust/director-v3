// A delivery hint for one speaker. No card scan, model call, or persistent mode.
// It says what the moment is about and what is fixed in it. How it goes is never written here:
// the people, what they want and the genre decide that, the same as in the plan.
const DECIDES=' Who they are, what they want and this genre decide how it goes.';
export const specialists = {
    social: {name:'Social pressure',hint:'This moment is about standing: who has it, who is watching, and what giving in or holding out costs.'+DECIDES},
    psychology: {name:'Emotional disclosure',hint:'This moment is about what someone feels and how much of it they let show.'+DECIDES},
    combat: {name:'Combat choreography',hint:'This is a fight. Keep positions, reach, grip and injuries as they are. Each act has its result before the next. Stop at the next real choice.'+DECIDES},
    tactics: {name:'Tactical combat',hint:'This is a fight of position and wit. Each side uses the sightlines, reach and footing it really has and acts on what it knows. Each act has its result before the next. Stop at the next real choice.'+DECIDES},
    mystery: {name:'Mystery and investigation',hint:'This moment is about finding out. Only the evidence the scene or direction supplies exists. Never invent proof or witness testimony to close a gap.'+DECIDES},
    romance: {name:'Romance',hint:'This moment is about attraction between these people. What was said, given or refused before counts.'+DECIDES},
    politics: {name:'Political intrigue',hint:'This is a bargain over power: what each side wants, what it holds and what it can really give.'+DECIDES},
    arc: {name:'Long-term story arc',hint:'Something promised or left open comes back. What has changed since then counts.'+DECIDES}
};

// Only a fight is read from the words, because its first blow cannot wait for a review.
// What any other moment is about, the Director sees for itself.
const danger = /\b(?:swords?|blades?|sabre|saber|dagger|fists?|rifle|gun|gunfire|arrows?|ambush|attackers?|enemy|duel|shield|boathook|crossfire|sniper)\b/;
const standDown = /\b(?:truce|ceasefire|stand down|stop fighting|fight is over|lay down (?:our|your|my) arms|sheathe? (?:my|his|her|the) (?:sword|blade))\b/;
export function selectSpecialist(scene) {
    const lines=scene.slice(-3).map(m=>m.text.slice(-1400).replaceAll('’',"'").toLowerCase());
    const line=lines.at(-1)||'';
    if (!line || /(?:^|\()ooc\s*:|\b(?:from the script|read aloud|in the movie|we discussed how)\b/.test(line)) return '';
    const recent=lines.join(' ');
    const armed=danger.test(line) || (!standDown.test(recent) && danger.test(recent));
    if (!standDown.test(line) && !/\b(?:never|don't|won't|refuse to)\s+(?:attack|fight|parry|strike|shoot)\b/.test(line)) {
        const tactic=/\b(?:feints?|flanks? (?:him|me|her|them|us|the|their|our)|ambush(?:es)?|decoy|outmaneuver|covering fire|take cover|draw (?:\w+ ){1,3}away|expose[ds]? (?:\w+ ){0,2}guard|as bait|use .{0,24} (?:momentum|weight) against|lure \w+ into)\b/;
        if (armed && tactic.test(line)) return 'tactics';
        const attack=/\b(?:uppercuts?|headbutts?|throws? a punch|opens? fire|swings? (?:\w+ ){0,2}(?:sword|axe|blade)|lunges? at|grapples? (?:him|her|them|me))\b/;
        const exchange=/\b(?:parr(?:y|ies)|ripostes?|deflects?|blocks?|dodges?|disarms?|slash(?:es)?|thrusts?|strikes?|kicks?|punch(?:es)?|swings?|shoves?|stabs?|fires? at|shoots? at|cuts? (?:low|high|at)|sidesteps?|shoulder \w+ (?:into|aside)|knock .{0,32}(?:loose|aside|away)|(?:sword|saber|blade|sabre) .{0,40}(?:neck|throat|guard)|ducks? (?:under|away)|(?:jam|bind|wrench)(?:s|es)? (?:\w+ ){0,2}(?:blade|sword|saber|sabre))\b/;
        // Striking a match or blocking a road is no fight. An everyday verb needs the weapon or its target beside it.
        const plain=/\b(?:blocks?|strikes?|kicks?|punch(?:es)?|swings?|shoves?|thrusts?)\b/g, target=/\b(?:him|her|them|me|you|us|his|their|your|my (?:arm|side|ribs|throat|head)|blows?|attacks?|guard)\b/;
        const act=s=>exchange.test(s) && (danger.test(s) || target.test(s) || exchange.test(s.replace(plain,' ')));
        if (attack.test(line) || (armed && line.split(/(?<=[.!?])\s+/).some(act))) return 'combat';
    }
    return '';
}
