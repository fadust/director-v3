// A delivery hint for one speaker. No card scan, model call, or persistent mode.
export const specialists = {
    social: {name:'Social pressure',hint:'Show who has leverage, who is watching and what yielding or pushing back costs. Let that cost stand. Preserve boundaries. Compliance under pressure is not consent.'},
    psychology: {name:'Emotional disclosure',hint:'Let the person decide how much to reveal or keep private. Use what just changed between them. Avoid diagnosing, repeating distress or explaining another person for them.'},
    combat: {
        name:'Combat choreography',
        hint:'Follow positions, reach, grip and injuries through one exchange. Show what gives way or changes hands. Keep contested moves open to a response. Avoid replaying the same attack.'
    },
    tactics: {
        name:'Tactical combat',
        hint:'Use the fighter’s objective, sightlines, reach and footing. Let them exploit an opening, protect something, withdraw or take a risk within their knowledge. A feint may fool them. Leave the counter open.'
    },
    mystery: {
        name:'Mystery and investigation',
        hint:'Show the evidence the scene or direction supplies. Keep what each witness observes separate from what they suspect. Leave unsupported conclusions open. Never invent extra proof or witness testimony to close a gap.'
    },
    romance: {
        name:'Romance',
        hint:'Follow expressed interest, boundaries and pace. Respect hesitation and changes of mind. Match the requested level of detail between consenting adults without escalating or fading out on your own. Never assume the player’s desire, consent or next move.'
    },
    politics: {
        name:'Political intrigue',
        hint:'Weigh the offer against this person’s loyalties, actual authority and bargaining power. Let their terms, refusal or compromise reveal their interest. Keep private motives private and leave other people’s commitments open.'
    },
    arc: {
        name:'Long-term story arc',
        hint:'Connect the returning commitment to what actually changed. Honor prior choices, lost opportunities and fulfilled promises. Let the consequences matter now. Allow closure without reviving a settled task or inventing a new one.'
    }
};

// Require a current action. Nearby visible lines may explain its target.
// No selection is preferable to guessing the scene from a character's bio.
const danger = /\b(?:swords?|blades?|sabre|saber|dagger|fists?|rifle|gun|gunfire|arrows?|ambush|attackers?|enemy|duel|shield|boathook|crossfire|sniper)\b/;
const standDown = /\b(?:truce|ceasefire|stand down|stop fighting|fight is over|lay down (?:our|your|my) arms|sheathe? (?:my|his|her|the) (?:sword|blade))\b/;
const withdrawal = /\b(?:let's stop|no more (?:kissing|sex)|don't touch|want to stop|pulls? away|not tonight|let go of me|stop kissing|change[ds]? (?:my|his|her|their) mind)\b/;

export function afterCombat(scene) {
    return standDown.test(scene.at(-1)?.text.toLowerCase()||'') && scene.some(m=>danger.test(m.text.toLowerCase()));
}

