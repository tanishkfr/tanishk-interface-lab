/**
 * CATALOG PREVIEW — Focus Stack.
 * The real stack: a row of draft tabs above a pile of cards whose edges peek
 * out behind the selection. Every two seconds the front card slides away and
 * tucks behind the pile, the next one comes forward, and the tabs, depth and
 * shadows follow. CSS only, 6 s, seamless (each card runs the same cycle,
 * offset by a third of the loop).
 */

const LEN = 100 / 3; // one state, as a percentage of the loop
const W = [0, 1, 2].map((k) => ({ s: 20 + k * LEN, e: 20 + k * LEN + LEN * 0.4 }));
const fx = (n: number) => Number(n.toFixed(3));

const SHADOW = "20 20 24";
const ST = {
  F: { t: "translate(0,0) rotate(0deg) scale(1)", sh: `0 3cqw 7cqw -2cqw rgb(${SHADOW} / .3)`, z: 30 },
  M: { t: "translate(0,-10cqw) rotate(0deg) scale(.955)", sh: `0 1.2cqw 3cqw -1cqw rgb(${SHADOW} / .2)`, z: 20 },
  K: { t: "translate(0,-19cqw) rotate(0deg) scale(.91)", sh: `0 .4cqw 1cqw rgb(${SHADOW} / .1)`, z: 10 },
  O: { t: "translate(62%,2cqw) rotate(6deg) scale(1)", sh: `2cqw 6cqw 9cqw -2cqw rgb(${SHADOW} / .34)`, z: 30 },
};
type S = keyof typeof ST;
const frame = (key: S, z?: number) =>
  `transform:${ST[key].t};box-shadow:${ST[key].sh};z-index:${z ?? ST[key].z}`;

function cardKf() {
  const [w1, w2, w3] = W;
  const lift = fx(w1.s + 5.6);
  const EASE_IN = "cubic-bezier(.45,0,.7,.55)";
  const SPRING = "cubic-bezier(.3,1.25,.5,1)";
  return `@keyframes fsv-card{
0%,${fx(w1.s)}%{${frame("F")};animation-timing-function:${EASE_IN}}
${lift}%{${frame("O")};animation-timing-function:step-end}
${fx(lift + 0.01)}%{${frame("O", 10)};animation-timing-function:${SPRING}}
${fx(w1.e)}%,${fx(w2.s)}%{${frame("K")};animation-timing-function:${SPRING}}
${fx(w2.e)}%,${fx(w3.s)}%{${frame("M")};animation-timing-function:${SPRING}}
100%{${frame("F")}}
}`;
}

// Tab k is selected while card k is in front: lilac wash + violet edge.
const ON = "background:#efeafc;border-color:rgb(79 39 224 / .55)";
const OFF = "background:#fff;border-color:rgb(20 20 24 / .1)";

function tabsKf() {
  const [w1, w2, w3] = W;
  const e = (n: number) => `${fx(n)}%`;
  const t0 = `@keyframes fsv-t0{0%,${e(w1.s)}{${ON}}${e(w1.e)},${e(w3.s)}{${OFF}}100%{${ON}}}`;
  const t1 = `@keyframes fsv-t1{0%,${e(w1.s)}{${OFF}}${e(w1.e)},${e(w2.s)}{${ON}}${e(w2.e)},100%{${OFF}}}`;
  const t2 = `@keyframes fsv-t2{0%,${e(w2.s)}{${OFF}}${e(w2.e)},${e(w3.s)}{${ON}}100%{${OFF}}}`;
  return t0 + t1 + t2;
}

