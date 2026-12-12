/**
 * Scroll Theater — drawn-in-code imagery.
 *
 * Every picture is flat-colour SVG or plain typography built from the story's
 * own three colours (ground, ink, accent). Styling lives in classes (st-fi,
 * st-sa, …) so the same string is valid HTML and valid JSX: no hyphenated SVG
 * attributes, no style strings.
 */

import type { MarkupMode } from "./markup.ts";
import type { WorldId } from "./model.ts";

/** A static string that must survive both HTML and JSX unchanged. */
function t(mode: MarkupMode, value: string): string {
  const escaped = value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  return mode === "html" ? escaped : `{${JSON.stringify(value)}}`;
}

function svg(viewBox: string, body: string, extra = ""): string {
  return `<svg class="st-svg${extra ? ` ${extra}` : ""}" viewBox="${viewBox}" preserveAspectRatio="xMidYMax meet" focusable="false" aria-hidden="true">${body}</svg>`;
}

const round = (value: number) => Math.round(value * 10) / 10;

/** A single roasted bean, centre x y, rotation r, length l. */
function bean(x: number, y: number, r: number, l: number, tone = "st-fi"): string {
  const h = l * 0.64;
  return `<g transform="translate(${x} ${y}) rotate(${r})"><ellipse class="${tone}" cx="0" cy="0" rx="${l / 2}" ry="${round(h / 2)}"/><path class="st-sp st-sw2" d="M${-l / 2 + 3} 0 Q${-l / 5} ${-h / 3.2} 0 0 T${l / 2 - 3} 0"/></g>`;
}

/** Vertical cladding lines between the ground and a gable roof line. */
function cladding(
  from: number,
  to: number,
  step: number,
  base: number,
  eave: number,
  ridgeX: number,
  ridgeY: number,
  left: number,
  right: number,
): string {
  const lines: string[] = [];
  for (let x = from; x <= to; x += step) {
    const half = x <= ridgeX ? ridgeX - left : right - ridgeX;
    const along = x <= ridgeX ? x - left : right - x;
    const top = eave - (along / half) * (eave - ridgeY);
    lines.push(`M${x} ${base - 1}V${round(top + 3)}`);
  }
  return `<path class="st-sm st-faint" d="${lines.join("")}"/>`;
}

/* ── roaster ───────────────────────────────────────────────────── */

function bagArt(
  mode: MarkupMode,
  tone: "acc" | "ink" | "paper",
  title: string,
  origin: string,
  no: string,
): string {
  const body =
    tone === "acc" ? "st-fa" : tone === "ink" ? "st-fi" : "st-fs st-si st-sw1";
  const label = "st-fp";
  return `<g>
  <polygon class="${body}" points="62,150 298,150 306,480 54,480"/>
  <polygon class="st-shade" points="266,150 298,150 306,480 274,480"/>
  <polygon class="${body}" points="62,116 298,116 298,150 62,150"/>
  <path class="st-sp st-sw1 st-dim" d="M62 126H298M62 134H298M62 142H298"/>
  <rect class="st-fi" x="150" y="108" width="60" height="9"/>
  <rect class="${label}" x="92" y="206" width="176" height="226"/>
  <rect class="st-sm st-sw1" x="92" y="206" width="176" height="226" fill="none"/>
  <text class="st-tx st-tx-mono" x="106" y="220">${t(mode, "CALDER STREET")}</text>
  <text class="st-tx st-tx-mono st-tx-end" x="254" y="220">${t(mode, "LEITH")}</text>
  <path class="st-sm st-sw1" d="M106 230H254"/>
  <text class="st-tx st-tx-disp st-tx-big" x="106" y="282">${t(mode, title)}</text>
  <text class="st-tx st-tx-disp st-tx-mid" x="106" y="308">${t(mode, origin)}</text>
  <path class="st-sm st-sw1" d="M106 326H254"/>
  <text class="st-tx st-tx-mono st-tx-small" x="106" y="344">${t(mode, "WASHED / LIGHT ROAST")}</text>
  <text class="st-tx st-tx-mono st-tx-small" x="106" y="358">${t(mode, "BERGAMOT, PEACH, TEA")}</text>
  <text class="st-tx st-tx-mono st-tx-small" x="106" y="386">${t(mode, "250 G")}</text>
  <text class="st-tx st-tx-mono st-tx-small st-tx-end" x="254" y="386">${t(mode, no)}</text>
</g>`;
}

