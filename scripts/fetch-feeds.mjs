// Daily collector for job feeds that are not one company's ATS board:
//   simplify  SimplifyJobs new-grad + internship lists on GitHub (UK/Korea rows; covers many Workday, Meta, Apple, TikTok postings)
//   amazon    amazon.jobs search JSON (UK + Korea)
//   naver     recruit.navercorp.com job list (신입 / 인턴 / 무관)
//   kakao     careers.kakao.com job list (technology jobs)
//   adzuna    Adzuna official API, UK (needs ADZUNA_APP_ID + ADZUNA_APP_KEY, skipped without them; a paid plan is needed for daily use, the free key is 25 test calls)
//   reed      Reed official API, UK, direct employers only (needs REED_API_KEY, skipped without it)
// Runs in .github/workflows/collect.yml after fetch-ats.mjs, or locally:
//   SITE_URL=https://your-site.vercel.app INGEST_SECRET=... node scripts/fetch-feeds.mjs
//   DRY_RUN=1 node scripts/fetch-feeds.mjs     (print what would be sent)
//   ONLY=simplify,amazon node scripts/fetch-feeds.mjs   (run some sources)
// Postings on a board fetch-ats.mjs already reads (config/companies.json) are left to it. /api/ingest drops a posting
// the tracker already has under another link (same company + title) and keeps one spelling per company.
// A feed read in full (simplify, amazon, naver, kakao) closes its postings that disappeared; search feeds (adzuna, reed) close nothing.

import { readFile } from "node:fs/promises";

