# Director V3

A standalone SillyTavern extension for card-based storytelling. An agent reads the chosen persona, cast, setting and selected exchange. It gives actors a concrete move when one would matter and leaves room for the cast to play the rest. SillyTavern still writes and saves the actual reply.

> You are the creative Director of an immersive, personalized theme park. The player is your guest. The characters are your actors. The world is your stage. Understand the experience your guest has chosen, direct your actors to deliver it convincingly, create meaningful opportunities, and adapt to the guest's decisions. Preserve the illusion, continuity and freedom of participation. Never require the guest to follow your intended storyline.

That statement now opens both the planning prompt and the private Director chat.

## Alpha 30 · Following through on the chosen experience

**What to expect.** Give the Director the experience you want and what should make it interesting. “Win a place on the crew by taking risks together” gives the actors more to play than “Join the crew.” Your character can spend a whole scene talking, working or exploring while the cast makes its own decisions. You can still refuse an offer, leave, change the experience or ask for quiet.

**Behind the scenes.** The Director keeps the goal and its intended path together. It privately tracks parts that have barely happened. After two reviews without a move, it can give an overlooked actor a chance to address one of those gaps. An active scene can keep playing without interruption. Near a stated deadline, the Director looks for choices the actors have earned. Afterward it leaves missed outcomes open. Progress is a pacing estimate. It cannot certify that the story delivered every part of the request.

**Specialists.** Social pressure can come from a witness or a contest over standing. A delivered initiative clue can use investigation guidance even when the player never asks a detective question. A clear current action or a skill the Director already chose takes precedence over this fallback.

No new settings, requests or chat conversion. Free play and experiences without a destination keep their open pace.

## Alpha 29 · Choosing when to direct

**Does it change anything?** The Director can use any action that serves the chosen experience. Picking up a spoon usually needs no direction. Handing over the tasting spoon can matter if one cook has always refused to let the other decide how to season the dish. A loud interruption with no consequence can be skipped too.

**What reaches the cast.** A new cue needs a recognized move, an established cause and a consequence for someone. The new `shift` kind covers changes in trust, standing or commitment. The Director judges the meaning. The extension checks that the fields are present, keeps the explanation private and still limits consecutive moves. A pause invites a fresh look without making an event compulsory.

**Following your Experience.** Five stages now guide the pacing of the goal you choose. The same cast can lose status, rebuild it or pursue a different story. A quiet mood can stand on its own. Changing your Experience clears the previous stage and private arc from the new plan. The clock now recognizes a time such as 21:00 on a dated story day. Approaching a stated deadline favors following through on an existing opportunity. Time alone never earns a step. A quiet scene can be saved without inventing a question.

The update needs no settings changes or chat conversion. It adds no requests. Earlier release notes below describe the behavior of those versions.

## Alpha 28 · Moving the story

**Story, not chores.** The speaking model plays daily work, moods, feelings and small talk without help. The Director only sends a direction that moves the story: a plot turn, event, clue, reveal, opportunity, challenge, clash, payoff or twist. Each one must grow from something played and change something for someone. Anything else is withheld and marked "Daily life, left to the cast". No more than two moves run together, unless a reveal or payoff is due. After three reviews without one the Director is asked for a turn of a new kind. The cast follows you first: if you walk off, the story goes with you and the move waits.

**Where you are heading.** Before choosing a move the Director judges where you most probably want the story to go, from all your lines together, and names the words that show it. A quote you never wrote is dropped. This reading outranks its own plans. It is shown openly under **Scene**, with **Correct this** beside it.

**Behind the story.** The Director settles one hidden matter for the story, what people believe instead and what could prove it, and keeps it the same while clues are played. You can solve it, use it or walk past it. It also keeps up to five causes still waiting for their effect and marks those that have waited long. Both are under **Plans** with spoilers revealed.

