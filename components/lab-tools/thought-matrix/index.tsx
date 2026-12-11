"use client";
import { useState } from "react";
import {
  LabFrame,
  Group,
  Segmented,
  Slider,
  ColorField,
  Button,
  CodeTabs,
  useReducedMotion,
} from "@/components/lab-kit";
import { ThoughtMatrix } from "./thought-matrix";
import { SCENARIOS } from "./scenarios";

const USAGE = `import { ThoughtMatrix } from "./thought-matrix";

<ThoughtMatrix
  scenario={{
    id: "train",
    label: "Train trip",
    question: "Night train to Vienna, or fly?",
    status: ["Reading the question…", "Checking the timetable…"],
    steps: [
      { title: "Read the question", detail: "Paris to Vienna, two people", weight: 0.5 },
      { title: "Checked the timetable", detail: "Paris Est 19:58, Wien Hbf 9:50", weight: 0.9 },
    ],
    answer: "Take the Nightjet.",
  }}
  speed={1}
  cell={4}
  accent="#e8622a"
/>`;

const PROPS = `scenario   { question, status[], steps[{title,detail,weight 0..1}], answer }
speed      1 = a three second think; 2 = twice as fast
cell       matrix pitch in px (3-6 reads best)
accent     colour of the leading edge and the hovered step
ink        colour of the lit dots and text
reduced    true skips every animation (prefers-reduced-motion is honoured automatically)
startDone  render the finished, collapsed state immediately`;

export default function Piece() {
  const reducedOS = useReducedMotion();
  const [sid, setSid] = useState(SCENARIOS[0].id);
  const [speed, setSpeed] = useState(1);
  const [cell, setCell] = useState(4);
  const [accent, setAccent] = useState("#e8622a");
  const [run, setRun] = useState(0);
  const scenario = SCENARIOS.find((s) => s.id === sid) ?? SCENARIOS[0];
  return (
    <LabFrame
      slug="thought-matrix"
      stageTone="light"
      stage={
        <div className="tm-stage">
          <ThoughtMatrix
            key={`${sid}-${run}-${speed}`}
            scenario={scenario}
            speed={speed}
            cell={cell}
            accent={accent}
            reduced={reducedOS}
          />
        </div>
      }
      panel={
        <>
          <Group title="Scenario">
            <Segmented
              label="Conversation"
              value={sid}
              options={SCENARIOS.map((s) => ({ value: s.id, label: s.label }))}
              onChange={(v) => {
                setSid(v);
                setRun((r) => r + 1);
              }}
            />
            <Button variant="primary" onClick={() => setRun((r) => r + 1)}>
              Replay
            </Button>
          </Group>
          <Group title="Feel">
            <Slider label="Speed" value={speed} min={0.5} max={3} step={0.25} unit="×" onChange={setSpeed} />
            <Slider label="Dot pitch" value={cell} min={3} max={6} step={1} unit="px" onChange={setCell} />
            <ColorField label="Accent" value={accent} onChange={setAccent} />
          </Group>
          <Group title="Use it">
            <CodeTabs
              tabs={[
                { id: "usage", label: "Usage", code: USAGE },
                { id: "props", label: "Props", code: PROPS },
              ]}
            />
          </Group>
        </>
      }
    />
  );
}
