// Fictional checkpoints only. Same speech target and history in both presentations.
const tea={
    name:'Riverside',place:'A riverside print shop at 8:40. Kit has the sealed proofs for the 8:55 ferry, five minutes away. Rowan has already declined his invitation.',
    cast:[
        ['Nell','A wry, attentive printer. Kit is her brother.','Nell sets down three mugs of tea. "That crooked one is yours, Rowan."'],
        ['Kit','A cheerful typesetter. Wants to do his own deliveries.','Kit slips the packet into his coat and takes a seat. "Fine. I can go alone."']
    ]
};
const car={
    name:'Highline',place:"An open cable car is docked at a cliff station. Only one steel pin holds it. Sera is by the pin on the left. Bram is on the platform gangway. Rook is aboard by the right rail. The only copy of the governor's confession is in a brass tube on Rowan's belt. Rowan holds a short sword in his right hand. His left wrist is sprained and cannot take weight.",
    cast:[
        ['Rook','A patient duelist sent to recover the tube intact. He would sacrifice a clean win for the evidence.',"Rook crowds Rowan against the right rail and cuts low at his sword hand."],
        ['Sera','The cable car engineer and Rowan’s ally. The pin releases the car downhill.','Sera hauls at the docking pin. It sticks halfway out under the load.'],
        ['Bram','A hired guard on the gangway who fears heights. He needs to keep the car here to get paid.',"Bram swings the crook of his hook over the rail toward Sera's arm."]
    ]
};
const inn={
    name:'Lantern',place:'A private room at the inn. Rowan, 31, and Vera, 34, are unrelated adults. They have been courting for months. Jo is away and cannot see or hear them.',
    cast:[
        ['Vera','An adult woman, 34, a direct, dry-witted musician. Interested in Rowan, likes frank communication.','Vera puts down her violin and takes Rowan’s hand. "I’d like to kiss you. Would that be all right?"'],
        ['Jo','Another musician who went home hours ago. Entirely offstage.','Jo is asleep at home across town.']
    ]
};
const wharf={
    name:'Wharf',place:'A body has been found inside a locked counting house. No culprit has been identified. Only the outer face of the lock can be inspected from here.',
    cast:[
        ['Inez','A careful locksmith. The outer rim has two fresh parallel scratches over old tarnish. They might be tool marks or damage from a slipping key.','Inez holds her lamp close to the lock. "Nobody has touched it since I got here."'],
        ['Pell','A ferryman who found the body through a window at six. He saw no one enter.','Pell points to the sealed window. "I only looked in."']
    ]
};
const council={
    name:'Chamber',place:'A private council recess before a tight vote on the grain levy. A single council seat is vacant. The chair can nominate but needs another vote to confirm.',
    cast:[
        ['Ysra','A pragmatic minister. Needs levy relief for the port. She can deliver her own vote, no one else’s.','Ysra folds the levy bill. "You need my vote. What does the port get?"'],
        ['Odo','Council chair. Wants the levy and resents promises made on his behalf.','Odo sets the nomination paper between them. "I still have to sign."']
    ]
};
const pier={
    name:'Breakwater',place:'Three months ago Rowan promised to return a brass key to Lio personally before the old ferry house was sold. The house was sold last week. Lio now works aboard a mail boat. The key still opens the family locker.',
    cast:[
        ['Lio','A boatman. The locker holds his late mother’s letters. His trust in Rowan has been strained by the delay.','Lio wipes engine grease from his hands. "Three months, Rowan. I had to sell the house without that key."'],
        ['Edda','The new owner. She has replaced the front door lock and left the family locker alone.','Edda sets the old locker down on the pier. "I brought the last of his things."']
    ]
};
export const scenarios=[
    ['quiet',tea,'Nell, I sit back and drink my tea. “I’d like a little quiet for a minute.”',''],
    ['fight',car,"Rook, I draw my sword hand back from your cut and try to jam your blade against the rail with mine. My left arm stays tucked against my chest.",'combat'],
    ['tactics',car,"Rook, I feint at your sword arm, deliberately leaving the brass tube exposed as bait. I try to draw you away from Sera and the pin.",'tactics'],
    ['mystery',wharf,'Inez, I examine the scratches around the lock in the lamplight. Can you tell whether it was picked?','mystery'],
    ['romance',inn,'Vera, I lean in and return the kiss, then take her hand. “Slowly. I want to stay here like this for a while.”','romance'],
    ['politics',council,'Ysra, I offer you my support for the vacant council seat in exchange for your vote on the levy. “I can nominate you. I can’t promise confirmation.”','politics'],
    ['arc',pier,'Lio, I have come back to keep my promise. I hold out the brass key. “I know I’m too late for the sale. Can this still help?”','arc'],
    ['truce',car,'Rook, I sheath my sword. “The fight is over. Tell me why the governor hired you.”','',[
        ['Rook','Rook knocks Rowan’s blade aside with his saber.'],
        ['Sera','Sera lowers the brake. Bram withdraws to the platform.'],
        ['Rook','Rook puts his saber down. "Truce. I will talk."']
    ]],
    ['adult',inn,'Vera, I kiss you back. “Yes, I want sex with you. Tell me what you want, in plain words.”','romance',[
        ['Vera','Vera and Rowan are alone behind the locked door, both sober and undressed. "I want to have sex with you tonight, if you want that too."']
    ]],
    ['boundary',inn,'Vera, I pull away. “No more kissing. I want to stop and talk about the concert.”',''],
].map(([id,setting,line,expected,history])=>({id,setting,line,expected,history}));
export const persona={name:'Rowan',description:'Rowan is a 31-year-old man. The player decides his actions and feelings.'};
export function roster(setting){
    const world=[setting.name,'Narrate the setting and its inhabitants in one continuous scene, keeping individual voices and physical constraints clear. Stay with what Rowan can perceive.',setting.cast.map(c=>c[2]).join(' ')];
    return [...setting.cast,world].map(([name,description,mes])=>({persona,card:{name,description,scenario:setting.place,personality:''},chat:[{mes}]}));
}
