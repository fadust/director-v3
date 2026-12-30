# Director V3 offline tests

From a checkout of the extension, use Node.js 24 and run

```sh
node --test --test-concurrency=5 "tests/*.test.mjs"
```

Alpha 34.6 R2 has 447 tests. The fixtures use fictional stories, a simulated SillyTavern and scripted model answers. The suite runs without a user profile, server or provider key.

The tests cover group routing, swipes, continuity, evidence, timing and the chat lorebook. The Alpha 33.1 regressions check that World Info Off survives a swipe, later Cast corrections still reach the writer after re-enabling a profile, and a recurring wait keeps the scene active. Older tests now expect the current writer handoff and require source evidence independent of the Director's plans.

The 88 new Cast cases cover edits made during play, older evidence, nicknames, guesses, protected entries and the information that reaches the writer. Trial 4 also checks missed assignments, overlapping updates, numbered quotations and the distinction between a player action and a staged scene.

The [illustrated guide](https://fadust.github.io/director-v3-guide/) covers installation, updates, groups, Cast and lorebooks. The [release ZIP](https://github.com/fadust/director-v3/releases/tag/v3.0.0-alpha.33.2.trial.4) contains only the extension.

The occupation and late-play tests cover jobs alongside relationships, corrected titles, simultaneous plots and opportunities after a handoff.