function roasterHero(mode: MarkupMode): string {
  const cup = `<g>
  <ellipse class="st-fi" cx="266" cy="478" rx="58" ry="6"/>
  <path class="st-fp st-si st-sw2" d="M228 424H304V444Q304 474 266 474Q228 474 228 444Z"/>
  <path class="st-si st-sw5" d="M304 432Q330 432 330 449Q330 464 300 464"/>
  <path class="st-fi" d="M230 428H302V432Q266 439 230 432Z"/>
</g>`;
  const beans = [
    bean(28, 506, -24, 30),
    bean(72, 510, 18, 30),
    bean(124, 503, 64, 30),
    bean(180, 512, -8, 30),
    bean(348, 508, 36, 30),
  ].join("");
  return svg(
    "0 0 360 520",
    `<rect class="st-ft" x="-2400" y="480" width="5160" height="40"/>
${bagArt(mode, "acc", "Gedeb", "Ethiopia", "No. 07")}
${cup}
${beans}`,
    "st-svg--roaster",
  );
}

function roasterFeature(mode: MarkupMode, phase: number): string {
  if (phase % 3 === 1) {
    const grid = [90, 140, 190, 240]
      .map((y) => `M50 ${y}H400`)
      .concat([100, 150, 200, 250, 300, 350].map((x) => `M${x} 40V300`))
      .join("");
    return svg(
      "0 0 440 340",
      `<path class="st-sm st-faint st-sw1" d="${grid}"/>
<path class="st-si st-sw2" d="M50 40V300H400"/>
<path class="st-sa st-sw3 st-draw" pathLength="1" d="M50 92C70 170 100 206 150 206S260 150 330 98S380 84 400 80"/>
<circle class="st-fa" cx="50" cy="92" r="4.5"/>
<circle class="st-fa" cx="150" cy="206" r="4.5"/>
<circle class="st-fa" cx="330" cy="98" r="4.5"/>
<circle class="st-fa" cx="400" cy="80" r="4.5"/>
<text class="st-tx st-tx-mono st-tx-small" x="58" y="82">${t(mode, "CHARGE 200°")}</text>
<text class="st-tx st-tx-mono st-tx-small" x="140" y="232">${t(mode, "TURN 90°")}</text>
<text class="st-tx st-tx-mono st-tx-small st-tx-end" x="322" y="86">${t(mode, "FIRST CRACK 196°")}</text>
<text class="st-tx st-tx-mono st-tx-small st-tx-end" x="400" y="64">${t(mode, "DROP 211°")}</text>
<text class="st-tx st-tx-mono st-tx-small" x="50" y="324">${t(mode, "0:00")}</text>
<text class="st-tx st-tx-mono st-tx-small st-tx-end" x="400" y="324">${t(mode, "11:30")}</text>`,
    );
  }
  if (phase % 3 === 2) {
    return svg(
      "0 0 440 340",
      `<rect class="st-ft" x="0" y="296" width="440" height="44"/>
<polygon class="st-ft st-sm st-sw2" points="84,120 356,120 356,296 84,296"/>
<polygon class="st-shade" points="84,120 356,120 356,142 84,142"/>
<rect class="st-fa" x="198" y="120" width="44" height="176"/>
<rect class="st-fp st-sm st-sw1" x="112" y="176" width="140" height="92"/>
<text class="st-tx st-tx-mono st-tx-small" x="124" y="196">${t(mode, "CALDER STREET ROASTERS")}</text>
<path class="st-sm st-sw1" d="M124 204H240"/>
<text class="st-tx st-tx-disp st-tx-mid" x="124" y="232">${t(mode, "Posted first class")}</text>
<text class="st-tx st-tx-mono st-tx-small" x="124" y="254">${t(mode, "TRACKED 48 / EH6")}</text>
<circle class="st-sa st-sw2" cx="304" cy="214" r="34"/>
<circle class="st-sa st-sw1" cx="304" cy="214" r="28"/>
<text class="st-tx st-tx-mono st-tx-small st-tx-mid-anchor st-fa" x="304" y="212">${t(mode, "POSTED")}</text>
<text class="st-tx st-tx-mono st-tx-small st-tx-mid-anchor st-fa" x="304" y="226">${t(mode, "THURS")}</text>`,
    );
  }
  const spill = [
    bean(120, 318, -14, 22, "st-ft"),
    bean(160, 324, 30, 22, "st-ft"),
    bean(310, 320, 8, 22, "st-ft"),
    bean(350, 314, -40, 22, "st-ft"),
  ].join("");
  return svg(
    "0 0 440 340",
    `<rect class="st-ft" x="0" y="300" width="440" height="40"/>
<path class="st-ft st-sm st-sw2" d="M112 84C152 62 290 62 330 84L356 300H84Z"/>
<path class="st-sm st-sw1" fill="none" d="M150 82Q220 108 290 82"/>
<path class="st-sm st-sw1 st-dim" fill="none" d="M108 118H334"/>
<text class="st-tx st-tx-mono st-tx-small st-tx-mid-anchor" x="220" y="156">${t(mode, "GREEN COFFEE")}</text>
<text class="st-tx st-tx-disp st-tx-huge st-tx-mid-anchor st-fa" x="220" y="214">${t(mode, "Gedeb")}</text>
<text class="st-tx st-tx-mono st-tx-small st-tx-mid-anchor" x="220" y="244">${t(mode, "ETHIOPIA / 60 KG / GRADE 1")}</text>
${spill}`,
  );
}