const CSS = `
.fsv-root{container-type:inline-size;width:100%;height:100%;overflow:hidden;background:#cad9e8}
.fsv-stage{display:flex;height:100%;flex-direction:column;align-items:center;justify-content:center;font-family:var(--font-lab-sans),system-ui,sans-serif;color:#141418}
.fsv-wrap{width:84cqw}
.fsv-mono{font-family:var(--font-lab-mono),ui-monospace,monospace;letter-spacing:.07em;text-transform:uppercase}
.fsv-tabs{display:flex;gap:1.8cqw}
.fsv-tab{display:flex;flex:1;min-width:0;flex-direction:column;gap:.6cqw;padding:2cqw 2.6cqw;border:1px solid;border-radius:2.8cqw}
.fsv-tab b{font-size:max(9px,3.6cqw);font-weight:600;line-height:1.2;letter-spacing:-.01em;white-space:nowrap}
.fsv-tab span{font-size:max(9px,2.7cqw);line-height:1.2;color:#606068;white-space:nowrap}
.fsv-t0{animation:fsv-t0 6s infinite}.fsv-t1{animation:fsv-t1 6s infinite}.fsv-t2{animation:fsv-t2 6s infinite}
.fsv-pile{position:relative;height:64cqw;margin-top:2cqw}
.fsv-card{position:absolute;left:0;right:0;bottom:0;height:45cqw;overflow:hidden;border:1px solid #252620;border-radius:3.8cqw;background:#fff;transform-origin:50% 100%;animation:fsv-card 6s infinite;will-change:transform}
.fsv-b{animation-delay:-4s}
.fsv-c{animation-delay:-2s}
.fsv-peek{display:flex;height:9.4cqw;align-items:center;justify-content:space-between;gap:2cqw;padding:0 4.4cqw;border-bottom:1px solid rgb(20 20 24 / .08);white-space:nowrap}
.fsv-peek b{font-size:max(9px,3.8cqw);font-weight:650;letter-spacing:-.012em}
.fsv-peek span{font-size:max(9px,2.7cqw);color:#606068}
.fsv-body{padding:3.6cqw 4.4cqw}
.fsv-body p{margin:0;font-size:max(9px,3.9cqw);line-height:1.45;color:#3f3f46}
.fsv-chips{display:flex;gap:1.6cqw;margin-top:3.2cqw}
.fsv-chips span{padding:.9cqw 2.4cqw;border:1px solid rgb(20 20 24 / .1);border-radius:99px;background:#f4f4f2;font-size:max(9px,2.7cqw);color:#5f5f68}
${cardKf()}
${tabsKf()}
.fsv-root, .fsv-root * { animation-play-state: paused; }
[data-inview] .fsv-root, [data-inview] .fsv-root * { animation-play-state: running; }
@media (prefers-reduced-motion: reduce) { .fsv-root *, .fsv-root { animation: none !important; } }
`;

type Draft = { id: string; title: string; tab: string; meta: string; body: string; chips: string[] };

const DRAFTS: Draft[] = [
  {
    id: "a",
    title: "Draft 12",
    tab: "to review",
    meta: "Needs review · 2 comments",
    body: "The public beta moves to April: the setup flow still drops first-time workspaces in two places.",
    chips: ["Product", "Due Apr 4"],
  },
  {
    id: "b",
    title: "Draft 11",
    tab: "in review",
    meta: "In review · 1 comment",
    body: "Setup flow rewritten; the docs now cover the two remaining gaps before the beta opens.",
    chips: ["Docs", "Mar 28"],
  },
  {
    id: "c",
    title: "Draft 10",
    tab: "approved",
    meta: "Approved · archived",
    body: "First full pass of the launch note. Tone agreed with legal; the dates are still open.",
    chips: ["Legal", "Mar 14"],
  },
];

function Card({ d, cls }: { d: Draft; cls: string }) {
  return (
    <div className={`fsv-card ${cls}`}>
      <div className="fsv-peek">
        <b>Q1 launch note · {d.title.toLowerCase()}</b>
        <span className="fsv-mono">{d.meta.split(" · ")[0]}</span>
      </div>
      <div className="fsv-body">
        <p>{d.body}</p>
        <div className="fsv-chips fsv-mono">
          {d.chips.map((c) => (
            <span key={c}>{c}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function FocusStackPreview() {
  const [a, b, c] = DRAFTS;
  return (
    <div className="fsv-root">
      <style>{CSS}</style>
      <div className="fsv-stage">
        <div className="fsv-wrap" aria-hidden="true">
          <div className="fsv-tabs">
            {DRAFTS.map((d, i) => (
              <div key={d.id} className={`fsv-tab fsv-t${i}`}>
                <b>{d.title}</b>
                <span className="fsv-mono">{d.tab}</span>
              </div>
            ))}
          </div>
          <div className="fsv-pile">
            <Card d={c} cls="fsv-c" />
            <Card d={b} cls="fsv-b" />
            <Card d={a} cls="fsv-a" />
          </div>
        </div>
      </div>
    </div>
  );
}
