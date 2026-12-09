# Langfuse brand system and trace view

Research for issue #3 ("What do Langfuse's brand system and trace view look like?"), feeding the v1 art-direction ticket. Facts and assets only; this note does not choose the art direction.

Sources were read on 2026-12-09. GitHub links are pinned to these commits so line references stay valid:

- `langfuse/langfuse` (the app): `1d567122e64814c763eb8150aabe6d3856710bee`, shortened to **[LF]** below.
- `langfuse/langfuse-docs` (langfuse.com): `3fd2b10c8e1c5aaaa4931ab35f073e9acb561cee`, shortened to **[DOCS]** below.

## Short answer

Langfuse has **two visual systems**, and the game has to pick which one each surface borrows from:

1. **The brand and marketing system** (langfuse.com, and the `langfuse-brand-assets` skill that copies it). It uses warm paper neutrals (`#F6F6F3` canvas, `#222220` ink), a single chartreuse `#FBFF81` accent used as a fill, indigo `#4F39F6` for links only, F37 Analog for headings (Space Grotesk is the open fallback), Inter for body text and Geist Mono for code and numbers. It uses hairlines, not shadows. The logo is a red `#FF5D5F` and blue `#4E9CFF` knot icon plus the "Langfuse by ClickHouse" wordmark. The official assets must not be modified.
2. **The product UI** (the trace view you see in Langfuse Cloud). It uses cool zinc neutrals on white, IBM Plex Sans and IBM Plex Mono, and **one hue per observation type**: TRACE green, SPAN blue, GENERATION magenta, EVENT olive, GUARDRAIL red, TOOL orange, AGENT purple, and so on. Each type has its own Lucide-style icon. A trace has Tree, Timeline, Graph and Log views. Every tree row shows the name, a level badge (only for Warning, Error or Debug), and a mono metrics line with the duration (`0.42s`) and the cost (`$0.000123`). The detail pane shows Input, Output and Metadata, switchable between **Formatted** (chat bubbles) and **Raw** (JSON).

Making the in-game trace view read as Langfuse mostly comes down to four things: type icons with their type hues, a tree with connector lines, a mono metrics line under each name, and Formatted/Raw I/O panels. One mismatch stands out: the game's `redaction-guardrail` is drawn as a SPAN, but Langfuse has a real **GUARDRAIL** observation type with its own shield icon and red hue.

---

## 1. Brand system

### 1.1 Where the canonical tokens live