function roasterGallery(mode: MarkupMode, index: number, title: string): string {
  const tones = ["acc", "ink", "paper"] as const;
  const tone = tones[index % 3];
  const origin = ["Ethiopia", "Colombia", "Blend"][index % 3];
  const no = `No. ${String(index + 7).padStart(2, "0")}`;
  const short = title.length > 9 ? title.split(" ")[0].slice(0, 9) : title;
  return svg(
    "0 40 360 480",
    `<rect class="st-ft" x="-2400" y="480" width="5160" height="40"/>${bagArt(mode, tone, short || "Coffee", origin, no)}`,
  );
}

function roasterMid(): string {
  return svg(
    "0 0 440 340",
    `<g transform="rotate(-18 220 170)">
  <ellipse class="st-fa" cx="220" cy="170" rx="206" ry="136"/>
  <path class="st-sp st-scale st-crease" d="M30 170Q110 96 220 170T410 170"/>
</g>`,
    "st-svg--wide",
  );
}

/* ── studio ────────────────────────────────────────────────────── */

function studioHero(mode: MarkupMode): string {
  const wallA = cladding(120, 322, 12, 380, 248, 220, 160, 110, 330);
  const hatch: string[] = [];
  for (let x = 0; x < 640; x += 14) hatch.push(`M${x} 384l-8 10`);
  const glazing = `<rect class="st-fp st-si st-sw1" x="176" y="214" width="82" height="130"/>
<path class="st-si st-sw1" d="M203 214V344M230 214V344M176 266H258"/>`;
  return svg(
    "0 0 640 430",
    `<path class="st-si st-sw1 st-faint" d="${hatch.join("")}"/>
<path class="st-si st-sw2" d="M0 380H640"/>
<rect class="st-fi" x="264" y="150" width="18" height="60"/>
<polygon class="st-fs st-si st-sw2" points="110,380 110,248 220,160 330,248 330,380"/>
${wallA}
${glazing}
<rect class="st-fa" x="276" y="298" width="34" height="82"/>
<rect class="st-fp st-si st-sw2" x="330" y="296" width="196" height="84"/>
<rect class="st-fi" x="322" y="288" width="212" height="8"/>
<path class="st-si st-sw1" d="M352 316H508V352H352Z M404 316V352M456 316V352"/>
<path class="st-si st-sw1" d="M570 380V300"/>
<circle class="st-si st-sw1" cx="570" cy="262" r="42"/>
<path class="st-sm st-sw1" d="M110 408V418M330 408V418M110 413H330"/>
<text class="st-tx st-tx-mono st-tx-small st-tx-mid-anchor" x="220" y="406">${t(mode, "7 200")}</text>
<path class="st-sm st-sw1" d="M72 380H92M72 160H92M82 160V380"/>
<text class="st-tx st-tx-mono st-tx-small st-tx-end" x="76" y="274">${t(mode, "5 400")}</text>
<path class="st-sa st-sw1 st-dash" d="M220 118V400"/>
<circle class="st-sa st-sw1" cx="220" cy="108" r="11"/>
<text class="st-tx st-tx-mono st-tx-small st-tx-mid-anchor st-fa" x="220" y="111.5">${t(mode, "A")}</text>
<text class="st-tx st-tx-mono st-tx-small st-tx-end" x="636" y="424">${t(mode, "SOUTH ELEVATION 1:100")}</text>`,
    "st-svg--studio",
  );
}

