// Daily collector for Korean job sites (사람인, 잡코리아, 점핏; 원티드 is wired but off, see config).
// Runs in .github/workflows/collect.yml after fetch-ats.mjs, or locally:
//   SITE_URL=https://your-site.vercel.app INGEST_SECRET=... node scripts/fetch-kr-boards.mjs
//   DRY_RUN=1 node scripts/fetch-kr-boards.mjs     (print what would be sent)
// New postings, and older ones still without their text, are opened for the full text, requirements, location and deadline (up to max_details a run).
// Search words come from everyone's 설정 → 키워드 (via /api/profiles), so each person's own fields get searched;
// each person then sees postings ranked by their own fit score. config/kr-boards.json keywords are only a fallback.
// Reads public search results only (no login), one page per keyword, slowly.
// A site that blocks or changes its layout is skipped with a log line; the others still run.

import { readFile } from "node:fs/promises";

const SITE_URL = (process.env.SITE_URL ?? "").replace(/\/$/, "");
const SECRET = process.env.INGEST_SECRET ?? "";
const DRY = !!process.env.DRY_RUN;

const cfg = JSON.parse(await readFile(new URL("../config/kr-boards.json", import.meta.url), "utf8"));
const inc = new RegExp(cfg.include, "i");
const exc = new RegExp(cfg.exclude, "i");
const MAX_YEARS = Number(cfg.max_years ?? 2);
const UA = "Mozilla/5.0 (compatible; personal-job-tracker/1.0; +https://github.com/sigema0223/job-tracker)";
const MAX_KEYWORDS = Number(cfg.max_keywords ?? 15);
let KNOWN = new Set(); // posting URLs already in the tracker with their full text (not opened again)
let NEEDS_TEXT = new Set(); // in the tracker but the full text was never read
let NEED_SIZE = []; // Korean companies in the tracker whose 사람인 기업형태 is still unknown
const MAX_SIZES = Number(cfg.max_sizes ?? 100);
const MAX_DETAILS = Number(cfg.max_details ?? 150);
const KEYWORDS = await loadKeywords();
const BIG = (cfg.companies ?? []).map(String).filter(Boolean);
console.log(`keywords (${KEYWORDS.length}): ${KEYWORDS.join(", ")}`);

