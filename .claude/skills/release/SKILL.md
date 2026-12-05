---
name: release
description: Ship a change to Diamond — bump the build stamp in all three places, update the handoff and roadmap, push to main and report the new build. Use at the end of every session that changed the app.
---

# Release

1. **Bump the build stamp.** New value: today's date plus 6 new hex characters, e.g. `2026.12.05.3fa91c` (`openssl rand -hex 3`). Replace the old stamp in all three places — the `<meta name="build">` tag, the footer `<span class="bd">BUILD …</span>`, and the string constant in the script. `grep -c OLDSTAMP index.html` should print 0 afterward and `grep -c NEWSTAMP` should print 3. Skip only if the session changed docs alone.
2. **Sanity check.** Load the page in a headless browser and confirm it renders a player without console errors; the bundle has no other tests.
3. **Rewrite `docs/handoff.md`.** Update "Last updated", "Live build", what changed, anything half-done, known issues. Replace stale lines; don't append a log.
4. **Update `docs/roadmap.md`** if the owner decided anything.
5. **Commit and push to `main`.** Describe the change in plain words and end the body with `Build <stamp>.`
6. **Tell the owner** the new build and that GitHub Pages publishes in about a minute; a reload picks it up.
