/** Portrait sample screen: the same Meridian product, laid out for a phone or tablet. */

type Palette = {
  bg: string;
  card: string;
  ink: string;
  muted: string;
  line: string;
  hero: string;
  heroInk: string;
  heroMuted: string;
  accent: string;
  chart: string;
  violet: string;
  coral: string;
  chip: string;
};

const LIGHT: Palette = {
  bg: "#f4f1e8",
  card: "#fffdf8",
  ink: "#20211c",
  muted: "rgba(32,33,28,0.58)",
  line: "rgba(32,33,28,0.1)",
  hero: "#20211c",
  heroInk: "#ffffff",
  heroMuted: "rgba(255,255,255,0.58)",
  accent: "#e5e94b",
  chart: "#a9af28",
  violet: "#5834d7",
  coral: "#ff795b",
  chip: "rgba(32,33,28,0.06)",
};

const DARK: Palette = {
  bg: "#14150f",
  card: "#1e2018",
  ink: "#f2f2e7",
  muted: "rgba(242,242,231,0.55)",
  line: "rgba(242,242,231,0.09)",
  hero: "#e5e94b",
  heroInk: "#1c1d16",
  heroMuted: "rgba(28,29,22,0.6)",
  accent: "#e5e94b",
  chart: "#e5e94b",
  violet: "rgba(242,242,231,0.34)",
  coral: "#ff795b",
  chip: "rgba(255,255,255,0.08)",
};

const SANS = '"Inter", "Segoe UI", ui-sans-serif, system-ui, -apple-system, sans-serif';
const MONO = '"IBM Plex Mono", "SFMono-Regular", ui-monospace, monospace';

