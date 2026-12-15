const STOP = new Set([
  "a", "an", "the", "and", "or", "to", "of", "in", "on", "for", "with", "by", "at",
  "is", "are", "as", "be", "from", "this", "that", "it", "we", "you", "our", "your",
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9+#.\s-]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP.has(t));
}

function hashToken(token: string, dims: number): number {
  let h = 2166136261;
  for (let i = 0; i < token.length; i++) {
    h ^= token.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h) % dims;
}

/** Feature-hashing TF embedding into a fixed vector. */
export function embedText(text: string, dims = 64): number[] {
  const vec = new Array<number>(dims).fill(0);
  const tokens = tokenize(text);
  if (tokens.length === 0) return vec;
  const tf = new Map<string, number>();
  for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
  for (const [token, count] of tf) {
    const idx = hashToken(token, dims);
    const sign = hashToken(token + "#", 2) === 0 ? 1 : -1;
    vec[idx] += sign * (1 + Math.log(count));
  }
  const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0)) || 1;
  return vec.map((v) => v / norm);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < n; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const denom = Math.sqrt(na) * Math.sqrt(nb);
  return denom === 0 ? 0 : dot / denom;
}

export function skillOverlap(required: string[], candidateSkills: string[]): {
  overlap: string[];
  missing: string[];
  ratio: number;
} {
  const req = required.map((s) => s.toLowerCase().trim()).filter(Boolean);
  const have = new Set(candidateSkills.map((s) => s.toLowerCase().trim()));
  const overlap = req.filter((s) => [...have].some((h) => h.includes(s) || s.includes(h)));
  const missing = req.filter((s) => !overlap.includes(s));
  const ratio = req.length === 0 ? 0.5 : overlap.length / req.length;
  return { overlap, missing, ratio };
}

export function extractYearsExperience(text: string): number | null {
  const patterns = [
    /(\d+)\+?\s*(?:years?|yrs?)\s+(?:of\s+)?(?:relevant\s+)?experience/i,
    /experience[:\s]+(\d+)\+?\s*(?:years?|yrs?)/i,
    /(\d+)\+?\s*(?:years?|yrs?)\s+with/i,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m) return Number(m[1]);
  }
  return null;
}

export function scoreMatch(
  job: {
    description: string;
    required_skills: string[];
    embedding?: number[];
    min_experience_years?: number | null;
  },
  candidate: { resume_text: string; skills: string[]; embedding?: number[] },
): { score: number; explanation: string } {
  const jobVec = job.embedding?.length ? job.embedding : embedText(`${job.description} ${job.required_skills.join(" ")}`);
  const candVec =
    candidate.embedding?.length
      ? candidate.embedding
      : embedText(`${candidate.resume_text} ${candidate.skills.join(" ")}`);
  const semantic = cosineSimilarity(jobVec, candVec);
  const skills = skillOverlap(job.required_skills, candidate.skills);
  const years = extractYearsExperience(candidate.resume_text);
  const minYears = job.min_experience_years ?? 0;
  const expFit =
    years == null ? 0.7 : years >= minYears ? 1 : Math.max(0.2, years / Math.max(minYears, 1));
  const score = Math.max(0, Math.min(1, 0.45 * semantic + 0.4 * skills.ratio + 0.15 * expFit));
  const skillPart = `${skills.overlap.length}/${Math.max(job.required_skills.length, 1)} skills match`;
  const expPart = years != null ? `${years} yrs exp` : "exp not stated";
  const explanation = `${skillPart}, ${expPart}`;
  return { score: Number(score.toFixed(4)), explanation };
}

export function extractSkills(text: string): string[] {
  const catalog = [
    "TypeScript", "JavaScript", "React", "Next.js", "Node.js", "Python", "Java", "Spring",
    "SQL", "Postgres", "MySQL", "Kafka", "Redis", "AWS", "Docker", "Kubernetes", "Go",
    "Rust", "GraphQL", "REST", "System Design", "Machine Learning", "NLP", "Salesforce",
    "Recruiting", "Sourcing", "Communication", "Leadership", "Product Management",
  ];
  const lower = text.toLowerCase();
  return catalog.filter((s) => lower.includes(s.toLowerCase()));
}