| Source | What it holds |
|---|---|
| Brand skill `langfuse-brand-assets` (plugin skill; files `assets/tokens.json`, `assets/tokens.css`, `references/brand-rules.md`, `references/components.md`) | The Demo Depot portal's copy of the Langfuse marketing tokens (from `BRAND.md` and `web/theme/globals.css`, rulings LAN-14/43/66/160/405). Its own lockup SVGs say **"Demo Depot"**, not Langfuse, so **do not use them as the Langfuse logo**. |
| [DOCS] [`style.css` L303-390](https://github.com/langfuse/langfuse-docs/blob/3fd2b10c8e1c5aaaa4931ab35f073e9acb561cee/style.css#L303-L390) | langfuse.com's live light and dark tokens (`--surface-*`, `--text-*`, `--line-*`). These match the skill's hex values. |
| [DOCS] [`content/marketing/brand.mdx`](https://github.com/langfuse/langfuse-docs/blob/3fd2b10c8e1c5aaaa4931ab35f073e9acb561cee/content/marketing/brand.mdx), rendered at https://langfuse.com/brand | The official logo files and the trademark rule. |
| [LF] [`web/src/styles/globals.css`](https://github.com/langfuse/langfuse/blob/1d567122e64814c763eb8150aabe6d3856710bee/web/src/styles/globals.css) | The product UI tokens, including the observation-type hues (section 2). |

### 1.2 Logo usage

- **Official files** (listed on https://langfuse.com/brand, served from `https://langfuse.com/brand-assets/...`, full zip at `https://langfuse.com/brand-assets.zip`):
  - Wordmark ("Langfuse by ClickHouse"): `wordmark/light/langfuse-by-clickhouse.svg|png`, `wordmark/dark/langfuse-by-clickhouse-white.svg|png`, `wordmark/monochrome/langfuse-by-clickhouse-monochrome(-white).svg`.
  - Icon: `icon/color/langfuse-icon.svg|png` (512x512), `icon/monochrome/langfuse-icon-monochrome(-white).svg`.
  - Background: `background/langfuse-brand-background.png`.
  - The repo also holds a plain "Langfuse" wordmark without "by ClickHouse" (`wordmark/Langfuse/{light,dark,monochrome}/langfuse-wordart*.svg`), but the brand page doesn't list it ([DOCS] `public/brand-assets/`).
- **Logo colours** (read from the SVG fills): the icon uses `#FF5D5F` (red) and `#4E9CFF` (blue). The light wordmark adds `#1B1917` ink ([DOCS] [`langfuse-icon.svg`](https://github.com/langfuse/langfuse-docs/blob/3fd2b10c8e1c5aaaa4931ab35f073e9acb561cee/public/brand-assets/icon/color/langfuse-icon.svg), [`langfuse-by-clickhouse.svg`](https://github.com/langfuse/langfuse-docs/blob/3fd2b10c8e1c5aaaa4931ab35f073e9acb561cee/public/brand-assets/wordmark/light/langfuse-by-clickhouse.svg)). These two colours appear only in the logo. Neither belongs to the UI or marketing palette.
- **Rule from the brand page:** the trademark covers the Langfuse name and logo assets; "please do not modify these assets", and don't use them in a way that suggests sponsorship or endorsement or confuses Langfuse with another brand ([brand.mdx](https://github.com/langfuse/langfuse-docs/blob/3fd2b10c8e1c5aaaa4931ab35f073e9acb561cee/content/marketing/brand.mdx)).
- **Extra rules from the brand skill** (Demo Depot rulings, `references/components.md`): don't recolour, outline or add a shadow; keep clear space of one mark-height; the lockup is at least about 180px wide. Langfuse doesn't publish its own clear-space or minimum-size rules (https://langfuse.com/brand has none).
- **Game implication:** use the light or dark wordmark unmodified, for example on the title screen and in the trace-view chrome. Don't render the knot in low-poly, recolour it, or pair it with a parody. The parody models (Slopus/Sock/Tuna) stay separate from it.

### 1.3 Colour tokens

Marketing and brand neutrals. The hex values are identical in the brand skill (`tokens.json`) and in langfuse.com `style.css`; the two disagree only where noted.

| Role | Token (skill / langfuse.com) | Light | Dark |
|---|---|---|---|
| Canvas | `--background` / `--surface-bg` | `#F6F6F3` | `#171714` |
| Recessed inset | `--muted` / `--surface-1` | `#EDEDE8` | `#1E1E1B` (site) / `#252522` (skill) |
| Secondary fill | `--secondary` / `--surface-2` | `#E5E5E1` | `#252522` |
| Beige panel | `--sidebar` / `--surface-beige-accent` | `#F1EDE1` | `#1E1E1B` (skill) |
| Elevated card | `--card` | `#FFFFFF` | `#1E1E1B` |
| Hairline | `--border` (skill) / `--line-structure` (site) | `#E5E5E1` / `#CFCFC9` | `#252522` / `#2C2C29` |
| Primary ink | `--foreground` / `--text-primary` | `#222220` | `#E8E8E4` |
| Secondary ink | `--text-secondary` | `#3D3D38` | `#B4B4AE` |
| Tertiary ink | `--muted-foreground` / `--text-tertiary` | `#6B6B66` | `#8E8E88` (skill) / `#7A7A74` (site) |
| Accent (chartreuse) | `--primary` / `--surface-cta-primary` | `#FBFF81` with `#4C4D23` ink | skill keeps `#FBFF81`; site uses `#4C4D23` |
| Active tint | `--accent` | `#FBFFD6` | `#2B2C16` |
| Link / focus | `--link` / `--text-links` | `#4F39F6` | `#7B8FF8` |
| Code colours (site) | `--text-code-orange/pink/blue` | `#C17E2E` / `#D05376` / `#438AA5` | `#E8935A` / `#E86B9A` / `#6AB8CC` |

Status hues (from the skill; used as dots, borders and washes, never as text): success `#538A2E`, warning `#E09D00`, destructive `#CC3314`, info `#B3ABEF`, idea `#119DA4`. For text in light mode use `#3F6B22`, `#8A6100`, `#B22A10`, `#5348C9` and `#0D7A80`; dark-mode text values are in `tokens.json`.

Rules (skill `references/brand-rules.md`):
- Use warm neutrals only, never zinc or slate.
- Chartreuse is a fill used **once per view**, never text, never a border.
- Indigo only for links and focus.
- Hairlines, no shadows. 8px radius, but square where corner ticks frame a surface.
- No gradients, no illustration, no second brand colour.

The skill says "no illustration", which is aimed at marketing collateral. The low-poly diorama is game art, so the v1 art-direction ticket will have to decide whether that rule applies.

### 1.4 Typography

| Use | langfuse.com (live) | Brand skill | Product app |
|---|---|---|---|
| Headings | **F37 Analog Medium (500)**, a licensed font, self-hosted as `public/fonts/F37Analog-Medium.woff2` ([DOCS] [`app/layout.tsx`](https://github.com/langfuse/langfuse-docs/blob/3fd2b10c8e1c5aaaa4931ab35f073e9acb561cee/app/layout.tsx), [`style.css` h1-h6](https://github.com/langfuse/langfuse-docs/blob/3fd2b10c8e1c5aaaa4931ab35f073e9acb561cee/style.css#L405-L415)) | Space Grotesk 600/700 as the "approved open fallback" for F37 Analog | none |
| Body | Inter (variable) | Inter 400/500/600 | **IBM Plex Sans** ([LF] [`globals.css` L25-36](https://github.com/langfuse/langfuse/blob/1d567122e64814c763eb8150aabe6d3856710bee/web/src/styles/globals.css#L25-L36)) |
| Mono | Geist Mono Medium | Geist Mono 400/500 | **IBM Plex Mono**; the app uses only weights 400 and 500 |

Brand-skill type scale: eyebrow 11, meta 12, body 14, lead 17, h3 18, h2 24, h1 32, display 52 px. Numbers are set in mono with tabular figures.

**Conflict:** the skill calls uppercase mono eyebrows "the single most recognisable Langfuse docs tic". The current langfuse.com contributor guide says "Do not use all caps eyebrows anywhere" and bans all-caps button labels ([DOCS] [`.agents/AGENTS.md` Formatting](https://github.com/langfuse/langfuse-docs/blob/3fd2b10c8e1c5aaaa4931ab35f073e9acb561cee/.agents/AGENTS.md)). The live site's rule is newer, so the art-direction ticket should check eyebrows against langfuse.com before adopting them.

### 1.5 Tone of voice

- Brand skill: "utilitarian, confident, no marketing gloss"; developer-facing.
- langfuse.com writing guide ([DOCS] [`.agents/AGENTS.md`](https://github.com/langfuse/langfuse-docs/blob/3fd2b10c8e1c5aaaa4931ab35f073e9acb561cee/.agents/AGENTS.md)):
  - Cut what the reader doesn't need; aim to cut 50% of a first draft.
  - Name things precisely.
  - Sentence case for headings, hero copy and controls.
  - American English.
  - **Never use the middle dot "·" as a separator** (CI enforces this); use commas, colons or parentheses.
  - No all-caps labels.
  - `info` callouts for side notes; `warning` only when data could be lost, money spent unexpectedly, or a setup broken.
- In the product UI, labels are terse and lowercase: `env`, `release`, `user`, `session`, `ttft` ([LF] [`TraceMetadataBadges.tsx`](https://github.com/langfuse/langfuse/blob/1d567122e64814c763eb8150aabe6d3856710bee/web/src/features/traces/components/TraceMetadataBadges.tsx), [`ObservationDetailViewHeader.tsx`](https://github.com/langfuse/langfuse/blob/1d567122e64814c763eb8150aabe6d3856710bee/web/src/features/traces/components/ObservationDetailView/components/ObservationDetailViewHeader/ObservationDetailViewHeader.tsx)). Level tags in tables are lowercase too (`error`, `warning`) ([LF] [`ObservationLevelTag.tsx`](https://github.com/langfuse/langfuse/blob/1d567122e64814c763eb8150aabe6d3856710bee/web/src/components/ObservationLevelTag.tsx)).
- The game's joke error toasts (DESIGN.md section 5) are game voice, not Langfuse voice. Keep them out of anything presented as Langfuse UI.

---

## 2. The real trace view

### 2.1 Layout

- The trace detail page is a resizable split. On the left is a navigation panel showing the trace as a **Tree**, **Timeline**, **Graph** (agent graph) or **Log** view; on the right is the detail panel for the selected node. Both panels collapse ([LF] [`TraceLayoutDesktop.tsx`](https://github.com/langfuse/langfuse/blob/1d567122e64814c763eb8150aabe6d3856710bee/web/src/features/traces/components/TraceLayoutDesktop.tsx)). The docs mention a "Graph" tab next to Tree and Timeline (https://langfuse.com/docs/observability/features/agent-graphs) and the Log view, which shows "all observations concatenated" (https://langfuse.com/docs/glossary).
- The root of the tree is the TRACE, with its observations nested beneath it ([LF] [`TraceTree.tsx`](https://github.com/langfuse/langfuse/blob/1d567122e64814c763eb8150aabe6d3856710bee/web/src/features/traces/components/TraceTree.tsx)).
- The **tree rows** are drawn by [LF] [`VirtualizedTreeNodeWrapper.tsx`](https://github.com/langfuse/langfuse/blob/1d567122e64814c763eb8150aabe6d3856710bee/web/src/features/traces/components/VirtualizedTreeNodeWrapper.tsx) and [`SpanContent.tsx`](https://github.com/langfuse/langfuse/blob/1d567122e64814c763eb8150aabe6d3856710bee/web/src/features/traces/components/SpanContent.tsx):
  - Indentation uses 1px vertical connector lines in `--border-contrast` (zinc-300) with rounded "└" elbows.
  - Each row starts with the coloured type icon (no text badge), then a chevron to collapse it.
  - Line 1: the observation name in `text-sm`, then a level badge if the level isn't DEFAULT, and a comment count.
  - Line 2, in **mono** `text-xs`: own duration (`formatIntervalSeconds`, e.g. `0.42s`, `1m 03s`), then cost (`$0.000123`, USD with 2-6 decimals) or "N tokens" when there's no cost, then one score badge plus "+N".
  - Metrics are muted grey unless the row accounts for most of the trace's time or cost, in which case they are drawn in the foreground colour.
  - An unnamed node shows "Unnamed span" (or the matching type).
- The **"View Options" menu** has toggles for Show Comments, Show Scores, Show Duration and Show Cost, plus a "Min Level" submenu ([LF] [`TraceSettingsDropdown.tsx`](https://github.com/langfuse/langfuse/blob/1d567122e64814c763eb8150aabe6d3856710bee/web/src/features/traces/components/TraceSettingsDropdown.tsx)). When the minimum level hides rows, the tree shows "N hidden observations below DEFAULT level" and a "Show all" link (https://langfuse.com/docs/observability/features/log-levels).

### 2.2 Observation types, icons and colours

The docs list ten types: event, span, generation, agent, tool, chain, retriever, evaluator, embedding and guardrail. A guardrail is "a component that protects against malicious content or jailbreaks" (https://langfuse.com/docs/observability/features/observation-types).

Icons come from [LF] [`ItemBadge.tsx`](https://github.com/langfuse/langfuse/blob/1d567122e64814c763eb8150aabe6d3856710bee/web/src/components/ItemBadge.tsx) (the `@langfuse/icons` set, which uses Lucide names). The hues come from [LF] [`globals.css` L488-522 (light), L739-771 (dark)](https://github.com/langfuse/langfuse/blob/1d567122e64814c763eb8150aabe6d3856710bee/web/src/styles/globals.css#L488-L522). All types share one lightness and chroma ("so no type outweighs another"); only the hue changes. The hex values below are my sRGB conversions of the OKLCH values:

| Type | Icon | Hue | Base `oklch(68% .15 h)` | `-line` (icon, border) `oklch(55% .21 h)` | `-fill` (tile, under a white icon) `oklch(61% .2 h)` | Dark `-fill` `oklch(50% .11 h)` |
|---|---|---|---|---|---|---|
| TRACE | ListTree | 163 | `#00B47D` | `#00934B` | `#00A55E` | `#007651` |
| SPAN | MoveHorizontal (↔) | 265 | `#6A94F4` | `#3363EA` | `#4678F9` | `#4460A2` |
| GENERATION | Fan | 335 | `#CF71BD` | `#B52CA1` | `#C748B2` | `#89497C` |
| EVENT | CircleDot | 115 | `#96A212` | `#717B00` | `#828E00` | `#626A09` |
| GUARDRAIL | ShieldCheck | 25 | `#E66E68` | `#D01C29` | `#E23F40` | `#984742` |
| TOOL | Wrench | 55 | `#DD7B2B` | `#C73C00` | `#D85500` | `#925019` |
| AGENT | Bot | 310 | `#B57BDD` | `#973FCA` | `#A757DA` | `#765092` |
| CHAIN | Link | 0 | `#E06C94` | `#C91A6D` | `#DB3D7E` | `#944561` |
| RETRIEVER | Search | 145 | `#54B05A` | `#008E00` | `#00A022` | `#357339` |
| EMBEDDING | Layers3 | 85 | `#C28F00` | `#A85F00` | `#B97300` | `#805D00` |
| EVALUATOR | WandSparkles | 285 | `#9088F0` | `#6B53E4` | `#7C69F4` | `#5E589F` |

The type can be drawn three ways:
- `ItemTypeIcon`: the icon alone, tinted `-line`. This is what tree rows use.
- `ItemTypeTile`: a 24px rounded square in `-fill` with a white icon. This anchors detail headers.
- `ItemBadge` with a label: an outline chip with a hairline border, `text-xs`, secondary text and the label in **sentence case** ("Generation", "Span"), not uppercase.

### 2.3 Timeline

Source: [LF] [`TraceTimeline/components/Timeline/Timeline.tsx`](https://github.com/langfuse/langfuse/blob/1d567122e64814c763eb8150aabe6d3856710bee/web/src/features/traces/components/TraceTimeline/components/Timeline/Timeline.tsx) and [`TimelineRowMetrics.tsx`](https://github.com/langfuse/langfuse/blob/1d567122e64814c763eb8150aabe6d3856710bee/web/src/features/traces/components/TraceTimeline/components/Timeline/components/TimelineRowMetrics.tsx).

- It's a Gantt chart. Each row is one observation, laid out like the tree with an indented gutter of type icons. Each bar is a horizontal block positioned by start and end time.
- Bar colour comes from the same type hue: `bg-observation-<type>`. Dimmed bars use the same hue at 50%, the selected bar gets a ring in `-fill`, and an unknown type falls back to muted grey. A code comment says it "reuses ItemBadge's type→hue mapping, so a colour means what it already means".
- Metrics sit beside or inside each bar in priority order: duration first, then cost. Whatever doesn't fit moves into a hover tooltip.
- A time axis runs across the top with 9px tick labels in seconds. Long idle gaps are compressed and labelled. You can zoom and pan with the toolbar, wheel or keyboard.
- Rows have a selected background (`bg-muted`) and a focused one (`bg-accent`).

### 2.4 Input, output and metadata

- The detail panel uses `IOPreview` ([LF] [`IOPreview/IOPreview.tsx`](https://github.com/langfuse/langfuse/blob/1d567122e64814c763eb8150aabe6d3856710bee/web/src/features/traces/components/IOPreview/IOPreview.tsx)) to show **Input**, **Output** and **Metadata** sections.
- A two-tab toggle switches between **"Formatted"** and **"Raw"** ([LF] [`ViewModeToggle.tsx`](https://github.com/langfuse/langfuse/blob/1d567122e64814c763eb8150aabe6d3856710bee/web/src/features/traces/components/IOPreview/components/ViewModeToggle.tsx)).
  - Formatted parses ChatML: messages render as chat bubbles by role, system prompts collapse, and tool calls render as cards.
  - Raw is a collapsible JSON viewer with line numbers and copy buttons, shown in a code well a step darker than its surface.
- The detail header shows the type tile and name, then lowercase metric chips: timestamp (ms precision), latency, `ttft`, cost, tokens, and the **model** as a link ([LF] `ObservationDetailViewHeader.tsx`). Trace-level chips include `env`, `release`, `version`, `user` and `session` ([LF] `TraceMetadataBadges.tsx`).

### 2.5 Levels (ERROR and friends)

- The four levels are `DEBUG`, `DEFAULT`, `WARNING` and `ERROR`. Each can carry a `statusMessage` (https://langfuse.com/docs/observability/features/log-levels).
- Tree rows show a badge only for non-DEFAULT levels. The badge text is **sentence case** ("Error", "Warning", "Debug"); Error and Warning get coloured badge variants and Debug is neutral ([LF] [`ObservationLevelBadge.tsx`](https://github.com/langfuse/langfuse/blob/1d567122e64814c763eb8150aabe6d3856710bee/web/src/features/traces/components/ObservationLevelBadge.tsx)).
- Level colours ([LF] `ObservationLevelTag.tsx`, `globals.css` "Status pairs"):

  | Level | Text | Background |
  |---|---|---|
  | ERROR | dark-red `#9F0712` | light-red `#FFE2E2` at 70% |
  | WARNING | dark-yellow `#894B00` | light-yellow `#FEF9C2` at 70% |
  | DEBUG | muted text | tertiary background |

  In the Status filter facet, each level gets a coloured bar: destructive red, dark yellow, green for DEFAULT, muted for DEBUG.

### 2.6 Product UI neutrals (for reference)

Light mode ([LF] `globals.css` `:root`):

| Token | Value |
|---|---|
| background | white |
| foreground | zinc-800 `#27272A` |
| muted | zinc-100 |
| border | zinc-200 `#E4E4E7` |
| tree and timeline lines (`border-contrast`) | zinc-300 |
| primary | zinc-900 |
| primary-accent | indigo `hsl(243 75.4% 58.6%)` ≈ `#4F46E5` |

Dark mode: background `hsl(0 0% 6%)`. The product UI therefore does **not** use the warm paper palette of the marketing site.

---

## 3. Must-match details (so the game's trace view reads as Langfuse)

1. **Type icon plus type hue on every row**, using the hues in section 2.2: SPAN blue, GENERATION magenta, EVENT olive, TRACE green, GUARDRAIL red. Use the Lucide shapes ListTree, MoveHorizontal, Fan, CircleDot and ShieldCheck. Show uppercase TRACE/SPAN text labels only if the art direction wants them; Langfuse's own labels are sentence case.
2. **Use the GUARDRAIL type** for `redaction-guardrail` and for the blocked-request guardrail, not SPAN. The prototype draws them as SPAN; DESIGN.md section 6 already names a `guardrail` span for blocked traces.
3. **Make the blocked guardrail an ERROR**, shown as a red "Error" badge beside the name, with a `statusMessage` such as "prompt injection detected" and no generation underneath.
4. **Tree structure**: draw thin grey connector lines with rounded elbows and make rows collapsible, not plain `├ └` text.
5. **Two-line rows**: the name on top, then a **mono** metrics line with the duration and the cost. The game shows ticks instead of seconds: something like `3t` set in mono where Langfuse puts `0.42s` keeps the look while staying honest.
6. **Timeline bars in the type's hue**, with the duration label next to the bar and a time axis across the top.
7. **Formatted/Raw I/O**: Input and Output as chat bubbles in the Formatted tab, and the same data as JSON in a darker code well in the Raw tab. Show the redacted input (`[REDACTED:EMAIL]`) in both.
8. **Lowercase metadata chips in the header**: `latency`, cost, tokens, the model name (Slopus/Sock/Tuna) as a chip, and tags (`pii`, `over-provisioned`).
9. **Mono for every number.** Separate header items with spacing or chips, not "·": Langfuse's writing rules ban the middle dot, and the prototype header uses it.
10. **Logo**: if the trace view carries Langfuse chrome, use the unmodified official wordmark or icon from https://langfuse.com/brand.

## 4. Gaps and open points

- **No screenshots were captured.** Everything above comes from source code and docs text. The docs embed screenshots (for example `/images/docs/trace-log-level.png`) and videos (for example `static.langfuse.com/docs-videos/observation-types.mp4`) that the art-direction ticket should look at, ideally alongside a live trace in Langfuse Cloud.
- **Pick a palette for the trace view.** The marketing system is warm paper and Space Grotesk/F37; the product UI is zinc and IBM Plex. A trace view that looks like the product would follow the app tokens, while the game shell could follow the brand tokens.
- **F37 Analog is licensed.** Its file is in the docs repo, but that doesn't grant the game a licence, so Space Grotesk is the open fallback.
- **Brand rules conflict.** The brand skill uses uppercase eyebrows and keeps chartreuse in dark mode; langfuse.com bans all-caps eyebrows and uses `#4C4D23` as the dark CTA fill.
- **The OKLCH-to-hex values are computed** (gamut-clipped sRGB), not published by Langfuse. Using the `oklch()` values directly in CSS is exact.
- **Langfuse publishes no logo specification**: no clear-space, minimum-size or colour rules beyond "do not modify". The clear-space and minimum-size numbers in section 1.2 come from the Demo Depot skill, not from Langfuse.
- **The app UI changes often.** The source is pinned to the commit above; re-check before you lock pixel details.
