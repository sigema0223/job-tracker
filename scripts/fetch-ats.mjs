// Daily collector for public ATS job boards (Greenhouse, Lever, Ashby, BambooHR).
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
};

const jobs = [];
const boards = [];
for (const c of cfg.companies) {
  const fetcher = FETCHERS[c.ats];
  if (!fetcher) continue;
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
    boards.push({ source: c.ats, company: c.company, urls: keep.map((j) => j.url) });
    console.log(`✓ ${c.company.padEnd(18)} ${String(keep.length).padStart(3)} kept / ${all.length} open`);
  } catch (e) {
    console.log(`✗ ${c.company.padEnd(18)} ${e.message}`);
  }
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
    body: JSON.stringify({ jobs: jobs.slice(i, i + 100), boards: last ? boards : [] }),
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