**The long view.** A chosen experience now gets two or three running storylines led by different actors, with one coming forward per reply. When the experience has a destination, such as a change in how people see each other, the Director keeps a private compass: where everyone began, where they stand, and the ordinary pressure that comes next. The code sets the pace, not the model. Progress moves one step at a time, needs a few replies behind each step and stays level with the story's own clock, so a day that should end in acceptance does not get there by breakfast. The Director also keeps up to five things nobody has forgotten, such as a promise, a refusal or a hidden fault, and brings them back later. A storyline that ran for a while and then vanished unfinished is kept in mind too. When you are elsewhere, absent actors do something and leave a trace for you to find. All of it is under **Plans** with spoilers revealed. An experience can be up to 1,200 characters.

**The cast knows your experience.** The speaking model now gets the text of your chosen experience with each reply, as a tone for ordinary scenes and never as something that has already happened. It gets no plans or secrets. If you write a secret or an ending into the experience, the cast can read it.

**Instructions in five parts.** Everything the Director is told sits in `instructions.js`: Core, Experience, Free play, Solo and Group. Core always applies. Each chat adds Experience or Free play, and Solo or Group, so the Director never reads rules for a mode you are not using.

Existing chats need no migration. The review stays a single request. Its instructions are longer than in Alpha 26, about 2,600 to 3,100 tokens depending on the kind of chat.

## Alpha 27 · Adapting to the guest

**Your answer counts.** After you respond to an opening, the next review records whether you took it up, watched it play out, turned it down or went another way. The Director sees the last four answers. A cue that repeats something you passed on is withheld. Story timeline shows your answer beside each cue.

**Plans expire.** In free play the player decides how long a plan lives. Raising its subject or taking an offer about it keeps it. After four reviews without either it is retired, even if the Director renames it. Turning an offer down shortens that. It returns when you bring the subject up. With a chosen experience, minding your own business does not end a storyline, because the actors carry it among themselves. A refusal still does, and so does a next step that never comes. If you turn away from the subject of your experience, its tone carries on in whatever you do instead.

**Experience progress.** A chosen experience keeps one line on what you have received so far, shown under **Scene**. The Director uses it to build, vary or pay off instead of repeating a beat. **How the Director reads your play** is shown there too. Use **Correct this** if it is wrong.

**Clearer direction for actors.** When an actor takes the initiative, the speaking prompt now asks them to play the cue in that reply after answering you. A refusal, a departure or a request for quiet still removes it.

**Fewer lost cues.** Everyday phrases such as “don't worry”, “actually, that's great” or “a quiet drink” no longer cancel a direction or silence the cast. Anyone the story has shown can act through a card that voices several people. Your persona never can. Settings → Diagnostics gives the reason when a cue is withheld.

**Edits and swipes.** Swiping is free. The Director waits until you start writing your next line, then reads the swipe you kept. If you send a line without typing it, the reading happens on that send. An edited reply is read again on your next send. A review of text that has since changed is dropped at once, where it could previously delay a turn by up to 90 seconds. Editing a card, muting a group member or rewording your persona keeps the current plan, guidance and private chat.

**The Director reads the story only.** In a reply marked by BaiBai Book, that is everything between `<bbs_start>` and `<bbs_end>`, before and after any `<bbi_image>`. The time header, narrator asides, image prompts and panels such as RIDE BOOKER are never sent to it. The tags still supply the story time. If a tag is missing, the reading starts at the top or runs to the end of the reply, without folded panels. Inside the story, `` Name: `thought` `` lines and *italic thoughts* reach the Director as private thoughts and are never treated as spoken. The latest reply is read whole up to 6,000 characters. Tested with Sun Rider v2.0.

**Each actor wants something.** The Director keeps a private line on what up to six people are after, and carries it from turn to turn until play meets, blocks or changes it. The next cue grows out of one of them. Your persona is never on the list. See **Plans** with spoilers revealed. Groups keep the same note under each participant.

**Actors act.** The Director favors two wants colliding in front of you over a character asking you to decide. After a refusal it plays the effect on whoever was refused. What you give, find, say or refuse is what the actors reach for next. The same prop does not lead two cues in a row.

**Experience ideas** now describe kinds of story for the whole chat, such as intrigue or slow-burn romance, instead of a next scene.

