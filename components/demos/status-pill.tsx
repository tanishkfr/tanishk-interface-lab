"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  StatusPill,
  type StatusPillState,
  type StatusPillTone,
} from "@/components/lab/status-pill/status-pill";
import "./status-pill-demo.css";
import type { DemoProps } from "./demo-host";

/**
 * SAMPLE — a document editor header.
 *
 * Typing starts a debounced save. The pill walks idle → working (ring) →
 * done (padlock) on its own; with "Simulate offline" on, the same save
 * fails and the pill offers Retry. The event log underneath records what
 * the pill was asked to show, with a local clock.
 */

const DRAFT = `Launch notes — Q3

Kestrel 2.4 ships on the 14th. The headline change is the new sync engine: edits made offline are now merged field by field instead of overwriting the whole document.

Open questions
· Do we keep the legacy export for one more release?
· Who owns the rollback runbook while Priya is out?`;

const DEBOUNCE_MS = 450;
const TICK_MS = 60;

const LABELS = {
  idle: "Edited",
  working: "Saving…",
  done: "Saved",
  error: "Sync failed · Retry",
} as const;

type LogLine = { id: number; text: string; at: string };

function stamp() {
  return new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export default function StatusPillDemo({ values }: DemoProps) {
  const tone = (["ink", "paper", "acid"].includes(String(values.tone))
    ? String(values.tone)
    : "ink") as StatusPillTone;
  const offline = Boolean(values.offline);
  const delay = Number(values.delay ?? 1400);

  const [text, setText] = useState(DRAFT);
  const [state, setState] = useState<StatusPillState>("done");
  const [progress, setProgress] = useState(0);
  const [log, setLog] = useState<LogLine[]>([
    { id: 0, text: "Opened from the cloud copy", at: "start" },
  ]);

  const debounceRef = useRef<number | null>(null);
  const tickRef = useRef<number | null>(null);
  const idRef = useRef(1);
  const offlineRef = useRef(offline);
  const delayRef = useRef(delay);

  useEffect(() => {
    offlineRef.current = offline;
    delayRef.current = delay;
  });

  const clearTimers = useCallback(() => {
    if (debounceRef.current !== null) window.clearTimeout(debounceRef.current);
    if (tickRef.current !== null) window.clearInterval(tickRef.current);
    debounceRef.current = null;
    tickRef.current = null;
  }, []);

  const record = useCallback((line: string) => {
    setLog((current) =>
      [{ id: idRef.current++, text: line, at: stamp() }, ...current].slice(0, 4),
    );
  }, []);

  const save = useCallback(() => {
    clearTimers();
    setState("working");
    setProgress(0);
    const total = Math.max(300, delayRef.current);
    const started = performance.now();
    tickRef.current = window.setInterval(() => {
      const elapsed = performance.now() - started;
      if (elapsed < total) {
        /* Never reach 100% before the work is actually finished. */
        setProgress(Math.min(0.96, elapsed / total));
        return;
      }
      if (tickRef.current !== null) window.clearInterval(tickRef.current);
      tickRef.current = null;
      if (offlineRef.current) {
        setState("error");
        record("Sync failed — no connection");
      } else {
        setProgress(1);
        setState("done");
        record("Saved to the cloud");
      }
    }, TICK_MS);
  }, [clearTimers, record]);

  const onType = (value: string) => {
    setText(value);
    clearTimers();
    setState("idle");
    debounceRef.current = window.setTimeout(save, DEBOUNCE_MS);
  };

  useEffect(() => clearTimers, [clearTimers]);

  const words = text.trim() ? text.trim().split(/\s+/).length : 0;

  return (
    <div className="dm-sp-root">
      <section className="dm-sp-doc" aria-label="Document editor">
        <header className="dm-sp-head">
          <div className="dm-sp-crumbs">
            <span className="dm-sp-eyebrow">Kestrel · Docs / Notes</span>
            <h2 className="dm-sp-title">Launch notes — Q3</h2>
          </div>
          <StatusPill
            state={state}
            labels={LABELS}
            progress={progress}
            showPercent
            tone={tone}
            onClick={save}
          />
        </header>

        <div className="dm-sp-body">
          <label className="dm-sp-sr" htmlFor="dm-sp-editor">
            Document body
          </label>
          <textarea
            id="dm-sp-editor"
            className="dm-sp-editor"
            value={text}
            spellCheck={false}
            onChange={(event) => onType(event.target.value)}
          />
        </div>

        <footer className="dm-sp-foot">
          <span>{words} words</span>
          <span
            className="dm-sp-net"
            data-offline={offline ? "" : undefined}
          >
            <span aria-hidden="true" className="dm-sp-net-dot" />
            {offline ? "Offline — saves will fail" : "Online"}
          </span>
        </footer>
      </section>

      <ol className="dm-sp-log" aria-label="What the pill was asked to show">
        {log.map((line) => (
          <li key={line.id}>
            <span className="dm-sp-log-at">{line.at}</span>
            {line.text}
          </li>
        ))}
      </ol>

      <p className="dm-sp-hint">
        Type to start a save. Turn on offline to watch it fail, then Tab to the
        pill and press Enter to retry.
      </p>
    </div>
  );
}
