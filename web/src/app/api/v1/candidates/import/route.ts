import { NextRequest } from "next/server";
import { error, json, withAuth } from "@/lib/api";
import { sql } from "@/lib/db";
import { embedText, extractSkills } from "@/lib/matching";

function parseCsv(text: string): Record<string, string>[] {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];
  const headers = lines[0].split(",").map((h) => h.trim().toLowerCase());
  return lines.slice(1).map((line) => {
    const cols = line.split(",").map((c) => c.trim());
    const row: Record<string, string> = {};
    headers.forEach((h, i) => {
      row[h] = cols[i] ?? "";
    });
    return row;
  });
}

export async function POST(req: NextRequest) {
  return withAuth(req, async (user) => {
    const contentType = req.headers.get("content-type") || "";
    let csvText = "";
    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      if (file && typeof file !== "string") {
        csvText = Buffer.from(await file.arrayBuffer()).toString("utf8");
      } else {
        csvText = String(form.get("csv") ?? "");
      }
    } else {
      const body = await req.json().catch(() => ({}));
      csvText = String(body.csv ?? "");
    }
    if (!csvText.trim()) return error("CSV content required");

    const rows = parseCsv(csvText);
    let imported = 0;
    let skipped = 0;
    for (const row of rows) {
      const email = row.email || row.Email;
      const fullName = row.fullname || row.full_name || row.name || row.Name;
      if (!email || !fullName) {
        skipped += 1;
        continue;
      }
      const phone = row.phone || row.Phone || null;
      const skillsRaw = row.skills || row.Skills || "";
      const resumeText =
        row.resumetext ||
        row.resume_text ||
        row.resume ||
        `${fullName}. Skills: ${skillsRaw}. ${row.yearsexperience || row.years_experience || ""} years experience.`;
      const skills = skillsRaw
        ? skillsRaw.split(/[|;]/).map((s) => s.trim()).filter(Boolean)
        : extractSkills(resumeText);
      const years = Number(row.yearsexperience || row.years_experience || 0) || null;
      const embedding = embedText(`${resumeText} ${skills.join(" ")}`);
      try {
        await sql(
          `insert into candidates
            (tenant_id, email, full_name, phone, resume_text, skills, embedding, source, years_experience)
           values ($1,$2,$3,$4,$5,$6,$7,'CSV',$8)
           on conflict (tenant_id, email) do update set
             full_name = excluded.full_name,
             phone = coalesce(excluded.phone, candidates.phone),
             resume_text = excluded.resume_text,
             skills = excluded.skills,
             embedding = excluded.embedding,
             years_experience = coalesce(excluded.years_experience, candidates.years_experience)`,
          [user.tenant_id, email, fullName, phone, resumeText, skills, embedding, years],
        );
        imported += 1;
      } catch {
        skipped += 1;
      }
    }
    return json({ imported, skipped, total: rows.length }, 201);
  });
}