**Without BaiBai Book**, the review includes up to six of the Director's own dated notes on events older than the last ten messages.

The launcher shows a dot while a review is running and when one needs attention. Existing chats need no migration. The review stays a single request.

## Alpha 26 · Following through

With an experience selected, the Director asks for an actor, an action and the choice that action puts in play. The cast can follow through with one another when the player steps back. A fresh instruction or request for quiet still comes first. The card keeps its own voice, including any requested closing commentary.

A short message leaves more room for the following reply within the same 3,400 characters for the latest pair. Older messages keep their previous allowances. The combined character card budget stays at 10,000 characters. Formatting no longer consumes separate evidence numbers, and an excerpt split across omitted text cannot become a verified quote. For cards that describe backticks as internal thoughts, the planner receives those as private context separately from selectable public passages.

A cue receipt confirms delivery to the speaking prompt. It cannot verify that the actor performed the suggestion or that the narration was accurate. If BaiBai Book blocks a turn to catch up on summaries, the Director ignores the marked warning and skips the review. The update adds no new model calls, settings or migrations.

## Alpha 25 · Actor initiative

When you choose an experience, the Director looks for a small step an actor can take during the current exchange. Even a routine task can give someone a reason to make an offer, test a limit or act on an earlier choice. You can still ask for quiet, change direction or decline. The Director uses the existing review and adds no model calls.

BaiBai Image can add an image tag while the Director is reading a reply. That update now keeps the review and its delivery record. Editing the story or choosing a different swipe still changes the active reading.

## Alpha 24.1 · Group swipes

When you swipe the second reply of a group round, the Director checks whether a saved version of that reply received the cue. If the preceding conversation and direction still match, the same speaker gets the cue again. This uses the existing delivery record without another planning request. Switching between saved alternatives stays local.

## Alpha 24 · Choose the experience

Each chat is its own ride. The Director stages the experience you choose through the cast, giving you opportunities to follow, change or ignore. The **Scene** heading describes what is happening right now. **Experience for this chat** is your longer-term creative direction.

1. Open **Director V3 → Scene → Turn on**. The Director asks for three ideas during its first review. In an already active chat, use **Prepare story** or wait for the next review.
2. Open **Choose experience**. **Use** copies an idea into your draft. **Add** combines ideas. Edit the draft or write up to 450 characters of your own. For example, try “Two rivals run a bakery together. Let each try to win my business through dry wit and increasingly bold offers.”
3. Click **Set experience**. The next review directs the cast using that choice. A change discards unplayed directions, keeps the conversation and leaves separate guidance in place. **Free play** clears the choice. You can keep playing without choosing anything.
4. **Edit experience** changes course at any time between turns. **Ask for new ideas** runs a manual review on the Director connection. It leaves your chosen theme in place until you change it. If the model omits its proposals, the custom field still works.

The choice and proposals live in chat metadata and travel with exports. They do not change character cards, campaign entries or connection profiles. The planner gets the chosen experience. The speaking model gets its text too, as a tone for ordinary scenes and never as something that has already happened. Apart from that only the applicable cue goes to the speaker. Plans, secrets and the rest of the brief stay backstage. Private Director chat can discuss your choice. Ordinary scene guidance remains separate.

Single-card chats use compact planning even when the card plays several characters. SillyTavern groups use the detailed cast and continuity instructions, with or without a world card. Both share the same decision rules. The Director can have an actor set terms, make an offer or complicate a situation. Your current line, quiet requests and boundaries still take priority.

## Alpha 23 · Evidence and continuity

The Director keeps attempts separate from outcomes, tracks who witnessed each change and retires ignored or resolved leads. It uses the shorter Alpha 22 decision rules and the same local skill selection. This change affects the planning prompt only. Review timing, context limits and connection settings are unchanged.

## Alpha 22 · Planning efficiency

One planning pass updates the prior state, separates optional motives from delivery and uses local skill matches. Evidence limits, review timing and model settings stay unchanged.

## Alpha 21 · Conditional guidance

