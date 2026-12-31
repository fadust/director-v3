# Director V3

A standalone SillyTavern extension for card-based storytelling. An agent reads the chosen persona, cast, setting and selected exchange. It gives actors a reason to act when one would matter and leaves room for the cast to play the rest. SillyTavern still writes and saves the actual reply.

> You are the creative Director of an immersive, personalized and unsanitized theme park. The player is your guest. The characters are your actors. The world is your stage. Understand the experience your guest has chosen, direct your actors to deliver it convincingly, create meaningful opportunities, and adapt to the guest's decisions. Preserve the illusion, continuity and freedom of participation. Never require the guest to follow your intended storyline.

That statement now opens both the planning prompt and the private Director chat.

## Alpha 34.8 R10 · Timing and follow-through

A morning conversation can bring news of an evening ferry. The Director keeps the departure in Plans until there is an opening for it. Returning home can also leave a preview from the previous location behind. After a substantial overnight break the next review checks whether a scene request still applies. A request for tomorrow can stay active.

The Director can now pick out an encounter in the middle of a long reply within the same excerpt budget. It checks whether the encounter happened before judging the player’s response. Open **Lorebook** to see whether the review proposed nothing, left a change for you to review or skipped an edit and why.

[Download R10](https://github.com/fadust/director-v3/releases/download/v3.0.0-alpha.34.8.r10/director-v3-3.0.0-alpha.34.8.r10.zip) · [Update an existing chat](https://fadust.github.io/director-v3-guide/#upgrade) · [Release notes](https://github.com/fadust/director-v3/releases/tag/v3.0.0-alpha.34.8.r10)

## Alpha 34.7 · Continuity and delayed consequences

An event can draw on an exact quote from an older reply on the selected branch. The Director checks it locally, including replies put away by BaiBai Book. This adds no request or prompt history. A live exchange still requires an opening in the current conversation. The quote establishes that something happened. The model still has to judge whether it matters now.

**Scene guidance** opens the way for a move once. **Standing guidance** lasts until withdrawn. A correction stays separate. Choose **It's a mistake** to keep the earlier fact. The reminder can clear when a selected reply shows the repair and the Director quotes it, or when the scene ends. Swiping away a repair can bring the reminder back. Check Feedback if the model missed the change. A late inventory update should leave your current reading intact.

**Time jumps** use the ordinary message box. To show the passage of time, give a destination and what to follow. For example, `[Director: Show a montage of rehearsals over the next week. End when the curtain rises on Friday.]` For an immediate jump, use `[Director: Cut straight to the curtain rising on Friday.]` The writer receives your instruction and decides how to show it. An actor mentioning next week in dialogue makes no time jump.

## Alpha 34.5 · Hidden truth

Open **Scene → Hidden truth** to save one private fact for this chat. Write just the fact to be revealed. The saved chat and the Director model have access to it. Prompt previews omit the private field. Clearing or replacing a premise leaves played history in place.

A useful trace changes something in the current story. The Director can use a grounded opportunity after the Experience has delivered, or when the player makes a discovery supported by a played trace. In free play, discovery and **Reveal now** still work. Reveal now uses the next eligible reply. A fully player-directed turn takes priority. A skipped reveal can be requested again.

Check the editor for played traces, the confirmed quote and witnesses. The Timeline shows those details under spoilers. Cast and lore updates read actual play. A swipe selects its own outcome. Confirmation requires a matching passage and the Director’s reading of it. A model can still misjudge an implication or give away a secret in different words. This is story pacing, not secure storage.

## Alpha 34.4 · Director activity

The Scene slider applies to this chat. Moving it costs no request. The next normal review plans at the new level. A move you wrote stays ready. Automatic cues planned for a different level stay out.

| Level | When a cue can help |
|---|---|
| 1 · On call | You ask the Director to intervene. With no waiting move, Watch next beat leaves the reply to the cast. |
| 2 · Reserved | A promise, appointment, debt or consequence comes due. |
| 3 · Balanced | The default. Let a flowing scene play and act at a grounded opening. |
| 4 · Active | People can pursue their own business. A plausible connection in the current exchange can change the situation. |
| 5 · Restless | Once you respond, another live plan may cross into the same exchange if the scene gives it an opening. |

The setting changes timing. The chosen Experience and Genre still set the stakes. One cue at most. The player’s own direction comes first.

## Alpha 34.3 · Writer notes

When the selected reply includes a recognized tracker, the Director can read its information privately during the usual review. Notes are advisory. They supply no proof for a cue and are excluded from profile, lorebook and Timeline passages. A swipe or a later reply replaces the previous notes. Plain replies add no planning instruction. The limit is 1,000 tokens of cleaned notes using SillyTavern’s tokenizer, with a smaller byte limit when counting is unavailable. Unknown formats may be skipped.

## Alpha 34.2 · Story timeline

Open **Scene → Story timeline**. Expand a chapter to see played excerpts, the player’s actions and what followed on the selected branch. A sent cue can remain unconfirmed or go unplayed. **Show spoilers** adds the direction and the Director’s interpretation. Chapter breaks follow the Director’s scene and theme changes, with long stretches split for reading. Older compressed play can use BaiBai Book summaries. Missing passages are marked. Restarting the Director preserves the timeline. Opening it makes no model request.

## Alpha 34.1 R5 · Cast reset baseline

Installing this version leaves the current chat and Cast alone. **Reset the Cast** starts from the people on the original cards and in their source lorebooks. It clears manual Cast changes for that chat. Only new appearances in play or people added by hand bring the rest back. After a new appearance, changed Book fields can supply missing details again. Earlier summaries and plans remain part of the story. Use Undo within 15 seconds to restore the previous Cast.

## Alpha 33.3 R9 · Long View plots and plans

The chosen experience can support up to three plots at once. In Plans, reveal spoilers to see what is at stake in each plot, what event can bring it into play, and what could change. The Director chooses one opening for the writer. A delayed plot can wait while another moves. Turning down an offer closes that approach. Drop a plot in Plans to set the whole matter aside. A quiet scene can keep developing. When a player finishes a move and returns to daily work, an actor can carry a plot forward without the player having to introduce the next event. The writer and player decide the responses. The Director adapts each plan to what actually happened. A repeated question can stay unanswered. The Director checks what actually changed before giving the exchange more time. Once an exchange ends, a stale note can no longer hold back a new one. Every move still needs a cause.

Long replies keep both the setup and the outcome for Cast and lorebook reviews. Between scheduled Cast reviews, older exchanges can use part of the summary budget so an earlier appointment stays visible. A misplaced final time tag no longer cuts off the decision just before it. Cast can keep a public name alongside a legal one. If only BaiBai Book has someone's job, the writer can use that title for this reply. A Cast edit or an explicit clear takes priority.

Existing chats keep their history. Reload SillyTavern after updating. Let the next review use the selected reply. No reset or lorebook rebuild is needed.

## Alpha 33.2 Trial 6 · Jobs and relationships

Use **Cast → Edit → Job or role** for an occupation, title or regular duty. Use **Ties** for relationships. Changing one leaves the other in place. An edited job takes precedence over BaiBai Book’s title in Cast. Clearing the field leaves it blank. A later change established in play is attributed to the story.

Older chats keep their exact text on opening. When a new job is established in play, the regular profile update asks the model to remove the previous job from **Ties** and keep every relationship. If you are correcting a mixed entry by hand, put the current job in **Job or role** and leave the relationships in **Ties**.

## Alpha 33.2 · Editing Cast

Edit a person in **Cast** to set a new starting point for this chat. Earlier dialogue, card refreshes and old memories cannot overwrite the edited field. New events can still change it. A return to a recently replaced description needs two later moments. BaiBai Book summaries count when their source messages all came after the edit. Existing edits from an older version are protected from the first time you open the chat in this version.

The next scheduled profile update can suggest an age range, appearance, core traits or voice for up to three people in the scene. **Guess** marks a suggestion. Choose **Keep** to make it a fact, edit it, or clear it to leave the field blank. You can also use **Refresh profiles** to check for missing details. This uses the existing background profile request.

The writer can use a suggestion where the story leaves a detail open. It stays out of saved lorebook entries and Director evidence until you keep it or play establishes it. The managed Cast entry follows confirmed changes. Original books and locked entries remain intact.

## Alpha 33.1 · Sharing the scene with the writer

The Director watches the whole experience. The writer and your preset handle the immediate scene. If an ordinary exchange, quiet moment or confrontation is developing on its own, the Director leaves it alone. Your chosen experience can describe a future without deciding your actions or guaranteeing that ending.

When a real opening would be missed, a short note can bring in a circumstance or give a specific actor an objective and stakes. Dialogue, performance and contested results stay with the scene. You can skip a question. People can still act on what they know. Renewed pressure needs a concrete reason.

**Who directs this reply?** Doing your share of the work, giving orders and speaking in character leave the cast free to respond. If you set the time and circumstances before describing your actions, those facts stand and an old suggestion can drop away. If you narrate what happens to the crowd or what the other actors do, you direct that reply. The Director steps aside even if you also describe your own actions. Write [Director: …] for an explicit direction. Automatic recognition uses wording and can miss ambiguous lines.

Specialist hints follow a move, a continuing action or a reading of the current line. A change of time or place can retire a prepared direction. A new fight still gets immediate help. Once a directed action ends, you have room to answer. A promised act can motivate someone while its outcome remains open. The Director can consult earlier notes and quote the story or lookup results as evidence. Evidence now requires matching words in order, allowing punctuation and case differences.

**One identity across entries.** The Director reads explicit nicknames in the chat lorebook. For example, an entry titled *Corin Bell* can say “Corin goes by Rook” or include a separate line such as `Aliases: Rook, Red Kite`. Cast shows the names together. The Director can address the same actor by either name. Dialogue keeps the nickname. A shared surname, job or incidental trigger word is insufficient evidence.

**Cast fills the gaps.** Cast maintains a current, name-triggered entry in the chat’s Director lorebook. When an older Director entry describes the same person, the writer gets the current entry first and the earlier text as background in a single prompt entry. The older file contents remain intact. Author entries, player edits and locks keep priority. Only changes and current facts supplement them. Turning the actor off also suppresses the backup on swipes. If World Info omits a called profile, a short Cast reminder is reserved in the prompt and removed on confirmed delivery. This can reduce space for chat history. No character sheet is put in the scene command. Private plans and the temporary *For now* field stay with the Director.

No new settings or model requests. Your saved prompt edits still take precedence. If you changed **The job**, **The guest** or **Leaning down**, compare those sections with the new defaults under **Settings**.

## Alpha 32 · A lorebook of its own

**Every chat gets its own lorebook.** Turning the Director on creates a normal World Info file named **Director · your cast · short ID** and binds it to the chat. It starts as a copy of the chat's lorebook and of the books of every card in the chat, including books embedded in a card and, in a group, the books of the cards that are not speaking. In that chat it stands in for the originals. Cards and original books are never changed. Two people who both have an entry called *Personality* keep two entries, named after them. Global and persona books work as before.

**It stays when the Director does not.** Turned off, paused or without a connection, the chat keeps its lorebook and saved profiles, and you play on as things are. Swipes and branches are still followed. A branch gets a copy of its own. Lost files are written again from the chat. **Lorebook → More → Use the original lorebooks** takes a chat back to the originals.

**Genre.** Beside the experience, **Scene** has a field for the kind of world this is, such as "high school drama" or "urban horror, slasher". The Director decides what such a world needs. Leave it empty and it reads the genre from the card. The experience says what you want to live through. The genre says in what kind of world.

**The next move.** Under **Plans**, the next story move has **Another** (same direction, a different move), **Edit** (write it your way) and **Drop** (not now, the subject may come back). Undo brings it back. To rule a subject out for good, tell the Director in **Chat**.

**When the Director steps in.** It brings what has weight in your story and hands off everything else. That is something new, such as an arrival, news, a consequence or a secret coming out, or something ordinary that means far more here than it looks. It needs a cause that is ready in the story, never a count of replies. It brings one thing at a time, and a scene you started is entered only by what concerns it, its payoff or its consequences. Without such a cause the reply gets no move, and the cast plays on from who they are, your genre and your experience.

**Direction.** A note marked `[Director: …]` gives the writer the smallest intervention that helps. An actor's immediate commitment can be part of that note when a motive alone would leave the scene stuck.

**Refresh when something is stuck.** ↻ at the top of the window stops whatever the Director is doing and starts it anew. After an error, **Try again** repeats what failed. During a reply it only stops the review, and the reply goes on.

**Ask for lorebook entries in the private chat.** Name a topic and the Director drafts the entry. You can change it, and it only goes in when you press **Add to lorebook**. **Write essentials** on the Lorebook tab adds what is missing about the world itself, at any point of the story.

**A starter world for bare cards.** When a card brings no lorebook, the Director writes the essentials beside its first review after your first message: what people take for granted, where the story starts and how one or two things work. That is six short entries at most. They hold without your persona and leave gaps for the story. A book by an author is never added to unasked. A very small one gets an offer in Feedback.

**The story keeps it up to date.** At the end of a scene or after about twelve replies, one small request looks for what changed in the world for good. It edits a sentence, adds an entry or switches one off. Every change needs exact words from a reply of the cast. A line of yours alone, a mood or a rumour is not enough. The Lorebook tab lists each change with its proof and an Undo. A swiped reply takes its changes with it. People belong to Cast, and their entries from the original books stay.

**What is always active.** World basics and one big situation, at most four short entries from the Director. Everything else comes up when it is named, and places stay for a few messages. Words that would fire on everything, and names of people, are refused as triggers. Copied entries keep their author's settings. In a group, what is always active for one card rests while that person is away. You can switch any entry between *always active* and *only when named*.

**Your entries are yours.** Edit, add, lock or switch off entries in the Lorebook tab or in World Info itself. What you write is locked, and the story asks before it changes it.

**Feedback only when it needs you.** A notice appears when Cast and the lorebook differ, when a reply contradicts the world, when the story wants to change a locked entry or something is doubtful, when an original book was edited, or when a book is very small. Each one says what holds until you decide. Nothing blocks the play, at most five are open, and a settled one does not return. The former campaign copy, its three update policies and the audit are gone. An existing campaign copy moves into the new lorebook.

**Talk with the Director about anything.** The private chat looks back on the run with you, explains how it reads your experience, makes a plan or explains a notice when you press **Discuss**. Talking changes nothing. A suggestion counts once you press its button. What you say you enjoy is remembered for that chat, and you can remove it.

**A background connection.** Settings can give lorebook updates, card reading, profiles and comparisons a connection of their own. A small, fast model is enough. Replies never wait for it.

**Channels of its own.** Settings can hold connections that do not depend on SillyTavern: an API URL, key and model, with temperature, max token, timeout, reasoning effort, streaming and excluded parameters. Any OpenAI-compatible API works. Choose a channel, a SillyTavern profile or the current connection for the Director, and another one for the background. Requests pass through SillyTavern’s own server. The key is kept unencrypted in SillyTavern’s settings file and its backups, never in a chat.

**Slow models get time.** Anything you start with a button, and lorebook and profile work, may take five minutes. A reply waits ninety seconds at most.

**The Director’s reading can be edited.** In Cast, Edit now also holds Wants, Storyline and Still unsettled. A change counts at once, and the Director hears it for its next six reviews and builds on it. Last direction is a record of what was sent and stays as it was. The card names what is still empty.

**You decide what is kept.** Everything the Director records can be taken out, with an Undo for 15 seconds. **Remove** in Cast takes a person out until you bring them back. **Remove** in the Lorebook also keeps that topic from being recorded again, whether it is true or not, and you can name topics to keep out beforehand. Plans can be changed or dropped, private messages deleted and settled questions reopened.

**Personality comes from what people do.** BaiBai Book's own personality notes are not used, because they often describe one scene. The Director reads people's own acts and words instead, and leaves the field empty until two different moments show the trait.

**Setting up.** With the Director off, **Scene** holds the whole setup in order: experience, genre, connection, **Turn on**. You can ask for ideas before turning on. Spoilers are shown tab by tab, so opening the lorebook does not give the plans away.

**The Director's prompts are yours to read and change.** Settings has every instruction the Director is sent, in 21 parts, and the finished message of its last request. An edit counts in every chat from the next request on and can be undone or reset. The answer format is shown but fixed, because a reply in another form could not be read. When an update brings a new original for a part you changed, it says so and keeps yours.

**When an entry is active.** Each lorebook entry has one dropdown: always, when a trigger word comes up, the same and then for a few more messages, or never. What you choose is left alone by the Director. Entries that stay do so by the Director's own count, because SillyTavern does not count the messages BaiBai Book has hidden.

**Nothing is lost while you work.** A background update keeps what you are typing, open sections, open dropdowns and an experience you have not set yet. Every failed request says what went wrong and what to do.

**Always active or only when named.** The Director sees how often each entry came up in the last replies and can switch it between the two, at most four of its own at a time. Locked entries stay as they are. **Reset the lorebook** now goes through every entry and writes it anew from BaiBai Book's memory, instead of keeping the originals word for word. Each step can be undone, and the original lorebooks are never changed.

**People from the story.** Cast takes the people met in the story from BaiBai Book, with what the Book noted about them, marked as such. Refresh profiles reads the Book's memory and only the newest exchange of the chat. Without the Book it reads the recent messages. The card and your own wording win.

**Suggestions in the Cast form.** Gender, Pronouns, Age, Race and Where suggest words while you type. The larger fields have a + Add menu that puts words into your text. Ties offers the people in this story. Everything stays open text.

**Knows and Where.** Each person in Cast shows what they know about the player and where they are. BaiBai Book records both from the story, with no extra request here. The Director uses them to choose who acts, so nobody acts on a secret they never heard or walks in from a day away. Both can be edited. New notes keep coming, a line you take out stays out, and a place you set holds until the story moves that person. Lines you add also reach the speaking model. To hide one of the Book’s own lines from the speaking model, remove it in BaiBai Book.

**Ask for new ideas** is a small question of its own. It runs no review and changes nothing in the story, you can keep playing while it works, and if it fails the page says why.

**Starting over.** Settings has three buttons for the current chat, and all of them ask first. **Reset the Cast** clears every profile, your edits there, removed people and joined names, then reads the cards and source lorebooks again. It has an Undo. **Start the Director over** clears its reading, plans, World notes, notices and private chat, then reads the scene again. **Reset the lorebook** brings back the entries the chat started with. The Director then writes the lorebook anew from BaiBai Book’s memory and the newest reply, in one request. Without a memory it grows with the story again. The story, Experience, Genre, Cast and original lorebooks stay.

## Alpha 31 · Knowing the cast

**Cast shows people, not cards.** Everyone has a card of their own, whether a character card holds one person or several. People from the card come first, then your persona, then people met in the story. Each shows gender, pronouns, age and species, appearance, core personality, voice and ties, when they were last seen and what they last did. With spoilers revealed you also see what they want, what they wanted before, their storyline, what is still unsettled and the last direction they got.

**Groups work the same way.** People are listed under the character card that plays them, with its role and presence beside them. A card that joins is read by itself, and one that leaves takes its people along. The Director can cue a person who shares a card, and V3 hands the cue to that card. For cards about one person the review writes nothing new. A group with shared cards adds a short motive for up to five of the people on them.

**Profiles fill themselves.** Each card is read once and reused in later chats. Small cards share one request. At the end of a scene or after about ten reviews one more small request looks for changes and for new people. The Director's review writes nothing extra and stays one request. It plans from a few words on whoever is present and on others its plans still count on, about 250 tokens at most, or 375 in a group. **Update profiles automatically** in Settings turns this off.

**A card is read once, not every time.** That first reading also saves a private note on the setting, the situation, the rules, what is hidden and what people want. From then on the Director plans from the note, the profiles and the played story. The full card goes out again only before it has been read, after you edit it, or as a short passage when the Director looks up a detail the note leaves out. A card that is already short is still sent as it is, because a note would not be smaller. The note is in **Cast** with spoilers revealed, and you can edit it.

**One person, two spellings.** Open **Edit** on one of them in Cast and choose the other under *Same person as*. The name you choose is kept and its details win. The Director then writes only that name. **Separate** makes them two again.

**Growth is not a mood.** *Core personality* is who someone is. *Changed in play* needs their own words or acts from two separate moments. *For now* is a passing mood or injury. What you write there stays until you change or empty it, and new moods from the story stand beside it as *Lately*. Every change from the story shows the line behind it and can be undone. A swiped reply takes its changes with it.

**You have the last word.** Edit any field. Your wording becomes the new base and a refresh of the card never replaces it. A gender that is not stated stays "not stated" until you or the story says so. Species is human unless something says otherwise. Your own persona is never profiled.

**The writer gets character details through World Info.** The scene command carries direction. A character called by a cue can bring their entry into the scene even if the player has not used their name yet. Current Cast corrections and private knowledge you assigned to that person travel with the entry for this reply. Neither changes the original book. Normal World Info filters and token budgets still apply. If the chat’s own book is unavailable or you return to the original books, a separate Cast summary serves as a fallback.

**Your own relationships.** Put cards together that have nothing to do with each other and write how they belong together in *Ties*, such as "Agnes's younger sister" or "Tomas's bodyguard, secretly in love with Pip". One side is enough. The Director builds story from it, and the speaking model treats it as true even where a card says otherwise. Change *Age* to match, for example to make someone of 21 a teacher of 40. Ages and ties you write can bring up their entry even when the person is elsewhere. They apply to that chat and leave the cards alone.

**A warning when the lorebook disagrees.** If you make someone 40 and a lorebook entry still says 21, the Director tells you. It compares profiles with the entries that name those people in a small request of its own, only when a profile or such an entry changed. A difference shows in **Feedback** and on that person in **Cast**. You can keep Cast and correct the entry, use the lorebook's version, or let both stand. Corrections go into the chat's own lorebook, change only the quoted words and can be undone. Your original lorebooks are never changed. Until you decide, Cast counts. Compared are the books bound to the chat and to its cards, not global or persona books.

**Looks from BaiBai Image.** With BaiBai Image installed, *Appearance* starts from the character's **Final tag preview** there, matched by name and kept in step as it changes. Your own wording in Cast still wins, and clearing it brings the tags back. Tags such as `1girl` never decide a gender. V3 only reads BaiBai Image and works without it.

### Directing the scene yourself

Sometimes you want to tell the story instead of answering it. When you do, the Director steps aside for that reply: no move, no hint, no Genre or Experience, only the facts about the people in Cast and the note that your words count. The window then says “You direct this reply. The Director steps aside”. Your next line in your own role brings everything back, and the Director takes what you told as fact and as your plainest wish.

These ways always work, on their own or beside your own line:

- `[Director: a storm tears the roof off]`
- `(OOC: she is braver than that)` or `OOC: slower, please`

Plain words work too. Telling what others do (“then Tilda drops the tray and runs”) or how a place is (“The market is packed this morning, carts everywhere…”) counts as directing. What you do yourself, what you say, and what you tell someone to do is play, so the Director stays. Plain words are recognised by names from Cast and by the shape of the sentence, in English. Someone without a name there (“the guard escorts us back”) can be missed, so use a tag when it matters.

### Your preset decides how you move

Some notes to the speaking model banned any movement by your character. That clashed with presets that let a reply carry out what you said you would do. Your preset now decides how much movement to show. If it has no rule, the reply should show only what you stated. The notes still protect your words, thoughts, emotions and decisions, and **Watch** still leaves your character exactly where they were.

Fight hints now give each act a result before the next one and stop at your next real choice. Movement a reply narrates counts as something that happened. Only your own lines tell the Director what you want.

No chat conversion.

## Alpha 30 · Following through on the chosen experience

**What to expect.** Give the Director the experience you want and what should make it interesting. “Win a place on the crew by taking risks together” gives the actors more to play than “Join the crew.” Your character can spend a whole scene talking, working or exploring while the cast makes its own decisions. You can still refuse an offer, leave or change the experience.

**Behind the scenes.** The Director keeps the goal and its intended path together. It privately tracks parts that have barely happened. After two reviews without a move, it can give an overlooked actor a chance to address one of those gaps. An active scene can keep playing without interruption. Near a stated deadline, the Director looks for choices the actors have earned. Afterward it leaves missed outcomes open. Progress is a pacing estimate. It cannot certify that the story delivered every part of the request.

**Specialists.** The Director says what the next moment is about, such as standing, a feeling, attraction, a bargain, finding something out or an old promise, and the speaking model gets one short line on it. The people and the genre decide how it goes. Only a fight is read from the words themselves, because its first blow cannot wait for a review.

No new settings, requests or chat conversion. Free play and experiences without a destination keep their open pace.

## Alpha 29 · Choosing when to direct

**Does it change anything?** The Director can use any action that serves the chosen experience. Picking up a spoon usually needs no direction. Handing over the tasting spoon can matter if one cook has always refused to let the other decide how to season the dish. A loud interruption with no consequence can be skipped too.

**What reaches the cast.** A new cue needs a recognized move, an established cause and a consequence for someone. The new `shift` kind covers changes in trust, standing or commitment. The Director judges the meaning. The extension checks that the fields are present, keeps the explanation private and still limits consecutive moves. A pause invites a fresh look without making an event compulsory.

**Following your Experience.** Five stages now guide the pacing of the goal you choose. The same cast can lose status, rebuild it or pursue a different story. A quiet mood can stand on its own. Changing your Experience clears the previous stage and private arc from the new plan. The clock now recognizes a time such as 21:00 on a dated story day. Approaching a stated deadline favors following through on an existing opportunity. Time alone never earns a step. A quiet scene can be saved without inventing a question.

The update needs no settings changes or chat conversion. It adds no requests. Earlier release notes below describe the behavior of those versions.

## Alpha 28 · Moving the story

**Story, not chores.** The speaking model plays daily work, moods, feelings and small talk without help. The Director only sends a direction that moves the story: a plot turn, event, clue, reveal, opportunity, challenge, clash, payoff or twist. Each one must grow from something played and change something for someone. Anything else is withheld and marked "Daily life, left to the cast". They come one at a time. While one is still playing the next waits, and when it ends you answer first, so nothing new arrives in the very next reply. What your experience still lacks is no reason by itself. The Director has to quote the words in the story that show the move can happen now, such as who saw or was told something. The quote is checked. Without a real one the move is held back, and **Plans** shows the evidence of the ones that pass. If nothing in the story is ready, nothing is sent. Your line comes first, then the move happens. An objection does not cancel it: whoever makes the move decides what your words do to them. It waits only when you leave, time passes or you step out of the story.

**Where you are heading.** Before choosing a move the Director judges where you most probably want the story to go, from all your lines together, and names the words that show it. A quote you never wrote is dropped. This reading outranks its own plans. It is shown openly under **Scene**, with **Correct this** beside it.

**Behind the story.** The Director settles one hidden matter for the story, what people believe instead and what could prove it, and keeps it the same while clues are played. You can solve it, use it or walk past it. It also keeps up to five causes still waiting for their effect and marks those that have waited long. Both are under **Plans** with spoilers revealed.

**The long view.** A chosen experience now gets two or three running storylines led by different actors, with one coming forward per reply. When the experience has a destination, such as a change in how people see each other, the Director keeps a private compass: where everyone began, where they stand, and the ordinary pressure that comes next. The code sets the pace, not the model. Progress moves one step at a time, needs a few replies behind each step and stays level with the story's own clock, so a day that should end in acceptance does not get there by breakfast. The Director also keeps up to five things nobody has forgotten, such as a promise, a refusal or a hidden fault, and brings them back later. A storyline that ran for a while and then vanished unfinished is kept in mind too. When you are elsewhere, absent actors do something and leave a trace for you to find. All of it is under **Plans** with spoilers revealed. An experience can be up to 1,200 characters.

**The cast knows your experience.** The speaking model now gets the text of your chosen experience with each reply, as a tone for ordinary scenes and never as something that has already happened. It gets no plans or secrets. If you write a secret or an ending into the experience, the cast can read it.

**The job first, then the desk.** Everything the Director is told sits in `instructions.js`. One plain page says how it decides whether the story needs it. After it come what holds, the guest, the experience, the long thread, who acts, what a direction is, and what to write down. Each chat gets Experience or Free play, and Solo or Group, so the Director never reads rules for a mode you are not using.

Existing chats need no migration. The review stays a single request. Its instructions are longer than in Alpha 26, about 2,600 to 3,100 tokens depending on the kind of chat.

## Alpha 27 · Adapting to the guest

**Your answer counts.** After you respond to an opening, the next review records whether you took it up, watched it play out, turned it down or went another way. The Director sees the last four answers. A cue that repeats something you passed on is withheld. Story timeline shows your answer beside each cue.

**Plans expire.** In free play the player decides how long a plan lives. Raising its subject or taking an offer about it keeps it. A plan that waits for its cause, or for the last move to be over, does not age. Once other moves were chosen over it, scenes ended or you passed it by often enough, it is retired, even if the Director renames it. Turning an offer down shortens that. It returns when you bring the subject up. With a chosen experience, minding your own business does not end a storyline, because the actors carry it among themselves. A refusal still does, and so does a next step that never comes. If you turn away from the subject of your experience, its tone carries on in whatever you do instead.

**Experience progress.** A chosen experience keeps one line on what you have received so far, shown under **Scene**. The Director uses it to build, vary or pay off instead of repeating a beat. **How the Director reads your play** is shown there too. Use **Correct this** if it is wrong.

**Clearer direction for actors.** When an actor takes the initiative, the speaking prompt now asks them to play the cue in that reply after answering you. A departure or a jump in time makes it wait.

**Fewer lost cues.** Everyday phrases such as “don't worry”, “actually, that's great” or “a quiet drink” never cancel a direction or silence the cast. Neither does an objection such as “I'm not paying”. Anyone the story has shown can act through a card that voices several people. Your persona never can. Settings → Diagnostics gives the reason when a cue is withheld.

**Edits and swipes.** Swiping is free. The page also stays where it is while a new swipe is written, instead of jumping up to older messages. The Director waits until you start writing your next line, then reads the swipe you kept. If you send a line without typing it, the reading happens on that send. An edited reply is read again on your next send. A review of text that has since changed is dropped at once, where it could previously delay a turn by up to 90 seconds. Editing a card, muting a group member or rewording your persona keeps the current plan, guidance and private chat.

**The Director reads the story only.** In a reply marked by BaiBai Book, that is everything between `<bbs_start>` and `<bbs_end>`, before and after any `<bbi_image>`. The time header, narrator asides, image prompts and panels such as RIDE BOOKER are never sent to it. The tags still supply the story time. If a tag is missing, the reading starts at the top or runs to the end of the reply, without folded panels. Inside the story, `` Name: `thought` `` lines and *italic thoughts* reach the Director as private thoughts and are never treated as spoken. The latest reply is read whole up to 6,000 characters. Tested with Sun Rider v2.0.

**Each actor wants something.** The Director keeps a private line on what up to six people are after, and carries it from turn to turn until play meets, blocks or changes it. The next cue grows out of one of them. Your persona is never on the list. See **Plans** with spoilers revealed. Groups keep the same note under each participant.

**Actors act.** The Director favors two wants colliding in front of you over a character asking you to decide. After a refusal it plays the effect on whoever was refused. What you give, find, say or refuse is what the actors reach for next. The same prop does not lead two cues in a row.

**Experience ideas** now describe kinds of story for the whole chat, such as intrigue or slow-burn romance, instead of a next scene.

**Without BaiBai Book**, the review includes up to six of the Director's own dated notes on events older than the last ten messages.

The launcher shows a dot while a review is running and when one needs attention. Existing chats need no migration. The review stays a single request.

## Alpha 26 · Following through

With an experience selected, the Director asks for an actor, an action and the choice that action puts in play. The cast can follow through with one another when the player steps back. A fresh instruction still comes first. The card keeps its own voice, including any requested closing commentary.

A short message leaves more room for the following reply within the same 3,400 characters for the latest pair. Older messages keep their previous allowances. The combined character card budget stays at 10,000 characters. Formatting no longer consumes separate evidence numbers, and an excerpt split across omitted text cannot become a verified quote. For cards that describe backticks as internal thoughts, the planner receives those as private context separately from selectable public passages.

A cue receipt confirms delivery to the speaking prompt. It cannot verify that the actor performed the suggestion or that the narration was accurate. If BaiBai Book blocks a turn to catch up on summaries, the Director ignores the marked warning and skips the review. The update adds no new model calls, settings or migrations.

## Alpha 25 · Actor initiative

When you choose an experience, the Director looks for a small step an actor can take during the current exchange. Even a routine task can give someone a reason to make an offer, test a limit or act on an earlier choice. You can still change direction or decline. The Director uses the existing review and adds no model calls.

BaiBai Image can add an image tag while the Director is reading a reply. That update now keeps the review and its delivery record. Editing the story or choosing a different swipe still changes the active reading.

## Alpha 24.1 · Group swipes

When you swipe the second reply of a group round, the Director checks whether a saved version of that reply received the cue. If the preceding conversation and direction still match, the same speaker gets the cue again. This uses the existing delivery record without another planning request. Switching between saved alternatives stays local.

## Alpha 24 · Choose the experience

Each chat is its own ride. The Director stages the experience you choose through the cast, giving you opportunities to follow, change or ignore. The **Scene** heading describes what is happening right now. **Experience for this chat** is your longer-term creative direction.

1. Open **Director V3 → Scene → Turn on**. The Director asks for three ideas during its first review. In an already active chat, use **Review now** or wait for the next review.
2. Open **Choose experience**. **Use** copies an idea into your draft. **Add** combines ideas. Edit the draft or write up to 2,500 characters of your own. For example, try “Two rivals run a bakery together. Let each try to win my business through dry wit and increasingly bold offers.”
3. Click **Set experience**. The next review directs the cast using that choice. A change discards unplayed directions, keeps the conversation and leaves separate guidance in place. **Free play** clears the choice. You can keep playing without choosing anything.
4. **Edit experience** changes course at any time between turns. **Ask for new ideas** sends a small request on the Director connection. It leaves your chosen theme in place until you change it. If the model omits its proposals, the custom field still works.

The choice and proposals live in chat metadata and travel with exports. They do not change character cards, the lorebook or connection profiles. The planner gets the chosen experience. The speaking model gets its text too, as a tone for ordinary scenes and never as something that has already happened. Apart from that only the applicable cue goes to the speaker. Plans, secrets and the rest of the brief stay backstage. Private Director chat can discuss your choice. Ordinary scene guidance remains separate.

Single-card chats use compact planning even when the card plays several characters. SillyTavern groups use the detailed cast and continuity instructions, with or without a world card. Both share the same decision rules. The Director can have an actor set terms, make an offer or complicate a situation. Your current line, quiet requests and boundaries still take priority.

## Alpha 23 · Evidence and continuity

The Director keeps attempts separate from outcomes, tracks who witnessed each change and retires ignored or resolved leads. It uses the shorter Alpha 22 decision rules and the same local skill selection. This change affects the planning prompt only. Review timing, context limits and connection settings are unchanged.

## Alpha 22 · Planning efficiency

One planning pass updates the prior state, separates optional motives from delivery and uses local skill matches. Evidence limits, review timing and model settings stay unchanged.

## Alpha 21 · Conditional guidance

Background reviews may prepare a character motive even during a listening beat. The next player line takes priority. No new model requests.

## Alpha 20 · Review after each reply

The Director reviews a completed reply or group round in the background. Guidance is provisional until your next line. Leaving, a jump in time or a correction holds it back. Sending early waits for the remaining review time. This can increase Director calls compared with adaptive review. Pause stops future reviews.

## Alpha 19 · Foreground choices

A character can answer and act on one established stake in the same exchange. Unrelated public background threads drop out of the planning prompt when no longer mentioned. Private developments remain available. No extra requests.

## Alpha 18 · Character initiative

Space can carry one optional foreground motive. Social pressure and emotional disclosure join the existing skills. Recalled obligations can activate the arc hint. No extra calls.

## Alpha 17 · Group narration and continuity

In unified scenes, the active narrator's name labels the story. The cast performs the actions and dialogue. V3 replaces SillyTavern’s default final group instruction only when it explicitly asks the model to reply as that narrator. Custom instructions and saved presets stay intact. The group prompt keeps recent positions, injuries, clothing and item locations in view. These are speaking instructions. No additional Director call or tracker is required.

## Alpha 16 · Situational guidance

The speaking prompt can carry one short line on what the moment is about. Story timeline shows the guidance that reached each reply’s prompt. This label records delivery only.

The Director picks it during its normal review. A fight is recognised locally from the latest visible English action. No extra Director call is made.

V3 does not filter or rewrite generated prose, and adds no rules of its own to love scenes. The speaking model, provider and preset still determine what is returned.

## Alpha 15 · Evidence selection

The Director selects passages by key from the current viewpoint’s visible conversation. V3 displays the original wording with the speaker and message number in Cast and World. These keys last for one review. Cards still inform planning. They cannot supply played evidence. No additional request is required.

## Alpha 14 · Shorter planning instructions

The Director starts from the last reading and checks what the played scene changed. It returns a complete plan. Identical group scenarios appear once in planning evidence, with duplicate cards referring to the original by zero-based index. The 10,000-character combined limit still applies. The JSON example now includes reviewAfter. A settled exchange can use three replies while the default remains two. Watch, delivered cues, new guidance and viewpoint changes can still trigger earlier reviews.

## Alpha 13 · Watch

When a review is due, the Director sees your incoming line separately from the played scene. Editing that line invalidates the reading. Watch reminds the speaking model at the end of the prompt to leave your actions undecided. This is guidance and the model can still make mistakes.

In unified narration the narrator can receive a cue addressed to a known cast member. V3 retains the actor's name in the cue and Watch reminder, and rejects ambiguous or absent targets. Speaking prompts also remind characters to respect object location and travel time. The default Director output budget is 8,192 tokens. Saved budgets and connections are preserved. The combined card planning budget stays at 10,000 characters.

## Group play

This build combines the four planned milestones. It runs in solo and group chats. It uses the same Director connection for reviews, private chat and optional checks. There is no background simulation or per-member review loop.

### Group play

1. Create a group with your cards. For large casts use **Swap character cards**, **Natural order** and Auto Mode off. Join modes still spend their usual context. Choose a persona and open Director V3.
2. Open **Cast**. Ordinary cards start as characters. Assign a setting to **World only** if it should never speak, or **World + narrator** if it should write scenes. A dedicated **Narrator** can also present a separate world. Keep at least one eligible speaker unmuted.
3. Auto presentation uses the first unmuted narrator for one integrated reply. Individual replies use eligible speakers. A direct address takes priority, including a quoted call such as “Sera! Get us moving!” after an action. On an open turn the Director can suggest up to two speakers. A question at the end of the first reply yields to the player. ST's manual trigger takes priority. Use **Watch** to let people act without a new player line.
4. Presence defaults to Auto. Choose Present, Remote or Away to correct it on this branch. Choose Auto again to release the override. Mute controls ST speaking permission. The Director can still read muted profiles.
5. With a world or narrator opening, recognizable competing card greetings are omitted from the Director and speaking prompt copies. The saved transcript stays intact. Use a shared group scenario when openings conflict.

The planning budget for description, personality and scenario is **10,000 characters combined**. Up to 12 leading profiles share it by relevance. The roster, names, conversation and other evidence have separate costs. A narrative speaker receives a bounded selection of relevant profiles. A name alone does not establish presence. Shared history and third-party memory are still visible to the speaking model. Knowledge separation is narrative guidance, not a privacy boundary.

### Checking a draft

**Settings → Check serious consequences on Send** is off by default. Turning it on sends the ordinary Send or Enter draft and recent visible messages to the Director before posting. A warning lets you send unchanged or cancel and edit. Commands, third-party sends and remapped shortcuts can bypass this check. It cannot guarantee that a choice is safe or predict every consequence.

### Adaptive planning

Turn on starts a review when needed. After that, sending a message or asking to Watch checks the settled scene before the speaking model runs. A finished reply is read right away, so the next turn need not wait for it. A new swipe is read once you start writing your answer, or on that swipe itself when you gave new guidance for it. Editing, browsing saved swipes, pausing and withdrawing guidance never start a review on their own. Without that reading the Director checks after two or three cast replies, and earlier when a cue reached the prompt, Watch begins, guidance changes, you correct its reading, the viewpoint changes or the branch needs a new reading. It reads the intervening events together. The interval never advances fictional time.

A review may delay that turn. **Skip review** lets the speaking request proceed without waiting for the plan. A provider may still charge for work already accepted. Private chat can run while a review is in progress, with its own cancellation. Asking a question uses one consultation. Changing guidance takes effect at the next review. Use **Review now** for a fresh review right away.

The Scene tab distinguishes the last reviewed scene from a current one. Between reviews, a short reminder lets people act on their own motives, preserves the player’s choices and discourages familiar background details. Only a fresh, compatible plan can supply a story cue. A generated swipe can reuse the cue from before the replaced reply without another review. Continue can review an unreviewed reply and use a fresh detail. Appended text retires that cue. Quotes in cues are matched against the actual text in a structured prompt.

Only the latest visible cast reply supplies a current tracker and story time. Older evidence can still appear in Book and in dated readings. The parser trims long descriptive fields and accepts minor syntax repairs such as trailing commas or a missing closing brace. Broken strings, missing required content and invalid types still fail. Unsafe or excessively long cue text is withheld.

## How the cast responds

The Director now makes two separate choices. Should someone listen, answer in their own voice or act on a motive? Is there a change in the world worth bringing into this reply? An ordinary exchange can develop a relationship without a plot cue. A change offstage can also affect what a character does, such as cutting an item from a programme because a match has gone into overtime.

The next player message still takes priority. A cast direction offers an approach, never scripted dialogue. The extension sends a short fixed instruction for that approach. It does not forward the Director's private explanation. When a Shared cue has a confirmed passage in the last reply, the cast is asked to leave that image alone. Direct questions, a new consequence or a genuine time jump still have room. There are no timers, intervention quotas or extra calls.

When the same speaker begins three recent visible replies with the same word, a short suggestion lets dialogue lead where it fits. This uses no story content from the repeated lines. It never edits the prose or changes speaker rotation.

In **Plans** or **Story timeline**, reveal spoilers to see the reading of the last reply alongside the intended direction for the next one. These labels describe the Director's judgment. They do not establish what the speaking model actually performed.

## Background pacing

The Director follows an activity even when nobody mentions it. At a review it considers whether the cast showed a change, repeated a familiar detail, answered a question or simply stayed with the foreground. The next reply can finish on a line of dialogue or an action without a closing description of the surroundings. Watch gets the same guidance. Ask about the world at any time. There is no cooldown, word blacklist or extra model request.

With spoilers shown, **Plans** and **Story timeline** show how the Director read the last reply. These are estimates. A change in the foreground can occasionally be mistaken for a background change. The private update and potential next change remain separate from the prose.

In solo play the card's starting situation can outlast an early reply. Once ten more messages have passed, the speaking prompt may include one short excerpt of a previously performed event so it is treated as history. The extension checks the text against the selected cast reply. It skips hidden messages, other viewpoints and group chats. For a player question marked with a question mark, it can look back one additional scene for an observed change. This excerpt is labeled as history and the cast is asked to ignore it unless relevant. When the first player line of a return visit has left short context, the reminder can recover a brief English time phrase such as “a week later” from visible player text near the scene change. This does not recover arbitrary events missing from chat or replace BaiBai Book.

## Shared interventions

Keep doing what you chose. The Director can suggest one brief sign of another character’s activity through sight, sound, a message or a local effect. A closing shift can end while you finish an unrelated job. The speaking model receives the player’s line and decides whether the sign fits. It can still misread the situation.

With spoilers on, **Plans** separates the last known state, private offstage developments and possible consequences. Real story time can pass behind a closed door. A missed suggestion alone establishes nothing. **Story timeline** separates a sent cue from a passage the next review selected in the corresponding reply. The extension checks that the passage exists. Its meaning and the cause of the wording remain matters of interpretation.

**Settings → Respect player actions** is on by default for active V3 chats. On player messages it adds a brief role and continuity reminder even without a story cue. Turn it off if your preset already handles that. Shared cues still ask the cast to keep your action first. Background tracking uses the existing review call. No timer or additional background generation runs.

## Who leads the scene?

**Next beat** in Scene shows the Director's choice without spoiling its content. The cast can respond freely, the Director can reserve a motive exclusively for Watch, or a pressing detail can stay available for either kind of reply. A reserved idea is skipped if you speak. It cannot leak into the next turn as a queued action. A later review may independently reconsider the same situation.

The Director considers the last four reviewed exchanges in this branch and viewpoint, including whether the player wrote a line and whether a cue reached the speaking prompt. This gives it a way to notice when the cast is already moving the story forward. There is no fixed intervention frequency. To see why it chose to leave room, open Story timeline and reveal spoilers. Recent activity only reports a cue for the current reply.

## Watch the world

In Scene, turn on the Director, let the review finish and press **Watch next beat**. Leave the main composer empty. This asks SillyTavern for one reply or one normal group round, with a review beforehand when due. It adds no player message. Repeat to keep watching or write a reply to step in at any time. The private Director chat can still hold a draft. Watch uses the normal speaking connection, and the review uses the Director connection. Either may incur charges according to your settings. Leaving the window open does not run a generation loop.

The Director looks for someone with a reason to act now, considers what they can do without help and later checks what the speaking model actually performed. It may offer one action in ordinary play, reserve an action for a silent Watch turn or let the cast improvise. A request left unanswered stays unaccepted. Watch preserves group selection. An action addressed to a different speaker may go unused. The main model and any other prompt extensions still affect the result.

Show spoilers under **Plans** to inspect an action reserved for Watch. **Plans** and **Story timeline** show the Director's reading of what changed when spoilers are on. A reading can be wrong. Played events take priority over the plan. Use private chat to correct a misunderstanding.

## Story timeline

Open Scene and choose **Story timeline** to review how the Director's interpretation changed. Each entry belongs to your current persona and selected branch. A proposed cue might never reach the speaking model. A receipt confirms that the prompt included it. Reveal spoilers to inspect the optional detail and its rationale. Older recovery points preserve context without reactivating their cues.

Cast and Plans show excerpts checked against visible dialogue for your current viewpoint, with a speaker and message number. Reveal spoilers to see unverified observations and offstage notes. The theme, question and scene description are still written by the Director and may contain inferences.

Switching personas separates recent private observations from the new viewpoint. Book remains available as background for continuity. The Director must distinguish public information from other characters’ knowledge. SillyTavern's normal preset and other extensions still have their own prompt and history settings.

## Start

1. Extract the director-v3 folder into your SillyTavern user extensions directory, alongside the other extensions. The folder should contain manifest.json directly. Leave V2 in its own folder.
2. Reload SillyTavern. Open any character or group chat and choose a persona. Use the floating clapperboard or the Extensions menu to open Director V3.
3. Open Settings first. Choose a Director connection profile, or keep the current Chat Completion connection. The profile must support plain JSON answers. V3 uses SillyTavern for authentication. No test key or NanoGPT billing configuration ships with this extension. The connection you select controls charges. For subscription-only use, configure that restriction on the provider key as well.
4. Select **Turn on** in Scene. This enables adaptive reviews for this chat. **Review now** refreshes a reading manually. **Pause** suspends automatic reviews and scene guidance. Genre, Experience, Cast and the lorebook still reach the writing model while the Director is paused or off. Minimize and close only affect the window. Use **Turn off** to stop the Director in this chat.
5. In private chat ask a question, give an instruction or edit a suggestion before adopting it. Press Send or Ctrl+Enter. Use **Withdraw** to clear the current instruction. Talking changes nothing by itself. A suggestion counts once you press its button. Cast, Lorebook, Plans, Feedback, Chat and the timeline each have their own **Show spoilers**.

## What is saved

The selected scene, private consultations, guidance, possible future developments and short continuity checkpoints live in SillyTavern chat metadata. People with access to the chat file, exports, backups or extensions can read that metadata. Treat it as private story material. Spoiler controls are a display preference. The model you select receives story context. A private consultation stays separate from the roleplay log and from BaiBai Book. A model may misinterpret an instruction or reveal a clue too early.

BaiBai Book is optional. The Director reads its current branch history and checks recent replies and tagged trackers. It never writes to Book or replaces the card. Active lore and constant embedded entries are used when available. Long stories have a bounded context budget. A review can request one extra lookup in supplied Book history or card descriptions. The chat keeps 24 recent readings, up to 12 older recovery points, 48 consultations and 32 guidance changes. If you rewind beyond that history, use **Review now**.

## Limits

- Adaptive reviews can include one optional evidence lookup for longer sources. Consultation and manual preparation use separate calls. A model timeout or malformed result leaves ordinary roleplay available. A request already accepted by the provider may still finish after cancellation.
- Use one Director per chat. V3 skips its own cue when a V2 brief is already active. Managed turns select speakers without saving changes to the group order, preset, scenario or card text.
- A cue receipt means the assembled prompt included that detail. The speaking model decides how to respond. A private plan is never treated as evidence that it happened.
- To remove V3, turn it off and remove its own extension folder. Saved chat metadata remains with the chat.
