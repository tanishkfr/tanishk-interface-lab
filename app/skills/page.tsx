import Link from "next/link";
import { skills } from "@/lib/skills/registry";
import { SITE_URL } from "@/lib/site";
import { CopyButton } from "@/components/shell/copy-button";
import { installPrompt } from "@/lib/skills/registry";
import "../styles/skills.css";

export const metadata = {
  title: "Skills",
  description:
    "Agent skills from the Lab: small, real SKILL.md files that teach an AI agent how to do craft work properly.",
};

export default function Skills() {
  return (
    <div className="v2-wrap section-page sk-page">
      <h1>
        Skills for
        <br />
        <em>your agents.</em>
      </h1>
      <p className="section-lede">
        Short, opinionated instructions that make an AI agent good at one piece of craft work.
        Download one, or take them all. Each is a plain SKILL.md that works with Claude Code and
        any tool that reads skill files.
      </p>
      <div className="sk-actions">
        <a className="lab-button" href="/skills/lab-skills.zip" download>
          Download all {skills.length} skills
        </a>
        <span className="sk-hint">
          Unzip into <code>.claude/skills/</code> in your project.
        </span>
      </div>

      <ol className="sk-list">
        {skills.map((s, i) => (
          <li className="sk-row" key={s.slug}>
            <span className="sk-index" aria-hidden="true">
              {String(i + 1).padStart(2, "0")}
            </span>
            <div className="sk-main">
              <h2>
                <Link href={`/skills/${s.slug}`}>{s.name}</Link>
              </h2>
              <p>{s.tagline}</p>
              <ul className="sk-tags" aria-label="Tags">
                {s.tags.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </div>
            <div className="sk-buttons">
              <a
                className="sk-btn sk-btn--solid"
                href={`/skills/${s.slug}/SKILL.md`}
                download={`${s.slug}.SKILL.md`}
              >
                Download
              </a>
              <CopyButton
                className="sk-btn"
                text={installPrompt(s.slug, SITE_URL)}
                label="Copy prompt"
                title={`Copy a prompt that installs ${s.name}`}
              />
              <Link className="sk-btn" href={`/skills/${s.slug}`}>
                Read
              </Link>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