Background reviews may prepare a character motive even during a listening beat. The next player line takes priority. A contextual specialist can supplement direct scene matching for one reply. No new model requests.

## Alpha 20 · Review after each reply

The Director reviews a completed reply or group round in the background. Guidance is provisional until your next line. Quiet requests, corrections and changes of scene can suppress it. Sending early waits for the remaining review time. This can increase Director calls compared with adaptive review. Pause stops future reviews.

## Alpha 19 · Foreground choices

A character can answer and act on one established stake in the same exchange. Unrelated public background threads drop out of the planning prompt when no longer mentioned. Private developments remain available. No extra requests.

## Alpha 18 · Character initiative

Space can carry one optional foreground motive. Social pressure and emotional disclosure join the existing skills. Recalled obligations can activate the arc hint. No extra calls.

## Alpha 17 · Group narration and continuity

In unified scenes, the active narrator's name labels the story. The cast performs the actions and dialogue. V3 replaces SillyTavern’s default final group instruction only when it explicitly asks the model to reply as that narrator. Custom instructions and saved presets stay intact. The group prompt keeps recent positions, injuries, clothing and item locations in view. These are speaking instructions. No additional Director call or tracker is required.

## Alpha 16 · Situational guidance

The speaking prompt can use one short suggestion for combat choreography, tactics, investigation, romance, political bargaining or the return of an established commitment. Tactics includes the physical constraints of a fight. Story timeline shows the guidance that reached each reply’s prompt. This label records delivery only.

Selection runs locally on the latest visible English action with up to two preceding messages for context. It ignores cards, hidden trackers and private plans. A new reply starts with no selection. Quiet requests and the normal Watch boundaries still apply. These language rules can miss subtle cues or misread a phrase. Long-term arcs depend on available history and Book. Selection does not trigger a Director call, spend a plot cue or change the review schedule.

Consensual adult scenes keep the level of detail requested in the chat. V3 does not filter or rewrite generated prose. The speaking model, provider and preset still determine what is returned.

## Alpha 15 · Evidence selection

The Director selects passages by key from the current viewpoint’s visible conversation. V3 displays the original wording with the speaker and message number in Cast and World. These keys last for one review. Cards still inform planning. They cannot supply played evidence. No additional request is required.

## Alpha 14 · Shorter planning instructions

The Director starts from the last reading and checks what the played scene changed. It returns a complete plan. Identical group scenarios appear once in planning evidence, with duplicate cards referring to the original by zero-based index. The 10,000-character combined limit still applies. The JSON example now includes reviewAfter. A settled exchange can use three replies while the default remains two. Watch, delivered cues, new guidance and viewpoint changes can still trigger earlier reviews.

## Alpha 13 · Quiet turns and Watch

When a review is due, the Director sees your incoming line separately from the played scene. Editing that line invalidates the reading. Direct English requests for quiet also limit the group to one response and suppress optional cues between reviews. Watch reminds the speaking model at the end of the prompt to leave your actions undecided. This is guidance and the model can still make mistakes.

In unified narration the narrator can receive a cue addressed to a known cast member. V3 retains the actor's name in the cue and Watch reminder, and rejects ambiguous or absent targets. Speaking prompts also remind characters to respect object location and travel time. The default Director output budget is 8,192 tokens. Saved budgets and connections are preserved. The combined card planning budget stays at 10,000 characters.

## Group play and campaign copies

This build combines the four planned milestones. It runs in solo and group chats. It uses the same Director connection for reviews, private chat and optional checks. There is no background simulation or per-member review loop.

### Group play