const SITES = {
  /** 사람인: server-rendered search page, 신입 filter (exp_cd=1), newest first. */
  async saramin(kw) {
    const url = `https://www.saramin.co.kr/zf_user/search/recruit?searchword=${encodeURIComponent(kw)}&exp_cd=1&recruitSort=reg_dt&recruitPageCount=40`;
    const html = await getText(url);
    const out = [];
    for (const block of html.split('<div class="item_recruit"').slice(1)) {
      const id = block.match(/^\s*value="(\d+)"/)?.[1];
      const title = attr(block.match(/class="job_tit"[\s\S]*?<a[^>]*title="([^"]+)"/)?.[1]);
      const company = text(block.match(/class="corp_name"[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/)?.[1]);
      if (!id || !title || !company) continue;
      const cond = [...(block.match(/class="job_condition"[\s\S]*?<\/div>/)?.[0] ?? "").matchAll(/<span[^>]*>([\s\S]*?)<\/span>/g)].map((m) => text(m[1]));
      const sector = text(block.match(/class="job_sector"[^>]*>([\s\S]*?)<\/div>/)?.[1]).replace(/(등록일|수정일)\s*[\d/]+/, "").trim();
      const date = text(block.match(/class="job_date"[\s\S]*?class="date"[^>]*>([\s\S]*?)<\/span>/)?.[1]);
      out.push({
        url: `https://www.saramin.co.kr/zf_user/jobs/view?rec_idx=${id}`,
        title,
        company: cleanCompany(company),
        location: cond[0] ?? "",
        tags: sector,
        career: cond[1] ?? "",
        deadline: mdDeadline(date),
        description: [cond.join(" · "), sector].filter(Boolean).join("\n"),
      });
    }
    return out;
  },

  /** 잡코리아: search page (신입 filter careerType=1), newest first; title and company come from the posting links. */
  async jobkorea(kw) {
    const url = `https://www.jobkorea.co.kr/Search/?stext=${encodeURIComponent(kw)}&careerType=1&tabType=recruit&Ord=RegDtDesc`;
    const html = await getText(url);
    const byId = new Map();
    for (const m of html.matchAll(/<a[^>]+href="(?:https:\/\/www\.jobkorea\.co\.kr)?\/Recruit\/GI_Read\/(\d+)[^"]*"[^>]*>([\s\S]*?)<\/a>/g)) {
      const t = text(m[2]);
      if (!t) continue;
      if (!byId.has(m[1])) byId.set(m[1], []);
      byId.get(m[1]).push(t);
    }
    return [...byId.entries()]
      .filter(([, t]) => t.length >= 2)
      .map(([id, t]) => ({
        url: `https://www.jobkorea.co.kr/Recruit/GI_Read/${id}`,
        title: t[0],
        company: cleanCompany(t[1]),
        location: "",
        tags: "",
        career: "신입",
        deadline: undefined,
        description: "",
      }));
  },

  /** 원티드: the site's own search API (JSON). years=0 asks for 신입-friendly positions. */
  async wanted(kw) {
    const url = `https://www.wanted.co.kr/api/chaos/search/v1/position?query=${encodeURIComponent(kw)}&limit=30&offset=0&years=0`;
    const j = JSON.parse(await getText(url, "application/json"));
    return (j.data ?? [])
      .filter((p) => (p.annual_from ?? 0) <= MAX_YEARS)
      .map((p) => ({
        url: `https://www.wanted.co.kr/wd/${p.id}`,
        title: String(p.position ?? "").trim(),
        company: cleanCompany(p.company?.name ?? ""),
        location: "",
        tags: "",
        career: `${p.annual_from ?? 0}-${p.annual_to ?? ""}년`,
        deadline: undefined,
        description: p.employment_type === "regular" ? "정규직" : "",
      }));
  },

  /** 점핏: the site's own position API (JSON), newest first. */
  async jumpit(kw) {
    const url = `https://jumpit-api.saramin.co.kr/api/positions?keyword=${encodeURIComponent(kw)}&sort=reg_dt&page=1`;
    const j = JSON.parse(await getText(url, "application/json"));
    return (j.result?.positions ?? [])
      .filter((p) => p.newcomer || (p.minCareer ?? 0) <= MAX_YEARS)
      .map((p) => ({
        url: `https://jumpit.saramin.co.kr/position/${p.id}`,
        title: String(p.title ?? "").trim(),
        company: cleanCompany(p.companyName ?? ""),
        location: (p.locations ?? []).join(", "),
        tags: [p.jobCategory, ...(p.techStacks ?? [])].filter(Boolean).join(", "),
        career: p.newcomer ? "신입" : `경력 ${p.minCareer ?? 0}-${p.maxCareer ?? ""}년`,
        deadline: !p.alwaysOpen && p.closedAt ? String(p.closedAt).slice(0, 10) : undefined,
        description: [p.jobCategory, (p.techStacks ?? []).join(", ")].filter(Boolean).join("\n"),
      }));
  },
};

/** Open one new posting and read its full text, requirements, location and deadline. */
const DETAILS = {
  async saramin(job) {
    const id = job.url.match(/rec_idx=(\d+)/)?.[1];
    const html = await getText(`https://www.saramin.co.kr/zf_user/jobs/relay/view-detail?rec_idx=${id}&rec_seq=0`);
    return { text: htmlToText(html.replace(/<(style|script)[\s\S]*?<\/\1>/g, "")) };
  },
  async jobkorea(job) {
    const id = job.url.match(/GI_Read\/(\d+)/)?.[1];
    const page = await getText(job.url);
    const ld = page.match(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/);
    let info = {};
    try {
      info = ld ? JSON.parse(ld[1]) : {};
    } catch {}
    let body = "";
    try {
      body = htmlToText((await getText(`https://www.jobkorea.co.kr/Recruit/GI_Read_Comt_Ifrm?Gno=${id}`)).replace(/<(style|script)[\s\S]*?<\/\1>/g, ""));
    } catch {}
    const facts = [info.experienceRequirements && `경력: ${info.experienceRequirements}`, info.educationRequirements && `학력: ${info.educationRequirements}`, info.employmentType && `고용형태: ${info.employmentType}`, info.description].filter(Boolean).join("\n");
    return {
      text: [facts, body].filter(Boolean).join("\n\n"),
      location: info.jobLocation?.address?.streetAddress,
      deadline: typeof info.validThrough === "string" ? info.validThrough.slice(0, 10) : undefined,
    };
  },
  async jumpit(job) {
    const id = job.url.match(/position\/(\d+)/)?.[1];
    const r = JSON.parse(await getText(`https://jumpit-api.saramin.co.kr/api/position/${id}`, "application/json")).result ?? {};
    const sec = (h, v) => (v ? `[${h}]\n${String(v).replace(/\r/g, "").trim()}` : "");
    return {
      text: [sec("주요업무", r.responsibility), sec("자격요건", r.qualifications), sec("우대사항", r.preferredRequirements), sec("회사소개", r.serviceInfo), sec("근무조건·전형", r.recruitProcess), sec("복지", r.welfares)].filter(Boolean).join("\n\n"),
      requirements: bullets(r.qualifications),
      location: r.location,
    };
  },
  async wanted(job) {
    const id = job.url.match(/wd\/(\d+)/)?.[1];
    const r = JSON.parse(await getText(`https://www.wanted.co.kr/api/v4/jobs/${id}`, "application/json")).job ?? {};
    const d = r.detail ?? {};
    return {
      text: [d.intro, d.main_tasks && `[주요업무]\n${d.main_tasks}`, d.requirements && `[자격요건]\n${d.requirements}`, d.preferred_points && `[우대사항]\n${d.preferred_points}`].filter(Boolean).join("\n\n"),
      requirements: bullets(d.requirements),
      location: r.address?.full_location,
      deadline: r.due_time ?? undefined,
    };
  },
};

const seen = new Set();
const jobs = [];
for (const [site, on] of Object.entries(process.env.SIZE_TEST ? {} : cfg.sites)) {
  if (!on || !SITES[site]) continue;
  let kept = 0;
  let found = 0;
  // everyone's keywords, then big companies by name (their 공채 is posted here even when their own site
  // loads jobs with JavaScript and cannot be read)
  for (const { kw, company } of [...KEYWORDS.map((kw) => ({ kw, company: false })), ...BIG.map((kw) => ({ kw, company: true }))]) {
    try {
      const list = await SITES[site](kw);
      found += list.length;
      for (const p of list) {
        if (!p.url || !p.title || !p.company || seen.has(p.url)) continue;
        // keep it if the search word itself is in the title/tags (some sites also match company blurbs), or it is clearly a tech role
        const hay = `${p.title} ${p.tags}`;
        const norm = (x) => x.toLowerCase().replace(/\s+/g, "");
        // a company search keeps only that company's own tech postings (not agencies that mention it)
        const ok = company ? norm(cleanCompany(p.company)).includes(norm(kw)) && inc.test(hay) : norm(hay).includes(norm(kw)) || inc.test(hay);
        if (!ok || exc.test(p.title)) continue;
        seen.add(p.url);
        kept++;
        jobs.push({
          url: p.url,
          source: site,
          company: p.company,
          title: p.title,
          location: p.location || null,
          region: "KR",
          deadline: p.deadline,
          description: [p.career && `경력: ${p.career}`, p.description, `검색어: ${kw}`].filter(Boolean).join("\n"),
        });
      }
    } catch (e) {
      console.log(`✗ ${site} "${kw}": ${e.message}`);
    }
    await sleep(1500);
  }
  console.log(`✓ ${site.padEnd(9)} ${String(kept).padStart(3)} kept / ${found} found`);
}

// open postings whose full text the tracker does not have yet (new ones, then older ones never read)
jobs.sort((a, b) => Number(NEEDS_TEXT.has(a.url)) - Number(NEEDS_TEXT.has(b.url)));
let opened = 0;
for (const j of jobs) {
  if (KNOWN.has(j.url) || opened >= MAX_DETAILS || !DETAILS[j.source]) continue;
  opened++;
  try {
    const d = await DETAILS[j.source](j);
    if (d.text) j.description = `${d.text.slice(0, 15000)}\n\n${j.description}`;
    const reqs = d.requirements?.length ? d.requirements : extractRequirements(d.text ?? "");
    if (reqs.length) j.requirements = reqs.slice(0, 12);
    if (d.location && !j.location) j.location = d.location;
    if (d.deadline && /^\d{4}-\d{2}-\d{2}$/.test(d.deadline) && !j.deadline) j.deadline = d.deadline;
  } catch (e) {
    console.log(`✗ detail ${j.url}: ${e.message}`);
  }
  await sleep(1000);
}
console.log(`opened ${opened} new postings for their full text`);

// 기업형태 (대기업 / 중견기업 / 중소기업, 코스피, 1000대기업 …) from 사람인 기업정보, for 한국: 중견 이상만.
// Size belongs to the company, not the posting, so it covers that company's postings from every site.
// SIZE_TEST="카카오,와이톤" checks the lookup alone.
const sizeNames = process.env.SIZE_TEST ? process.env.SIZE_TEST.split(",") : [...NEED_SIZE].sort(() => Math.random() - 0.5);
const sizes = [];
for (const name of sizeNames.slice(0, MAX_SIZES)) {
  try {
    const size = await saraminSize(name);
    if (size) sizes.push({ name, size });
  } catch (e) {
    console.log(`✗ size ${name}: ${e.message}`);
  }
  await sleep(800);
}
console.log(`company size: ${sizes.length} of ${Math.min(sizeNames.length, MAX_SIZES)} found`);
if (process.env.SIZE_TEST) {
  console.log(sizes);
  process.exit(0);
}

console.log(`\n${jobs.length} jobs from Korean job sites`);
if (DRY) {
  console.log(JSON.stringify(jobs.slice(0, 5), null, 2));
  process.exit(0);
}
if (!SITE_URL || !SECRET) {
  console.error("SITE_URL and INGEST_SECRET must be set");
  process.exit(1);
}

// search results are not full boards, so nothing is closed from here
for (let i = 0; i < jobs.length; i += 100) {
  const res = await fetch(`${SITE_URL}/api/ingest`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${SECRET}` },
    body: JSON.stringify({ jobs: jobs.slice(i, i + 100) }),
  });
  const out = await res.text();
  console.log(`ingest ${i}-${i + 100}: ${res.status} ${out.slice(0, 300)}`);
  if (!res.ok) process.exitCode = 1;
}
if (sizes.length) {
  const res = await fetch(`${SITE_URL}/api/ingest`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${SECRET}` },
    body: JSON.stringify({ companies: sizes }),
  });
  console.log(`ingest sizes: ${res.status} ${(await res.text()).slice(0, 200)}`);
}

