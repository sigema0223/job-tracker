export const STATUSES = [
  { id: "saved", label: "관심" },
  { id: "applied", label: "지원함" },
  { id: "in_progress", label: "전형 진행 중" },
  { id: "offer", label: "오퍼" },
  { id: "rejected", label: "불합격" },
  { id: "withdrawn", label: "철회" },
] as const;

export type Status = (typeof STATUSES)[number]["id"];
export const ACTIVE: Status[] = ["applied", "in_progress"];

export const statusLabel = (s: string | null | undefined) =>
  STATUSES.find((x) => x.id === s)?.label ?? "—";

export type RoundKind = "test" | "interview" | "other";
export type RoundResult = "pending" | "passed" | "failed";
export type Round = {
  id: string;
  user_id: string;
  job_id: string;
  seq: number;
  kind: RoundKind;
  name: string;
  date: string | null;
  result: RoundResult;
  created_at?: string;
  result_at?: string | null;
};

export const ROUND_KINDS: { id: RoundKind; label: string }[] = [
  { id: "test", label: "테스트·과제" },
  { id: "interview", label: "면접" },
  { id: "other", label: "기타" },
];
export const RESULT_LABEL: Record<RoundResult, string> = { pending: "대기", passed: "통과", failed: "탈락" };

/** Suggestions for the round name box; anything else can be typed. */
export const ROUND_PRESETS: { name: string; kind: RoundKind }[] = [
  { name: "Online assessment", kind: "test" },
  { name: "HackerRank", kind: "test" },
  { name: "Codility", kind: "test" },
  { name: "Take-home", kind: "test" },
  { name: "Video interview (HireVue)", kind: "interview" },
  { name: "Recruiter call", kind: "other" },
  { name: "Phone screen", kind: "interview" },
  { name: "Technical interview", kind: "interview" },
  { name: "System design", kind: "interview" },
  { name: "Behavioural", kind: "interview" },
  { name: "Onsite / Loop", kind: "interview" },
  { name: "Superday", kind: "interview" },
  { name: "Assessment centre", kind: "interview" },
  { name: "Final interview", kind: "interview" },
  { name: "코딩테스트", kind: "test" },
  { name: "인적성 (GSAT 등)", kind: "test" },
  { name: "과제 전형", kind: "test" },
  { name: "1차 면접", kind: "interview" },
  { name: "직무 면접", kind: "interview" },
  { name: "PT 면접", kind: "interview" },
  { name: "임원 면접", kind: "interview" },
  { name: "최종 면접", kind: "interview" },
  { name: "처우 협의", kind: "other" },
];

/** What a person sees as "where am I" for one application. */
export function stageLabel(status: string | null | undefined, rounds: Round[]) {
  if (!status) return "—";
  if (status === "offer" || status === "withdrawn" || status === "saved") return statusLabel(status);
  const last = [...rounds].sort((a, b) => a.seq - b.seq).at(-1);
  if (status === "rejected") return !last ? "서류 탈락" : last.result === "failed" ? `${last.name} 탈락` : `${last.name} 후 탈락`;
  if (!last) return "서류 대기";
  return `${last.name} ${RESULT_LABEL[last.result]}`;
}

/**
 * The one-pick stage list on the board and 지원 목록. Picking a stage writes the status and fills the rounds
 * behind it (setStage in actions.ts), so stats can still tell where a rejection happened.
 */
export const STAGES = [
  { id: "saved", label: "관심" },
  { id: "applied", label: "지원함" },
  { id: "doc", label: "서류 통과" },
  { id: "iv1", label: "1차 면접" },
  { id: "iv2", label: "2차 면접" },
  { id: "iv3", label: "3차 면접" },
  { id: "final", label: "최종 면접" },
  { id: "offer", label: "오퍼" },
  { id: "rejected", label: "불합격" },
  { id: "withdrawn", label: "철회" },
] as const;
export type Stage = (typeof STAGES)[number]["id"];
/** Round names setStage writes (only these are removed again when a stage is picked back) */
export const AUTO_ROUNDS = ["서류 통과", "1차 면접", "2차 면접", "3차 면접", "최종 면접"];

/** Where one application is on the STAGES list, from its status and rounds. */
export function stageOf(status: string | null | undefined, rounds: Round[]): Stage | "" {
  if (!status) return "";
  if (status !== "in_progress") return status as Stage;
  const ivs = rounds.filter((r) => r.kind === "interview");
  if (ivs.some((r) => r.name === "최종 면접")) return "final";
  if (!ivs.length) return "doc";
  return ivs.length >= 3 ? "iv3" : ivs.length === 2 ? "iv2" : "iv1";
}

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
  "bamboohr",
  "workday",
  "linkedin",
  "indeed",
  "saramin",
  "jobkorea",
  "wanted",
  "jobplanet",
  "jumpit",
  "remember",
  "linkareer",
  "company",
  "manual",
] as const;

/** How each source is shown on screen (stored values stay lowercase ids). */
export const SOURCE_LABEL: Record<string, string> = {
  greenhouse: "회사 채용페이지 (Greenhouse)",
  lever: "회사 채용페이지 (Lever)",
  ashby: "회사 채용페이지 (Ashby)",
  bamboohr: "회사 채용페이지 (BambooHR)",
  workday: "회사 채용페이지 (Workday)",
  smartrecruiters: "회사 채용페이지 (SmartRecruiters)",
  workable: "회사 채용페이지 (Workable)",
  amazon: "회사 채용페이지 (Amazon)",
  naver: "회사 채용페이지 (네이버)",
  kakao: "회사 채용페이지 (카카오)",
  simplify: "SimplifyJobs 목록",
  adzuna: "Adzuna",
  reed: "Reed",
  linkedin: "LinkedIn",
  indeed: "Indeed",
  saramin: "사람인",
  jobkorea: "잡코리아",
  wanted: "원티드",
  jobplanet: "잡플래닛",
  jumpit: "점핏",
  remember: "리멤버",
  linkareer: "링커리어",
  company: "회사 홈페이지",
  manual: "직접 추가",
};
export const sourceLabel = (s: string | null | undefined) => (s ? SOURCE_LABEL[s] ?? s : "—");

export type Job = {
  id: string;
  url: string;
  source: string;
  company: string;
  title: string;
  location: string | null;
  region: "UK" | "KR" | "Other";
  category: string;
  description?: string | null;
  requirements?: string[];
  summary?: string[];
  /** 'yes' / 'no' / null: what the posting says about visa sponsorship (migration 006) */
  sponsorship?: string | null;
  /** e.g. "26·27년 졸업 · 학사 이상" (migration 006) */
  eligibility?: string | null;
  tags: string[];
  salary: string | null;
  deadline: string | null;
  posted_at: string | null;
  status: "open" | "closed";
  created_at: string;
};

export type Company = {
  name: string;
  one_liner: string;
  industry: string | null;
  size: string | null;
  pay_estimate?: string | null;
  pay_source?: string | null;
  pay_url?: string | null;
  pay_checked?: string | null;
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

/** Public part of a profile (what friends can read). */
export type PublicProfile = {
  id: string;
  display_name: string;
  bio: string;
  avatar: unknown;
  title_id: string | null;
  room: { wall?: string; floor?: string; hidden?: string[] } | null;
  owned: string[];
  coins_spent: number;
  graduated_at: string | null;
  graduated_job_id: string | null;
  share_rejections: boolean;
  created_at: string;
};
export const PUBLIC_PROFILE_COLS =
  "id,display_name,bio,avatar,title_id,room,owned,coins_spent,graduated_at,graduated_job_id,share_rejections,created_at";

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
