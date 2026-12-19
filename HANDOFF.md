# California Path — GitHub-ready update handoff (2026-12-19)

This folder (`src/ready-to-update/` in the Perchance workspace) is a **ready-to-push overlay** for the GitHub repo
`youmakesi/california-path` (served at `youmakesi.github.io/california-path/`).
Everything in here mirrors the repo layout:

| File in this folder | Copy it to (repo root) |
|---|---|
| `index.html` | `index.html` (full GitHub Pages page; cache-bust `?v=20261219ae`) |
| `perchance-loader.html` | `perchance-loader.html`, **and** paste its contents into the Perchance generator's HTML panel after pushing |
| `HANDOFF.md` | this file — push sheet only; the changelog/comment home is `src/docs/debrief.md` |
| `README.md` | `README.md` (mirrors `src/README.md`, as before) |
| `main.pjs` | `main.pjs` |
| `src/boot.js` | `src/boot.js` |
| `src/game-app.js` | `src/game-app.js` |
| `src/safety-filter.js` | `src/safety-filter.js` |
| `src/css/game.css` | `src/css/game.css` |
| `src/partials/app.html` | `src/partials/app.html` |
| `src/README.md` | `src/README.md` |
| `src/docs/howto_debrief.txt` | `src/docs/howto_debrief.txt` |
| `src/docs/debrief.md` | `src/docs/debrief.md` |
| `src/docs/archive/debrief_archive.md` | `src/docs/archive/debrief_archive.md` |
| `src/music/sunlight-at-the-outpost.mp3` | `src/music/sunlight-at-the-outpost.mp3` (new to the repo) |
| `src/music/copper-canyon-quest.mp3` | `src/music/copper-canyon-quest.mp3` (new to the repo) |

## To push

1. Copy the files above over the matching paths in a clone of
   `youmakesi/california-path`, commit, and push to `main`. GitHub Pages redeploys
   automatically (usually within a minute).
2. Re-paste the new `perchance-loader.html` into the Perchance HTML panel so
   the loader asks for `boot.js?v=20261219ae`. (The `?v=` strings are the cache
   busters: boot `VERSION`, the `game-app.js` fallback, and the loader files
   must all move together — see `src/docs/debrief.md`.)
3. Hard-refresh the Perchance preview and the GitHub Pages page; run the
   setup → shop checkout → begin journey → hunt smoke check.

Rollback: revert the commit, or set every version spot back to the previous
value (`20261219ae` → previous) in `boot.js`, `game-app.js`, and both loaders.

## What changed in this update

This overlay syncs the repo to the live workspace at `20261219ae` and adopts
the dollz file-tree/debrief system for this game:

- Engine sync: current `src/boot.js`, `src/game-app.js` (cart-staged shop with
  preview-first presets, point-and-shoot hunt mini-game with daily scavenged
  loot/ammo crafting and the buffalo crafting drop, Oregon Trail Easter eggs,
  doubled WEST VIRGINIA logo text, hunt text-selection lock), `src/css/game.css`,
  `src/partials/app.html`, and `src/safety-filter.js` — the repo previously
  carried an older snapshot without these.
- New to the repo: `src/music/` tracks (main loop + cutscene track).
- Docs system: `src/docs/howto_debrief.txt` (protocol, adapted for this game),
  `src/docs/debrief.md` (active debrief; replaces the old dated-HANDOFF-entry
  convention), and `src/docs/archive/debrief_archive.md`.
- Root files: full GitHub Pages `index.html`, absolute
  `perchance-loader.html` for the Perchance panel, refreshed `README.md` and
  `main.pjs`.

## Architecture in one breath

- `index.html` (Pages) and `perchance-loader.html` (Perchance panel) both load
  `src/boot.js`, which resolves assets against its own URL, loads
  `src/css/game.css`, injects `src/partials/app.html` into `#cal-root`, then
  loads `src/safety-filter.js` and `src/game-app.js` in order. Full detail:
  `src/docs/debrief.md`.
