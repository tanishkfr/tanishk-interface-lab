export type Step = { title: string; detail: string; weight: number };
export type Scenario = {
  id: string;
  label: string;
  question: string;
  status: string[];
  steps: Step[];
  answer: string;
};

export const SCENARIOS: Scenario[] = [
  {
    id: "train",
    label: "Train trip",
    question: "Night train to Vienna, or fly?",
    status: [
      "Reading the question…",
      "Comparing three routes…",
      "Checking the timetable…",
      "Weighing the cost…",
    ],
    steps: [
      { title: "Read the question", detail: "Paris to Vienna, two people, any night", weight: 0.45 },
      { title: "Compared three routes", detail: "Nightjet, TGV and Railjet, a morning flight", weight: 0.7 },
      { title: "Checked the timetable", detail: "Paris Est 19:58, Wien Hbf 9:50", weight: 0.95 },
      { title: "Weighed the cost", detail: "€129 couchette against flights and a hotel", weight: 0.6 },
    ],
    answer:
      "Take the Nightjet: Paris Est 19:58, Wien Hbf 9:50. A couchette for two is €129, less than a hotel night. Flying is only about an hour faster, door to door.",
  },
  {
    id: "review",
    label: "Code review",
    question: "Is this migration safe to run in production?",
    status: [
      "Reading the diff…",
      "Tracing the callers…",
      "Checking the lock behaviour…",
      "Drafting the verdict…",
    ],
    steps: [
      { title: "Read the migration", detail: "Adds a NOT NULL column with a default to orders", weight: 0.5 },
      { title: "Traced the callers", detail: "Seven writers, two of them batch jobs", weight: 0.8 },
      { title: "Checked the lock", detail: "Table rewrite on Postgres 12, none on 14", weight: 1 },
      { title: "Drafted the verdict", detail: "Safe on 14; split into two steps on 12", weight: 0.55 },
    ],
    answer:
      "Safe on Postgres 14, which adds the default without rewriting the table. On 12 it would lock orders for the whole rewrite, so add the column nullable first and backfill in batches.",
  },
  {
    id: "recipe",
    label: "Recipe",
    question: "Can I make this dough without a stand mixer?",
    status: [
      "Reading the recipe…",
      "Estimating the kneading…",
      "Checking the hydration…",
      "Writing the steps…",
    ],
    steps: [
      { title: "Read the recipe", detail: "75% hydration, 500 g flour, 10 minutes of machine kneading", weight: 0.5 },
      { title: "Estimated the kneading", detail: "About 12 minutes by hand, or three folds", weight: 0.75 },
      { title: "Checked the hydration", detail: "Wet dough favours stretch and fold over kneading", weight: 0.9 },
      { title: "Wrote the steps", detail: "Four folds, 30 minutes apart", weight: 0.4 },
    ],
    answer:
      "Yes. At this hydration stretch and fold works better than kneading. Do four folds, thirty minutes apart, and the gluten will be as strong as the mixer would make it.",
  },
];
