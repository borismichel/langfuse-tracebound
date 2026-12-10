# Tracebound

Tracebound is a routing puzzle about an AI gateway. Users send chat requests; during planning you build the gateway on the board out of links and junctions, then start a run and watch every request reach a model or the Block. Personal data must pass through the Mask, Attacks must end in the Block, every request must reach a model big enough for its tier, and the run must stay under the key's budget. Each request becomes a Langfuse-style trace.

The campaign is 10 levels, from "Hello, Gateway" to "Black Friday", plus five bonus levels that open at 25 campaign stars. The models are parodies: Slopus, Sock and Tuna. The game ships as one self-contained HTML file that opens offline by double-click in current Chrome, Edge, Safari and Firefox, with no install, account or network.

## Reading order

1. **README.md**: this file. What Tracebound is and how to build it.
2. **[GLOSSARY.md](GLOSSARY.md)**: the terms used everywhere, in code, UI copy, tests and docs.
3. **[DESIGN.md](DESIGN.md)**: the v1 rules reference. The sim in [src/sim](src/sim) is the source of truth; where the two disagree, the sim wins.
4. **[LEVELS.md](LEVELS.md)**: one brief per level, par times, the desk review and the level-design rules. Level content itself lives in [levels/](levels).
5. **[FACILITATOR.md](FACILITATOR.md)**: running the optional 60-minute workshop.
6. **[docs/adr/](docs/adr)**: why the surprising decisions were made (tiers, routers, the budget, collisions, the single-file build).
7. **[CLAUDE.md](CLAUDE.md)**: the hard rules for build agents.

## Where things live

- `src/sim/`: the pure reference sim (rules, failure text, traces). No DOM.
- `src/board/`: the isometric board renderer and camera.
- `src/shell/`: the Preact UI around the board (title screen, briefing decks, building, runs, traces).
- `src/assets/`: fonts, logos and model art, all inlined at build time.
- `levels/*.json`: level content, validated by `levels/schema.json`.
- `scripts/`: the level check, the build version and the trailer recorder.
- `trailer/`: the trailer, drawn by the board renderer from the sim and the levels (solutions included), built apart from the game.
- `tests/`: sim and build tests (`node --test`) and end-to-end tests on the built file (`tests/e2e/`, Playwright).
- `prototype/`: throwaway references, never imported. The art-direction and motion prototypes show the look and board motion; the iso prototype shows the interaction feel.

## Setup

Needs Node 24 (see `.nvmrc`).

```bash
npm ci
npx playwright install   # once per machine: browsers for the end-to-end tests
```

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Starts the Vite dev server (http://localhost:5173). |
| `npm run check` | Runs every level's solutions and pressure builds through the sim and checks its star targets and empty board. Ends with `15/15 levels pass`. |
| `npm run typecheck` | Type-checks the project with `tsc --noEmit`. |
| `npm test` | Type-check, the `node --test` suites in `tests/`, a build, then Playwright on the built file in Chromium, Firefox and WebKit. |
| `npm run build` | Runs `npm run check`, then builds `dist/tracebound-v<version>.html`. A level that fails its check never ships. |
| `npm run gen:types` | Regenerates `src/sim/level.gen.ts` after a change to `levels/schema.json`. |
| `npm run build:trailer` | Builds the 45-second trailer into `dist/tracebound-trailer.html`. Open `/trailer/` on the dev server to watch it with a scrubber. |
| `npm run record:trailer` | Records the built trailer frame by frame to `dist/tracebound-trailer.mp4` (1920×1080, 30 fps, no sound). Needs ffmpeg. |

`npm test` and `npm run check` pass before every commit.

After editing a level's JSON, run `npm run check`.

## Versions and releases

The version lives only in `package.json` and goes in both the file name and the title screen. A build from a commit without the matching `v<version>` tag reads `-dev`, for example `dist/tracebound-v0.1.0-dev.html`, so test copies can't pass for releases.

There is no CI. To release:

1. `npm version <major|minor|patch>` bumps `package.json` and creates the commit and the `v<version>` tag.
2. `npm test`.
3. `npm run build`, which writes `dist/tracebound-v<version>.html` with no `-dev`.
4. One manual pass in real Safari: open the file by double-click, check the version on the title screen, and play a level through to its traces.
5. Share that one file (a Drive folder or a pinned Slack post).