function studioFeature(mode: MarkupMode, phase: number): string {
  if (phase % 3 === 1) {
    return svg(
      "0 0 440 340",
      `<path class="st-si st-sw3" d="M70 60H370V280H70Z"/>
<path class="st-si st-sw2" d="M70 150H212V280M212 150H370M212 60V110M212 138V150"/>
<path class="st-si st-sw2" d="M298 150V220H370M298 220V280"/>
<rect class="st-fs" x="196" y="104" width="32" height="38"/>
<path class="st-sm st-sw1" d="M212 110Q244 110 244 142M298 188Q330 188 330 220"/>
<path class="st-sm st-sw1" d="M110 60V50M150 60V50M170 280V290M250 280V290"/>
<rect class="st-fat" x="72" y="152" width="138" height="126"/>
<path class="st-sm st-sw1" d="M84 262H190M84 252H190M84 242H190M84 232H190"/>
<text class="st-tx st-tx-mono st-tx-small" x="86" y="90">${t(mode, "KITCHEN")}</text>
<text class="st-tx st-tx-mono st-tx-small" x="86" y="190">${t(mode, "LIVING")}</text>
<text class="st-tx st-tx-mono st-tx-small" x="230" y="90">${t(mode, "STUDY")}</text>
<text class="st-tx st-tx-mono st-tx-small" x="228" y="180">${t(mode, "BED 1")}</text>
<text class="st-tx st-tx-mono st-tx-small" x="306" y="204">${t(mode, "BATH")}</text>
<text class="st-tx st-tx-mono st-tx-small" x="306" y="256">${t(mode, "BED 2")}</text>
<path class="st-sm st-sw1" d="M70 312H370M70 306V318M370 306V318"/>
<text class="st-tx st-tx-mono st-tx-small st-tx-mid-anchor" x="220" y="330">${t(mode, "GROUND FLOOR PLAN 1:50")}</text>`,
    );
  }
  if (phase % 3 === 2) {
    return svg(
      "0 0 440 340",
      `<path class="st-si st-sw1 st-faint" d="M0 290H440"/>
<path class="st-si st-sw3" d="M60 290V150L200 70L340 150V290"/>
<path class="st-si st-sw1" d="M60 150L200 70L340 150M68 156L200 82L332 156"/>
<path class="st-si st-sw2" d="M60 220H340"/>
<path class="st-sa st-sw2 st-draw" pathLength="1" d="M10 40L190 220"/>
<polygon class="st-fat" points="86,290 176,290 246,220 156,220"/>
<circle class="st-fa" cx="10" cy="40" r="5"/>
<path class="st-sm st-sw1" d="M200 160V70M100 290h-6M340 290h50"/>
<circle class="st-fi" cx="278" cy="247" r="6"/>
<path class="st-si st-sw3" d="M278 255V282M270 290L278 282L286 290"/>
<text class="st-tx st-tx-mono st-tx-small" x="22" y="34">${t(mode, "SUN, 21 DEC, 12:00")}</text>
<text class="st-tx st-tx-mono st-tx-small" x="22" y="48">${t(mode, "15°")}</text>
<text class="st-tx st-tx-mono st-tx-small" x="60" y="324">${t(mode, "SECTION A-A 1:50")}</text>`,
    );
  }
  const contours = [
    "M40 110C110 60 250 70 340 100S410 190 380 260",
    "M64 140C130 96 240 104 312 126S368 196 346 244",
    "M92 170C148 134 230 140 282 156S322 206 308 232",
  ];
  return svg(
    "0 0 440 340",
    `<polygon class="st-fs st-si st-sw2" points="60,50 390,34 416,262 84,298"/>
<path class="st-sm st-sw1 st-faint" d="${contours.join("")}"/>
<polygon class="st-fa" points="190,126 294,120 300,180 196,186"/>
<path class="st-si st-sw1" d="M60 50L390 34M390 34L416 262M416 262L84 298M84 298L60 50"/>
<circle class="st-sm st-sw1" cx="130" cy="96" r="14"/>
<circle class="st-sm st-sw1" cx="350" cy="232" r="14"/>
<circle class="st-sm st-sw1" cx="330" cy="82" r="10"/>
<path class="st-si st-sw1" d="M52 322H416M52 316V328M416 316V328"/>
<text class="st-tx st-tx-mono st-tx-small st-tx-mid-anchor" x="234" y="316">${t(mode, "38.2 M")}</text>
<circle class="st-si st-sw1" cx="406" cy="62" r="14"/>
<path class="st-fi" d="M406 50L411 66L406 62L401 66Z"/>`,
  );
}

