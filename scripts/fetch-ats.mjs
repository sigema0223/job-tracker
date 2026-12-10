// Daily collector for public ATS job boards (Greenhouse, Lever, Ashby, BambooHR, SmartRecruiters, Workable; Workday off, see below).
// Run by .github/workflows/collect.yml, or locally:
//   SITE_URL=https://your-site.vercel.app INGEST_SECRET=... node scripts/fetch-ats.mjs
//   DRY_RUN=1 node scripts/fetch-ats.mjs     (print what would be sent)

import { readFile } from "node:fs/promises";

const SITE_URL = (process.env.SITE_URL ?? "").replace(/\/$/, "");
const SECRET = process.env.INGEST_SECRET ?? "";
const DRY = !!process.env.DRY_RUN;

const cfg = JSON.parse(await readFile(new URL("../config/companies.json", import.meta.url), "utf8"));
const inc = new RegExp(cfg.filters.title_include, "i");
const exc = new RegExp(cfg.filters.title_exclude, "i");
const loc = new RegExp(cfg.filters.location_include, "i");

// headings that start / end the requirements list in a posting
const REQ_HEAD = /(requirement|qualification|what you(('|’)ll| will) (need|bring)|what we('|’)re looking for|what we are looking for|you (should|will) have|about you|you have|skills|must have|who you are|자격\s*요건|지원\s*자격|필수|우대)/i;
const OTHER_HEAD = /^(benefits|what we offer|perks|about us|about the (team|role)|compensation|salary|our|why join|혜택|복지)/i;

// Workday: search words used when a board has no UK/Korea location facet, and limits per company
const WD_SEARCH = ["graduate", "intern", "early careers", "engineer", "developer", "data", "analyst"];
const WD_MAX_PAGES = 15;
const WD_MAX_DETAILS = 60;
const WD_PAUSE_MS = 250;
const WD_BUDGET_MS = 6 * 60 * 1000; // all Workday boards together; the rest wait for tomorrow
let wdDeadline = 0;
// Workday answers 429 to every request from GitHub Actions servers, so it is off by default (WD_ON=1 turns it on,
// e.g. a manual run from a home PC). Those companies come through fetch-feeds.mjs (SimplifyJobs, Adzuna, Reed) instead.
// When on, boards are split into WD_GROUPS and one group runs each day (WD_ALL=1 runs them all);
// boards not run today keep their postings open
const WD_GROUPS = 3;
const wdBoards = process.env.WD_ON || process.env.WD_ALL ? cfg.companies.filter((c) => c.ats === "workday") : [];
const wdGroup = Math.floor(Date.now() / 86400000) % WD_GROUPS;
const wdToday = new Set(process.env.WD_ALL ? wdBoards : wdBoards.filter((_, i) => i % WD_GROUPS === wdGroup));
const WD_COUNTRY = /^(united kingdom|uk|great britain|england|korea|south korea|korea, republic of|republic of korea)$/i;
const WD_PLACE = /london|united kingdom|\buk\b|england|cambridge|oxford|edinburgh|manchester|seoul|korea|서울/i;

const FETCHERS = {
  async greenhouse(slug) {
    const r = await get(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=true`);
    return (r.jobs ?? []).map((j) => ({
      url: j.absolute_url,
      title: j.title,
      location: j.location?.name ?? "",
      text: htmlToText(unescapeHtml(j.content ?? "")),
      posted_at: (j.first_published ?? j.updated_at ?? "").slice(0, 10),
    }));
  },
  async lever(slug) {
    const r = await get(`https://api.lever.co/v0/postings/${slug}?mode=json`);
    return (Array.isArray(r) ? r : []).map((j) => ({
      url: j.hostedUrl,
      title: j.text,
      location: [j.categories?.location, ...(j.categories?.allLocations ?? [])].filter(Boolean).join(" / "),
      text: [j.descriptionPlain ?? "", ...(j.lists ?? []).map((l) => `${l.text}\n${htmlToText(l.content ?? "")}`), j.additionalPlain ?? ""].join("\n\n"),
      posted_at: j.createdAt ? new Date(j.createdAt).toISOString().slice(0, 10) : "",
    }));
  },
  async ashby(slug) {
    const r = await get(`https://api.ashbyhq.com/posting-api/job-board/${slug}?includeCompensation=true`);
    return (r.jobs ?? [])
      .filter((j) => j.isListed !== false)
      .map((j) => ({
        url: j.jobUrl,
        title: j.title,
        location: [j.location, ...(j.secondaryLocations ?? []).map((s) => s.location)].filter(Boolean).join(" / "),
        text: j.descriptionPlain ?? htmlToText(j.descriptionHtml ?? ""),
        posted_at: (j.publishedAt ?? "").slice(0, 10),
      }));
  },
  // the list has no description, so only postings that pass the filters are opened for their text
  async bamboohr(slug) {
    const r = await get(`https://${slug}.bamboohr.com/careers/list`);
    const out = [];
    for (const j of r.result ?? []) {
      const l = j.location ?? {}, a = j.atsLocation ?? {};
      const location = [l.city, l.state, a.city, a.state, a.country, j.isRemote ? "Remote" : ""].filter(Boolean).join(", ") || j.jobOpeningName;
      const row = { url: `https://${slug}.bamboohr.com/careers/${j.id}`, title: j.jobOpeningName ?? "", location, text: "", posted_at: "" };
      if (inc.test(row.title) && !exc.test(row.title) && loc.test(row.location)) {
        const d = (await get(`https://${slug}.bamboohr.com/careers/${j.id}/detail`).catch(() => null))?.result?.jobOpening;
        if (d) {
          row.text = htmlToText(d.description ?? "");
          row.posted_at = (d.datePosted ?? "").slice(0, 10);
          if (d.location?.addressCountry) row.location = [row.location, d.location.addressCountry].join(", ");
        }
      }
      out.push(row);
    }
    return out;
  },
  // slug: the company id in jobs.smartrecruiters.com/<slug>; the list has no text, so postings that pass the filters are opened
  async smartrecruiters(slug) {
    const out = [];
    for (let offset = 0, total = 1; offset < total && offset < 1000; offset += 100) {
      const r = await get(`https://api.smartrecruiters.com/v1/companies/${slug}/postings?limit=100&offset=${offset}`);
      total = r.totalFound ?? 0;
      for (const j of r.content ?? []) {
        const l = j.location ?? {};
        const row = {
          url: `https://jobs.smartrecruiters.com/${slug}/${j.id}`,
          title: j.name ?? "",
          location: [l.fullLocation || [l.city, l.region, l.country === "gb" ? "United Kingdom" : l.country].filter(Boolean).join(", "), l.remote ? "Remote" : ""].filter(Boolean).join(" / "),
          text: "",
          posted_at: (j.releasedDate ?? "").slice(0, 10),
        };
        if (inc.test(row.title) && !exc.test(row.title) && loc.test(row.location)) {
          const d = await get(`https://api.smartrecruiters.com/v1/companies/${slug}/postings/${j.id}`).catch(() => null);
          const s = d?.jobAd?.sections ?? {};
          row.text = htmlToText([s.jobDescription, s.qualifications, s.additionalInformation].map((x) => (x?.title ? `<h3>${x.title}</h3>` : "") + (x?.text ?? "")).join("\n"));
          if (d?.postingUrl?.startsWith("https://")) row.url = d.postingUrl;
        }
        out.push(row);
      }
      if (!r.content?.length) break;
    }
    return out;
  },
  // slug: the account in apply.workable.com/<slug>
  async workable(slug) {
    const r = await get(`https://apply.workable.com/api/v1/widget/accounts/${slug}?details=true`);
    return (r.jobs ?? []).map((j) => ({
      url: j.url ?? j.shortlink,
      title: j.title ?? "",
      location: [...(j.locations ?? []).filter((l) => !l.hidden).map((l) => [l.city, l.region, l.country].filter(Boolean).join(", ")), j.telecommuting ? "Remote" : ""].filter(Boolean).join(" / ") || [j.city, j.country].filter(Boolean).join(", "),
      text: htmlToText(unescapeHtml(j.description ?? "")),
      posted_at: (j.published_on ?? "").slice(0, 10),
    }));
  },
  // slug: "<tenant>.wd<N>/<site>", e.g. "nvidia.wd5/NVIDIAExternalCareerSite" (from <tenant>.wd<N>.myworkdayjobs.com/<site>).
  // Boards hold thousands of jobs, so the UK/Korea location facet is applied first (falling back to search words),
  // and only postings whose title passes the filters are opened for their locations and text.
  // A list cut short by the page/detail limits is marked partial so the board does not close the postings it missed.
  async workday(slug) {
    wdDeadline ||= Date.now() + WD_BUDGET_MS;
    const [host, site] = slug.split("/");
    const tenant = host.split(".")[0];
    const base = `https://${host}.myworkdayjobs.com/wday/cxs/${tenant}/${site}`;
    const search = (body) => wd(`${base}/jobs`, { appliedFacets: {}, limit: 20, offset: 0, searchText: "", ...body });

    const first = await search({ limit: 1 });
    const facets = workdayFacets(first.facets ?? []);
    const seen = new Map();
    let partial = false;
    for (const searchText of facets ? [""] : WD_SEARCH) {
      for (let offset = 0, total = 1; offset < total && offset < WD_MAX_PAGES * 20; offset += 20) {
        const r = await search({ appliedFacets: facets ?? {}, offset, searchText });
        total = r.total ?? 0;
        if (total > WD_MAX_PAGES * 20) partial = true;
        for (const p of r.jobPostings ?? []) if (p.externalPath) seen.set(p.externalPath, p);
        if (!r.jobPostings?.length) break;
      }
    }

    const out = [];
    let opened = 0;
    for (const [path, p] of seen) {
      const row = { url: `https://${host}.myworkdayjobs.com/${site}${path}`, title: p.title ?? "", location: p.locationsText ?? "", text: "", posted_at: "" };
      const maybeHere = loc.test(row.location) || /^\d+ locations?$/i.test(row.location);
      if (inc.test(row.title) && !exc.test(row.title) && maybeHere) {
        if (++opened > WD_MAX_DETAILS) { partial = true; out.push(row); continue; }
        const d = (await wd(`${base}${path}`).catch((e) => { if (/^skipped:/.test(e.message)) throw e; return null; }))?.jobPostingInfo;
        if (d) {
          row.location = [d.location, ...(d.additionalLocations ?? []), d.country?.descriptor].filter(Boolean).join(" / ");
          row.text = htmlToText(unescapeHtml(d.jobDescription ?? ""));
          row.posted_at = d.startDate ?? "";
        }
      }
      out.push(row);
    }
    out.partial = partial;
    return out;
  },
};

const jobs = [];
const boards = [];
// a company can have several boards (e.g. intern + grad): they are sent as one list, and not at all if any of them failed
const noClose = new Set();
const boardKey = (c) => `${c.ats}|${c.company}`;
for (const c of cfg.companies) {
  const fetcher = FETCHERS[c.ats];
  if (!fetcher) continue;
  if (c.ats === "workday" && !wdToday.has(c)) continue;
  try {
    const all = await fetcher(c.slug);
    const keep = all.filter((j) => j.url?.startsWith("https://") && inc.test(j.title) && !exc.test(j.title) && loc.test(j.location));
    for (const j of keep) {
      jobs.push({
        url: j.url,
        source: c.ats,
        company: c.company,
        title: j.title.trim(),
        location: j.location,
        description: j.text.slice(0, 20000),
        requirements: extractRequirements(j.text),
        posted_at: /^\d{4}-\d{2}-\d{2}$/.test(j.posted_at) ? j.posted_at : undefined,
      });
    }
    const prev = boards.find((b) => boardKey({ ats: b.source, company: b.company }) === boardKey(c));
    if (all.partial) noClose.add(boardKey(c));
    if (prev) prev.urls.push(...keep.map((j) => j.url));
    else boards.push({ source: c.ats, company: c.company, urls: keep.map((j) => j.url) });
    console.log(`✓ ${c.company.padEnd(18)} ${String(keep.length).padStart(3)} kept / ${all.length} open${all.partial ? " (partial)" : ""}`);
  } catch (e) {
    noClose.add(boardKey(c));
    console.log(`✗ ${c.company.padEnd(18)} ${e.message}`);
  }
}
const closeable = boards.filter((b) => !noClose.has(boardKey({ ats: b.source, company: b.company })));
// Workday off: its old postings are closed (nobody checks them any more); the feeds bring those roles back with live links
if (!wdBoards.length) {
  for (const c of cfg.companies) if (c.ats === "workday") closeable.push({ source: "workday", company: c.company, urls: [] });
}

console.log(`\n${jobs.length} jobs from ${boards.length} boards`);
if (DRY) {
  console.log(JSON.stringify(jobs.slice(0, 3), null, 2));
  process.exit(0);
}
if (!SITE_URL || !SECRET) {
  console.error("SITE_URL and INGEST_SECRET must be set");
  process.exit(1);
}

// send in batches; boards go with the last batch so closing happens after all upserts
for (let i = 0; i < Math.max(jobs.length, 1); i += 100) {
  const last = i + 100 >= jobs.length;
  const res = await fetch(`${SITE_URL}/api/ingest`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${SECRET}` },
    body: JSON.stringify({ jobs: jobs.slice(i, i + 100), boards: last ? closeable : [] }),
  });
  const out = await res.text();
  console.log(`ingest ${i}-${i + 100}: ${res.status} ${out.slice(0, 300)}`);
  if (!res.ok) process.exitCode = 1;
}

/* ---------- helpers ---------- */

async function get(url) {
  const res = await fetch(url, { headers: { "user-agent": "personal-job-tracker/1.0" } });
  if (res.status === 404) throw new Error("not found (check slug)");
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

// Workday answers 429 when asked too fast: pause between calls, retry once, then leave the board for its next round
async function wd(url, body) {
  for (let attempt = 1; ; attempt++) {
    if (Date.now() > wdDeadline) throw new Error("skipped: Workday time limit, retried tomorrow");
    await new Promise((r) => setTimeout(r, WD_PAUSE_MS));
    const res = await fetch(url, {
      method: body ? "POST" : "GET",
      headers: { "user-agent": "personal-job-tracker/1.0", "content-type": "application/json", accept: "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 429) {
      if (attempt < 2) {
        await new Promise((r) => setTimeout(r, 3000));
        continue;
      }
      throw new Error("skipped: Workday busy (429), retried in the next round");
    }
    if (res.status === 404 || res.status === 422) throw new Error("not found (check slug)");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }
}

// Workday facets nest (locationMainGroup > locationHierarchy1 > ...). Pick the country facet for the UK and Korea,
// or failing that a location facet with UK/Korean places; null when neither exists.
function workdayFacets(facets) {
  const all = [];
  const walk = (list) => list.forEach((f) => {
    const values = f.values ?? [];
    all.push({ param: f.facetParameter, values: values.filter((v) => v.id && v.descriptor) });
    walk(values.filter((v) => v.facetParameter));
  });
  walk(facets);
  for (const re of [WD_COUNTRY, WD_PLACE]) {
    const f = all.find((x) => x.values.some((v) => re.test(v.descriptor.trim())));
    if (f) return { [f.param]: f.values.filter((v) => re.test(v.descriptor.trim())).map((v) => v.id) };
  }
  return null;
}

function unescapeHtml(s) {
  return s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
}

function htmlToText(html) {
  return html
    .replace(/<\s*(br|\/p|\/div|\/h\d|\/li)\s*\/?>/gi, "\n")
    .replace(/<li[^>]*>/gi, "\n- ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n\s*\n+/g, "\n\n")
    .trim();
}

function extractRequirements(text) {
  const lines = text.split("\n").map((l) => l.trim());
  const out = [];
  let on = false;
  for (const l of lines) {
    if (!l) continue;
    const isHeader = l.length < 80 && !/^[-•*]/.test(l);
    if (isHeader && REQ_HEAD.test(l)) { on = true; continue; }
    if (isHeader && OTHER_HEAD.test(l)) { on = false; continue; }
    if (on && /^[-•*]/.test(l)) out.push(l.replace(/^[-•*]\s*/, ""));
    if (out.length >= 12) break;
  }
  return out;
}
