# Handoff

_Rewrite this file at the end of every session. Keep it to what the next session needs: current state, anything half-done, known problems. Old detail belongs in git history, not here._

**Last updated:** 2026-12-05
**Live builds:** EisenStats 2026.12.05.7f767d · Diamond 2026.12.05.d924bd · Gridiron 2026.12.05.6d2b87

## Current state
- **EisenStats** (owner's name, "for now") is the combined app at `/eisenstats/` (bjeisenberg11.github.io/diamond/eisenstats/). It's a thin shell (`eisenstats/index.html`, hand-written, no build step) with a Diamond/Gridiron switch on top; each app runs unchanged in its own same-origin iframe and keeps its place when you switch. The shell injects a small style into each frame: it hands over the phone's bottom safe-area inset (frames read it as 0), drops the top inset padding, and hides the cross-app header links. Last sport is remembered (`localStorage es.sport`); `#diamond` / `#gridiron` deep-link. The "i" button shows all three builds and Check for update. Its build stamp lives only in its `<meta name="build">`. Diamond and Gridiron still work at their own addresses.
- **Matched-games comparison (both apps, compare mode only):** the time menu has "First N games" and "Last N games". N defaults to the smaller of the two players' career totals, with preset chips to change it. Diamond pulls MLB game logs per season (cached on the device for past seasons) and matches pitchers by innings (outs), ending at the game that reaches the target; stats needing league or Statcast data (wRC+, WAR, wOBA, expected stats) show dashes there. Gridiron uses week-by-week logs built into `gridiron/data/g` (completed seasons) and `gridiron/data/w/{season}.json` (current season).
- Gridiron now flags source-data gaps: nflverse has no targets 2003–2008, no air yards before 2009 and no CPOE before 2006. Any view including those seasons shows a dash for stats built on them, with a note (`meta.gaps`, computed in `build_data.py`).
- **Gridiron** (renamed from Diamond Football on the owner's call) is at `/gridiron/` (bjeisenberg11.github.io/diamond/gridiron/); `/football/` redirects there. It now has its own look, distinct from Diamond by request: night navy, pylon orange and sky blue, Barlow / Barlow Condensed type, percentile bars drawn as a football field. NFL only, data from nflverse (regular season, 1999 on, current through 2026 week 13). Players (search, compare, standard/advanced, percentiles, "what stands out"), Teams, Learn, Status (version + Check for update), Text/PDF share, and a Hall of Fame card. Unlike Diamond, its React source is in the repo (`gridiron/src`); see `gridiron/README.md`.
- Gridiron Hall of Fame card: logistic regression on drafted players since 1980 (All-Pro, Pro Bowls, weighted AV, MVP/OPOY/DPOY, Super Bowl titles, position), refit on each data build. Backtest: tuned on players retired by 2012, it rated 18 of the 19 Hall of Famers who retired 2013–2020 Borderline or better. Cards show for Hall of Famers, retirees at 5%+, active players at 5%+, and young players on pace ("Too early").
- Diamond: header links to Gridiron.
- Gridiron data refreshes automatically: `.github/workflows/gridiron-data.yml` reruns `gridiron/tools/build_data.py` Tuesdays and Fridays (10:23 UTC) and commits `gridiron/data` if anything changed. It can also be run by hand from the Actions tab. If stats look stale, check that workflow's runs first. Otherwise unchanged from the Dec 4 Hall of Fame work.

## In progress
- Nothing half-done.

## Known issues / watch-outs
- Diamond's React source still isn't in the repo; see CLAUDE.md.
- Gridiron Hall of Fame card doesn't cover undrafted players (e.g. Justin Tucker): the honors data comes from draft records.
- Gridiron career stats start in 1999; players who began earlier show a note.
