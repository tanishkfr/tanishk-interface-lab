import Link from "next/link";
import { notFound } from "next/navigation";
import {
  skills,
  skillBySlug,
  readSkill,
  parseSkill,
  installPrompt,
} from "@/lib/skills/registry";
import { SITE_URL } from "@/lib/site";
import { CopyButton } from "@/components/shell/copy-button";
import "../../styles/skills.css";

export function generateStaticParams() {
  return skills.map((s) => ({ slug: s.slug }));
}

export async function generateMetadata({ params }: PageProps<"/skills/[slug]">) {
  const { slug } = await params;
  const s = skillBySlug(slug);
  return s ? { title: `${s.name} — Skills`, description: s.tagline } : {};
}

export default async function SkillPage({ params }: PageProps<"/skills/[slug]">) {
  const { slug } = await params;
  const skill = skillBySlug(slug);
  if (!skill) notFound();
  const text = readSkill(slug);
  const { description } = parseSkill(text);
  const prompt = installPrompt(slug, SITE_URL);
  return (
    <div className="v2-wrap section-page sk-page">
      <Link className="sk-back" href="/skills">
        <span aria-hidden="true">←</span> All skills
      </Link>
      <h1>{skill.name}</h1>
      <p className="section-lede">{skill.tagline}</p>
      <div className="sk-actions">
        <a
          className="lab-button"
          href={`/skills/${slug}/SKILL.md`}
          download={`${slug}.SKILL.md`}
        >
          Download SKILL.md
        </a>
        <CopyButton className="sk-btn" text={prompt} label="Copy install prompt" />
      </div>

      <div className="sk-detail">
        <aside className="sk-aside">
          <h2>Use it when</h2>
          <ul>
            {skill.useWhen.map((u) => (
              <li key={u}>{u}</li>
            ))}
          </ul>
          <h2>Agent description</h2>
          <p>{description}</p>
          <h2>Install</h2>
          <p>
            Save as <code>.claude/skills/{slug}/SKILL.md</code>, or paste the install prompt into
            your agent.
          </p>
        </aside>
        <section className="sk-source" aria-label="SKILL.md source">
          <div className="sk-source-bar">
            <span>{slug}/SKILL.md</span>
            <CopyButton className="sk-btn" text={text} label="Copy file" />
          </div>
          <pre tabIndex={0}>
            <code>{text}</code>
          </pre>
        </section>
      </div>
    </div>
  );
}
