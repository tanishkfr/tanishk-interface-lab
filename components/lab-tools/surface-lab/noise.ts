/**
 * One greyscale fractal-noise tile, as an SVG data URI. The same string feeds
 * the live preview and the CSS export so grain can never drift between them.
 */

import { svgDataUri } from "./data-uri.ts";

export const NOISE_TILE = 180;

const NOISE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="${NOISE_TILE}" height="${NOISE_TILE}">
<filter id="n" x="0" y="0" width="100%" height="100%">
<feTurbulence type="fractalNoise" baseFrequency="0.82" numOctaves="3" stitchTiles="stitch"/>
<feColorMatrix type="saturate" values="0"/>
</filter>
<rect width="${NOISE_TILE}" height="${NOISE_TILE}" filter="url(#n)" opacity="0.55"/>
</svg>`;

/** A 180px, greyscale, tileable grain texture. */
export const NOISE_URI = svgDataUri(NOISE_SVG);
