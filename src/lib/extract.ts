// Reads the parts a person looks for first out of a posting's own text, without AI:
// 맡을 일 (duties), 자격요건 (requirements), 우대사항 (preferred) and 입사 시작일.
// Used when a row is opened (공고 탭, 지원 목록) and on the posting page, so every collector's text works the same way.

const HEAD = {
  duties: /(주요\s*업무|담당\s*업무|업무\s*내용|하는\s*일|합류하면|맡게\s*될|what\s+you['’]?ll\s+do|what\s+you\s+will\s+do|responsibilities|key\s+responsibilities|your\s+role|the\s+role|role\s+overview|about\s+the\s+role|in\s+this\s+role|day\s+to\s+day)/i,
  requirements: /(자격\s*요건|지원\s*자격|필수\s*(요건|사항|역량)|이런\s*분|requirements|qualifications|minimum\s+qualifications|basic\s+qualifications|what\s+we['’]?re\s+looking\s+for|what\s+you['’]?ll\s+need|you\s+have|about\s+you|who\s+you\s+are|must\s+have|you\s+should\s+have)/i,
  preferred: /(우대\s*(사항|요건|조건)?|이런\s*분이면\s*더|preferred|nice\s+to\s+have|bonus\s+points|it['’]?s\s+a\s+plus|desirable|good\s+to\s+have)/i,
};
// headings that end a section without starting one we keep
const STOP = /(근무\s*(조건|환경|지|시간|형태)|복지|혜택|채용\s*절차|전형|절차|제출\s*서류|접수|유의\s*사항|기타|회사\s*소개|benefits|perks|compensation|salary|pay\s+range|how\s+to\s+apply|application\s+process|about\s+us|who\s+we\s+are|our\s+values|equal\s+opportunity|diversity)/i;
const START = /(입사\s*(예정\s*)?(일|시기|일자)|입사\s*가능\s*일|근무\s*시작\s*(일|시기)?|start\s+date|starting\s+date|joining\s+date|expected\s+start|start\s+in\s+\w+)/i;

export type PostingParts = { duties: string[]; requirements: string[]; preferred: string[]; startInfo: string };

function isHeading(line: string) {
  if (/^[-•·*▪◦ㆍ○●■□✓✔]/.test(line)) return false;
  return line.length <= 40 || (line.length <= 70 && /[:：]$/.test(line));
}

const clean = (l: string) =>
  l
    .replace(/^[\s\-•·*▪◦ㆍ○●■□✓✔]+/, "")
    .replace(/^\d+[.)]\s*/, "")
    .trim();

export function extractParts(text: string | null | undefined): PostingParts {
  const out: PostingParts = { duties: [], requirements: [], preferred: [], startInfo: "" };
  if (!text) return out;
  const lines = text.split(/\r?\n/).map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  let cur: keyof typeof HEAD | null = null;
  for (const raw of lines) {
    const l = raw.replace(/^[📋🏠🎁🚀🛎️✅💡🙌👉📌\[\]【】]+\s*/u, "").trim();
    if (!out.startInfo && START.test(l) && l.length < 160) {
      const after = l.split(/[:：]/).slice(1).join(":").trim();
      out.startInfo = (after || l).replace(/^[-•·*\s]+/, "").slice(0, 100);
    }
    if (isHeading(l)) {
      const hit = (Object.keys(HEAD) as (keyof typeof HEAD)[]).find((k) => HEAD[k].test(l));
      // the heading for preferred often contains the word for requirements too ("우대 요건"), so check it first
      const key = HEAD.preferred.test(l) ? "preferred" : hit;
      if (key) {
        cur = key;
        continue;
      }
      if (STOP.test(l)) {
        cur = null;
        continue;
      }
    }
    if (!cur) continue;
    const item = clean(l);
    if (item.length < 3 || item.length > 220) continue;
    if (out[cur].length < 8) out[cur].push(item);
  }
  return out;
}

export type PostingInfo = {
  url: string;
  source: string;
  location: string | null;
  deadline: string | null;
  startInfo: string;
  duties: string[];
  requirements: string[];
  preferred: string[];
  /** true when the text is long enough that "not found" means the posting does not say it */
  fullText: boolean;
};

type JobLike = {
  url?: unknown;
  source?: unknown;
  location?: unknown;
  deadline?: unknown;
  start_info?: unknown;
  summary?: unknown;
  requirements?: unknown;
  description?: unknown;
};

const s = (v: unknown) => (typeof v === "string" ? v : "");
const arr = (v: unknown) => (Array.isArray(v) ? (v as unknown[]).map(String).filter(Boolean) : []);

/** What a collector stored, filled in from the posting's own text where it is empty. */
export function postingInfo(job: JobLike): PostingInfo {
  const desc = s(job.description);
  const parts = extractParts(desc);
  const summary = arr(job.summary);
  const reqs = arr(job.requirements);
  return {
    url: s(job.url),
    source: s(job.source),
    location: s(job.location) || null,
    deadline: s(job.deadline) || null,
    startInfo: s(job.start_info) || parts.startInfo,
    duties: parts.duties.length ? parts.duties : summary,
    requirements: reqs.length ? reqs : parts.requirements,
    preferred: parts.preferred,
    fullText: desc.length > 600,
  };
}

/* ---------- visa sponsorship and who can apply (no AI) ---------- */

// "we are unable to sponsor", "must have the right to work in the UK", "no visa sponsorship", Simplify's "Does Not Offer Sponsorship"
const NO_SPONSOR = [
  /(unable|not able|cannot|can['’]?t|do(es)? not|don['’]?t|will not|won['’]?t|are not in a position) to (offer |provide |support )?(visa |work permit |immigration )?sponsor/i,
  /(do(es)? not|don['’]?t|cannot|can['’]?t|will not|won['’]?t) (offer|provide|support) (any )?(visa |work permit |immigration )?sponsorship/i,
  /\bno (visa |work permit )?sponsorship\b/i,
  /sponsorship (is |will )?not (be )?(available|provided|offered|possible)/i,
  /without (the need for |requiring )?(visa |current or future |future )?sponsorship/i,
  /must (already )?(have|hold|possess) (the |an |a )?(full |existing |current |unrestricted )?right to work/i,
  /not (able to )?(eligible for|offer) (visa )?sponsorship/i,
];
// "visa sponsorship is available", "we can sponsor", Simplify's "Offers Sponsorship"
const YES_SPONSOR = [
  /(visa|skilled worker|work permit|immigration) sponsorship (is |will be |can be )?(available|provided|offered|possible)/i,
  /\b(we|we['’]?ll|we will|we can|we are able to|able to|happy to) (offer |provide )?(visa |work permit )?sponsor(ship)?\b(?! not)/i,
  /\boffers? (visa )?sponsorship\b/i,
  /sponsorship (is )?available/i,
];

/** "yes" / "no" when the text says so about visa sponsorship, otherwise null. "no" wins when both appear. */
export function sponsorshipOf(text: string | null | undefined): "yes" | "no" | null {
  const t = String(text ?? "").replace(/\s+/g, " ");
  if (!t) return null;
  if (NO_SPONSOR.some((re) => re.test(t))) return "no";
  if (YES_SPONSOR.some((re) => re.test(t))) return "yes";
  return null;
}

/**
 * Who can apply, in a few words: graduation years and the lowest degree asked for,
 * e.g. "26·27년 졸업 · 학사 이상", "졸업예정자 · 석사 이상". Empty when the text does not say.
 */
export function eligibilityOf(text: string | null | undefined, title = ""): string {
  const t = `${title}\n${String(text ?? "")}`.replace(/[ \t]+/g, " ");
  const parts: string[] = [];

  // graduation years from sentences that talk about graduating (2025-2031)
  const years = new Set<number>();
  for (const s of t.split(/(?<=[.!?\n])\s+|\n/)) {
    // only sentences about when someone graduates ("2027 Graduate Programme" is a start year, not this)
    if (!/graduat(ing|ion|ed)|graduates? (in|by|between|of|from)|\b20\d\d( (or|and) 20\d\d| ?[-/&] ?20\d\d)? (graduates|grads)\b|class of|졸업|complet\w* (your |their |a )?(degree|studies)/i.test(s) || s.length > 300) continue;
    for (const m of s.matchAll(/\b(20(2[5-9]|3[01]))\b|['’](2[5-9]|3[01])\b/g)) years.add(Number(m[1] ?? `20${m[3]}`));
  }
  if (years.size && years.size <= 4) parts.push(`${[...years].sort().map((y) => String(y).slice(2)).join("·")}년 졸업`);
  else if (/졸업\s*예정/.test(t)) parts.push("졸업예정자");

  // the lowest degree mentioned as asked for
  const phd = /\b(ph\.?\s?d|doctoral|doctorate|dphil)\b|박사/i.test(t);
  const master = /\b(master['’]?s|msc|m\.sc|meng|mphil|mres)\b|석사/i.test(t);
  const bachelor = /\b(bachelor['’]?s|bsc|b\.sc|beng|ba\/bs|bs\/ba|undergraduate degree|degree in)\b|학사|대졸|4년제/i.test(t);
  if (bachelor) parts.push("학사 이상");
  else if (master) parts.push("석사 이상");
  else if (phd) parts.push("박사");

  return parts.join(" · ");
}
