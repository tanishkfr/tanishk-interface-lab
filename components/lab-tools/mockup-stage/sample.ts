/**
 * The default screen content, drawn once on a canvas so the first view is a
 * finished product shot rather than an empty box. It is deliberately a real
 * interface: a wide analytics dashboard and a portrait version for phones.
 */

import { drawPortraitApp } from "./portrait.ts";

export const SAMPLE_ASPECT = 1600 / 1000;

export type SampleVariant = "primary" | "secondary";

const PAPER = "#f4f1e8";
const CARD = "#fffdf8";
const SIDEBAR = "#ece7da";
const INK = "#20211c";
const MUTED = "rgba(32,33,28,0.58)";
const FAINT = "rgba(32,33,28,0.11)";
const ACID = "#e5e94b";
const VIOLET = "#5834d7";
const CORAL = "#ff795b";
const GREEN = "#3f7a52";

const SANS = '"Inter", "Segoe UI", ui-sans-serif, system-ui, -apple-system, sans-serif';
const MONO = '"IBM Plex Mono", "SFMono-Regular", ui-monospace, monospace';

type Align = CanvasTextAlign;

interface TextOptions {
  size?: number;
  weight?: number;
  color?: string;
  align?: Align;
  mono?: boolean;
}

function font(size: number, weight: number, mono = false): string {
  return `${weight} ${size}px ${mono ? MONO : SANS}`;
}

function text(
  ctx: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  options: TextOptions = {},
): void {
  const { size = 13, weight = 400, color = INK, align = "left", mono = false } = options;
  ctx.font = font(size, weight, mono);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  ctx.fillText(value, x, y);
}

