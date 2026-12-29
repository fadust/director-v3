# Director V3 offline tests

From a checkout of the extension, use Node.js 24 and run

```sh
node --test --test-concurrency=5 "tests/*.test.mjs"
```

Alpha 33.1 has 340 test results. The fixtures use fictional stories, a simulated SillyTavern and scripted model answers. The suite runs without a user profile, server or provider key.

The tests cover group routing, swipes, continuity, evidence, timing and the chat lorebook. The Alpha 33.1 regressions check that World Info Off survives a swipe, later Cast corrections still reach the writer after re-enabling a profile, and a recurring wait keeps the scene active. Older tests now expect the current writer handoff and require source evidence independent of the Director's plans.

The [illustrated guide](https://fadust.github.io/director-v3-guide/) covers installation, updates, groups, Cast and lorebooks. The [release ZIP](https://github.com/fadust/director-v3/releases/tag/v3.0.0-alpha.33.1) contains only the extension.
