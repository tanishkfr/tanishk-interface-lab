import Link from "next/link";
import Image from "next/image";
import { CodeBlock } from "@/components/shell/code-block";
import { readExperimentFile } from "@/lib/registry/build";
import {
  experimentCount,
  experiments,
  getExperiment,
} from "@/lib/registry/experiments";
import { SITE_URL } from "@/lib/site";

export const metadata = {
  title: "How it's built",
  description:
    "The component system behind LAB/: one registry, a shadcn install contract, shared prop conventions, and accessibility notes.",
};

function required(slug: string) {
  const experiment = getExperiment(slug);
  if (!experiment) throw new Error(`Unknown experiment: ${slug}`);
  return experiment;
}

/**
 * Read a real excerpt from a shipped source file at build time. If the
 * markers move, the build fails instead of showing stale code.
 */
function excerpt(source: string, start: string, end: string) {
  const from = source.indexOf(start);
  const to = from === -1 ? -1 : source.indexOf(end, from);
  if (from === -1 || to === -1) {
    throw new Error(`Source excerpt not found: ${start.slice(0, 40)}`);
  }
  return source.slice(from, to + end.length);
}

const scrubSource = readExperimentFile(
  "components/lab/scrub-number/scrub-number.tsx",
);
const reviewSource = readExperimentFile(
  "components/lab/agent-review/agent-review.tsx",
);

const propsExample = excerpt(
  scrubSource,
  "export type ScrubNumberProps = {",
  "};",
);

// Only the shared left indent is removed; the lines are otherwise as written.
const noteExample = excerpt(
  reviewSource,
  '            <ul className="ar-diff"',
  "            </ul>",
).replace(/^ {12}/gm, "");

const reviewNote = required("agent-review").accessibility[0];

const flow = ["agent-review", "inline-diff", "trace-trail"].map(required);

const flowLines: Record<string, string> = {
  "agent-review": "Proposed change, diff, evidence and a decision.",
  "inline-diff": "A changed sentence, with the word-level revision in place.",
  "trace-trail": "The steps behind a result, collapsed to one line.",
};

const twoFileCount = experiments.filter(
  (experiment) => experiment.files.length === 2,
).length;
const extraFileCount = experimentCount - twoFileCount;