/* ---------- helpers ---------- */

/** "1000대기업, 대기업, 코스닥" for a company, from the matching 사람인 기업정보 page; "" when not found. */
async function saraminSize(name) {
  const key = (x) => x.toLowerCase().replace(/\(주\)|㈜|주식회사|\(유\)|유한회사|\s+/g, "");
  const want = key(cleanCompany(name));
  if (!want) return "";
  const html = await getText(`https://www.saramin.co.kr/zf_user/search/company?searchword=${encodeURIComponent(cleanCompany(name))}`);
  // only an exact name match: a search for "카카오" also lists 카카오뱅크, 카카오페이 …
  let csn = "";
  for (const m of html.matchAll(/class="corp_name"><a href="\/zf_user\/company-info\/view\?csn=([^"&]+)"[^>]*title="([^"]*)"/g)) {
    if (key(decode(m[2])) === want) {
      csn = m[1];
      break;
    }
  }
  if (!csn) return "";
  await sleep(500);
  const page = await getText(`https://www.saramin.co.kr/zf_user/company-info/view?csn=${csn}`);
  const line = page.match(/기업형태:\s*([^<\n]+)/)?.[1] ?? page.match(/기업형태 : ([^"]+?), 업종/)?.[1] ?? "";
  return line
    .split(",")
    .map((x) => x.trim())
    .filter((x) => x && !/외부감사|주식회사|유한회사|병역특례|수출입|투자기업|^기타$|법인$/.test(x))
    .join(", ")
    .slice(0, 40);
}

/** Union of everyone's 설정 키워드, most shared first; falls back to config keywords. */
async function loadKeywords() {
  const fallback = cfg.keywords ?? [];
  if (!SITE_URL || !SECRET) return fallback.slice(0, MAX_KEYWORDS);
  try {
    const res = await fetch(`${SITE_URL}/api/profiles`, { headers: { authorization: `Bearer ${SECRET}` } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const { profiles = [], known_urls = [], needs_text = [], companies_need_size = [] } = await res.json();
    NEEDS_TEXT = new Set(needs_text);
    NEED_SIZE = companies_need_size;
    KNOWN = new Set(known_urls.filter((u) => !NEEDS_TEXT.has(u)));
    // take one word from each person in turn, in the order they wrote them, so one long list
    // cannot use up every slot (words several people share are picked once)
    const lists = profiles
      .map((p) => [...new Set((p.keywords ?? []).map((x) => String(x).trim().toLowerCase()).filter((x) => x.length >= 2))])
      .filter((l) => l.length);
    const words = [];
    for (let i = 0; words.length < MAX_KEYWORDS && lists.some((l) => i < l.length); i++) {
      for (const l of lists) {
        if (i < l.length && !words.includes(l[i]) && words.length < MAX_KEYWORDS) words.push(l[i]);
      }
    }
    console.log(`keywords (${lists.length} people): ${words.join(", ")}`);
    return words.length ? words : fallback.slice(0, MAX_KEYWORDS);
  } catch (e) {
    console.log(`profiles not readable (${e.message}); using config keywords`);
    return fallback.slice(0, MAX_KEYWORDS);
  }
}

async function getText(url, accept = "text/html") {
  const res = await fetch(url, { headers: { "user-agent": UA, accept, "accept-language": "ko-KR,ko;q=0.9" } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

function htmlToText(html) {
  return decode(
    html
      .replace(/<\s*(br|\/p|\/div|\/h\d|\/li|\/tr)\s*\/?>/gi, "\n")
      .replace(/<li[^>]*>/gi, "\n- ")
      .replace(/<[^>]+>/g, ""),
  )
    .replace(/[ \t]+/g, " ")
    .replace(/^\s*-\s*$/gm, "")
    .replace(/\n\s*\n\s*\n+/g, "\n\n")
    .trim();
}

/** Lines of a bullet list ("• ...", "- ...", "1. ...") as short strings. */
function bullets(s) {
  return String(s ?? "")
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*([-•·*▪◦ㆍ]|\d+[.)])\s*/, "").trim())
    .filter((l) => l.length > 2 && l.length < 200)
    .slice(0, 12);
}

/** Bullets under a 자격요건 / 지원자격 / qualifications heading, until the next heading. */
function extractRequirements(text) {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const out = [];
  let on = false;
  for (const l of lines) {
    const head = l.length < 40 && !/^[-•·*▪ㆍ]/.test(l);
    if (head && /(자격\s*요건|지원\s*자격|필수\s*(요건|사항)|requirements|qualifications)/i.test(l)) { on = true; continue; }
    if (head && on && /(우대|주요\s*업무|담당\s*업무|근무|복지|혜택|전형|절차|기타|preferred|benefit)/i.test(l)) break;
    if (on) out.push(l.replace(/^[-•·*▪◦ㆍ]\s*/, ""));
    if (out.length >= 12) break;
  }
  return out.filter((l) => l.length > 2 && l.length < 200);
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function decode(s) {
  return s
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&");
}

function text(html) {
  return html ? decode(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim() : "";
}

function attr(s) {
  return s ? decode(s).trim() : "";
}

function cleanCompany(s) {
  return s.replace(/^\(주\)|\(주\)$|^㈜|㈜$|^주식회사\s*|\s*주식회사$/g, "").trim();
}

/** "~ 12/24(목)" → YYYY-MM-DD (next year if the month has already passed). "채용시"/"상시" → undefined. */
function mdDeadline(s) {
  const m = s?.match(/(\d{1,2})\/(\d{1,2})/);
  if (!m) return undefined;
  const now = new Date();
  const mo = Number(m[1]);
  const y = mo < now.getMonth() + 1 - 1 ? now.getFullYear() + 1 : now.getFullYear();
  return `${y}-${String(mo).padStart(2, "0")}-${String(Number(m[2])).padStart(2, "0")}`;
}
