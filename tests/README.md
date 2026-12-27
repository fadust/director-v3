# Offline tests

Run this command from the root of the source checkout with Node.js 24.

```sh
node --test "tests/*.test.mjs"
```

Alpha 30 has 125 tests. They cover group routing, swipes, unfinished goals, quiet requests, campaign copies and specialist selection. The fixtures are fictional. These tests run without a SillyTavern server, API keys, model calls or access to a user profile.

The [illustrated guide](https://fadust.github.io/director-v3-guide/) covers group setup, experiences, campaign copies and checking cue delivery in SillyTavern. The [release ZIP](https://github.com/fadust/director-v3/releases/tag/v3.0.0-alpha.30) contains the extension files only.