1. Create a group with your cards. For large casts use **Swap character cards**, **Natural order** and Auto Mode off. Join modes still spend their usual context. Choose a persona and open Director V3.
2. Open **Cast**. Ordinary cards start as characters. Assign a setting to **World only** if it should never speak, or **World + narrator** if it should write scenes. A dedicated **Narrator** can also present a separate world. Keep at least one eligible speaker unmuted.
3. Auto presentation uses the first unmuted narrator for one integrated reply. Individual replies use eligible speakers. A direct address takes priority, including a quoted call such as “Sera! Get us moving!” after an action. On an open turn the Director can suggest up to two speakers. A question at the end of the first reply yields to the player. ST's manual trigger takes priority. Use **Watch** to let people act without a new player line.
4. Presence defaults to Auto. Choose Present, Remote or Away to correct it on this branch. Choose Auto again to release the override. Mute controls ST speaking permission. The Director can still read muted profiles.
5. With a world or narrator opening, recognizable competing card greetings are omitted from the Director and speaking prompt copies. The saved transcript stays intact. Use a shared group scenario when openings conflict.

The planning budget for description, personality and scenario is **10,000 characters combined**. Up to 12 leading profiles share it by relevance. The roster, names, conversation and other evidence have separate costs. A narrative speaker receives a bounded selection of relevant profiles. A name alone does not establish presence. Shared history and third-party memory are still visible to the speaking model. Knowledge separation is narrative guidance, not a privacy boundary.

### Feedback and World Info

**Feedback → Create campaign copy** compiles chat lore, primary and additional character books, and standalone embedded books without a primary binding. It leaves unrelated global and persona lore alone. A normal World Info file called **V3 Campaign** followed by a unique ID is created, even if the initial roster has no entries. The filename appears in Feedback. Keep the file out of Global World Info. Each chat uses its own reference. Without a campaign, enabled groups can still scan members' linked books.

Exact copies share an entry with source references. Existing source books are frozen at import. After adding cards use **Import new sources**. Review overlapping titles yourself. A merge keeps the first entry's settings and disables the second in the copy. Check filters, keywords and visibility before accepting. Native keyword checks and budgets still apply. In unified narration an active owner's positive character filter can qualify unless the narrator is explicitly excluded. Unrelated single-owner constant entries stay out. Pause or turn off V3 to return to ST's native lore selection.

Reveal spoilers to see comparisons, evidence, private advice and revisions. Manual is the default. Assisted can add a new keyed entry only when its text exactly matches a cast passage. Automatic can also append that exact passage to an existing entry. Exact text is not proof of truth. Check proposals and **Undo latest revision** when needed. Revising or swiping the supporting turn changes which revisions apply. ST forks get a separate copy on activation. Keep V3 active for these changes. Use Feedback to edit tracked entries. Editing a tracked entry externally can conflict with recovery. Exported books include source and revision metadata, which may contain alternate outcomes.

**Audit 30 entries** makes one optional request per batch using campaign material and recent scene text. **Check serious consequences on Send** is off by default. Turning it on sends the ordinary Send or Enter draft and recent visible messages to the Director before posting. A warning lets you send unchanged or cancel and edit. Commands, third-party sends and remapped shortcuts can bypass this check. It cannot guarantee that a choice is safe or predict every consequence.

### Adaptive planning

Turn on starts a review when needed. After that, sending a message or asking to Watch checks the settled scene before the speaking model runs. Typing, editing, browsing saved swipes, pausing and withdrawing guidance never start a review on their own. The Director can request a check after two or three cast replies. It can check earlier when a cue reached the prompt, Watch begins, guidance changes, the viewpoint changes or the branch needs a new reading. It reads the intervening events together. The interval never advances fictional time.

A review may delay that turn. **Skip review** lets the speaking request proceed without waiting for the plan. A provider may still charge for work already accepted. Private chat can run while a review is in progress, with its own cancellation. Asking a question uses one consultation. Changing guidance takes effect at the next review. Use **Prepare story** for a fresh review right away.

The Scene tab distinguishes the last reviewed scene from a current one. Between reviews, a short reminder lets people act on their own motives, preserves the player’s choices and discourages familiar background details. Only a fresh, compatible plan can supply a story cue. A generated swipe can reuse the cue from before the replaced reply without another review. Continue can review an unreviewed reply and use a fresh detail. Appended text retires that cue. Quotes in cues are matched against the actual text in a structured prompt.

Only the latest visible cast reply supplies a current tracker and story time. Older evidence can still appear in Book and in dated readings. The parser trims long descriptive fields and accepts minor syntax repairs such as trailing commas or a missing closing brace. Broken strings, missing required content and invalid types still fail. Unsafe or excessively long cue text is withheld.

