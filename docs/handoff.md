# Handoff

_Rewrite this file at the end of every session. Keep it to what the next session needs: current state, anything half-done, known problems. Old detail belongs in git history, not here._

**Last updated:** 2026-12-05
**Live builds:** Diamond 2026.12.05.8a2c67 · Gridiron 2026.12.04.ed3b58

## Current state
- **Gridiron** (renamed from Diamond Football on the owner's call) is at `/gridiron/` (bjeisenberg11.github.io/diamond/gridiron/); `/football/` redirects there. It now has its own look, distinct from Diamond by request: night navy, pylon orange and sky blue, Barlow / Barlow Condensed type, percentile bars drawn as a football field. NFL only, data from nflverse (regular season, 1999 on, current through 2026 week 13). Players (search, compare, standard/advanced, percentiles, "what stands out"), Teams, Learn, Status (version + Check for update), Text/PDF share, and a Hall of Fame card. Unlike Diamond, its React source is in the repo (`gridiron/src`); see `gridiron/README.md`.
- Gridiron Hall of Fame card: logistic regression on drafted players since 1980 (All-Pro, Pro Bowls, weighted AV, MVP/OPOY/DPOY, Super Bowl titles, position), refit on each data build. Backtest: tuned on players retired by 2012, it rated 18 of the 19 Hall of Famers who retired 2013–2020 Borderline or better. Cards show for Hall of Famers, retirees at 5%+, active players at 5%+, and young players on pace ("Too early").
- Diamond: header links to Gridiron. Otherwise unchanged from the Dec 4 Hall of Fame work.

## In progress
- Gridiron data does **not** refresh on its own yet. A GitHub Action that reruns `gridiron/tools/build_data.py` every Tuesday and Friday was written but not committed; waiting on the owner's go-ahead. Until then, a session has to run the script and push.

## Known issues / watch-outs
- Diamond's React source still isn't in the repo; see CLAUDE.md.
- Gridiron Hall of Fame card doesn't cover undrafted players (e.g. Justin Tucker): the honors data comes from draft records.
- Gridiron career stats start in 1999; players who began earlier show a note.
