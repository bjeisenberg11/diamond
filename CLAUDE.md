# CLAUDE.md

## Start here every session
1. Read `docs/handoff.md` (where things stand right now) and skim `docs/roadmap.md` (what's next, what's been ruled out).
2. Do the work.
3. Before you finish: bump the build stamp, rewrite `docs/handoff.md`, update `docs/roadmap.md` if anything was decided, push to `main`, and tell the owner the new build. The `release` skill (`.claude/skills/release/SKILL.md`) has the exact steps.

The owner works only from his phone. Anything you ask him to do himself must be doable in a phone browser or the GitHub app — no terminal, no laptop.

## What this is
**Diamond** is a baseball analytics web app built on the public MLB Stats API (`statsapi.mlb.com/api/v1`). It shows player stats with advanced-stat definitions, percentile bars and a cross-linked glossary, plus career Statcast numbers, a Hall of Fame card with a written case, and a one-page styled PDF to share. Player photos fall back to Wikimedia Commons (added during the MLB lockout, when MLB's own photos were unavailable).

No Firebase and no accounts. Per-device caches live in `localStorage`.

## EisenStats (`eisenstats/`)
The combined app: a hand-written shell that loads Diamond (`../`) and Gridiron (`../gridiron/`) in iframes behind a sport switch. Its build stamp is only the `<meta name="build">` in `eisenstats/index.html` (the About sheet reads it); bump it when the shell changes. Changes to Diamond or Gridiron need nothing here.

## Gridiron (`gridiron/`)
A separate NFL app in the same repo, served at `/gridiron/` (`/football/` is a redirect to it). It has its own look (night navy, pylon orange, Barlow type, field-shaped percentile bars); keep it distinct from Diamond. Its source **is** in the repo (`gridiron/src`, React 18 + esbuild); `gridiron/index.html` is built with `npm install && npm run build` in `gridiron/`, which also sets its build stamp. Data in `gridiron/data/` comes from `python3 gridiron/tools/build_data.py` (nflverse). Details in `gridiron/README.md`. The notes below about the missing source apply to Diamond's own `index.html` only.

## The one thing to know before editing
`index.html` is a **compiled single-file React 18 bundle** (~350 KB): React itself is minified into the first `<script>`, and the app code is mixed in. **The un-bundled source is not in this repo.** Recent changes (Dec 2026) were made by editing the bundle directly, in the readable parts of the app code.

- Make small, targeted edits. Find the code by searching for readable strings (labels, function names in the hand-written sections), not minified variable names — those change every rebuild.
- Don't reformat or prettify the file; it turns a 7-line diff into a 1,400-line one.
- If a change is too big to make safely in the bundle, stop and tell the owner; rebuilding needs the source.

## Build stamp
Format `YYYY.MM.DD.xxxxxx` (date plus 6 hex characters). It appears in **three** places, which must match:
1. `<meta name="build" content="…">` in the head
2. `<span class="bd">BUILD …</span>` in the visible footer
3. A `="YYYY.MM.DD.xxxxxx"` string constant inside the script (used in the PDF footer)

Search for the current stamp and replace all three.

## Hosting and releases
- GitHub Pages from `main` of `bjeisenberg11/diamond`. Publishes about a minute after a push.
- `no-cache` meta tag is set so a reload picks up new builds.
- Push straight to `main`; no branches or PRs unless the owner asks.
