export const STATUSES = [
  { id: "saved", label: "관심" },
  { id: "applied", label: "지원함" },
  { id: "oa", label: "코테·OA" },
  { id: "interview", label: "면접" },
  { id: "offer", label: "오퍼" },
  { id: "rejected", label: "불합격" },
  { id: "withdrawn", label: "철회" },
] as const;

export type Status = (typeof STATUSES)[number]["id"];

export const statusLabel = (s: string | null | undefined) =>
  STATUSES.find((x) => x.id === s)?.label ?? "—";

export const REGIONS = [
  { id: "UK", label: "영국" },
  { id: "KR", label: "한국" },
  { id: "Other", label: "기타" },
] as const;

export const CATEGORIES = ["SWE", "ML", "Data", "Research", "PM", "Consulting", "Other"] as const;

export const SOURCES = [
  "greenhouse",
  "lever",
  "ashby",
  "linkedin",
  "indeed",
  "saramin",
  "jobkorea",
  "wanted",
  "linkareer",
  "company",
  "manual",
] as const;

export type Job = {
  id: string;
  url: string;
  source: string;
  company: string;
  title: string;
  location: string | null;
  region: "UK" | "KR" | "Other";
  category: string;
  description: string | null;
  requirements: string[];
  deadline: string | null;
  posted_at: string | null;
  status: "open" | "closed";
  created_at: string;
};

export type Application = {
  user_id: string;
  job_id: string;
  status: Status;
  applied_at: string | null;
  notes: string;
  updated_at: string;
};

export type Score = {
  job_id: string;
  user_id: string;
  score: number;
  reasons: string;
  gaps: string;
  scored_by: string;
};

export type Profile = {
  id: string;
  display_name: string;
  cv_text: string;
  keywords: string[];
};

/** Local date as YYYY-MM-DD (never toISOString, which is UTC). */
export function today() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

/** Days from today until a YYYY-MM-DD date (negative = past). */
export function daysUntil(date: string | null) {
  if (!date) return null;
  const [y, m, d] = date.split("-").map(Number);
  const target = new Date(y, m - 1, d);
  const now = new Date();
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target.getTime() - base.getTime()) / 86400000);
}