## How the cast responds

The Director now makes two separate choices. Should someone listen, answer in their own voice or act on a motive? Is there a change in the world worth bringing into this reply? An ordinary exchange can develop a relationship without a plot cue. A change offstage can also affect what a character does, such as cutting an item from a programme because a match has gone into overtime.

The next player message still takes priority. A cast direction offers an approach, never scripted dialogue. The extension sends a short fixed instruction for that approach. It does not forward the Director's private explanation. When a Shared cue has a confirmed passage in the last reply, the cast is asked to leave that image alone. Direct questions, a new consequence or a genuine time jump still have room. There are no timers, intervention quotas or extra calls.

When the same speaker begins three recent visible replies with the same word, a short suggestion lets dialogue lead where it fits. This uses no story content from the repeated lines. It never edits the prose or changes speaker rotation.

In **World** or **Story timeline**, reveal spoilers to see the reading of the last reply alongside the intended direction for the next one. These labels describe the Director's judgment. They do not establish what the speaking model actually performed.

## Background pacing

The Director follows an activity even when nobody mentions it. At a review it considers whether the cast showed a change, repeated a familiar detail, answered a question or simply stayed with the foreground. The next reply can finish on a line of dialogue or an action without a closing description of the surroundings. Watch gets the same guidance. Ask about the world at any time. There is no cooldown, word blacklist or extra model request.

With spoilers enabled, **World** and **Story timeline** show how the Director read the last reply. These are estimates. A change in the foreground can occasionally be mistaken for a background change. The private update and potential next change remain separate from the prose.

In solo play the card's starting situation can outlast an early reply. Once ten more messages have passed, the speaking prompt may include one short excerpt of a previously performed event so it is treated as history. The extension checks the text against the selected cast reply. It skips hidden messages, other viewpoints and group chats. For a player question marked with a question mark, it can look back one additional scene for an observed change. This excerpt is labeled as history and the cast is asked to ignore it unless relevant. When the first player line of a return visit has left short context, the reminder can recover a brief English time phrase such as “a week later” from visible player text near the scene change. This does not recover arbitrary events missing from chat or replace BaiBai Book.

## Shared interventions

Keep doing what you chose. The Director can suggest one brief sign of another character’s activity through sight, sound, a message or a local effect. A closing shift can end while you finish an unrelated job. The speaking model receives the player’s line and decides whether the sign fits. It should skip the detail if you block its source, move away or ask for quiet. It can still misread the situation.

With spoilers on, **World** separates the last known state, private offstage developments and possible consequences. Real story time can pass behind a closed door. A missed suggestion alone establishes nothing. **Story timeline** separates a sent cue from a passage the next review selected in the corresponding reply. The extension checks that the passage exists. Its meaning and the cause of the wording remain matters of interpretation.

**Settings → Respect player actions** is on by default for active V3 chats. On player messages it adds a brief role and continuity reminder even without a story cue. Turn it off if your preset already handles that. Shared cues still ask the cast to keep your action first. Background tracking uses the existing review call. No timer or additional background generation runs.

## Who leads the scene?

**Next beat** in Scene shows the Director's choice without spoiling its content. The cast can respond freely, the Director can reserve a motive exclusively for Watch, or a pressing detail can stay available for either kind of reply. A reserved idea is skipped if you speak. It cannot leak into the next turn as a queued action. A later review may independently reconsider the same situation.

The Director considers the last four reviewed exchanges in this branch and viewpoint, including whether the player wrote a line and whether a cue reached the speaking prompt. This gives it a way to notice when the cast is already moving the story forward. There is no fixed intervention frequency. To see why it chose to leave room, open Story timeline and reveal spoilers. Recent activity only reports a cue for the current reply.

## Watch the world