function roundRect(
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

function text(
  ctx: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  size: number,
  weight: number,
  color: string,
  align: CanvasTextAlign = "left",
  mono = false,
): void {
  ctx.font = `${weight} ${size}px ${mono ? MONO : SANS}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  ctx.fillText(value, x, y);
}

function card(
  ctx: CanvasRenderingContext2D,
  p: Palette,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  ctx.save();
  ctx.shadowColor = "rgba(20,18,13,0.09)";
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 10;
  roundRect(ctx, x, y, width, height, radius);
  ctx.fillStyle = p.card;
  ctx.fill();
  ctx.restore();
  roundRect(ctx, x, y, width, height, radius);
  ctx.strokeStyle = p.line;
  ctx.lineWidth = 1;
  ctx.stroke();
}

function spark(
  ctx: CanvasRenderingContext2D,
  values: number[],
  x: number,
  y: number,
  width: number,
  height: number,
  color: string,
  dotFill: string,
): void {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const points = values.map((value, index) => ({
    x: x + (index / (values.length - 1)) * width,
    y: y + height - ((value - min) / span) * (height - 6) - 3,
  }));

  const gradient = ctx.createLinearGradient(0, y, 0, y + height);
  gradient.addColorStop(0, `${color}55`);
  gradient.addColorStop(1, `${color}00`);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    ctx.bezierCurveTo(
      p1.x + (p2.x - p0.x) / 6,
      p1.y + (p2.y - p0.y) / 6,
      p2.x - (p3.x - p1.x) / 6,
      p2.y - (p3.y - p1.y) / 6,
      p2.x,
      p2.y,
    );
  }
  ctx.lineTo(x + width, y + height);
  ctx.lineTo(x, y + height);
  ctx.closePath();
  ctx.fillStyle = gradient;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    ctx.bezierCurveTo(
      p1.x + (p2.x - p0.x) / 6,
      p1.y + (p2.y - p0.y) / 6,
      p2.x - (p3.x - p1.x) / 6,
      p2.y - (p3.y - p1.y) / 6,
      p2.x,
      p2.y,
    );
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.stroke();

  const last = points[points.length - 1];
  ctx.beginPath();
  ctx.arc(last.x, last.y, 3, 0, Math.PI * 2);
  ctx.fillStyle = dotFill;
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.restore();
}

function icon(
  ctx: CanvasRenderingContext2D,
  kind: "overview" | "pulse" | "reports" | "audience",
  x: number,
  y: number,
  size: number,
  color: string,
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(1.3, size * 0.1);
  ctx.lineCap = "round";
  if (kind === "overview") {
    const cell = size * 0.42;
    const gap = size * 0.16;
    for (const [dx, dy] of [
      [0, 0],
      [cell + gap, 0],
      [0, cell + gap],
      [cell + gap, cell + gap],
    ]) {
      roundRect(ctx, x + dx, y + dy, cell, cell, size * 0.12);
      ctx.fill();
    }
  } else if (kind === "pulse") {
    ctx.beginPath();
    ctx.moveTo(x, y + size * 0.5);
    ctx.lineTo(x + size * 0.25, y + size * 0.5);
    ctx.lineTo(x + size * 0.4, y + size * 0.1);
    ctx.lineTo(x + size * 0.6, y + size * 0.9);
    ctx.lineTo(x + size * 0.75, y + size * 0.5);
    ctx.lineTo(x + size, y + size * 0.5);
    ctx.stroke();
  } else if (kind === "reports") {
    const width = size * 0.24;
    ctx.fillRect(x, y + size * 0.45, width, size * 0.55);
    ctx.fillRect(x + size * 0.38, y + size * 0.22, width, size * 0.78);
    ctx.fillRect(x + size * 0.76, y, width, size);
  } else {
    ctx.beginPath();
    ctx.arc(x + size * 0.32, y + size * 0.3, size * 0.2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + size * 0.72, y + size * 0.36, size * 0.15, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + size * 0.32, y + size * 0.92, size * 0.32, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawPortraitApp(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  dark: boolean,
): void {
  const p = dark ? DARK : LIGHT;
  const u = Math.min(width / 390, height / 820);
  const pad = width * 0.055;
  const contentWidth = width - pad * 2;

  ctx.fillStyle = p.bg;
  ctx.fillRect(0, 0, width, height);

  const glow = ctx.createRadialGradient(width * 0.2, height * 0.12, 10, width * 0.2, height * 0.12, width);
  glow.addColorStop(0, dark ? "rgba(229,233,75,0.1)" : "rgba(255,255,255,0.5)");
  glow.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  /* status bar */
  const statusY = Math.max(u * 22, height * 0.028);
  text(ctx, "9:41", pad, statusY, u * 10, 650, p.ink);
  const signalX = width - pad - u * 46;
  for (let bar = 0; bar < 4; bar++) {
    ctx.fillStyle = p.ink;
    ctx.fillRect(signalX + bar * u * 4, statusY - u * (3 + bar * 2), u * 2.4, u * (4 + bar * 2));
  }
  ctx.strokeStyle = p.ink;
  ctx.lineWidth = Math.max(1.2, u * 1.1);
  ctx.beginPath();
  ctx.arc(width - pad - u * 22, statusY - u * 2, u * 7, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(width - pad - u * 22, statusY - u * 2, u * 3.2, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();
  roundRect(ctx, width - pad - u * 10, statusY - u * 8, u * 18, u * 9, u * 2.5);
  ctx.strokeStyle = p.ink;
  ctx.stroke();

  /* header */
  const titleSize = Math.min(width * 0.105, height * 0.045);
  const headerY = height * 0.085 + titleSize;
  text(ctx, "Overview", pad, headerY, titleSize, 700, p.ink);
  text(
    ctx,
    "Tuesday, 12 December",
    pad,
    headerY + u * 22,
    u * 10.5,
    450,
    p.muted,
  );

  const avatarRadius = u * 17;
  ctx.beginPath();
  ctx.arc(width - pad - avatarRadius, headerY - titleSize * 0.3, avatarRadius, 0, Math.PI * 2);
  ctx.fillStyle = dark ? "#3a3c2c" : "#5834d7";
  ctx.fill();
  text(
    ctx,
    "AK",
    width - pad - avatarRadius,
    headerY - titleSize * 0.3 + u * 4,
    u * 9.5,
    600,
    "#ffffff",
    "center",
  );

  /* hero card */
  const heroY = height * 0.145;
  const heroH = height * 0.19;
  const heroRadius = u * 18;
  ctx.save();
  ctx.shadowColor = "rgba(20,18,13,0.2)";
  ctx.shadowBlur = 30;
  ctx.shadowOffsetY = 12;
  roundRect(ctx, pad, heroY, contentWidth, heroH, heroRadius);
  ctx.fillStyle = p.hero;
  ctx.fill();
  ctx.restore();

  const heroPad = u * 17;
  text(ctx, "NET REVENUE", pad + heroPad, heroY + u * 24, u * 8.5, 500, p.heroMuted, "left", true);
  text(ctx, "$128,420", pad + heroPad, heroY + u * 64, u * 30, 700, p.heroInk);

  const chipWidth = u * 62;
  const chipHeight = u * 20;
  const chipY = heroY + heroH - u * 34;
  roundRect(ctx, pad + heroPad, chipY, chipWidth, chipHeight, chipHeight / 2);
  ctx.fillStyle = dark ? "rgba(28,29,22,0.14)" : "rgba(229,233,75,0.92)";
  ctx.fill();
  text(
    ctx,
    "↑ 12.4%",
    pad + heroPad + chipWidth / 2,
    chipY + u * 13,
    u * 8.5,
    600,
    p.heroInk,
    "center",
    true,
  );
  text(
    ctx,
    "vs last period",
    pad + heroPad + chipWidth + u * 10,
    chipY + u * 13,
    u * 8.5,
    450,
    p.heroMuted,
  );

  spark(
    ctx,
    [38, 44, 41, 50, 47, 58, 55, 66, 63, 74, 81, 78, 88, 94],
    pad + contentWidth * 0.55,
    heroY + heroH * 0.4,
    contentWidth * 0.38,
    heroH * 0.34,
    p.accent,
    p.hero,
  );

  /* quick stats */
  const statsY = height * 0.355;
  const statsH = height * 0.092;
  const statGap = u * 11;
  const statWidth = (contentWidth - statGap) / 2;
  const stats = [
    { label: "ACCOUNTS", value: "3,204", delta: "↑ 8.1%", tone: p.chart },
    { label: "CONVERSION", value: "4.62%", delta: "↓ 0.3%", tone: p.coral },
  ];
  stats.forEach((stat, index) => {
    const x = pad + index * (statWidth + statGap);
    card(ctx, p, x, statsY, statWidth, statsH, u * 14);
    text(ctx, stat.label, x + u * 13, statsY + u * 19, u * 7.5, 500, p.muted, "left", true);
    text(ctx, stat.value, x + u * 13, statsY + u * 47, u * 20, 700, p.ink);
    text(ctx, stat.delta, x + u * 13, statsY + u * 65, u * 8.5, 600, stat.tone, "left", true);
    spark(
      ctx,
      [30, 34, 32, 38, 41, 39, 46, 49, 47, 55, 58, 62],
      x + statWidth * 0.55,
      statsY + statsH * 0.34,
      statWidth * 0.36,
      statsH * 0.38,
      stat.tone,
      p.card,
    );
  });

  /* chart */
  const chartY = height * 0.465;
  const chartH = height * 0.225;
  card(ctx, p, pad, chartY, contentWidth, chartH, u * 16);
  text(ctx, "Revenue", pad + u * 17, chartY + u * 27, u * 15, 650, p.ink);
  text(
    ctx,
    "Last 12 months",
    pad + u * 17,
    chartY + u * 44,
    u * 8.5,
    450,
    p.muted,
  );

  const plotX = pad + u * 18;
  const plotY = chartY + chartH * 0.31;
  const plotW = contentWidth - u * 36;
  const plotH = chartH * 0.48;
  const values = [42, 47, 44, 58, 55, 66, 71, 68, 82, 88, 84, 97];
  const previous = [30, 34, 37, 36, 43, 45, 52, 55, 53, 61, 66, 72];
  for (let row = 1; row <= 3; row++) {
    ctx.strokeStyle = p.line;
    ctx.setLineDash([3, 5]);
    ctx.beginPath();
    ctx.moveTo(plotX, plotY + (plotH / 4) * row);
    ctx.lineTo(plotX + plotW, plotY + (plotH / 4) * row);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  const points = (data: number[]) =>
    data.map((value, index) => ({
      x: plotX + (index / (data.length - 1)) * plotW,
      y: plotY + plotH - (value / 120) * plotH,
    }));
  const currentPoints = points(values);
  const previousPoints = points(previous);
  const line = (data: { x: number; y: number }[]) => {
    ctx.beginPath();
    ctx.moveTo(data[0].x, data[0].y);
    for (let i = 0; i < data.length - 1; i++) {
      const p0 = data[i - 1] ?? data[i];
      const p1 = data[i];
      const p2 = data[i + 1];
      const p3 = data[i + 2] ?? p2;
      ctx.bezierCurveTo(
        p1.x + (p2.x - p0.x) / 6,
        p1.y + (p2.y - p0.y) / 6,
        p2.x - (p3.x - p1.x) / 6,
        p2.y - (p3.y - p1.y) / 6,
        p2.x,
        p2.y,
      );
    }
  };

  line(previousPoints);
  ctx.strokeStyle = p.violet;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  const fill = ctx.createLinearGradient(0, plotY, 0, plotY + plotH);
  fill.addColorStop(0, `${p.chart}44`);
  fill.addColorStop(1, `${p.chart}00`);
  line(currentPoints);
  ctx.lineTo(plotX + plotW, plotY + plotH);
  ctx.lineTo(plotX, plotY + plotH);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();

  line(currentPoints);
  ctx.strokeStyle = p.chart;
  ctx.lineWidth = 2.2;
  ctx.lineJoin = "round";
  ctx.stroke();

  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  months.forEach((month, index) => {
    if (index % 2 !== 0) return;
    text(
      ctx,
      month,
      plotX + (index / (months.length - 1)) * plotW,
      chartY + chartH - u * 8,
      u * 7.5,
      450,
      p.muted,
      "center",
      true,
    );
  });

  /* activity */
  const activityY = height * 0.7;
  const activityH = height * 0.19;
  card(ctx, p, pad, activityY, contentWidth, activityH, u * 16);
  text(ctx, "Activity", pad + u * 17, activityY + u * 26, u * 14, 650, p.ink);
  text(
    ctx,
    "View all",
    pad + contentWidth - u * 17,
    activityY + u * 26,
    u * 8.5,
    500,
    p.violet,
    "right",
  );

  const rows = [
    { initials: "MC", name: "Mira Chen", action: "set up a session replay", time: "2m", tone: p.accent },
    { initials: "JB", name: "Jon Bell", action: "invited 3 teammates", time: "18m", tone: p.chip },
    { initials: "AO", name: "Ada Okafor", action: "shipped Pricing v2", time: "1h", tone: p.coral },
  ];
  rows.forEach((row, index) => {
    const y = activityY + activityH * 0.35 + index * activityH * 0.2;
    ctx.beginPath();
    ctx.arc(pad + u * 28, y, u * 12, 0, Math.PI * 2);
    ctx.fillStyle = row.tone;
    ctx.fill();
    text(
      ctx,
      row.initials,
      pad + u * 28,
      y + u * 3,
      u * 7,
      700,
      dark && index === 0 ? "#1c1d16" : p.ink,
      "center",
    );
    text(ctx, row.name, pad + u * 48, y - u * 1, u * 9.5, 600, p.ink);
    text(ctx, row.action, pad + u * 48, y + u * 12, u * 8, 450, p.muted);
    text(
      ctx,
      row.time,
      pad + contentWidth - u * 17,
      y + u * 3,
      u * 7.5,
      450,
      p.muted,
      "right",
      true,
    );
    if (index < rows.length - 1) {
      ctx.strokeStyle = p.line;
      ctx.beginPath();
      ctx.moveTo(pad + u * 48, y + activityH * 0.1);
      ctx.lineTo(pad + contentWidth - u * 17, y + activityH * 0.1);
      ctx.stroke();
    }
  });

  /* bottom navigation */
  const navY = height * 0.915;
  const navH = height * 0.06;
  card(ctx, p, pad, navY, contentWidth, navH, navH / 2);
  const items: { icon: "overview" | "pulse" | "reports" | "audience"; label: string }[] = [
    { icon: "overview", label: "Overview" },
    { icon: "pulse", label: "Pulse" },
    { icon: "reports", label: "Reports" },
    { icon: "audience", label: "You" },
  ];
  items.forEach((item, index) => {
    const centerX = pad + (contentWidth / items.length) * (index + 0.5);
    const active = index === 0;
    const iconSize = u * 14;
    icon(
      ctx,
      item.icon,
      centerX - iconSize / 2,
      navY + navH * 0.26,
      iconSize,
      active ? p.ink : p.muted,
    );
    text(
      ctx,
      item.label,
      centerX,
      navY + navH * 0.78,
      u * 7,
      active ? 600 : 450,
      active ? p.ink : p.muted,
      "center",
    );
  });
}
