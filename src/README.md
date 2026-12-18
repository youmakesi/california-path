# California Path

> **TL;DR:** Oregon/California Trail clone starting in the Kanawha Valley, WV. Buy horses, stock the wagon, survive 2,560 miles to California. AI Scout + AI milestone scenes/cutscenes + Wikipedia panel, all toggleable. Fallen travelers and earlier emigrant families rest in Trail Graves (family-tree mockups included), and random mile-marker plaques pop up with war/famous-dead trail history, and 3 hidden Oregon Trail Easter eggs (at the Independence fork, Independence Rock, and the Fort Hall parting) hint at classic Oregon milestones between West Virginia and California.

A California Trail pioneer survival game for Perchance and GitHub Pages (YouMake AI Retro AIrcade). Horses — not oxen — pull your wagon.

## Play
- Perchance: https://perchance.org/california-path
- GitHub Pages: https://youmakesi.github.io/california-path/

## How it works
- `main.pjs` — only `$meta` + plugin imports (`generateText`, `generateImage`). No game logic in PJS.
- `index.html` — Perchance thin loader (`src/boot.js?v=...`, relative path so the editor preview works unsaved).
- `perchance-loader.html` — the exact snippet for the published Perchance HTML panel: absolute GitHub Pages `boot.js` URL. Keep its `?v=` in sync with `src/boot.js` `VERSION` and `index.html`.
- `src/boot.js` — `VERSION` constant; loads CSS, `src/partials/app.html`, `src/safety-filter.js`, `src/game-app.js`, resolving assets relative to its own script URL (works from Perchance `src/` and from GitHub Pages).
- `src/safety-filter.js` — family-safe banned-word filter (`window.CP_SAFETY.check`). Gates every AI text/image call and the Wikipedia query. Keep it loaded before `game-app.js`.
- `src/game-app.js` — state machine: roles/bankroll, party naming, general store + fort trading, horses (health/stamina, rest, trade, death), pace & rations, weather/season, river crossings, breakdowns & spares, hunting/foraging, random events, milestones to Sutter's Fort, localStorage save/continue.
- AI Trail Scout: `root.generateText` when the Perchance plugin is present (state-grounded, streamed), otherwise a built-in local advisor. Static instruction prefix first, dynamic wagon state at the end (prefix-cache friendly).
- Milestone scenes: `root.generateImage` with scenic, people-free prompts on landmark arrival (Regenerate + Save scene buttons), otherwise a procedural painted canvas fallback per landmark. Each arrival plays a 3-beat cutscene (Approach/Arrival/Onward) with pre-prompted image variants; the next landmark's scene is pre-generated in the background (preload toggle) and cached in memory. The “Ask for a scene” bar regenerates the current scene from a typed, safety-checked question.
- AI toggles (persisted on-device): auto-generate scenes, preload next landmark, real AI search answers, real AI search images — all in the settings bar under the stage.
- Wikipedia panel: `en.wikipedia.org/w/api.php?origin=*` search + `rest_v1/page/summary/<title>`, with an "Ask the Scout about this article" follow-up grounded in the excerpt. The page notes that the question is sent to Wikipedia.
- `src/css/game.css` — retro frontier/paper styling, mobile-first.

## Gameplay notes
Roles: Merchant $1600 / Carpenter $800 (repairs) / Farmer $400 (hunts & stretches food). Route (2,560 miles): Kanawha Valley, WV (mile 0, 10%-cheaper starting store) → Kanawha River → Point Pleasant/Ohio River → Cincinnati → Wabash River → Illinois Prairie → St. Louis/Mississippi → Independence (main trail) → Kansas River … Sutter's Fort, California. Horses need rest (wind/stamina), food is consumed daily by ration level, clothing matters in snow/rain, and spare wheels/axles/tongues prevent breakdown disasters. Saves from v20261218a (Independence start) are incompatible — the save key is now v2.

## Publishing sync
1. Bump `?v=YYYYMMDDa` in `src/boot.js` (`VERSION`), `index.html`, and `perchance-loader.html`.
2. Add a dated entry to `HANDOFF.md`.
3. Push the repo to GitHub, then paste `perchance-loader.html` into the Perchance HTML panel (or zip the changed files as `ready-to-update.zip`).