export function selectSpecialist(scene) {
    const lines=scene.slice(-3).map(m=>m.text.slice(-1400).replaceAll('’',"'").toLowerCase());
    const line=lines.at(-1)||'';
    if (!line || /(?:^|\()ooc\s*:|\b(?:from the script|read aloud|in the movie|we discussed how)\b/.test(line)) return '';
    if (withdrawal.test(line)) return '';
    const recent=lines.join(' ');
    const armed=danger.test(line) || (!standDown.test(recent) && danger.test(recent));
    if (!standDown.test(line) && !/\b(?:never|don't|won't|refuse to)\s+(?:attack|fight|parry|strike|shoot)\b/.test(line)) {
        const tactic=/\b(?:feints?|flanks? (?:him|me|her|them|us|the|their|our)|ambush(?:es)?|decoy|outmaneuver|covering fire|take cover|draw (?:\w+ ){1,3}away|expose[ds]? (?:\w+ ){0,2}guard|as bait|use .{0,24} (?:momentum|weight) against|lure \w+ into)\b/;
        if (armed && tactic.test(line)) return 'tactics';
        const attack=/\b(?:uppercuts?|headbutts?|throws? a punch|opens? fire|swings? (?:\w+ ){0,2}(?:sword|axe|blade)|lunges? at|grapples? (?:him|her|them|me))\b/;
        const exchange=/\b(?:parr(?:y|ies)|ripostes?|deflects?|blocks?|dodges?|disarms?|slash(?:es)?|thrusts?|strikes?|kicks?|punch(?:es)?|swings?|shoves?|stabs?|fires? at|shoots? at|cuts? (?:low|high|at)|sidesteps?|shoulder \w+ (?:into|aside)|knock .{0,32}(?:loose|aside|away)|(?:sword|saber|blade|sabre) .{0,40}(?:neck|throat|guard)|ducks? (?:under|away)|(?:jam|bind|wrench)(?:s|es)? (?:\w+ ){0,2}(?:blade|sword|saber|sabre))\b/;
        if (attack.test(line) || (armed && exchange.test(line))) return 'combat';
    }

    const examine=/\b(?:examine|inspect|investigate|search|compare|question|trace|dust for|verify|analy[sz]e|look for|what (?:left|caused)|who (?:killed|broke))\b/;
    const clue=/\b(?:evidence|clues?|fingerprints?|footprints?|alibi|murder|witness|suspect|tool marks|lock|locksmith|bloodstains?|broken lock|corpse|poison|break-in|forced entry|tamper\w*)\b/;
    if (examine.test(line) && (clue.test(line) || (/\b(?:closer|these|those|it)\b/.test(line) && clue.test(recent)))) return 'mystery';

    const bargain=/\b(?:negotiate|bargain|demand|concede|trade .{0,48}(?:votes?|support|favors?|seats?|concessions?)|threaten|blackmail|bribe|in exchange|back (?:you|me)|withdraw support|terms|offer .{0,55}(?:seat|support|protection|concession|alliance|votes?))\b/;
    if (bargain.test(line) && /\b(?:votes?|council|minister|senate|alliance|treaty|coalition|faction|legislation|regent|throne|governor|diplomat)\b/.test(recent)) return 'politics';

    if (/\b(?:almost forgot|remember(?:ed)?|back to|as for)\b.{0,32}\b(?:punishment|promise|debt|bargain|oath|agreement)\b/.test(line)) return 'arc';
    if (/\b(?:why (?:are you |did you |you |is \w+ )?(?:cry(?:ing)?|shaking|afraid|scared)|what (?:are you hiding|made you cry)|(?:i|you) (?:can't|cannot|don't|can finally) trust (?:you|me|him|her))\b/.test(line)) return 'psychology';
    if (/\b(?:no longer (?:a |my )?(?:noble|queen|servant)|not (?:a |my )?(?:noble|queen|servant) anymore|know your place|choose .{0,32}punishment|refuse (?:your|his|her|their) charity|(?:must|try to|order .{1,28} to|make .{1,24}) (?:also )?(?:bow to|kneel before)|bow is still wrong)\b/.test(line)) return 'social';

    const revisit=/\b(?:come back|came back|return(?:ed|s)? to|finally|after (?:\w+ ){0,2}(?:weeks|months|years)|all these years|back again|as promised|settle (?:my|our|an) old|here to (?:keep|fulfil\w*|honou?r|repay))\b/;
    if (revisit.test(line) && /\b(?:promise[ds]?|oath|vow|unfinished|debt|pledge|swore|owed|agreement|my word|your word|our deal)\b/.test(line)) return 'arc';

    if (/\b(?:don't|didn't|never|won't|refuse|stop|without|no)\b.{0,32}\b(?:kiss\w*|sex|touch\w*|intimacy|love)\b|\b(?:forehead|on the cheek|goodnight kiss|kiss\w* (?:the|my|his|her|their) (?:baby|child|son|daughter|mother|father|ring))\b/.test(line)) return '';
    const affection=/\b(?:kiss(?:es|ing)? (?:you|him|her|them|me|back)|returns? (?:\w+ ){0,2}(?:kiss|affection)|kiss (?:on )?(?:\w+ ){0,2}lips|leans? in (?:to|for) (?:a )?kiss|i'm (?:falling )?in love with you|will you marry me|ask (?:\w+ )?out on a date)\b/;
    if (affection.test(line) || /\b(?:make love|(?:want|like) (?:to have )?sex with|be intimate with|sleep with you)\b/.test(line)) return 'romance';
    return '';
}
