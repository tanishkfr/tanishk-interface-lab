"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { Icon } from "@/components/playground/icons";
import { PASTEL } from "@/components/playground/artwork";

export type NavItem = { key: string; href: string; name: string; note: string; image?: string; tag?: string };
export type NavSection = {
  href: string;
  label: string;
  unit: string;
  count: number;
  tint: string;
  items?: NavItem[];
};

function isActive(pathname: string, href: string) {
  if (pathname === href) return true;
  if (href === "/components") return pathname.startsWith("/experiments/");
  return pathname.startsWith(href + "/");
}

/** The masthead as a specimen label: numbered cells, counts, a ruler that
    follows the pointer, and live previews dropping from Experiments and Tools. */
export function SiteNav({ sections }: { sections: NavSection[] }) {
  const pathname = usePathname();
  const [menu, setMenu] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const [mark, setMark] = useState<{ left: number; width: number } | null>(null);
  const [seenPath, setSeenPath] = useState(pathname);
  if (seenPath !== pathname) {
    setSeenPath(pathname);
    setMenu(false);
    setHover(null);
  }
  const grid = useRef<HTMLDivElement>(null);
  const cells = useRef<(HTMLElement | null)[]>([]);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const activeIndex = sections.findIndex((s) => isActive(pathname, s.href));
  const shown = hover ?? (activeIndex >= 0 ? activeIndex : null);

  const measure = useCallback(() => {
    const el = shown === null ? null : cells.current[shown];
    const base = grid.current?.getBoundingClientRect().left ?? 0;
    const r = el?.getBoundingClientRect();
    // +1: the next cell's 1px left border reads as part of this cell's dark box
    setMark(r ? { left: r.left - base, width: r.width + 1 } : null);
  }, [shown]);
  useEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    // Fonts, the scrollbar and the splash hand-off all change cell widths after
    // first paint; re-measure whenever the grid or the cell itself resizes.
    const ro = new ResizeObserver(measure);
    if (grid.current) ro.observe(grid.current);
    const el = shown === null ? null : cells.current[shown];
    if (el) ro.observe(el);
    document.fonts?.ready.then(measure);
    return () => {
      window.removeEventListener("resize", measure);
      ro.disconnect();
    };
  }, [measure, shown]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && (setHover(null), setMenu(false));
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);

  const enter = (i: number) => {
    clearTimeout(closeTimer.current);
    setHover(i);
  };
  const leave = () => {
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setHover(null), 140);
  };
  const open = hover !== null && sections[hover]?.items ? sections[hover] : null;

  return (
    <header className="v2-header sn" onMouseLeave={leave}>
      <div className="sn-grid" ref={grid} role="presentation">
        <Link href="/" className="sn-cell sn-brand" aria-label="LAB home" onClick={() => setMenu(false)} onMouseEnter={() => setHover(null)}>
          <span className="sn-micro">Lab / Index</span>
          <span className="v2-logo sn-logo">LAB<span>/</span></span>
        </Link>
        <button className="sn-toggle" aria-expanded={menu} aria-controls="primary-navigation" aria-label={menu ? "Close navigation" : "Open navigation"} onClick={() => setMenu(!menu)}>
          <Icon name={menu ? "close" : "list"} />
        </button>
        <nav id="primary-navigation" aria-label="Primary" className={menu ? "sn-links is-open" : "sn-links"}>
          {sections.map((s, i) => (
            <Link
              key={s.href}
              href={s.href}
              ref={(el) => { cells.current[i] = el; }}
              className="sn-cell sn-link"
              style={{ "--tint": s.tint } as CSSProperties}
              aria-current={isActive(pathname, s.href) ? "page" : undefined}
              onMouseEnter={() => enter(i)}
              onFocus={() => enter(i)}
              onBlur={leave}
              onClick={() => setMenu(false)}
            >
              <span className="sn-micro"><b>{String(i + 1).padStart(2, "0")}</b><i aria-hidden="true">↗</i></span>
              <span className="sn-name">{s.label}</span>
              <span className="sn-micro sn-count">{s.count} {s.unit}</span>
            </Link>
          ))}
        </nav>
        <a href="https://tanishk.me" target="_blank" rel="noreferrer" className="sn-cell sn-index" aria-label="Portfolio, tanishk.me (opens in a new tab)" onMouseEnter={() => setHover(null)}>
          <span className="sn-micro" aria-hidden="true">The maker</span>
          <span className="sn-name sn-swap" aria-hidden="true">
            <span className="sn-swap-a">Portfolio <i>↗</i></span>
            <span className="sn-swap-b">tanishk.me <i>↗</i></span>
          </span>
        </a>
      </div>
      <div className="sn-ruler" aria-hidden="true">
        {mark && <span className="sn-mark" style={{ transform: `translateX(${mark.left}px)`, width: mark.width }} />}
      </div>
      {open && (
        <div className="sn-drop" style={{ "--tint": open.tint } as CSSProperties} onMouseEnter={() => enter(hover!)} onMouseLeave={leave}>
          <div className="sn-drop-head">
            <span className="sn-micro">{open.label} · {open.count}</span>
            <Link href={open.href} className="sn-micro sn-all">See all {open.count} ↗</Link>
          </div>
          <ul className={open.items!.some((it) => it.image) ? "" : "is-text"} style={{ "--cols": open.items!.some((it) => it.image) ? Math.min(6, open.items!.length) : 4 } as CSSProperties}>
            {open.items!.map((it, n) => (
              <li key={it.key}>
                <Link href={it.href} onClick={() => setHover(null)}>
                  {it.image ? (
                    <span className="sn-thumb" style={{ background: PASTEL[it.key] ?? "#eee" }}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={it.image} alt="" loading="lazy" width="320" height="200" />
                    </span>
                  ) : (
                    <span className="sn-tile">
                      <span className="sn-micro"><b>{String(n + 1).padStart(2, "0")}</b><i>{it.tag}</i></span>
                      <span className="sn-tile-name">{it.name}</span>
                    </span>
                  )}
                  {it.image && <strong>{it.name}</strong>}
                  <small>{it.note}</small>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </header>
  );
}