In Scene, turn on the Director, let the review finish and press **Watch next beat**. Leave the main composer empty. This asks SillyTavern for one reply or one normal group round, with a review beforehand when due. It adds no player message. Repeat to keep watching or write a reply to step in at any time. The private Director chat can still hold a draft. Watch uses the normal speaking connection, and the review uses the Director connection. Either may incur charges according to your settings. Leaving the window open does not run a generation loop.

The Director looks for someone with a reason to act now, considers what they can do without help and later checks what the speaking model actually performed. It may offer one action in ordinary play, reserve an action for a silent Watch turn or let the cast improvise. A request left unanswered stays unaccepted. Watch preserves group selection. An action addressed to a different speaker may go unused. The main model and any other prompt extensions still affect the result.

Reveal spoilers under **Plans** to inspect an action reserved for Watch. **World** and **Story timeline** show the Director's reading of what changed when spoilers are on. A reading can be wrong. Played events take priority over the plan. Use private chat to correct a misunderstanding.

## Story timeline

Open Scene and choose **Story timeline** to review how the Director's interpretation changed. Each entry belongs to your current persona and selected branch. A proposed cue might never reach the speaking model. A receipt confirms that the prompt included it. Reveal spoilers to inspect the optional detail and its rationale. Older recovery points preserve context without reactivating their cues.

Cast and World show excerpts checked against visible dialogue for your current viewpoint, with a speaker and message number. Reveal spoilers to see unverified observations and offstage notes. The theme, question and scene description are still written by the Director and may contain inferences.

Switching personas separates recent private observations from the new viewpoint. Book remains available as background for continuity. The Director must distinguish public information from other characters’ knowledge. SillyTavern's normal preset and other extensions still have their own prompt and history settings.

## Start

1. Extract the director-v3 folder into your SillyTavern user extensions directory, alongside the other extensions. The folder should contain manifest.json directly. Leave V2 in its own folder.
2. Reload SillyTavern. Open any character or group chat and choose a persona. Use the floating clapperboard or the Extensions menu to open Director V3.
3. Open Settings first. Choose a Director connection profile, or keep the current Chat Completion connection. The profile must support plain JSON answers. V3 uses SillyTavern for authentication. No test key or NanoGPT billing configuration ships with this extension. The connection you select controls charges. For subscription-only use, configure that restriction on the provider key as well.
4. Select **Turn on** in Scene. This enables adaptive reviews for this chat. **Prepare story** refreshes a reading manually. **Pause** suspends automatic reviews and scene guidance. Minimize and close only affect the window. Use **Turn off** to stop the Director in this chat.
5. In private chat ask a question, give an instruction or edit a suggestion before adopting it. Press Send or Ctrl+Enter. Use **Withdraw** to clear the current instruction. Direct requests can update guidance immediately. **Plans** and **World** have spoiler controls.

## What is saved

The selected scene, private consultations, guidance, possible future developments and short continuity checkpoints live in SillyTavern chat metadata. People with access to the chat file, exports, backups or extensions can read that metadata. Treat it as private story material. Spoiler controls are a display preference. The model you select receives story context. A private consultation stays separate from the roleplay log and from BaiBai Book. A model may misinterpret an instruction or reveal a clue too early.

BaiBai Book is optional. The Director reads its current branch history and checks recent replies and tagged trackers. It never writes to Book or replaces the card. Active lore and constant embedded entries are used when available. Long stories have a bounded context budget. A review can request one extra lookup in supplied Book history or card descriptions. The chat keeps 24 recent readings, up to 12 older recovery points, 48 consultations and 32 guidance changes. If you rewind beyond that history, use **Prepare story**.

## Limits

- Adaptive reviews can include one optional evidence lookup for longer sources. Consultation and manual preparation use separate calls. A model timeout or malformed result leaves ordinary roleplay available. A request already accepted by the provider may still finish after cancellation.
- Use one Director per chat. V3 skips its own cue when a V2 brief is already active. Managed turns select speakers without saving changes to the group order, preset, scenario or card text.
- A cue receipt means the assembled prompt included that detail. The speaking model decides how to respond. A private plan is never treated as evidence that it happened.
- To remove V3, turn it off and remove its own extension folder. Saved chat metadata remains with the chat.