function studioGallery(index: number): string {
  const n = index % 3;
  const ground = `<path class="st-si st-sw2" d="M0 150H260"/>`;
  if (n === 1) {
    return svg(
      "10 24 240 136",
      `${ground}
<polygon class="st-fs st-si st-sw2" points="40,150 40,70 220,42 220,150"/>
<rect class="st-fp st-si st-sw1" x="62" y="90" width="92" height="44"/>
<path class="st-si st-sw1" d="M108 90V134M62 112H154"/>
<rect class="st-fa" x="176" y="94" width="26" height="56"/>`,
    );
  }
  if (n === 2) {
    return svg(
      "10 24 240 136",
      `${ground}
<rect class="st-fs st-si st-sw2" x="48" y="64" width="164" height="86"/>
<polygon class="st-fi" points="40,64 130,22 220,64"/>
<path class="st-si st-sw1" d="M122 150V100H138V150"/>
<rect class="st-fa" x="122" y="100" width="16" height="50"/>
<circle class="st-fp st-si st-sw1" cx="130" cy="58" r="10"/>`,
    );
  }
  return svg(
    "10 24 240 136",
    `${ground}
<polygon class="st-fs st-si st-sw2" points="36,150 36,92 108,44 180,92 180,150"/>
<rect class="st-fp st-si st-sw1" x="60" y="100" width="48" height="50"/>
<path class="st-si st-sw1" d="M84 100V150M60 124H108"/>
<rect class="st-fs st-si st-sw2" x="180" y="104" width="52" height="46"/>
<rect class="st-fa" x="194" y="118" width="14" height="32"/>`,
  );
}

function studioMid(): string {
  return svg(
    "0 0 400 340",
    `<rect class="st-ft" x="0" y="0" width="400" height="340"/>
<rect class="st-fp st-si st-sw2" x="84" y="30" width="232" height="168"/>
<path class="st-si st-sw2" d="M200 30V198M84 114H316"/>
<polygon class="st-fa st-light" points="84,198 316,198 372,320 148,320"/>
<path class="st-si st-sw1" d="M0 320H400"/>`,
    "st-svg--wide",
  );
}

/* ── foundry ───────────────────────────────────────────────────── */

function foundryHero(mode: MarkupMode): string {
  return svg(
    "0 0 640 480",
    `<path class="st-sm st-sw1" d="M0 380H640"/>
<path class="st-sa st-sw1" d="M590 152H640M590 225H640M590 453H640"/>
<text class="st-tx st-tx-mono st-tx-small st-tx-end" x="584" y="156">${t(mode, "CAP HEIGHT")}</text>
<text class="st-tx st-tx-mono st-tx-small st-tx-end" x="584" y="229">${t(mode, "X-HEIGHT")}</text>
<text class="st-tx st-tx-mono st-tx-small st-tx-end" x="584" y="376">${t(mode, "BASELINE")}</text>
<text class="st-tx st-tx-mono st-tx-small st-tx-end" x="584" y="457">${t(mode, "DESCENDER")}</text>
<text class="st-tx st-tx-glyph" x="4" y="380">${t(mode, "A")}<tspan class="st-fa">${t(mode, "g")}</tspan></text>`,
    "st-svg--foundry",
  );
}

function foundryFeature(mode: MarkupMode, phase: number): string {
  if (phase % 3 === 1) {
    return `<div class="st-spec st-spec--display">
  <span class="st-spec-cap">${t(mode, "Tideline Display, 96 / 88")}</span>
  <span class="st-spec-word">${t(mode, "Tideline")}</span>
  <span class="st-spec-sub">${t(mode, "Ink traps that close up at small sizes and open when you stop looking.")}</span>
</div>`;
  }
  if (phase % 3 === 2) {
    return `<div class="st-spec st-spec--mono">
  <span class="st-spec-cap">${t(mode, "Samphire Mono, 12 / 18")}</span>
  <code><span class="st-spec-dim">${t(mode, "01")}</span>${t(mode, "const tide = lookup(port, 'leith');")}</code>
  <code><span class="st-spec-dim">${t(mode, "02")}</span>${t(mode, "if (tide.height < 0.4) {")}</code>
  <code><span class="st-spec-dim">${t(mode, "03")}</span>${t(mode, "  return 'walk the flats';")}</code>
  <code><span class="st-spec-dim">${t(mode, "04")}</span>${t(mode, "}")}</code>
</div>`;
  }
  return `<div class="st-spec st-spec--text">
  <span class="st-spec-cap">${t(mode, "Marram Text, 10 / 14")}</span>
  <p>${t(mode, "The tide goes out further here than anywhere on the coast, and the people who live along it learned to read the flats the way others read a page. Every channel has a name. Every name has a story the old boatmen will tell you for the price of a drink.")}</p>
</div>`;
}