const SITE_URL = (process.env.SITE_URL ?? "").replace(/\/$/, "");
const SECRET = process.env.INGEST_SECRET ?? "";
const DRY = !!process.env.DRY_RUN;
const ONLY = (process.env.ONLY ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const UA = "personal-job-tracker/1.0 (+https://github.com/sigema0223/job-tracker)";

const ats = JSON.parse(await readFile(new URL("../config/companies.json", import.meta.url), "utf8"));
const kr = JSON.parse(await readFile(new URL("../config/kr-boards.json", import.meta.url), "utf8"));
const inc = new RegExp(ats.filters.title_include, "i");
const exc = new RegExp(ats.filters.title_exclude, "i");
const krInc = new RegExp(kr.include, "i");
const krExc = new RegExp(kr.exclude, "i");
const UK_KR = /(,\s*UK$|^UK$|united kingdom|remote in uk|england|scotland|wales|northern ireland|south korea|seoul)/i;

// search words for the search feeds (adzuna, reed)
const UK_SEARCH = ["graduate software engineer", "graduate developer", "software engineer intern", "graduate machine learning", "graduate data scientist", "graduate data engineer", "technology graduate scheme", "quant graduate"];
const ENTRY = /graduate|intern|placement|new grad|early career|entry level|junior|apprentice|campus|student|associate/i;
// Simplify categories kept (Hardware is left out)
const SIMPLIFY_CATS = /software|ai|ml|data|quant|product/i;
// amazon.jobs categories kept, and titles above entry level
const AMAZON_CATS = /^(software development|applied science|research science|machine learning science|data science|business intelligence|solutions architect|systems, quality, & security engineering|project\/program\/product management--technical|economics)$/i;
const NOT_ENTRY = /\b(sr|senior|II|III|IV|principal|staff|lead|manager|director|head)\b/i;

// boards collected directly (not Workday, which is off): their postings are left to fetch-ats.mjs
const OWN = new Set(ats.companies.filter((c) => c.ats !== "workday").map((c) => `${c.ats}:${c.slug.toLowerCase()}`));

const FEEDS = {
  async simplify() {
    const lists = [
      "https://raw.githubusercontent.com/SimplifyJobs/New-Grad-Positions/dev/.github/scripts/listings.json",
      "https://raw.githubusercontent.com/SimplifyJobs/Summer2027-Internships/dev/.github/scripts/listings.json",
    ];
    const rows = [];
    const companies = new Set();
    for (const url of lists) {
      for (const x of await get(url)) {
        if (x.is_visible === false || !(x.locations ?? []).some((l) => UK_KR.test(l))) continue;
        if (!x.url?.startsWith("https://") || ownBoard(x.url)) continue;
        companies.add(x.company_name);
        if (!x.active || !SIMPLIFY_CATS.test(x.category ?? "") || exc.test(x.title)) continue;
        const intern = /intern/i.test(url);
        rows.push({
          url: x.url,
          company: x.company_name,
          title: x.title,
          location: x.locations.filter((l) => UK_KR.test(l)).join(" / "),
          description: [x.category, intern ? (x.terms ?? []).join(", ") : "New grad", x.sponsorship].filter(Boolean).join(" · "),
          posted_at: x.date_posted ? new Date(x.date_posted * 1000).toISOString().slice(0, 10) : undefined,
        });
      }
    }
    return { rows, closeFor: [...companies] };
  },

  async amazon() {
    const rows = [];
    let complete = true;
    for (const country of ["GBR", "KOR"]) {
      for (let offset = 0, hits = 1; offset < hits; offset += 100) {
        if (offset >= 1500) { complete = false; break; }
        const r = await get(`https://www.amazon.jobs/en/search.json?normalized_country_code%5B%5D=${country}&result_limit=100&offset=${offset}&sort=recent&base_query=`);
        hits = r.hits ?? 0;
        for (const j of r.jobs ?? []) {
          if (!AMAZON_CATS.test(j.job_category ?? "") || NOT_ENTRY.test(j.title)) continue;
          const text = [j.description, "Basic qualifications\n" + (j.basic_qualifications ?? ""), "Preferred qualifications\n" + (j.preferred_qualifications ?? "")].join("\n\n");
          rows.push({
            url: `https://www.amazon.jobs${j.job_path}`,
            company: "Amazon",
            title: j.title,
            location: j.normalized_location || j.location,
            region: country === "KOR" ? "KR" : "UK",
            description: htmlToText(text),
            requirements: bullets(j.basic_qualifications),
            posted_at: isoDate(j.posted_date),
          });
        }
        if (!r.jobs?.length) break;
        await sleep(500);
      }
    }
    return { rows, closeFor: complete ? ["Amazon"] : [] };
  },

  async naver() {
    const rows = [];
    const companies = new Set();
    for (let first = 0, total = 1; first < total && first < 500; first += 10) {
      const r = await get(`https://recruit.navercorp.com/rcrt/loadJobList.do?annoId=&sw=&subJobCdArr=&sysCompanyCdArr=&empTypeCdArr=&entTypeCdArr=&workAreaCdArr=&firstIndex=${first}`);
      total = r.totalSize ?? 0;
      for (const j of r.list ?? []) {
        const company = j.sysCompanyCdNm || "NAVER";
        companies.add(company);
        const title = String(j.annoSubject ?? "").trim();
        const entry = /신입|무관/.test(j.entTypeCdNm ?? "") || /인턴/.test(j.empTypeCdNm ?? "") || /intern/i.test(title);
        if (!entry || !(krInc.test(title) || /intern/i.test(title)) || krExc.test(title)) continue;
        rows.push({
          url: `https://recruit.navercorp.com/rcrt/view.do?annoId=${j.annoId}`,
          company,
          title,
          location: "성남 (네이버)",
          region: "KR",
          description: [j.classCdNm, j.subJobCdNm, [j.empTypeCdNm, j.entTypeCdNm].filter(Boolean).join(" · ")].filter(Boolean).join("\n"),
          deadline: isoDate(j.endYmdTime),
          posted_at: isoDate(j.staYmdTime),
        });
      }
      if (!r.list?.length) break;
      await sleep(500);
    }
    return { rows, closeFor: [...companies] };
  },

  async kakao() {
    const rows = [];
    const companies = new Set();
    for (let page = 1, pages = 1; page <= pages && page <= 20; page++) {
      const r = await get(`https://careers.kakao.com/public/api/job-list?page=${page}`);
      pages = r.totalPage ?? 1;
      for (const j of r.jobList ?? []) {
        const company = j.companyName || "카카오";
        companies.add(company);
        const title = String(j.jobOfferTitle ?? "").trim();
        const entry = /신입|인턴|무관/.test(title) || /인턴/.test(j.employeeTypeName ?? "");
        if (j.closeFlag || !entry || krExc.test(title.replace(/\(신입\/경력\)/, ""))) continue;
        const text = [j.introduction, j.workContentDesc, j.qualification, j.jobOfferProcessDesc].map((s) => htmlToText(s ?? "")).filter(Boolean).join("\n\n");
        rows.push({
          url: `https://careers.kakao.com/jobs/${j.realId}`,
          company,
          title,
          location: j.locationName || "판교",
          region: "KR",
          description: text,
          requirements: bullets(htmlToText(j.qualification ?? "")),
          deadline: isoDate(j.endDate),
          posted_at: isoDate(j.regDate),
        });
      }
      await sleep(500);
    }
    return { rows, closeFor: [...companies] };
  },

  async adzuna() {
    const id = process.env.ADZUNA_APP_ID, key = process.env.ADZUNA_APP_KEY;
    if (!id || !key) throw new Error("skipped: ADZUNA_APP_ID / ADZUNA_APP_KEY not set");
    const rows = [];
    for (const what of UK_SEARCH) {
      const q = new URLSearchParams({ app_id: id, app_key: key, what, results_per_page: "50", max_days_old: "7", sort_by: "date" });
      const r = await get(`https://api.adzuna.com/v1/api/jobs/gb/search/1?${q}`);
      for (const j of r.results ?? []) {
        const title = htmlToText(j.title ?? "");
        if (!ENTRY.test(title) || !inc.test(title) || exc.test(title)) continue;
        rows.push({
          url: j.redirect_url,
          company: j.company?.display_name ?? "",
          title,
          location: j.location?.display_name ?? "United Kingdom",
          region: "UK",
          description: htmlToText(j.description ?? ""),
          posted_at: (j.created ?? "").slice(0, 10),
        });
      }
      await sleep(1500);
    }
    return { rows, closeFor: [] };
  },

  async reed() {
    const key = process.env.REED_API_KEY;
    if (!key) throw new Error("skipped: REED_API_KEY not set");
    const auth = "Basic " + Buffer.from(`${key}:`).toString("base64");
    const rows = [];
    for (const keywords of UK_SEARCH) {
      const q = new URLSearchParams({ keywords, postedByDirectEmployer: "true", resultsToTake: "100" });
      const r = await get(`https://www.reed.co.uk/api/1.0/search?${q}`, { authorization: auth });
      for (const j of r.results ?? []) {
        const title = String(j.jobTitle ?? "");
        if (!ENTRY.test(title) || !inc.test(title) || exc.test(title)) continue;
        rows.push({
          url: j.jobUrl,
          company: j.employerName ?? "",
          title,
          location: j.locationName ?? "United Kingdom",
          region: "UK",
          description: htmlToText(j.jobDescription ?? ""),
          deadline: ukDate(j.expirationDate),
          posted_at: ukDate(j.date),
        });
      }
      await sleep(1500);
    }
    return { rows, closeFor: [] };
  },
};

/* ---------- run ---------- */

const jobs = [];
const boards = [];
for (const [source, feed] of Object.entries(FEEDS)) {
  if (ONLY.length && !ONLY.includes(source)) continue;
  try {
    const { rows, closeFor } = await feed();
    let kept = 0;
    const urlsByCompany = new Map(closeFor.map((c) => [c, []]));
    for (const r of rows) {
      if (!r.url?.startsWith("https://") || !r.company || !r.title) continue;
      urlsByCompany.get(r.company)?.push(r.url);
      jobs.push({ source, ...r, description: (r.description ?? "").slice(0, 20000) });
      kept++;
    }
    for (const [company, urls] of urlsByCompany) boards.push({ source, company, urls });
    console.log(`✓ ${source.padEnd(9)} ${String(kept).padStart(4)} kept / ${rows.length} matched`);
  } catch (e) {
    console.log(`✗ ${source.padEnd(9)} ${e.message}`);
  }
}

console.log(`\n${jobs.length} jobs`);
if (DRY) {
  const bySource = {};
  for (const j of jobs) (bySource[j.source] ??= []).push(`${j.company} | ${j.title} | ${j.location}`);
  for (const [s, list] of Object.entries(bySource)) console.log(`\n[${s}]\n` + list.slice(0, 15).join("\n"));
  process.exit(0);
}
if (!SITE_URL || !SECRET) {
  console.error("SITE_URL and INGEST_SECRET must be set");
  process.exit(1);
}

// boards go with the last batch so closing happens after all upserts
for (let i = 0; i < Math.max(jobs.length, 1); i += 100) {
  const last = i + 100 >= jobs.length;
  const res = await fetch(`${SITE_URL}/api/ingest`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${SECRET}` },
    body: JSON.stringify({ jobs: jobs.slice(i, i + 100), boards: last ? boards : [] }),
  });
  const out = await res.text();
  console.log(`ingest ${i}-${i + 100}: ${res.status} ${out.slice(0, 300)}`);
  if (!res.ok) process.exitCode = 1;
}

/* ---------- helpers ---------- */

/** A posting on a board that fetch-ats.mjs already reads (greenhouse / lever / ashby / ... slug in companies.json). */
function ownBoard(url) {
  try {
    const u = new URL(url);
    const first = u.pathname.split("/")[1]?.toLowerCase() ?? "";
    if (/greenhouse\.io$/.test(u.hostname)) return OWN.has(`greenhouse:${first}`);
    if (u.hostname === "jobs.lever.co") return OWN.has(`lever:${first}`);
    if (u.hostname === "jobs.ashbyhq.com") return OWN.has(`ashby:${first}`);
    if (u.hostname === "jobs.smartrecruiters.com") return OWN.has(`smartrecruiters:${first}`);
    if (u.hostname === "apply.workable.com") return OWN.has(`workable:${first}`);
  } catch {}
  return false;
}

async function get(url, headers = {}) {
  const res = await fetch(url, { headers: { "user-agent": UA, accept: "application/json", ...headers } });
  if (res.status === 401 || res.status === 403) throw new Error(`HTTP ${res.status} (key or access refused)`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

/** "2027.01.18 10:00:00", "2026-11-26T13:38:57", "December 10, 2026" → "YYYY-MM-DD" */
function isoDate(s) {
  if (!s) return undefined;
  const m = String(s).match(/^(\d{4})[.-](\d{2})[.-](\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString().slice(0, 10);
}

/** Reed dates are "dd/mm/yyyy" */
function ukDate(s) {
  const m = String(s ?? "").match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : undefined;
}

function htmlToText(html) {
  return String(html)
    .replace(/<\s*(br|\/p|\/div|\/h\d|\/li)\s*\/?>/gi, "\n")
    .replace(/<li[^>]*>/gi, "\n- ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n\s*\n+/g, "\n\n")
    .trim();
}

/** "- a\n- b" or "· a\n· b" → ["a", "b"] */
function bullets(s) {
  return String(s ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => /^[-•*·]/.test(l))
    .map((l) => l.replace(/^[-•*·]\s*/, ""))
    .slice(0, 12);
}