function rounded(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function card(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius = 18,
  fill = CARD,
): void {
  ctx.save();
  ctx.shadowColor = "rgba(32,33,28,0.07)";
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 10;
  rounded(ctx, x, y, width, height, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
  rounded(ctx, x, y, width, height, radius);
  ctx.strokeStyle = FAINT;
  ctx.lineWidth = 1;
  ctx.stroke();
}

interface Point {
  x: number;
  y: number;
}

function smoothPath(ctx: CanvasRenderingContext2D, points: Point[]): void {
  if (points.length === 0) return;
  ctx.moveTo(points[0].x, points[0].y);
  for (let index = 0; index < points.length - 1; index++) {
    const p0 = points[index - 1] ?? points[index];
    const p1 = points[index];
    const p2 = points[index + 1];
    const p3 = points[index + 2] ?? p2;
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    ctx.bezierCurveTo(c1x, c1y, c2x, c2y, p2.x, p2.y);
  }
}

function sparkline(
  ctx: CanvasRenderingContext2D,
  values: number[],
  x: number,
  y: number,
  width: number,
  height: number,
  color: string,
  dotFill = CARD,
): void {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const points = values.map((value, index) => ({
    x: x + (index / (values.length - 1)) * width,
    y: y + height - ((value - min) / span) * (height - 6) - 3,
  }));

  const gradient = ctx.createLinearGradient(0, y, 0, y + height);
  gradient.addColorStop(0, `${color}4d`);
  gradient.addColorStop(1, `${color}00`);

  ctx.save();
  ctx.beginPath();
  smoothPath(ctx, points);
  ctx.lineTo(x + width, y + height);
  ctx.lineTo(x, y + height);
  ctx.closePath();
  ctx.fillStyle = gradient;
  ctx.fill();

  ctx.beginPath();
  smoothPath(ctx, points);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.2;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.stroke();

  const last = points[points.length - 1];
  ctx.beginPath();
  ctx.arc(last.x, last.y, 3.4, 0, Math.PI * 2);
  ctx.fillStyle = dotFill;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.restore();
}

function deltaPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  value: string,
  up: boolean,
): void {
  const width = 62;
  rounded(ctx, x, y, width, 22, 11);
  ctx.fillStyle = up ? "rgba(229,233,75,0.55)" : "rgba(255,121,91,0.2)";
  ctx.fill();
  text(ctx, `${up ? "↑" : "↓"} ${value}`, x + width / 2, y + 15, {
    size: 10.5,
    weight: 600,
    color: up ? INK : "#9a2f1d",
    align: "center",
    mono: true,
  });
}

function sidebarIcon(
  ctx: CanvasRenderingContext2D,
  kind: "overview" | "pulse" | "reports" | "audience" | "settings",
  x: number,
  y: number,
  color: string,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.5;
  ctx.lineCap = "round";
  if (kind === "overview") {
    const cells = [
      [0, 0],
      [9, 0],
      [0, 9],
      [9, 9],
    ];
    for (const [dx, dy] of cells) {
      rounded(ctx, x + dx, y + dy, 7, 7, 2);
      ctx.fill();
    }
  } else if (kind === "pulse") {
    ctx.beginPath();
    ctx.moveTo(x, y + 7);
    ctx.lineTo(x + 4, y + 7);
    ctx.lineTo(x + 6, y + 2);
    ctx.lineTo(x + 9, y + 12);
    ctx.lineTo(x + 11, y + 7);
    ctx.lineTo(x + 16, y + 7);
    ctx.stroke();
  } else if (kind === "reports") {
    ctx.fillRect(x + 1, y + 7, 3, 7);
    ctx.fillRect(x + 6, y + 3, 3, 11);
    ctx.fillRect(x + 11, y, 3, 14);
  } else if (kind === "audience") {
    ctx.beginPath();
    ctx.arc(x + 5, y + 5, 3.2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + 11.5, y + 6, 2.4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + 5, y + 14, 5, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  } else {
    for (let row = 0; row < 3; row++) {
      const yy = y + 2 + row * 5;
      ctx.beginPath();
      ctx.moveTo(x, yy);
      ctx.lineTo(x + 16, yy);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x + 5 + row * 4, yy, 2, 0, Math.PI * 2);
      ctx.fillStyle = PAPER;
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawDashboard(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, width, height);

  const glow = ctx.createRadialGradient(width * 0.62, -80, 40, width * 0.62, -80, 900);
  glow.addColorStop(0, "rgba(255,255,255,0.72)");
  glow.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  /* ── sidebar ───────────────────────────────────────────── */
  ctx.fillStyle = SIDEBAR;
  ctx.fillRect(0, 0, 250, height);
  ctx.strokeStyle = FAINT;
  ctx.beginPath();
  ctx.moveTo(250, 0);
  ctx.lineTo(250, height);
  ctx.stroke();

  rounded(ctx, 30, 30, 40, 40, 12);
  ctx.fillStyle = INK;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(50, 50, 9, 0, Math.PI * 2);
  ctx.strokeStyle = ACID;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(50, 50, 2.5, 0, Math.PI * 2);
  ctx.fillStyle = ACID;
  ctx.fill();

  text(ctx, "Meridian", 84, 50, { size: 18, weight: 700 });
  text(ctx, "INTERFACE STUDIO", 84, 67, {
    size: 8.5,
    weight: 500,
    color: MUTED,
    mono: true,
  });

  const nav: { label: string; icon: "overview" | "pulse" | "reports" | "audience" | "settings" }[] =
    [
      { label: "Overview", icon: "overview" },
      { label: "Pulse", icon: "pulse" },
      { label: "Reports", icon: "reports" },
      { label: "Audience", icon: "audience" },
      { label: "Settings", icon: "settings" },
    ];
  nav.forEach((item, index) => {
    const y = 126 + index * 52;
    const active = index === 0;
    if (active) {
      rounded(ctx, 20, y, 210, 44, 12);
      ctx.fillStyle = CARD;
      ctx.fill();
      ctx.strokeStyle = FAINT;
      ctx.stroke();
      rounded(ctx, 20, y + 11, 3, 22, 1.5);
      ctx.fillStyle = ACID;
      ctx.fill();
    }
    sidebarIcon(ctx, item.icon, 38, y + 14, active ? INK : "rgba(32,33,28,0.5)");
    text(ctx, item.label, 68, y + 27, {
      size: 13,
      weight: active ? 600 : 450,
      color: active ? INK : "rgba(32,33,28,0.62)",
    });
    if (item.label === "Pulse") {
      ctx.beginPath();
      ctx.arc(206, y + 20, 3, 0, Math.PI * 2);
      ctx.fillStyle = CORAL;
      ctx.fill();
    }
  });

  text(ctx, "WORKSPACE", 32, 418, { size: 9, weight: 500, color: MUTED, mono: true });
  const spaces = ["Atlas", "Fieldnote", "Archive"];
  spaces.forEach((space, index) => {
    const y = 438 + index * 36;
    rounded(ctx, 32, y, 18, 18, 5);
    ctx.fillStyle = [VIOLET, "#9b968c", "#c7bdaa"][index];
    ctx.fill();
    text(ctx, space, 60, y + 13, {
      size: 12.5,
      weight: 500,
      color: "rgba(32,33,28,0.72)",
    });
    if (index === 0) {
      ctx.beginPath();
      ctx.arc(214, y + 9, 3, 0, Math.PI * 2);
      ctx.fillStyle = GREEN;
      ctx.fill();
    }
  });

  rounded(ctx, 20, 814, 210, 146, 16);
  ctx.fillStyle = CARD;
  ctx.fill();
  ctx.strokeStyle = FAINT;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(48, 848, 18, 0, Math.PI * 2);
  ctx.fillStyle = ACID;
  ctx.fill();
  text(ctx, "AK", 48, 853, { size: 11, weight: 700, align: "center" });
  text(ctx, "Avery Kim", 76, 845, { size: 12.5, weight: 600 });
  text(ctx, "Design lead", 76, 861, { size: 10.5, color: MUTED });
  ctx.strokeStyle = FAINT;
  ctx.beginPath();
  ctx.moveTo(40, 886);
  ctx.lineTo(210, 886);
  ctx.stroke();
  text(ctx, "STUDIO PLAN", 40, 908, { size: 8.5, weight: 500, color: MUTED, mono: true });
  text(ctx, "12 seats", 210, 908, {
    size: 9.5,
    weight: 500,
    color: MUTED,
    mono: true,
    align: "right",
  });
  rounded(ctx, 40, 922, 170, 22, 11);
  ctx.fillStyle = "rgba(32,33,28,0.06)";
  ctx.fill();
  rounded(ctx, 40, 922, 122, 22, 11);
  ctx.fillStyle = INK;
  ctx.fill();
  text(ctx, "8 of 12 active", 52, 937, { size: 9.5, weight: 500, color: "#fff", mono: true });

  /* ── top bar ───────────────────────────────────────────── */
  ctx.strokeStyle = FAINT;
  ctx.beginPath();
  ctx.moveTo(250, 88);
  ctx.lineTo(width, 88);
  ctx.stroke();

  text(ctx, "WORKSPACE  /  OVERVIEW", 286, 53, {
    size: 9.5,
    weight: 500,
    color: MUTED,
    mono: true,
  });
  rounded(ctx, 1106, 30, 252, 38, 19);
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.fill();
  ctx.strokeStyle = FAINT;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(1126, 48, 6.2, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(32,33,28,0.45)";
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(1130.5, 53);
  ctx.lineTo(1134, 56.5);
  ctx.stroke();
  text(ctx, "Search", 1144, 53, { size: 12, color: MUTED });

  rounded(ctx, 1374, 30, 72, 38, 19);
  ctx.fillStyle = CARD;
  ctx.fill();
  ctx.strokeStyle = FAINT;
  ctx.stroke();
  text(ctx, "12", 1410, 54, { size: 11, weight: 600, align: "center", mono: true });

  ctx.beginPath();
  ctx.arc(1494, 49, 19, 0, Math.PI * 2);
  ctx.fillStyle = VIOLET;
  ctx.fill();
  text(ctx, "AK", 1494, 53, { size: 10.5, weight: 600, color: "#fff", align: "center" });

  /* ── title row ─────────────────────────────────────────── */
  text(ctx, "Overview", 286, 176, { size: 44, weight: 700 });
  text(ctx, "Tuesday, 12 December — last 30 days", 286, 203, { size: 12.5, color: MUTED });

  rounded(ctx, 1160, 126, 212, 44, 12);
  ctx.fillStyle = CARD;
  ctx.fill();
  ctx.strokeStyle = FAINT;
  ctx.stroke();
  rounded(ctx, 1176, 140, 16, 16, 4);
  ctx.strokeStyle = "rgba(32,33,28,0.3)";
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(1176, 145);
  ctx.lineTo(1192, 145);
  ctx.stroke();
  text(ctx, "12 Nov — 12 Dec", 1202, 153, { size: 11.5, weight: 500, mono: true });

  rounded(ctx, 1392, 126, 168, 44, 12);
  ctx.fillStyle = INK;
  ctx.fill();
  text(ctx, "Export report", 1460, 153, {
    size: 12,
    weight: 600,
    color: "#fff",
    align: "center",
  });
  ctx.strokeStyle = ACID;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(1516, 149);
  ctx.lineTo(1516, 141);
  ctx.moveTo(1512, 145);
  ctx.lineTo(1516, 141);
  ctx.lineTo(1520, 145);
  ctx.stroke();

  /* ── KPI cards ─────────────────────────────────────────── */
  const stats = [
    {
      label: "NET REVENUE",
      value: "$128,420",
      delta: "12.4%",
      caption: "vs last period",
      data: [42, 46, 44, 51, 49, 58, 56, 64, 62, 71, 78, 74, 83, 88, 86, 96],
      color: ACID,
    },
    {
      label: "ACTIVE ACCOUNTS",
      value: "3,204",
      delta: "8.1%",
      caption: "vs last period",
      data: [30, 34, 33, 39, 42, 40, 47, 46, 52, 55, 54, 61, 64, 63, 69, 73],
      color: VIOLET,
    },
    {
      label: "CONVERSION",
      value: "4.62%",
      delta: "0.3%",
      caption: "vs last period",
      data: [62, 58, 60, 55, 57, 52, 54, 49, 51, 47, 46, 44, 45, 41, 43, 40],
      color: CORAL,
    },
  ];
  const kpiWidth = (1274 - 40) / 3;
  stats.forEach((stat, index) => {
    const x = 286 + index * (kpiWidth + 20);
    const y = 236;
    card(ctx, x, y, kpiWidth, 152, 18);
    text(ctx, stat.label, x + 24, y + 34, {
      size: 9.5,
      weight: 500,
      color: MUTED,
      mono: true,
    });
    text(ctx, stat.value, x + 24, y + 84, { size: 32, weight: 700 });
    deltaPill(ctx, x + 24, y + 100, stat.delta, index !== 2);
    text(ctx, stat.caption, x + 94, y + 116, { size: 10.5, color: MUTED });
    sparkline(ctx, stat.data, x + kpiWidth - 158, y + 38, 134, 78, stat.color);
  });

  /* ── revenue card ──────────────────────────────────────── */
  const chartX = 286;
  const chartY = 412;
  const chartW = 838;
  const chartH = 464;
  card(ctx, chartX, chartY, chartW, chartH, 20);
  text(ctx, "Revenue", chartX + 26, chartY + 39, { size: 18, weight: 650 });
  text(ctx, "Recurring, net of refunds", chartX + 26, chartY + 60, {
    size: 11.5,
    color: MUTED,
  });

  const legendX = chartX + chartW - 208;
  ctx.beginPath();
  ctx.arc(legendX, chartY + 32, 4, 0, Math.PI * 2);
  ctx.fillStyle = ACID;
  ctx.fill();
  text(ctx, "This year", legendX + 12, chartY + 36, { size: 10.5, color: MUTED });
  ctx.beginPath();
  ctx.arc(legendX + 92, chartY + 32, 4, 0, Math.PI * 2);
  ctx.fillStyle = VIOLET;
  ctx.fill();
  text(ctx, "Last year", legendX + 104, chartY + 36, { size: 10.5, color: MUTED });

  const plotX = chartX + 72;
  const plotY = chartY + 102;
  const plotW = chartW - 100;
  const plotH = 282;
  const money = [42, 47, 44, 58, 55, 66, 71, 68, 82, 88, 84, 97];
  const previous = [30, 34, 37, 36, 43, 45, 52, 55, 53, 61, 66, 72];
  const maxValue = 120;

  for (let row = 1; row <= 3; row++) {
    const y = plotY + (plotH / 4) * row;
    ctx.strokeStyle = "rgba(32,33,28,0.075)";
    ctx.setLineDash([3, 5]);
    ctx.beginPath();
    ctx.moveTo(plotX, y);
    ctx.lineTo(plotX + plotW, y);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  [120, 80, 40, 0].forEach((tick, index) => {
    text(ctx, `${tick}k`, plotX - 14, plotY + (plotH / 4) * index + 3, {
      size: 9,
      color: MUTED,
      mono: true,
      align: "right",
    });
  });

  const point = (value: number, index: number): Point => ({
    x: plotX + (index / (money.length - 1)) * plotW,
    y: plotY + plotH - (value / maxValue) * plotH,
  });
  const currentPoints = money.map(point);
  const previousPoints = previous.map(point);

  const fill = ctx.createLinearGradient(0, plotY, 0, plotY + plotH);
  fill.addColorStop(0, "rgba(229,233,75,0.42)");
  fill.addColorStop(0.7, "rgba(229,233,75,0.10)");
  fill.addColorStop(1, "rgba(229,233,75,0)");
  ctx.beginPath();
  smoothPath(ctx, currentPoints);
  ctx.lineTo(plotX + plotW, plotY + plotH);
  ctx.lineTo(plotX, plotY + plotH);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();

  ctx.beginPath();
  smoothPath(ctx, previousPoints);
  ctx.strokeStyle = "rgba(88,52,215,0.55)";
  ctx.lineWidth = 1.7;
  ctx.stroke();

  ctx.beginPath();
  smoothPath(ctx, currentPoints);
  ctx.strokeStyle = "#c9cf33";
  ctx.lineWidth = 2.6;
  ctx.lineJoin = "round";
  ctx.stroke();

  const focusIndex = 8;
  const focus = currentPoints[focusIndex];
  ctx.setLineDash([4, 5]);
  ctx.strokeStyle = "rgba(32,33,28,0.28)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(focus.x, plotY);
  ctx.lineTo(focus.x, plotY + plotH);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(focus.x, focus.y, 6, 0, Math.PI * 2);
  ctx.fillStyle = CARD;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(focus.x, focus.y, 6, 0, Math.PI * 2);
  ctx.strokeStyle = "#c9cf33";
  ctx.lineWidth = 2.4;
  ctx.stroke();

  rounded(ctx, focus.x - 54, focus.y - 44, 108, 28, 8);
  ctx.fillStyle = INK;
  ctx.fill();
  text(ctx, "Sep · $82.0k", focus.x, focus.y - 25, {
    size: 9.5,
    weight: 500,
    color: "#fff",
    align: "center",
    mono: true,
  });

  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  months.forEach((month, index) => {
    const x = plotX + (index / (months.length - 1)) * plotW;
    text(ctx, month, x, plotY + plotH + 26, {
      size: 9,
      color: MUTED,
      align: "center",
      mono: true,
    });
  });

  /* ── traffic card ──────────────────────────────────────── */
  const trafficX = 1144;
  const trafficY = 412;
  const trafficW = 416;
  card(ctx, trafficX, trafficY, trafficW, 232, 20);
  text(ctx, "Traffic", trafficX + 22, trafficY + 35, { size: 15, weight: 650 });
  text(ctx, "Sessions by source", trafficX + 22, trafficY + 54, {
    size: 10.5,
    color: MUTED,
  });

  const donutX = trafficX + 84;
  const donutY = trafficY + 144;
  const segments = [
    { value: 0.46, color: INK },
    { value: 0.32, color: "#b9bf2c" },
    { value: 0.22, color: CORAL },
  ];
  let start = -Math.PI / 2;
  for (const segment of segments) {
    const end = start + segment.value * Math.PI * 2 - 0.055;
    ctx.beginPath();
    ctx.arc(donutX, donutY, 46, start, end);
    ctx.strokeStyle = segment.color;
    ctx.lineWidth = 17;
    ctx.lineCap = "round";
    ctx.stroke();
    start = end + 0.09;
  }
  text(ctx, "24.8k", donutX, donutY + 4, { size: 19, weight: 700, align: "center" });
  text(ctx, "sessions", donutX, donutY + 20, {
    size: 8.5,
    color: MUTED,
    align: "center",
    mono: true,
  });

  const trafficLegend = [
    { label: "Direct", value: "46%", color: INK },
    { label: "Search", value: "32%", color: "#b9bf2c" },
    { label: "Social", value: "22%", color: CORAL },
  ];
  trafficLegend.forEach((row, index) => {
    const y = trafficY + 96 + index * 36;
    ctx.beginPath();
    ctx.arc(trafficX + 186, y - 4, 4, 0, Math.PI * 2);
    ctx.fillStyle = row.color;
    ctx.fill();
    text(ctx, row.label, trafficX + 200, y, { size: 11.5, weight: 500 });
    text(ctx, row.value, trafficX + trafficW - 24, y, {
      size: 10.5,
      color: MUTED,
      align: "right",
      mono: true,
    });
  });

  /* ── activity card ─────────────────────────────────────── */
  const activityX = 1144;
  const activityY = 664;
  const activityW = 416;
  card(ctx, activityX, activityY, activityW, 212, 20);
  text(ctx, "Activity", activityX + 22, activityY + 35, { size: 15, weight: 650 });
  text(ctx, "View all", activityX + activityW - 24, activityY + 35, {
    size: 10.5,
    weight: 500,
    color: VIOLET,
    align: "right",
  });

  const activityRows = [
    { initials: "MC", name: "Mira Chen", action: "set up a session replay", time: "2m", color: ACID },
    { initials: "JB", name: "Jon Bell", action: "invited 3 teammates", time: "18m", color: "#c7bdaa" },
    { initials: "AO", name: "Ada Okafor", action: "shipped Pricing v2", time: "1h", color: CORAL },
  ];
  activityRows.forEach((row, index) => {
    const y = activityY + 76 + index * 46;
    ctx.beginPath();
    ctx.arc(activityX + 38, y + 3, 15, 0, Math.PI * 2);
    ctx.fillStyle = row.color;
    ctx.fill();
    text(ctx, row.initials, activityX + 38, y + 7, {
      size: 8.5,
      weight: 700,
      align: "center",
    });
    text(ctx, row.name, activityX + 62, y + 1, { size: 11.5, weight: 600 });
    text(ctx, row.action, activityX + 62, y + 16, { size: 10, color: MUTED });
    text(ctx, row.time, activityX + activityW - 24, y + 7, {
      size: 9,
      color: MUTED,
      align: "right",
      mono: true,
    });
    if (index < activityRows.length - 1) {
      ctx.strokeStyle = "rgba(32,33,28,0.07)";
      ctx.beginPath();
      ctx.moveTo(activityX + 24, y + 30);
      ctx.lineTo(activityX + activityW - 24, y + 30);
      ctx.stroke();
    }
  });

  /* ── footer ────────────────────────────────────────────── */
  ctx.strokeStyle = FAINT;
  ctx.beginPath();
  ctx.moveTo(286, 908);
  ctx.lineTo(width - 40, 908);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(292, 934, 3, 0, Math.PI * 2);
  ctx.fillStyle = GREEN;
  ctx.fill();
  text(ctx, "Updated just now", 304, 938, { size: 10, color: MUTED, mono: true });
  text(ctx, "Auto-refresh on", width - 40, 938, {
    size: 10,
    color: MUTED,
    mono: true,
    align: "right",
  });
  rounded(ctx, width - 160, 927, 30, 14, 7);
  ctx.fillStyle = "rgba(32,33,28,0.14)";
  ctx.fill();
  rounded(ctx, width - 148, 929, 12, 10, 5);
  ctx.fillStyle = "#fff";
  ctx.fill();
  text(ctx, "v2.4", width - 178, 938, { size: 9.5, color: MUTED, mono: true, align: "right" });
}

const cache = new Map<string, HTMLCanvasElement>();

/** A sample sized to the target screen: wide for laptops, portrait for phones. */
export function createSampleCanvas(variant: SampleVariant, aspect = SAMPLE_ASPECT): HTMLCanvasElement {
  const safeAspect = Math.min(3, Math.max(0.3, Number.isFinite(aspect) ? aspect : SAMPLE_ASPECT));
  const portrait = safeAspect < 1;
  const width = portrait ? Math.round(1600 * safeAspect) : 1600;
  const height = portrait ? 1600 : 1000;
  const key = `${variant}:${width}x${height}`;
  const cached = cache.get(key);
  if (cached) return cached;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    if (portrait) drawPortraitApp(ctx, width, height, variant === "secondary");
    else drawDashboard(ctx, width, height);
  }
  cache.set(key, canvas);
  return canvas;
}

export type BlurSource = HTMLImageElement | HTMLCanvasElement | HTMLVideoElement;

function sourceSize(source: BlurSource): { width: number; height: number } {
  if (source instanceof HTMLVideoElement) {
    return { width: source.videoWidth || 1600, height: source.videoHeight || 1000 };
  }
  if (source instanceof HTMLImageElement) {
    return { width: source.naturalWidth || 1600, height: source.naturalHeight || 1000 };
  }
  return { width: source.width || 1600, height: source.height || 1000 };
}

/** A soft, tinted snapshot of the current screen for the Screen blur backdrop. */
export function createBlurCanvas(source: BlurSource): HTMLCanvasElement {
  const width = 720;
  const height = 450;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;

  ctx.fillStyle = "#17140f";
  ctx.fillRect(0, 0, width, height);

  const size = sourceSize(source);
  const scale = Math.max(width / size.width, height / size.height) * 1.16;
  const drawWidth = size.width * scale;
  const drawHeight = size.height * scale;
  try {
    ctx.filter = "blur(15px)";
    ctx.drawImage(
      source,
      (width - drawWidth) / 2,
      (height - drawHeight) / 2,
      drawWidth,
      drawHeight,
    );
    ctx.filter = "none";
  } catch {
    ctx.filter = "none";
  }

  ctx.fillStyle = "rgba(16, 14, 10, 0.24)";
  ctx.fillRect(0, 0, width, height);
  const vignette = ctx.createRadialGradient(
    width / 2,
    height / 2,
    40,
    width / 2,
    height / 2,
    width * 0.62,
  );
  vignette.addColorStop(0, "rgba(16,14,10,0)");
  vignette.addColorStop(1, "rgba(16,14,10,0.62)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);

  return canvas;
}
