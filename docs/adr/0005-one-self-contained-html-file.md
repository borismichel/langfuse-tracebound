# One self-contained HTML file built with Vite

Tracebound ships as one HTML file that works offline by double-click, shared inside the company (a Drive folder or a pinned Slack post) rather than hosted. It is built with Vite and `vite-plugin-singlefile`, with every font, logo, art asset and level inlined, and nothing loaded at runtime. A single file needs no install, account, server or network, so it runs on any company laptop and in any workshop venue. Vite gives TypeScript, Preact and a dev server without giving that up, where the hand-written single-file prototypes didn't scale to the full game.

## Consequences

- Vite's asset-inline limit is set high enough that nothing is emitted beside the HTML. The built-file tests fail on any network request and on an output folder holding more than the one file.
- Level `solutions` and `pressure` are stripped at build time, so the shipped file has no "show solution".
- Hosting (a gated deployment of the same file) is a later step and must not require changing the file.
