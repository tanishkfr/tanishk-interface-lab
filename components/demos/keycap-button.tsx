"use client";

import { useState } from "react";
import {
  KeycapButton,
  type KeycapSize,
  type KeycapTone,
} from "@/components/lab/keycap-button/keycap-button";
import "./keycap-button-demo.css";
import type { DemoProps } from "./demo-host";

/**
 * SAMPLE — an invoice composer.
 *
 * One key does the whole job: it sends, shows the work, confirms, and when
 * the pretend mail server is told to fail, it says so and offers a retry.
 * Ctrl/⌘ + Enter presses it from anywhere on the page.
 */

const LINES = [
  { item: "Design sprint · 5 days", amount: 3750 },
  { item: "Prototype build · 3 days", amount: 1980 },
  { item: "Hosting, first quarter", amount: 240 },
];

const TOTAL = LINES.reduce((sum, line) => sum + line.amount, 0);
const money = (value: number) =>
  value.toLocaleString("en-GB", { style: "currency", currency: "GBP" });

function stamp() {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

const TONES: KeycapTone[] = ["acid", "ink", "paper", "coral"];
const SIZES: KeycapSize[] = ["sm", "md", "lg"];

export default function KeycapButtonDemo({ values }: DemoProps) {
  const tone = TONES.includes(values.tone as KeycapTone) ? (values.tone as KeycapTone) : "acid";
  const size = SIZES.includes(values.size as KeycapSize) ? (values.size as KeycapSize) : "md";
  const fail = Boolean(values.fail);
  const duration = Number(values.duration ?? 1400);

  const [sent, setSent] = useState(0);
  const [note, setNote] = useState("Nothing sent yet. Press the key, or ⌘/Ctrl + Enter.");
  const [message, setMessage] = useState(
    "Hi Priya — invoice 0241 is attached. Payment terms are 14 days; shout if anything looks off.",
  );

  const send = async () => {
    setNote("Contacting the mail server…");
    await new Promise((resolve) => window.setTimeout(resolve, duration));
    if (fail) {
      setNote("Couldn’t reach the mail server. Nothing was sent.");
      throw new Error("offline");
    }
    setSent((count) => count + 1);
    setNote(`Sent to billing@northwind.studio at ${stamp()}.`);
  };

  return (
    <div className="dm-kc-root">
      <section className="dm-kc-panel" aria-label="Invoice composer">
        <header className="dm-kc-head">
          <div>
            <p className="dm-kc-eyebrow">Invoice 0241 · Northwind Studio</p>
            <h2 className="dm-kc-title">Send invoice</h2>
          </div>
          <span className="dm-kc-chip" data-sent={sent > 0 ? "true" : undefined}>
            {sent > 0 ? "Sent" : "Draft"}
          </span>
        </header>

        <dl className="dm-kc-meta">
          <div>
            <dt>To</dt>
            <dd>billing@northwind.studio</dd>
          </div>
          <div>
            <dt>Due</dt>
            <dd>1 Jan 2027</dd>
          </div>
        </dl>

        <ul className="dm-kc-lines">
          {LINES.map((line) => (
            <li key={line.item}>
              <span>{line.item}</span>
              <span>{money(line.amount)}</span>
            </li>
          ))}
          <li className="dm-kc-total">
            <span>Total due</span>
            <span>{money(TOTAL)}</span>
          </li>
        </ul>

        <label className="dm-kc-field">
          <span className="dm-kc-eyebrow">Message</span>
          <textarea
            value={message}
            rows={3}
            onChange={(event) => setMessage(event.target.value)}
          />
        </label>

        <div className="dm-kc-foot">
          <KeycapButton
            label="Send invoice"
            workingLabel="Sending"
            doneLabel="Sent"
            errorLabel="Retry"
            tone={tone}
            size={size}
            shortcut="Mod+Enter"
            bindShortcut
            onPress={send}
          />
          <p className="dm-kc-note" role="note">
            {note}
          </p>
        </div>
      </section>
    </div>
  );
}
