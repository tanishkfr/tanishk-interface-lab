/**
 * The default screen content: a dark analytics workspace and a matching phone
 * app, drawn once on high-resolution canvases so the first view is a finished
 * product shot. Drawn in logical units and scaled 2x so text stays crisp when
 * the glass is sharp.
 */

const BG = "#09090e";
const PANEL = "#12131b";
const PANEL_HI = "#191a25";
const LINE = "rgba(255,255,255,0.075)";
const TEXT = "#f4f2ec";
const MUTED = "rgba(244,242,236,0.56)";
const FAINT = "rgba(244,242,236,0.32)";
const ACID = "#e5e94b";
const VIOLET = "#7b5cff";
const CORAL = "#ff795b";
const GREEN = "#4ade80";
const SKY = "#5cc8ff";

const SANS = '"Inter", "Segoe UI", ui-sans-serif, system-ui, -apple-system, sans-serif';
const MONO = '"IBM Plex Mono", "SFMono-Regular", ui-monospace, monospace';

type Ctx = CanvasRenderingContext2D;

interface TextStyle {
  size?: number;
  weight?: number;
  color?: string;
  align?: CanvasTextAlign;
  mono?: boolean;
  spacing?: number;
}

function text(ctx: Ctx, value: string, x: number, y: number, style: TextStyle = {}): void {
  const { size = 13, weight = 400, color = TEXT, align = "left", mono = false, spacing = 0 } = style;
  ctx.font = `${weight} ${size}px ${mono ? MONO : SANS}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  if ("letterSpacing" in ctx) (ctx as unknown as { letterSpacing: string }).letterSpacing = `${spacing}px`;
  ctx.fillText(value, x, y);
  if ("letterSpacing" in ctx) (ctx as unknown as { letterSpacing: string }).letterSpacing = "0px";
}

function rr(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function panel(ctx: Ctx, x: number, y: number, w: number, h: number, r = 16): void {
  rr(ctx, x, y, w, h, r);
  const fill = ctx.createLinearGradient(0, y, 0, y + h);
  fill.addColorStop(0, PANEL_HI);
  fill.addColorStop(1, PANEL);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = LINE;
  ctx.lineWidth = 1;
  ctx.stroke();
}

type Point = [number, number];

function wave(count: number, seed: number, trend: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const value =
      0.42 +
      trend * t +
      0.11 * Math.sin(t * 7.1 + seed) +
      0.06 * Math.sin(t * 17.3 + seed * 2.1) +
      0.03 * Math.sin(t * 31 + seed * 0.7);
    out.push(Math.min(0.97, Math.max(0.05, value)));
  }
  return out;
}

function smooth(ctx: Ctx, points: Point[]): void {
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    ctx.bezierCurveTo(
      p1[0] + (p2[0] - p0[0]) / 6,
      p1[1] + (p2[1] - p0[1]) / 6,
      p2[0] - (p3[0] - p1[0]) / 6,
      p2[1] - (p3[1] - p1[1]) / 6,
      p2[0],
      p2[1],
    );
  }
}

function series(values: number[], x: number, y: number, w: number, h: number): Point[] {
  return values.map((value, i) => [x + (w * i) / (values.length - 1), y + h - value * h]);
}

function area(
  ctx: Ctx,
  values: number[],
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  top = 0.34,
  lineWidth = 2,
): Point[] {
  const points = series(values, x, y, w, h);
  ctx.beginPath();
  smooth(ctx, points);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.closePath();
  const fill = ctx.createLinearGradient(0, y, 0, y + h);
  fill.addColorStop(0, hexAlpha(color, top));
  fill.addColorStop(1, hexAlpha(color, 0));
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.beginPath();
  smooth(ctx, points);
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.stroke();
  return points;
}

function hexAlpha(hex: string, alpha: number): string {
  const value = hex.replace("#", "");
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

function pill(ctx: Ctx, label: string, x: number, y: number, color: string, size = 10.5): number {
  ctx.font = `600 ${size}px ${SANS}`;
  const width = ctx.measureText(label).width + 14;
  rr(ctx, x, y, width, size + 9, (size + 9) / 2);
  ctx.fillStyle = hexAlpha(color, 0.16);
  ctx.fill();
  text(ctx, label, x + 7, y + size + 2, { size, weight: 600, color });
  return width;
}

function glow(ctx: Ctx, x: number, y: number, radius: number, color: string, alpha: number): void {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, hexAlpha(color, alpha));
  gradient.addColorStop(1, hexAlpha(color, 0));
  ctx.fillStyle = gradient;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

/* ───────────────────────── icons ───────────────────────── */

type IconKind =
  | "grid"
  | "pulse"
  | "users"
  | "chart"
  | "doc"
  | "bell"
  | "send"
  | "plus"
  | "card"
  | "home"
  | "search"
  | "swap";

function icon(ctx: Ctx, kind: IconKind, cx: number, cy: number, size: number, color: string): void {
  const s = size / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(1.4, size / 11);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  switch (kind) {
    case "grid":
      for (const [gx, gy] of [[-1, -1], [0.1, -1], [-1, 0.1], [0.1, 0.1]]) {
        rr(ctx, gx * s, gy * s, s * 0.9, s * 0.9, s * 0.22);
      }
      ctx.stroke();
      break;
    case "pulse":
      ctx.moveTo(-s, 0);
      ctx.lineTo(-s * 0.45, 0);
      ctx.lineTo(-s * 0.15, -s * 0.8);
      ctx.lineTo(s * 0.25, s * 0.8);
      ctx.lineTo(s * 0.5, 0);
      ctx.lineTo(s, 0);
      ctx.stroke();
      break;
    case "users":
      ctx.arc(-s * 0.15, -s * 0.35, s * 0.42, 0, Math.PI * 2);
      ctx.moveTo(-s * 0.95, s * 0.95);
      ctx.quadraticCurveTo(-s * 0.15, -s * 0.15, s * 0.65, s * 0.95);
      ctx.stroke();
      break;
    case "chart":
      ctx.moveTo(-s * 0.8, s * 0.9);
      ctx.lineTo(-s * 0.8, 0.1 * s);
      ctx.moveTo(0, s * 0.9);
      ctx.lineTo(0, -s * 0.8);
      ctx.moveTo(s * 0.8, s * 0.9);
      ctx.lineTo(s * 0.8, -s * 0.25);
      ctx.stroke();
      break;
    case "doc":
      rr(ctx, -s * 0.7, -s, s * 1.4, s * 2, s * 0.25);
      ctx.moveTo(-s * 0.3, -s * 0.2);
      ctx.lineTo(s * 0.3, -s * 0.2);
      ctx.moveTo(-s * 0.3, s * 0.3);
      ctx.lineTo(s * 0.3, s * 0.3);
      ctx.stroke();
      break;
    case "bell":
      ctx.moveTo(-s * 0.7, s * 0.55);
      ctx.quadraticCurveTo(-s * 0.7, -s * 0.9, 0, -s * 0.9);
      ctx.quadraticCurveTo(s * 0.7, -s * 0.9, s * 0.7, s * 0.55);
      ctx.closePath();
      ctx.moveTo(-s * 0.2, s * 0.9);
      ctx.lineTo(s * 0.2, s * 0.9);
      ctx.stroke();
      break;
    case "send":
      ctx.moveTo(-s * 0.8, -s * 0.8);
      ctx.lineTo(s * 0.9, 0);
      ctx.lineTo(-s * 0.8, s * 0.8);
      ctx.lineTo(-s * 0.4, 0);
      ctx.closePath();
      ctx.stroke();
      break;
    case "plus":
      ctx.moveTo(-s * 0.8, 0);
      ctx.lineTo(s * 0.8, 0);
      ctx.moveTo(0, -s * 0.8);
      ctx.lineTo(0, s * 0.8);
      ctx.stroke();
      break;
    case "card":
      rr(ctx, -s, -s * 0.65, s * 2, s * 1.3, s * 0.25);
      ctx.moveTo(-s, -s * 0.15);
      ctx.lineTo(s, -s * 0.15);
      ctx.stroke();
      break;
    case "home":
      ctx.moveTo(-s * 0.9, 0);
      ctx.lineTo(0, -s * 0.9);
      ctx.lineTo(s * 0.9, 0);
      ctx.moveTo(-s * 0.6, -s * 0.2);
      ctx.lineTo(-s * 0.6, s * 0.85);
      ctx.lineTo(s * 0.6, s * 0.85);
      ctx.lineTo(s * 0.6, -s * 0.2);
      ctx.stroke();
      break;
    case "search":
      ctx.arc(-s * 0.15, -s * 0.15, s * 0.6, 0, Math.PI * 2);
      ctx.moveTo(s * 0.3, s * 0.3);
      ctx.lineTo(s * 0.85, s * 0.85);
      ctx.stroke();
      break;
    case "swap":
      ctx.moveTo(-s * 0.8, -s * 0.35);
      ctx.lineTo(s * 0.8, -s * 0.35);
      ctx.lineTo(s * 0.45, -s * 0.75);
      ctx.moveTo(s * 0.8, s * 0.35);
      ctx.lineTo(-s * 0.8, s * 0.35);
      ctx.lineTo(-s * 0.45, s * 0.75);
      ctx.stroke();
      break;
  }
  ctx.restore();
}

function avatar(ctx: Ctx, x: number, y: number, r: number, color: string, label: string): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  text(ctx, label, x, y + r * 0.34, { size: r * 0.86, weight: 700, color: "#0b0b10", align: "center" });
}

/* ───────────────────────── landscape workspace ───────────────────────── */

export const LANDSCAPE = { width: 1200, height: 750 } as const;

export function drawWorkspace(ctx: Ctx): void {
  const { width, height } = LANDSCAPE;
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, width, height);
  glow(ctx, 1040, -40, 520, VIOLET, 0.28);
  glow(ctx, 120, 820, 420, ACID, 0.07);

  // Sidebar
  ctx.fillStyle = "rgba(255,255,255,0.025)";
  ctx.fillRect(0, 0, 208, height);
  ctx.fillStyle = LINE;
  ctx.fillRect(207, 0, 1, height);
  rr(ctx, 24, 24, 30, 30, 9);
  ctx.fillStyle = ACID;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(39, 39, 7, 0, Math.PI * 2);
  ctx.strokeStyle = "#0b0b10";
  ctx.lineWidth = 2.4;
  ctx.stroke();
  text(ctx, "Orbit", 64, 45, { size: 17, weight: 700 });

  const nav: Array<[IconKind, string]> = [
    ["grid", "Overview"],
    ["pulse", "Analytics"],
    ["users", "Customers"],
    ["chart", "Revenue"],
    ["doc", "Reports"],
  ];
  nav.forEach(([kind, label], index) => {
    const y = 92 + index * 40;
    const active = index === 0;
    if (active) {
      rr(ctx, 14, y - 16, 180, 34, 10);
      ctx.fillStyle = "rgba(255,255,255,0.07)";
      ctx.fill();
      rr(ctx, 14, y - 7, 3, 16, 2);
      ctx.fillStyle = ACID;
      ctx.fill();
    }
    icon(ctx, kind, 38, y + 1, 15, active ? ACID : MUTED);
    text(ctx, label, 60, y + 6, { size: 13.5, weight: active ? 600 : 500, color: active ? TEXT : MUTED });
  });
  text(ctx, "WORKSPACE", 26, 322, { size: 9.5, weight: 600, color: FAINT, spacing: 1.4 });
  ["Growth", "Onboarding", "Billing"].forEach((label, index) => {
    const y = 350 + index * 30;
    ctx.beginPath();
    ctx.arc(32, y, 4, 0, Math.PI * 2);
    ctx.fillStyle = [VIOLET, CORAL, SKY][index];
    ctx.fill();
    text(ctx, label, 48, y + 4.5, { size: 12.5, color: MUTED });
  });
  panel(ctx, 14, height - 78, 180, 56, 14);
  avatar(ctx, 42, height - 50, 14, "#c7bdaa", "AO");
  text(ctx, "Ada Okafor", 64, height - 54, { size: 12.5, weight: 600 });
  text(ctx, "Pro plan", 64, height - 38, { size: 11, color: MUTED });

  // Header
  const mx = 236;
  const mw = width - mx - 28;
  text(ctx, "Overview", mx, 52, { size: 26, weight: 700 });
  text(ctx, "Last 30 days · All regions", mx, 74, { size: 12.5, color: MUTED });
  rr(ctx, width - 28 - 170 - 150, 30, 150, 34, 17);
  ctx.fillStyle = "rgba(255,255,255,0.05)";
  ctx.fill();
  ctx.strokeStyle = LINE;
  ctx.stroke();
  icon(ctx, "search", width - 28 - 170 - 150 + 20, 47, 13, MUTED);
  text(ctx, "Search", width - 28 - 170 - 150 + 36, 52, { size: 12, color: FAINT });
  rr(ctx, width - 28 - 164, 30, 130, 34, 17);
  ctx.fillStyle = "rgba(255,255,255,0.05)";
  ctx.fill();
  ctx.strokeStyle = LINE;
  ctx.stroke();
  ["7D", "30D", "90D"].forEach((label, index) => {
    const x = width - 28 - 164 + 6 + index * 41;
    if (index === 1) {
      rr(ctx, x, 35, 40, 24, 12);
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      ctx.fill();
    }
    text(ctx, label, x + 20, 51, { size: 11, weight: 600, color: index === 1 ? TEXT : MUTED, align: "center" });
  });
  avatar(ctx, width - 28 - 12, 47, 14, VIOLET, "A");

  // KPI row
  const kpis: Array<{ label: string; value: string; delta: string; up: boolean; color: string; seed: number }> = [
    { label: "NET REVENUE", value: "$128.4k", delta: "+12.4%", up: true, color: ACID, seed: 1.2 },
    { label: "ACTIVE USERS", value: "24,810", delta: "+8.1%", up: true, color: VIOLET, seed: 3.4 },
    { label: "CONVERSION", value: "4.62%", delta: "-0.6%", up: false, color: CORAL, seed: 5.1 },
    { label: "AVG. SESSION", value: "6m 12s", delta: "+3.2%", up: true, color: SKY, seed: 2.3 },
  ];
  const gap = 16;
  const kw = (mw - gap * 3) / 4;
  kpis.forEach((kpi, index) => {
    const x = mx + index * (kw + gap);
    panel(ctx, x, 96, kw, 118, 16);
    text(ctx, kpi.label, x + 16, 122, { size: 9.5, weight: 600, color: FAINT, spacing: 1.2 });
    text(ctx, kpi.value, x + 16, 156, { size: 27, weight: 700 });
    pill(ctx, kpi.delta, x + 16, 168, kpi.up ? GREEN : CORAL, 10);
    ctx.save();
    rr(ctx, x, 96, kw, 118, 16);
    ctx.clip();
    area(ctx, wave(16, kpi.seed, kpi.up ? 0.3 : -0.1), x + kw * 0.46, 130, kw * 0.54, 64, kpi.color, 0.28, 1.8);
    ctx.restore();
  });

  // Main chart
  const cy = 232;
  const cw = Math.round(mw * 0.645);
  panel(ctx, mx, cy, cw, 298, 18);
  text(ctx, "Revenue", mx + 22, cy + 34, { size: 15.5, weight: 650 });
  text(ctx, "Daily recurring and one-time", mx + 22, cy + 52, { size: 11.5, color: MUTED });
  ctx.beginPath();
  ctx.arc(mx + cw - 176, cy + 31, 4, 0, Math.PI * 2);
  ctx.fillStyle = VIOLET;
  ctx.fill();
  text(ctx, "This period", mx + cw - 166, cy + 35, { size: 11, color: MUTED });
  ctx.beginPath();
  ctx.arc(mx + cw - 86, cy + 31, 4, 0, Math.PI * 2);
  ctx.fillStyle = ACID;
  ctx.fill();
  text(ctx, "Previous", mx + cw - 76, cy + 35, { size: 11, color: MUTED });

  const px = mx + 52;
  const py = cy + 82;
  const pw = cw - 52 - 24;
  const ph = 158;
  for (let i = 0; i <= 4; i++) {
    const y = py + (ph * i) / 4;
    ctx.beginPath();
    ctx.moveTo(px, y);
    ctx.lineTo(px + pw, y);
    ctx.strokeStyle = i === 4 ? "rgba(255,255,255,0.12)" : "rgba(255,255,255,0.055)";
    ctx.lineWidth = 1;
    ctx.setLineDash(i === 4 ? [] : [3, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
    text(ctx, `${(4 - i) * 20}k`, px - 12, y + 4, { size: 10, color: FAINT, align: "right", mono: true });
  }
  const previous = wave(30, 4.1, 0.16);
  const current = wave(30, 0.6, 0.3);
  ctx.beginPath();
  const previousPoints = series(previous, px, py, pw, ph);
  smooth(ctx, previousPoints);
  ctx.strokeStyle = hexAlpha(ACID, 0.8);
  ctx.lineWidth = 1.6;
  ctx.setLineDash([5, 5]);
  ctx.stroke();
  ctx.setLineDash([]);
  const points = area(ctx, current, px, py, pw, ph, VIOLET, 0.42, 2.6);
  const focus = 21;
  const [fx, fy] = points[focus];
  ctx.beginPath();
  ctx.moveTo(fx, fy);
  ctx.lineTo(fx, py + ph);
  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 4]);
  ctx.stroke();
  ctx.setLineDash([]);
  glow(ctx, fx, fy, 26, VIOLET, 0.5);
  ctx.beginPath();
  ctx.arc(fx, fy, 5.5, 0, Math.PI * 2);
  ctx.fillStyle = "#fff";
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = VIOLET;
  ctx.stroke();
  rr(ctx, fx - 46, fy - 52, 92, 38, 10);
  ctx.fillStyle = "#f4f2ec";
  ctx.fill();
  text(ctx, "$48,210", fx, fy - 30, { size: 13.5, weight: 700, color: "#0b0b10", align: "center" });
  text(ctx, "Day 22", fx, fy - 19, { size: 9, color: "rgba(11,11,16,0.55)", align: "center" });
  ["1", "5", "10", "15", "20", "25", "30"].forEach((label, index) => {
    text(ctx, `${label}`, px + (pw * index) / 6, py + ph + 22, { size: 10, color: FAINT, align: "center", mono: true });
  });

  // Traffic donut
  const rx = mx + cw + gap;
  const rw = mw - cw - gap;
  panel(ctx, rx, cy, rw, 298, 18);
  text(ctx, "Traffic sources", rx + 22, cy + 34, { size: 15.5, weight: 650 });
  text(ctx, "Sessions by channel", rx + 22, cy + 52, { size: 11.5, color: MUTED });
  const dcx = rx + rw / 2;
  const dcy = cy + 138;
  const slices: Array<[number, string]> = [[0.42, VIOLET], [0.27, ACID], [0.19, CORAL], [0.12, SKY]];
  let angle = -Math.PI / 2;
  slices.forEach(([share, color]) => {
    const sweep = share * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(dcx, dcy, 54, angle + 0.05, angle + sweep - 0.05);
    ctx.strokeStyle = color;
    ctx.lineWidth = 14;
    ctx.lineCap = "round";
    ctx.stroke();
    angle += sweep;
  });
  text(ctx, "24.8k", dcx, dcy + 5, { size: 20, weight: 700, align: "center" });
  text(ctx, "visitors", dcx, dcy + 21, { size: 10.5, color: MUTED, align: "center" });
  ["Search", "Direct", "Social", "Email"].forEach((label, index) => {
    const lx = rx + 22 + (index % 2) * (rw / 2 - 6);
    const ly = cy + 236 + Math.floor(index / 2) * 26;
    ctx.beginPath();
    ctx.arc(lx + 4, ly - 3.5, 4, 0, Math.PI * 2);
    ctx.fillStyle = slices[index][1];
    ctx.fill();
    text(ctx, label, lx + 16, ly, { size: 11.5, color: MUTED });
    text(ctx, `${Math.round(slices[index][0] * 100)}%`, lx + rw / 2 - 40, ly, {
      size: 11.5,
      weight: 600,
      align: "right",
      mono: true,
    });
  });

  // Activity and goals
  const ay = cy + 298 + gap;
  const ah = height - ay - 22;
  panel(ctx, mx, ay, cw, ah, 18);
  text(ctx, "Recent activity", mx + 22, ay + 30, { size: 14.5, weight: 650 });
  text(ctx, "View all", mx + cw - 22, ay + 30, { size: 11.5, weight: 600, color: ACID, align: "right" });
  const rows: Array<[string, string, string, string, string]> = [
    ["MC", "Mira Chen", "upgraded to Scale", "+$2,400", ACID],
    ["JB", "Jon Bell", "invited 3 teammates", "+3 seats", "#c7bdaa"],
    ["AO", "Ada Okafor", "shipped Pricing v2", "Released", CORAL],
  ];
  rows.forEach(([initials, name, action, amount, color], index) => {
    const y = ay + 62 + index * 38;
    avatar(ctx, mx + 36, y, 13, color, initials);
    text(ctx, name, mx + 62, y - 1, { size: 12.5, weight: 600 });
    text(ctx, action, mx + 62, y + 13, { size: 11, color: MUTED });
    text(ctx, amount, mx + cw - 22, y + 4, { size: 12, weight: 600, color: index === 0 ? GREEN : MUTED, align: "right", mono: true });
    if (index < rows.length - 1) {
      ctx.fillStyle = LINE;
      ctx.fillRect(mx + 22, y + 21, cw - 44, 1);
    }
  });

  panel(ctx, rx, ay, rw, ah, 18);
  text(ctx, "Quarter goals", rx + 22, ay + 30, { size: 14.5, weight: 650 });
  const goals: Array<[string, number, string]> = [
    ["Revenue", 0.78, ACID],
    ["New users", 0.56, VIOLET],
    ["Retention", 0.91, GREEN],
  ];
  goals.forEach(([label, value, color], index) => {
    const y = ay + 58 + index * 36;
    text(ctx, label, rx + 22, y, { size: 11.5, color: MUTED });
    text(ctx, `${Math.round(value * 100)}%`, rx + rw - 22, y, { size: 11.5, weight: 600, align: "right", mono: true });
    rr(ctx, rx + 22, y + 9, rw - 44, 6, 3);
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.fill();
    rr(ctx, rx + 22, y + 9, (rw - 44) * value, 6, 3);
    ctx.fillStyle = color;
    ctx.fill();
  });
}

/* ───────────────────────── portrait app ───────────────────────── */

export const PORTRAIT_WIDTH = 600;

export function drawPhoneApp(ctx: Ctx, height: number, alternate: boolean): void {
  const width = PORTRAIT_WIDTH;
  const accent = alternate ? ACID : VIOLET;
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, width, height);
  glow(ctx, 480, 40, 420, accent, alternate ? 0.2 : 0.34);
  glow(ctx, 40, height * 0.72, 380, alternate ? VIOLET : ACID, 0.1);

  // Status bar sits either side of the island.
  text(ctx, "9:41", 54, 44, { size: 17, weight: 650 });
  for (let i = 0; i < 4; i++) {
    rr(ctx, width - 126 + i * 7, 38 - i * 3, 4.5, 7 + i * 3, 1.4);
    ctx.fillStyle = i < 3 ? TEXT : FAINT;
    ctx.fill();
  }
  rr(ctx, width - 88, 29, 28, 14, 4.5);
  ctx.strokeStyle = MUTED;
  ctx.lineWidth = 1.3;
  ctx.stroke();
  rr(ctx, width - 85.5, 31.5, 19, 9, 2.5);
  ctx.fillStyle = TEXT;
  ctx.fill();

  // Greeting
  avatar(ctx, 52, 108, 22, alternate ? "#c7bdaa" : ACID, alternate ? "JB" : "AO");
  text(ctx, "Good evening", 88, 102, { size: 13, color: MUTED });
  text(ctx, alternate ? "Jon" : "Ada", 88, 126, { size: 22, weight: 700 });
  rr(ctx, width - 92, 88, 44, 44, 22);
  ctx.fillStyle = "rgba(255,255,255,0.07)";
  ctx.fill();
  ctx.strokeStyle = LINE;
  ctx.stroke();
  icon(ctx, "bell", width - 70, 110, 19, TEXT);
  ctx.beginPath();
  ctx.arc(width - 58, 98, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = CORAL;
  ctx.fill();

  // Balance card
  const cardY = 164;
  const cardH = 214;
  const cardX = 28;
  const cardW = width - 56;
  rr(ctx, cardX, cardY, cardW, cardH, 30);
  const fill = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
  if (alternate) {
    fill.addColorStop(0, "#f1f46a");
    fill.addColorStop(0.6, "#d3da35");
    fill.addColorStop(1, "#a9c22a");
  } else {
    fill.addColorStop(0, "#8d6dff");
    fill.addColorStop(0.55, "#5a3bd8");
    fill.addColorStop(1, "#3b1fa6");
  }
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.save();
  rr(ctx, cardX, cardY, cardW, cardH, 30);
  ctx.clip();
  glow(ctx, cardX + cardW * 0.85, cardY - 20, 220, "#ffffff", 0.22);
  const ink = alternate ? "#0d0e08" : "#ffffff";
  const soft = alternate ? "rgba(13,14,8,0.62)" : "rgba(255,255,255,0.7)";
  area(ctx, wave(18, alternate ? 2.2 : 1.1, 0.3), cardX, cardY + 108, cardW, 96, alternate ? "#0d0e08" : "#ffffff", 0.2, 2.4);
  ctx.restore();
  text(ctx, "Total balance", cardX + 26, cardY + 42, { size: 13.5, color: soft, weight: 500 });
  text(ctx, alternate ? "$54,908" : "$128,420", cardX + 26, cardY + 92, { size: 42, weight: 700, color: ink });
  rr(ctx, cardX + 26, cardY + 108, 76, 24, 12);
  ctx.fillStyle = alternate ? "rgba(13,14,8,0.14)" : "rgba(255,255,255,0.18)";
  ctx.fill();
  text(ctx, "+12.4%", cardX + 64, cardY + 125, { size: 12, weight: 700, color: ink, align: "center" });
  text(ctx, "vs last month", cardX + 112, cardY + 125, { size: 11.5, color: soft });

  // Quick actions
  const actions: Array<[IconKind, string]> = [
    ["send", "Send"],
    ["plus", "Top up"],
    ["swap", "Swap"],
    ["card", "Cards"],
  ];
  const slot = (width - 56) / 4;
  actions.forEach(([kind, label], index) => {
    const x = 28 + slot * index + slot / 2;
    rr(ctx, x - 27, 404, 54, 54, 19);
    ctx.fillStyle = "rgba(255,255,255,0.06)";
    ctx.fill();
    ctx.strokeStyle = LINE;
    ctx.stroke();
    icon(ctx, kind, x, 431, 20, index === 0 ? accent : TEXT);
    text(ctx, label, x, 482, { size: 12, color: MUTED, align: "center", weight: 500 });
  });

  const tabTop = height - 112;
  let y = 520;

  // Weekly spending
  if (y + 170 < tabTop) {
    text(ctx, "Spending", 30, y + 4, { size: 17, weight: 650 });
    text(ctx, "This week", width - 30, y + 4, { size: 12, color: MUTED, align: "right" });
    panel(ctx, 28, y + 22, width - 56, 132, 22);
    const bars = [0.42, 0.66, 0.5, 0.88, 0.58, 0.74, 0.36];
    const labels = ["M", "T", "W", "T", "F", "S", "S"];
    const bw = 30;
    const step = (width - 56 - 60) / 6;
    bars.forEach((value, index) => {
      const bx = 58 + step * index - bw / 2;
      const bh = value * 78;
      rr(ctx, bx, y + 22 + 26 + (78 - bh), bw, bh, 9);
      ctx.fillStyle = index === 3 ? accent : "rgba(255,255,255,0.12)";
      ctx.fill();
      text(ctx, labels[index], bx + bw / 2, y + 22 + 118, { size: 10.5, color: index === 3 ? TEXT : FAINT, align: "center", weight: 600 });
    });
    y += 178;
  }

  // Recent activity
  if (y + 70 < tabTop) {
    text(ctx, "Recent", 30, y + 4, { size: 17, weight: 650 });
    text(ctx, "See all", width - 30, y + 4, { size: 12, weight: 600, color: accent, align: "right" });
    const rows: Array<[string, string, string, string, string]> = [
      ["Figma", "Design tools", "-$45.00", CORAL, "F"],
      ["Mira Chen", "Transfer received", "+$2,400", GREEN, "M"],
      ["Linear", "Subscription", "-$96.00", SKY, "L"],
      ["Vercel", "Hosting", "-$20.00", VIOLET, "V"],
    ];
    let rowY = y + 30;
    for (const [name, sub, amount, color, letter] of rows) {
      if (rowY + 58 > tabTop - 6) break;
      rr(ctx, 28, rowY, 46, 46, 15);
      ctx.fillStyle = hexAlpha(color, 0.18);
      ctx.fill();
      text(ctx, letter, 51, rowY + 31, { size: 18, weight: 700, color, align: "center" });
      text(ctx, name, 90, rowY + 20, { size: 14.5, weight: 600 });
      text(ctx, sub, 90, rowY + 38, { size: 12, color: MUTED });
      text(ctx, amount, width - 30, rowY + 28, {
        size: 14.5,
        weight: 650,
        align: "right",
        color: amount.startsWith("+") ? GREEN : TEXT,
      });
      rowY += 62;
    }
  }

  // Floating tab bar
  rr(ctx, 40, tabTop + 18, width - 80, 62, 31);
  ctx.fillStyle = "rgba(24,25,36,0.92)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.1)";
  ctx.stroke();
  const tabs: Array<[IconKind, string]> = [["home", "Home"], ["chart", "Stats"], ["card", "Wallet"], ["users", "People"]];
  const tabSlot = (width - 80) / 4;
  tabs.forEach(([kind, label], index) => {
    const cx = 40 + tabSlot * index + tabSlot / 2;
    const active = index === 0;
    if (active) {
      rr(ctx, cx - 40, tabTop + 26, 80, 46, 23);
      ctx.fillStyle = accent;
      ctx.fill();
    }
    icon(ctx, kind, cx, tabTop + 44, 18, active ? "#0b0b10" : MUTED);
    text(ctx, label, cx, tabTop + 64, { size: 9.5, weight: 600, align: "center", color: active ? "#0b0b10" : FAINT });
  });
  // Home indicator
  rr(ctx, width / 2 - 66, height - 18, 132, 5, 2.5);
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  ctx.fill();
}
