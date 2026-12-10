// The title screen's backdrop: a few routes running in from the edges, flat and top-down, in the
// board's own pieces and colours. Links in each model's colour with rounded turns, a user's desk, a
// junction with its chartreuse pivot and dotted inactive branch, the Mask's pink tunnel, the Block
// and the models' plinths, with request cubes travelling slowly along. The centre stays clear for
// the title. Drawn as one SVG string; it covers the window (slice) and never takes a click.
import { MODEL_COLOUR } from '../board/scene.ts';

const W = 1600, H = 900, LINE = 14;
const INK = '#18181b', PIVOT = '#FBFF81', MASK = '#E8669A', MASK_DARK = '#B8406F', PAPER = '#f6f6f3';

type Route = { id: string; d: string; colour: string; dotted?: boolean };

const ROUTES: Route[] = [
  // Slopus coral: from a user's desk at the left edge, down, to Slopus.
  { id: 'slopus', colour: MODEL_COLOUR.slopus, d: 'M 92 170 H 190 Q 250 170 250 230 V 620 Q 250 680 310 680 H 352' },
  // Sock black: down from the top, turning right at a junction.
  { id: 'sock', colour: MODEL_COLOUR.sock, d: 'M 1250 -40 V 250 Q 1250 310 1310 310 H 1404' },
  // The junction's other branch, dotted: on down to the Block.
  { id: 'block', colour: '#B4B4AE', dotted: true, d: 'M 1250 310 V 500 Q 1250 560 1310 560 H 1372' },
  // Tuna green: up from the bottom, through the Mask, and out to Tuna.
  { id: 'tuna', colour: MODEL_COLOUR.tuna, d: 'M 1040 940 V 860 Q 1040 800 1100 800 H 1376' },
];

const path = (r: Route) => r.dotted
  ? `<path d="${r.d}" fill="none" stroke="${r.colour}" stroke-width="${LINE * .55}" stroke-linecap="round" stroke-dasharray="2 18"/>`
  : `<path id="title-route-${r.id}" d="${r.d}" fill="none" stroke="${r.colour}" stroke-width="${LINE}" stroke-linecap="round" stroke-linejoin="round"/>`;

/** A model's plinth from above: a white tile with its cap in the model's colour, and a small label. */
const model = (x: number, y: number, colour: string, label: string) =>
  `<rect x="${x - 34}" y="${y - 34}" width="68" height="68" rx="12" fill="#fff" stroke="#d4d4d8" stroke-width="2"/>`
  + `<circle cx="${x}" cy="${y}" r="20" fill="${colour}"/>`
  + `<rect x="${x - 40}" y="${y + 44}" width="80" height="24" rx="12" fill="#fff" stroke="#d4d4d8"/>`
  + `<text x="${x}" y="${y + 61}" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="13" fill="${INK}">${label}</text>`;

/** A user's desk: a dark screen on a white desk, where a route starts. */
const desk = (x: number, y: number) =>
  `<rect x="${x - 26}" y="${y - 20}" width="52" height="40" rx="6" fill="#fff" stroke="#d4d4d8" stroke-width="2"/>`
  + `<rect x="${x - 15}" y="${y - 11}" width="30" height="18" rx="3" fill="${INK}"/>`;

/**
 * A request cube riding a route, one lap every `dur` seconds, starting `begin` seconds in. Cubes
 * carry no logo: where a request ends up depends on the route. One that passes the Mask wears its
 * pink sticker from `stickerAt` (the share of the route behind it) to the end of the lap.
 */
const cube = (route: string, colour: string, dur: number, begin: number, stickerAt?: number) =>
  `<g class="title-cube"><rect x="-11" y="-11" width="22" height="22" rx="4" fill="${colour}" stroke="#fff" stroke-width="3"/>`
  + (stickerAt === undefined ? '' : `<rect x="-8" y="-4.5" width="16" height="9" rx="2" fill="#F9A8D4" stroke="#DB2777" stroke-width="1.2" opacity="0">`
    + `<animate attributeName="opacity" values="0;0;1;1" keyTimes="0;${stickerAt};${stickerAt};1" dur="${dur}s" begin="${begin}s" repeatCount="indefinite"/></rect>`)
  + `<animateMotion dur="${dur}s" begin="${begin}s" repeatCount="indefinite" rotate="0"><mpath href="#title-route-${route}"/></animateMotion></g>`;

/** How far along the Tuna route the Mask's far end is: 80 up, a 60-radius quarter turn, then 156 to x 1256, of 450. */
const PAST_MASK = ((80 + Math.PI * 30 + 156) / (80 + Math.PI * 30 + 276)).toFixed(3);

export function titleBackdrop(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" data-illustration="title">`
    + `<rect width="${W}" height="${H}" fill="${PAPER}"/>`
    + ROUTES.map(path).join('')
    // The Mask: a pink tunnel over the Tuna route.
    + `<rect x="1180" y="778" width="76" height="44" rx="8" fill="${MASK}" stroke="${MASK_DARK}" stroke-width="2"/>`
    + `<rect x="1188" y="792" width="60" height="16" rx="4" fill="#FFD3E4" opacity=".8"/>`
    // The junction on the Sock route: its pivot where the branches part.
    + `<circle cx="1250" cy="310" r="15" fill="${PIVOT}" stroke="${INK}" stroke-width="3"/>`
    // The Block: a black grate with red bars, at the end of the dotted branch.
    + `<rect x="1372" y="528" width="64" height="64" rx="8" fill="${INK}"/>`
    + [0, 1, 2].map(i => `<rect x="${1384 + i * 16}" y="538" width="8" height="44" rx="2" fill="#DC2626"/>`).join('')
    + desk(64, 170)
    + model(386, 680, MODEL_COLOUR.slopus, 'Slopus $3')
    + model(1438, 310, MODEL_COLOUR.sock, 'Sock $2')
    + model(1410, 800, MODEL_COLOUR.tuna, 'Tuna $1')
    + cube('slopus', MODEL_COLOUR.slopus, 16, 0)
    + cube('sock', MODEL_COLOUR.sock, 12, -5)
    + cube('tuna', MODEL_COLOUR.tuna, 14, -3, Number(PAST_MASK))
    + cube('tuna', MODEL_COLOUR.tuna, 14, -10, Number(PAST_MASK))
    + `</svg>`;
}