function foundryGallery(mode: MarkupMode, index: number, title: string): string {
  const initial = (title.trim().charAt(0) || "A").toUpperCase();
  const styles = ["st-tx-glyph--text", "st-tx-glyph--display", "st-tx-glyph--mono"];
  const style = styles[index % 3];
  return svg(
    "0 0 300 300",
    `<path class="st-sm st-sw1" d="M0 232H300"/>
<path class="st-sa st-sw1 st-dim" d="M0 96H300"/>
<text class="st-tx st-tx-glyph st-tx-glyph--card ${style}" x="26" y="232">${t(mode, initial)}</text>`,
    "st-svg--wide",
  );
}

function foundryMid(): string {
  return svg(
    "0 0 440 420",
    `<text class="st-tx st-tx-amp st-fa" x="40" y="350">${"&amp;"}</text>`,
    "st-svg--wide",
  );
}

/* ── public ────────────────────────────────────────────────────── */

export function heroArt(world: WorldId, mode: MarkupMode): string {
  const body =
    world === "studio"
      ? studioHero(mode)
      : world === "foundry"
        ? foundryHero(mode)
        : roasterHero(mode);
  return `<div class="st-art st-art--${world}" aria-hidden="true">${body}</div>`;
}

export function featureArt(
  world: WorldId,
  phase: number,
  mode: MarkupMode,
): string {
  if (world === "studio") return studioFeature(mode, phase);
  if (world === "foundry") return foundryFeature(mode, phase);
  return roasterFeature(mode, phase);
}

export function galleryArt(
  world: WorldId,
  index: number,
  title: string,
  mode: MarkupMode,
): string {
  if (world === "studio") return studioGallery(index);
  if (world === "foundry") return foundryGallery(mode, index, title);
  return roasterGallery(mode, index, title);
}

export function parallaxMid(world: WorldId): string {
  if (world === "studio") return studioMid();
  if (world === "foundry") return foundryMid();
  return roasterMid();
}

export function parallaxNote(world: WorldId, mode: MarkupMode): string {
  if (world === "studio") {
    return `<div class="st-note st-note--sheet">
  <span class="st-note-row"><span>${t(mode, "Project")}</span><b>${t(mode, "Longbarn House")}</b></span>
  <span class="st-note-row"><span>${t(mode, "Drawing")}</span><b>${t(mode, "Sun study, 21 Dec")}</b></span>
  <span class="st-note-row"><span>${t(mode, "Scale")}</span><b>${t(mode, "1:50 at A1")}</b></span>
  <span class="st-note-row"><span>${t(mode, "Revision")}</span><b>${t(mode, "C, issued for pricing")}</b></span>
</div>`;
  }
  if (world === "foundry") {
    return `<div class="st-note st-note--sheet">
  <span class="st-note-cap">${t(mode, "Marram Text, Regular 400")}</span>
  <span class="st-note-row"><span>${t(mode, "Glyphs")}</span><b>${t(mode, "1,240")}</b></span>
  <span class="st-note-row"><span>${t(mode, "Features")}</span><b>${t(mode, "smcp onum tnum ss01")}</b></span>
  <span class="st-note-row"><span>${t(mode, "Sizes")}</span><b>${t(mode, "6 to 72 pt")}</b></span>
</div>`;
  }
  return `<div class="st-note st-note--sheet">
  <span class="st-note-cap">${t(mode, "Cupping sheet, lot 214")}</span>
  <span class="st-note-score">${t(mode, "86.5")}</span>
  <span class="st-note-row"><span>${t(mode, "Acidity")}</span><b>${t(mode, "8.5")}</b></span>
  <span class="st-note-row"><span>${t(mode, "Sweetness")}</span><b>${t(mode, "9.0")}</b></span>
  <span class="st-note-row"><span>${t(mode, "Body")}</span><b>${t(mode, "7.5")}</b></span>
</div>`;
}
