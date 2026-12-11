import { skills, readSkill } from "@/lib/skills/registry";
import { makeZip } from "@/lib/skills/zip";

export const dynamic = "force-static";

/** Every Lab skill in one download: skills/<slug>/SKILL.md, ready to unzip into a project. */
export function GET() {
  const enc = new TextEncoder();
  const zip = makeZip(
    skills.map((s) => ({
      name: `skills/${s.slug}/SKILL.md`,
      data: enc.encode(readSkill(s.slug)),
    })),
  );
  return new Response(zip as BodyInit, {
    headers: {
      "content-type": "application/zip",
      "content-disposition": 'attachment; filename="lab-skills.zip"',
      "cache-control": "public, max-age=0, s-maxage=3600",
    },
  });
}
