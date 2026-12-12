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
import { SkillReader } from "@/components/skills/skill-reader";
import { renderMarkdown, outline } from "@/lib/skills/markdown";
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
  const { name, description, body } = parseSkill(text);
  const prompt = installPrompt(slug, SITE_URL);
  const idx = skills.findIndex((s) => s.slug === slug);
  const prev = skills[(idx - 1 + skills.length) % skills.length];
  const next = skills[(idx + 1) % skills.length];
  const toc = outline(body).filter((h) => h.level === 2);
  const lines = text.split(/\r?\n/).length;
  const num = String(idx + 1).padStart(2, "0");
  return (
    <div className="v2-wrap section-page sk-page">
      <Link className="sk-back" href="/skills">
        <span aria-hidden="true">←</span> All skills
      </Link>
      <header className="sk-hero">
        <p className="sk-kicker">
          Skill {num} <span aria-hidden="true">/</span> {String(skills.length).padStart(2, "0")}
        </p>
        <h1>{skill.name}</h1>
        <p className="section-lede">{skill.tagline}</p>
        <ul className="sk-tags" aria-label="Topics">
          {skill.tags.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
        <div className="sk-actions">
          <a className="lab-button" href={`/skills/${slug}/SKILL.md`} download={`${slug}.SKILL.md`}>
            Download SKILL.md
          </a>
          <CopyButton className="sk-btn" text={prompt} label="Copy install prompt" />
        </div>
      </header>

      <div className="sk-detail">
        <aside className="sk-aside">
          <div className="sk-card">
            <h2>Use it when</h2>
            <ul>
              {skill.useWhen.map((u) => (
                <li key={u}>{u}</li>
              ))}
            </ul>
          </div>
          {toc.length > 0 && (
            <nav className="sk-card sk-toc" aria-label="In this skill">
              <h2>In this skill</h2>
              <ol>
                {toc.map((h) => (
                  <li key={h.id}>
                    <a href={`#${h.id}`}>{h.text}</a>
                  </li>
                ))}
              </ol>
            </nav>
          )}
          <div className="sk-card">
            <h2>Install</h2>
            <p>
              Save as <code>.claude/skills/{slug}/SKILL.md</code>, or paste the install prompt into your
              agent.
            </p>
            <p className="sk-meta">
              {lines} lines · {(text.length / 1024).toFixed(1)} KB · plain Markdown
            </p>
          </div>
        </aside>

        <SkillReader slug={slug} raw={text}>
          <div className="sk-front">
            <span>name</span>
            <strong>{name || slug}</strong>
            <span>description</span>
            <p>{description}</p>
          </div>
          {renderMarkdown(body)}
        </SkillReader>
      </div>

      <nav className="sk-pager" aria-label="More skills">
        <Link href={`/skills/${prev.slug}`}>
          <span>← Previous</span>
          <strong>{prev.name}</strong>
        </Link>
        <Link href={`/skills/${next.slug}`}>
          <span>Next →</span>
          <strong>{next.name}</strong>
        </Link>
      </nav>
    </div>
  );
}
