// Quick keyword-based fit score. Claude's daily task can overwrite these with
// better scores (scored_by = 'claude'); a heuristic never overwrites a Claude score.

export const DEFAULT_KEYWORDS = [
  "python", "pytorch", "tensorflow", "machine learning", "deep learning", "llm", "nlp",
  "mlops", "aws", "sagemaker", "s3", "distributed", "inference", "training",
  "react", "typescript", "javascript", "java", "c++", "go", "docker", "backend",
  "data pipeline", "a/b test", "experimentation", "software engineer", "ai",
  "머신러닝", "딥러닝", "백엔드", "인공지능", "데이터",
];

const JUNIOR = [
  "graduate", "new grad", "entry", "early career", "junior", "university", "campus",
  "2027", "신입", "공채", "인턴십", "graduate programme", "graduate program",
];
const SENIOR = [
  "senior", "staff", "principal", "lead ", "manager", "director", "head of",
  "5+ years", "7+ years", "8+ years", "10+ years", "경력", "시니어",
];

export type FitInput = {
  title: string;
  description?: string | null;
  requirements?: string[] | null;
  category?: string | null;
};

export function heuristicFit(job: FitInput, keywords: string[]) {
  const kws = (keywords.length ? keywords : DEFAULT_KEYWORDS).map((k) => k.toLowerCase().trim()).filter(Boolean);
  const title = job.title.toLowerCase();
  const text = [job.title, job.description ?? "", ...(job.requirements ?? [])].join(" \n ").toLowerCase();

  const matched = kws.filter((k) => hasTerm(text, k));
  let score = 30 + Math.min(45, matched.length * 5);

  const junior = JUNIOR.filter((k) => text.includes(k));
  const senior = SENIOR.filter((k) => title.includes(k) || text.includes(k));
  if (junior.length) score += 15;
  if (senior.some((k) => title.includes(k))) score -= 35;
  else if (senior.length) score -= 10;
  if (job.category === "ML" || job.category === "SWE") score += 5;

  score = Math.max(0, Math.min(100, Math.round(score)));
  const reasons = matched.length ? `겹치는 키워드: ${matched.slice(0, 8).join(", ")}` : "겹치는 키워드 없음";
  const gaps = senior.length ? `경력직 신호: ${senior.slice(0, 3).join(", ").trim()}` : junior.length ? "" : "신입 대상인지 불분명";
  return { score, reasons, gaps };
}

function hasTerm(text: string, term: string) {
  // short ascii terms need word boundaries ("go", "ai", "s3"); others substring
  if (/^[a-z0-9+#/.]{1,3}$/.test(term)) {
    const esc = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(^|[^a-z0-9])${esc}([^a-z0-9]|$)`).test(text);
  }
  return text.includes(term);
}