export default function HowItsBuiltPage() {
  return (
    <div className="v2-wrap section-page">
      <h1>How it&apos;s built</h1>
      <p className="section-lede">
        The components are one set, not {experimentCount} separate projects.
        This page is about the system around them: how one installs, how the
        props are shaped, and what the accessibility notes cover.
      </p>

      <div className="prose-block hib-body">
        <section className="hib-section" aria-labelledby="hib-set">
          <h2 id="hib-set">One set, one record</h2>
          <p>
            Every component has one record in{" "}
            <code>lib/registry/experiments.ts</code>. The record holds its name,
            files, preview controls, props, accessibility notes and usage
            example. The catalog, the component page and the registry endpoint
            all read that record. I do not keep a second copy for the docs.
          </p>
          <p>
            So listing, previewing, documenting and installing all come from the same facts. Each component still solves one interaction problem. The About page calls them
            behaviours, not kitchen-sink components with eleven modes.
          </p>
          <p>
            The install notes assume a React project that already has a{" "}
            <code>components.json</code>.
          </p>
          <p className="hib-todo">
            TODO (Tanishk): Why I built these as one shared set, and who they are for beyond a React project with a components.json.
          </p>
        </section>

        <section className="hib-section" aria-labelledby="hib-install">
          <h2 id="hib-install">What installing one gets you</h2>
          <p>
            Every component is published as a shadcn-compatible registry item.
            The command is the same for all of them, with the slug changed:
          </p>
          <p className="hib-command">
            <code>
              npx shadcn@latest add {SITE_URL}/r/&lt;slug&gt;.json
            </code>
          </p>
          <p>
            <code>/r/&lt;slug&gt;.json</code> serves the shipped source, not a
            copy. The builder reads each file from disk and refuses any file
            that imports through the Lab alias <code>@/</code>, so an installed
            folder stays portable.
          </p>
          <p>
            The item declares <code>registry:component</code>, its files and its
            npm dependencies. None of the {experimentCount} records declares a
            dependency today. The shadcn CLI writes the files into{" "}
            <code>components/lab/&lt;slug&gt;/</code> and installs packages when
            an item asks for them.
          </p>
          <p>
            What is shared is the contract, not code. {twoFileCount} items are a
            component plus its stylesheet. {extraFileCount} also carry a logic
            file. Every folder uses relative imports and scoped CSS. Nothing
            reads the Lab&apos;s tokens or state, so a component can land in a
            codebase that has never seen this site.
          </p>
          <p>
            The README also shows how to register the registry once in{" "}
            <code>components.json</code> under <code>@lab</code>.
          </p>
        </section>

        <section className="hib-section" aria-labelledby="hib-props">
          <h2 id="hib-props">How the props are shaped</h2>
          <p>
            Each component folder declares a <code>*Props</code> type next to
            the component. Most export it, and that type is the public API.
          </p>
          <p>
            Callbacks start with <code>on</code>. Components that can be
            controlled take a value and its matching callback:{" "}
            <code>value</code> with <code>onChange</code> or{" "}
            <code>onValueChange</code>, <code>open</code> with{" "}
            <code>onOpenChange</code>, <code>decision</code> with{" "}
            <code>onDecision</code>. Leave the value prop out and the component
            keeps its own state. Options are optional and defaulted in the
            destructure. Most components also accept a <code>className</code>{" "}
            for host layout.
          </p>
          <p>
            Scrub Number is a small example. A required value, a required change
            callback and a label. The bounds and the increment are optional.
          </p>
          <CodeBlock
            code={propsExample}
            lang="tsx"
            title="components/lab/scrub-number/scrub-number.tsx, lines 4-11"
          />
          <p>
            The registry record lists the same props as name, type, default and
            note; the component page renders that table.
          </p>
        </section>

        <section className="hib-section" aria-labelledby="hib-a11y">
          <h2 id="hib-a11y">Accessibility is written down</h2>
          <p>
            Every record has an <code>accessibility</code> array, and every
            component page prints it under Accessibility. The notes cover
            keyboard paths, focus, how a decision is announced, and what stays
            readable without colour.
          </p>
          <p>
            The README&apos;s rules agree: motion is an enhancement, colour is
            never the only signal, and render loops pause offscreen, in a hidden
            tab and under reduced motion.
          </p>
          <p>
            Here is one note next to the code that does it. The first note for{" "}
            <Link href="/experiments/agent-review">Agent Review Surface</Link>{" "}
            says the diff is a real list with screen-reader prefixes, not colour
            alone:
          </p>
          <blockquote className="hib-note">
            <p>{reviewNote}</p>
            <cite>lib/registry/experiments.ts, Agent Review Surface</cite>
          </blockquote>
          <p>
            The source matches. The diff is a <code>ul</code> of <code>li</code>{" "}
            rows, and the added and removed rows carry <code>sr-only</code>{" "}
            words before the text:
          </p>
          <CodeBlock
            code={noteExample}
            lang="tsx"
            title="components/lab/agent-review/agent-review.tsx, lines 212-236"
          />
          
        </section>

        <section className="hib-section" aria-labelledby="hib-flow">
          <h2 id="hib-flow">Three that fit one flow</h2>
          <p>
            Agent Review Surface is one step in a review. Its registry record
            names two neighbours in <code>pairsWith</code>: Inline Diff Text and
            Trace Trail.
          </p>
          <p>
            A change arrives with its files and evidence. The sentence-level
            revision can sit in place. The steps that produced it stay one line
            away. The registry links all three, though each lives in its own folder.
          </p>
          <ul className="hib-flow">
            {flow.map((item) => (
              <li key={item.slug}>
                <Link href={`/experiments/${item.slug}`}>
                  <Image
                    src={`/previews/components/${item.slug}.jpg`}
                    alt={`${item.name} preview`}
                    width={960}
                    height={600}
                    sizes="(max-width: 46rem) 90vw, 30vw"
                    loading="lazy"
                  />
                  <span className="hib-flow-copy">
                    <strong>{item.name}</strong>
                    <small>{item.category}</small>
                    <span>{flowLines[item.slug]}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <p>
            Every install command, prop table and source file is in{" "}
            <Link href="/components">Components</Link>.
          </p>
        </section>
      </div>
    </div>
  );
}
