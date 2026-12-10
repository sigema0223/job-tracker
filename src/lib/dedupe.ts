// One company, one spelling; one role, one posting.
// /api/ingest uses these so every collector (ATS boards, Korean sites, feeds, the browser task) is checked the same way:
// a company name that matches one already in the tracker takes that spelling, and a posting whose company + title
// is already open under another link is not added again (the first collector to send it keeps it).

// same company, different spelling: alias → the key it should match (keys as made by companyKey)
const ALIASES: Record<string, string> = {
  hrt: "hudsonriver",
  sig: "susquehanna",
  aws: "amazon",
  amazonwebservices: "amazon",
  facebook: "meta",
  deepmind: "googledeepmind",
  삼성전자: "samsungelectronics",
  samsung: "samsungelectronics",
  sk하이닉스: "skhynix",
  lg전자: "lgelectronics",
  네이버: "naver",
  카카오: "kakao",
  쿠팡: "coupang",
  토스: "toss",
  비바리퍼블리카: "toss",
  vivarepublica: "toss",
  우아한형제들: "woowabrothers",
  배달의민족: "woowabrothers",
  당근: "daangn",
  당근마켓: "daangn",
  라인: "line",
  라인플러스: "lineplus",
  크래프톤: "krafton",
  넥슨: "nexon",
  엔씨소프트: "ncsoft",
  현대자동차: "hyundaimotor",
  현대자동차그룹: "hyundaimotor",
};

// words that only say what kind of company it is; dropped from the end of a name
const TRAILING = new Set([
  "plc", "ltd", "limited", "inc", "llc", "llp", "lp", "corp", "corporation", "co", "company", "gmbh", "sa", "ag", "bv",
  "group", "holdings", "holding", "international", "global", "uk", "europe", "emea",
  "technologies", "technology", "tech", "capital", "trading", "securities", "investments", "investment",
  "management", "partners", "labs", "lab", "ai", "the", "and",
]);

/** "Squarepoint Capital" / "Hudson River Trading" / "(주)카카오" → "squarepoint" / "hudsonriver" / "kakao" */
export function companyKey(name: string): string {
  const s = String(name ?? "")
    .toLowerCase()
    .replace(/\(주\)|㈜|주식회사|유한회사/g, " ")
    .replace(/\([^)]*\)/g, " ")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9가-힣]+/g, " ")
    .trim();
  const words = s.split(" ").filter(Boolean);
  while (words.length > 1 && TRAILING.has(words[words.length - 1])) words.pop();
  while (words.length > 1 && words[0] === "the") words.shift();
  const key = words.join("");
  return ALIASES[key] ?? key;
}

// place names and filler that only say where or when, not which role
const TITLE_NOISE = new Set([
  "london", "uk", "united", "kingdom", "england", "cambridge", "manchester", "edinburgh", "remote", "hybrid", "onsite",
  "seoul", "korea", "서울", "판교", "emea", "europe",
  "2025", "2026", "2027", "2028", "summer", "autumn", "winter", "spring", "start", "intake",
  "and", "the", "of", "in", "for", "a", "an", "to", "m", "f", "d",
]);

// spellings of the same word in titles
const TITLE_WORD: Record<string, string> = {
  engineering: "engineer", quantitative: "quant", internship: "intern", interns: "intern", program: "programme",
  developers: "developer", engineers: "engineer", sw: "software", swe: "software engineer", sde: "software engineer",
  ml: "machine learning", grad: "graduate", graduates: "graduate", "new-grad": "graduate",
};

/** Same words in any order, without places, years or punctuation: "Graduate Software Engineer - London 2027" = "2027 Software Engineer, Graduate" */
export function titleKey(title: string): string {
  const words = String(title ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9가-힣+#]+/g, " ")
    .split(" ")
    .flatMap((w) => (TITLE_WORD[w] ?? w).split(" "))
    .filter((w) => w && !TITLE_NOISE.has(w));
  return [...new Set(words)].sort().join(" ");
}

export const jobKey = (company: string, title: string) => `${companyKey(company)}|${titleKey(title)}`;

type Named = { url: string; company: string; title: string };

/**
 * Drops postings already open under another link (or twice in this batch) and gives each company
 * the spelling the tracker already uses. `open` is every open posting; `names` are company names
 * that should win (e.g. the companies table, which holds profiles).
 */
export function dedupeJobs<T extends Named>(incoming: T[], open: Named[], names: string[] = []) {
  // the spelling most open postings use wins; a name from `names` only when no posting has the company yet
  const count = new Map<string, number>();
  for (const j of open) count.set(j.company, (count.get(j.company) ?? 0) + 1);
  const spelling = new Map<string, string>();
  for (const [n] of [...count].sort((a, b) => b[1] - a[1])) if (!spelling.has(companyKey(n))) spelling.set(companyKey(n), n);
  for (const n of names) if (n && !spelling.has(companyKey(n))) spelling.set(companyKey(n), n);
  /** the spelling the tracker uses for this company (boards use it too, so closing finds the renamed rows) */
  const nameFor = (name: string) => spelling.get(companyKey(name)) ?? name;

  const owner = new Map<string, string>(); // jobKey → url that has it
  for (const j of open) {
    const k = jobKey(j.company, j.title);
    if (!owner.has(k)) owner.set(k, j.url);
  }
  // a link already in the tracker keeps its own row even if its key collides
  const openUrls = new Set(open.map((j) => j.url));

  const kept: T[] = [];
  const dropped: string[] = [];
  for (const j of incoming) {
    const ck = companyKey(j.company);
    const company = spelling.get(ck) ?? j.company;
    if (!spelling.has(ck)) spelling.set(ck, company);
    const k = jobKey(company, j.title);
    const has = owner.get(k);
    if (has && has !== j.url && !openUrls.has(j.url)) {
      dropped.push(j.url);
      continue;
    }
    if (!has) owner.set(k, j.url);
    kept.push({ ...j, company });
  }
  return { kept, dropped, nameFor };
}
