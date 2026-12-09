# Tracebound: rules for build agents

Tracebound is a routing puzzle about an AI gateway, shipped as one self-contained HTML file. Spec #26 on GitHub holds every v1 decision. `docs/adr/` records why the surprising ones were made: read it before changing how tiers, routing, the budget, collisions or the build work.

## Hard rules

- **Glossary terms only.** Name things with the terms in `GLOSSARY.md`, in code, UI copy, tests and docs. Each entry lists the words to avoid. When a concept has no term yet, add it to the glossary before using it.
- **Stay green.** `npm test` and `npm run check` pass before every commit. A change that breaks a level's solutions or pressure builds is fixed in the same change.
- **The sim wins.** `src/sim/` is the reference for every game rule, failure text and trace shape. Where a doc disagrees with the sim, fix the doc. To change a rule, change the sim and its rule tests first.
- **Parody models stay parodies.** The models are Slopus, Sock and Tuna, in code, art and copy. Real model and provider names and logos stay out of the game. Langfuse is the one real brand, with its official logo files unmodified.
- **Erasable-only TypeScript.** Write syntax Node can strip: `type` and `interface`, string-literal unions for enumerations, plain object constants for groupings, and fields assigned explicitly in constructors. `tsconfig.json` enforces this with `erasableSyntaxOnly`.
- **Everything is inlined.** Fonts, logos, art and level data are bundled into the HTML at build time. The shipped file opens offline by double-click, so at runtime it makes no network request and reads nothing from disk.

## Where things live

- Level content lives in `levels/*.json`, validated by `levels/schema.json`. Edit the JSON, then run `npm run check`. `src/sim/level.gen.ts` is generated: run `npm run gen:types` after a schema change.
- `prototype/` holds throwaway references, never code to import: the art-direction and motion prototypes for the look and board motion, and the iso prototype for interaction feel. Where they disagree with the spec or the sim, the spec and the sim win.
