import type { ReactNode } from "react";

/**
 * A tiny, safe Markdown renderer for the subset SKILL.md files use: headings, paragraphs,
 * ordered/unordered lists, tables, fenced code, blockquotes, and inline code/bold/italic/links.
 * It builds React elements directly (no HTML strings), so nothing is injected.
 */

export type Heading = { id: string; text: string; level: number };

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[`*_]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function inline(text: string, key = "i"): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\*[^*\s][^*]*\*)|(\[[^\]]+\]\([^)\s]+\))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let n = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const t = m[0];
    const k = `${key}-${n++}`;
    if (m[1]) out.push(<code key={k}>{t.slice(1, -1)}</code>);
    else if (m[2]) out.push(<strong key={k}>{inline(t.slice(2, -2), k)}</strong>);
    else if (m[3]) out.push(<em key={k}>{inline(t.slice(1, -1), k)}</em>);
    else {
      const [, label, href] = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(t)!;
      const safe = /^(https?:\/\/|\/|#|mailto:)/.test(href);
      out.push(
        safe ? (
          <a key={k} href={href}>
            {label}
          </a>
        ) : (
          label
        ),
      );
    }
    last = m.index + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const cells = (line: string) =>
  line
    .trim()
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((c) => c.trim());

export function outline(md: string): Heading[] {
  const heads: Heading[] = [];
  let fence = false;
  for (const line of md.split(/\r?\n/)) {
    if (line.startsWith("```")) fence = !fence;
    if (fence) continue;
    const m = /^(#{2,3})\s+(.*)$/.exec(line);
    if (m) heads.push({ id: slugify(m[2]), text: m[2].replace(/[`*]/g, ""), level: m[1].length });
  }
  return heads;
}

export function renderMarkdown(md: string): ReactNode {
  const lines = md.split(/\r?\n/);
  const out: ReactNode[] = [];
  let i = 0;
  let k = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    if (line.startsWith("```")) {
      const lang = line.slice(3).trim();
      const body: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) body.push(lines[i++]);
      i++;
      out.push(
        <figure className="md-code" key={k++}>
          {lang && <figcaption>{lang}</figcaption>}
          <pre tabIndex={0}>
            <code>{body.join("\n")}</code>
          </pre>
        </figure>,
      );
      continue;
    }
    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    if (h) {
      const level = h[1].length;
      const Tag = (`h${Math.min(level + 1, 4)}` as "h2" | "h3" | "h4");
      out.push(
        <Tag key={k++} id={slugify(h[2])}>
          {inline(h[2])}
        </Tag>,
      );
      i++;
      continue;
    }
    if (line.startsWith("|") && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1] ?? "")) {
      const head = cells(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].startsWith("|")) rows.push(cells(lines[i++]));
      out.push(
        <div className="md-table" key={k++} role="region" tabIndex={0} aria-label="Table">
          <table>
            <thead>
              <tr>
                {head.map((c, j) => (
                  <th key={j}>{inline(c)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri}>
                  {r.map((c, j) => (
                    <td key={j}>{inline(c)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }
    if (/^\s*>\s?/.test(line)) {
      const body: string[] = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) body.push(lines[i++].replace(/^\s*>\s?/, ""));
      out.push(<blockquote key={k++}>{inline(body.join(" "))}</blockquote>);
      continue;
    }
    const ol = /^\s*(\d+)\.\s+(.*)$/.exec(line);
    const ul = /^\s*[-*]\s+(.*)$/.exec(line);
    if (ol || ul) {
      const ordered = !!ol;
      const items: string[] = [];
      const start = ol ? Number(ol[1]) : 1;
      while (i < lines.length) {
        const cur = lines[i];
        const mo = /^\s*\d+\.\s+(.*)$/.exec(cur);
        const mu = /^\s*[-*]\s+(.*)$/.exec(cur);
        if (ordered ? mo : mu) items.push((mo ?? mu)![1]);
        else if (/^\s{2,}\S/.test(cur) && items.length) items[items.length - 1] += " " + cur.trim();
        else break;
        i++;
      }
      const Tag = ordered ? "ol" : "ul";
      out.push(
        <Tag key={k++} {...(ordered ? { start } : {})}>
          {items.map((it, j) => (
            <li key={j}>{inline(it, `li${j}`)}</li>
          ))}
        </Tag>,
      );
      continue;
    }
    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,4}\s|```|\s*>|\s*\d+\.\s|\s*[-*]\s|\|)/.test(lines[i])
    )
      para.push(lines[i++]);
    if (!para.length) {
      i++;
      continue;
    }
    out.push(<p key={k++}>{inline(para.join(" "))}</p>);
  }
  return out;
}
