// Generated from levels/schema.json by json-schema-to-typescript. Do not edit; run npm run gen:types.

/**
 * An illustration the board renderer draws (src/board/illustrations.ts).
 */
export type IllustrationId =
  | "gateway"
  | "building"
  | "run"
  | "junction"
  | "budget"
  | "guardrails"
  | "chain"
  | "merge"
  | "mask-detour"
  | "attacks"
  | "outage"
  | "virtual-model"
  | "locked";
export type ModelId = "tuna" | "sock" | "slopus";
export type Piece = Link | Junction;
export type Side = "N" | "E" | "S" | "W";
export type Tier = "small" | "medium" | "large";

/**
 * One Tracebound level. Coordinates are tiles, x to the right and y down, from 0,0 at the top-left. Ticks count from 0.
 */
export interface Level {
  /**
   * Level number: 1–10 in the campaign, 11 and up for bonus levels.
   */
  id: number;
  name: string;
  /**
   * A bonus level: outside the campaign, listed after it, and open once the player holds 25 campaign stars. Its solutions together still earn both stars, but no single build need earn both.
   */
  bonus?: boolean;
  /**
   * The briefing deck: one card per new idea, shown before planning the first time the level is played. Levels 1–9 and bonus levels have one; the final level has none.
   *
   * @minItems 1
   * @maxItems 3
   */
  deck?: [DeckCard] | [DeckCard, DeckCard] | [DeckCard, DeckCard, DeckCard];
  grid: {
    w: number;
    h: number;
  };
  /**
   * The run fails with a timeout if requests are still unresolved at this tick.
   */
  maxTicks: number;
  /**
   * USD cap on the level's API key, shared by every user. A request that would take total spend past it fails with 429 spend_limit_exceeded.
   */
  keyBudget: number;
  /**
   * The player's piece allowance. A hard limit, not a star.
   */
  pieces: {
    straight: number;
    curve: number;
    junction: number;
  };
  /**
   * @minItems 1
   */
  users: [User, ...User[]];
  models: ModelPlacement[];
  virtualModels?: VirtualModel[];
  guardrails?: Guardrail[];
  walls?: Tile[];
  /**
   * Locked pieces placed by the level.
   */
  locked?: LockedPiece[];
  outages?: Outage[];
  /**
   * @minItems 1
   */
  requests: [Request, ...Request[]];
  /**
   * Star targets. Winning earns the first star; each target met earns one more. The cost target must sit below keyBudget.
   */
  stars: {
    /**
     * Total USD spend at or below this earns the cost star.
     */
    cost: number;
    /**
     * Tick at which the last request resolves (including generation time), at or below this earns the latency star.
     */
    latency: number;
  };
  /**
   * Reference builds. Every one must win and earn the stars it lists; together they must earn both cost and latency. The first is the intended solution. Stripped from the shipped game.
   *
   * @minItems 1
   */
  solutions: [Solution, ...Solution[]];
  /**
   * Naive builds the level is designed to punish, with the result each must get. Proves the brief's pressure holds.
   */
  pressure?: PressureBuild[];
}
export interface DeckCard {
  heading: string;
  /**
   * One or two sentences. May contain <b> tags.
   */
  text: string;
  /**
   * The text on a touch-first device (a phone or tablet), in place of text: taps, long presses and two-finger gestures instead of clicks and right-clicks. Required when text mentions a click. One or two sentences. May contain <b> tags.
   */
  touchText?: string;
  illustration: IllustrationId;
}
export interface User {
  id: string;
  name: string;
  x: number;
  y: number;
  /**
   * The side the user's requests leave by.
   */
  facing: "N" | "E" | "S" | "W";
}
export interface ModelPlacement {
  model: ModelId;
  x: number;
  y: number;
}
/**
 * A level-placed destination that forwards each request to its primary model, or to its fallback while the primary has an outage. The primary and fallback need not be on the board.
 */
export interface VirtualModel {
  id: string;
  name: string;
  x: number;
  y: number;
  primary: ModelId;
  fallback: ModelId;
}
export interface Guardrail {
  kind: "mask" | "block";
  x: number;
  y: number;
}
export interface Tile {
  x: number;
  y: number;
}
/**
 * A link or junction the player can't move, rotate or remove. Junctions are locked "branch" (🔒): the player can still set the starting branch. Links are locked "full" (🔒🔒).
 */
export interface LockedPiece {
  lock: "branch" | "full";
  piece: Piece;
}
/**
 * A straight (NS, EW) or curved (NE, ES, SW, NW) link, named by the two sides it connects in N-E-S-W order.
 */
export interface Link {
  kind: "link";
  x: number;
  y: number;
  sides: "NS" | "EW" | "NE" | "ES" | "SW" | "NW";
}
/**
 * A junction. A request entering by the stem leaves by the current branch, then the junction switches. A request entering by either branch leaves by the stem and does not switch it.
 */
export interface Junction {
  kind: "junction";
  x: number;
  y: number;
  stem: Side;
  /**
   * @minItems 2
   * @maxItems 2
   */
  branches: [Side, Side];
  /**
   * Index into branches of the starting branch.
   */
  branch: 0 | 1;
}
/**
 * A model is down from tick `from` until tick `to` (exclusive), or to the end of the run if `to` is absent. A request reaching it fails with 503 unless a Virtual model fails it over.
 */
export interface Outage {
  model: ModelId;
  from: number;
  to?: number;
}
export interface Request {
  /**
   * Id of the sending user.
   */
  user: string;
  /**
   * Tick the request is sent.
   */
  at: number;
  tier: Tier;
  safety: "clean" | "pii" | "malicious";
  input: string;
  /**
   * The model's answer. Empty for malicious requests.
   */
  output: string;
  /**
   * Required when safety is pii, and only then.
   *
   * @minItems 1
   */
  pii?: [PiiSpan, ...PiiSpan[]];
  /**
   * Kind of attack, e.g. prompt injection. Required when safety is malicious, and only then.
   */
  attack?: string;
}
export interface PiiSpan {
  /**
   * Exact substring of the input that the Mask masks.
   */
  text: string;
  /**
   * Entity type, e.g. EMAIL; masked as [REDACTED:<label>].
   */
  label: string;
}
export interface Solution {
  name: string;
  earns: ("cost" | "latency")[];
  build: Build;
}
/**
 * What the player places: pieces on empty tiles, and starting branches for 🔒 junctions keyed by tile.
 */
export interface Build {
  pieces: Piece[];
  branches?: {
    x: number;
    y: number;
    branch: 0 | 1;
  }[];
}
export interface PressureBuild {
  name: string;
  /**
   * fail:<FailureKind> to require that failure, or miss-cost / miss-latency to require a win without that star.
   */
  expect: string;
  build: Build;
}
