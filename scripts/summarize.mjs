// Fills what a person reads first on a posting: 3-line summary, tags, requirements, 입사 시작일,
// and for companies a one-liner and short profile, using the Claude API.
// Runs in .github/workflows/collect.yml after the collectors, or locally:
//   SITE_URL=... INGEST_SECRET=... ANTHROPIC_API_KEY=... node scripts/summarize.mjs
//   DRY_RUN=1 ...   (print what would be sent)
// Without ANTHROPIC_API_KEY it does nothing and exits cleanly.

const SITE_URL = (process.env.SITE_URL ?? "").replace(/\/$/, "");
const SECRET = process.env.INGEST_SECRET ?? "";
const KEY = process.env.ANTHROPIC_API_KEY ?? "";
const MODEL = process.env.CLAUDE_MODEL || "claude-haiku-5-5";
const DRY = !!process.env.DRY_RUN;

if (!KEY) {
  console.log("ANTHROPIC_API_KEY is not set: skipping summaries (add it under Settings → Secrets → Actions to turn this on)");
  process.exit(0);
}
if (!SITE_URL || !SECRET) {
  console.error("SITE_URL and INGEST_SECRET must be set");
  process.exit(1);
}

const prof = await fetch(`${SITE_URL}/api/profiles`, { headers: { authorization: `Bearer ${SECRET}` } }).then((r) => {
  if (!r.ok) throw new Error(`/api/profiles HTTP ${r.status}`);
  return r.json();
});
const jobs = prof.summary_queue ?? [];
const companies = prof.company_queue ?? [];
console.log(`${jobs.length} postings and ${companies.length} companies to fill (model ${MODEL})`);

const TAGS = ["신입 가능", "졸업예정자 가능", "경력 1-2년", "비자 스폰서", "비자 스폰서 없음", "원격", "하이브리드", "출근", "영어 필수", "한국어 필수", "정규직", "계약직", "인턴"];

/* ---------- postings, 8 per request ---------- */
const summaries = [];
for (let i = 0; i < jobs.length; i += 8) {
  const batch = jobs.slice(i, i + 8);
  const prompt = `You help job seekers read postings quickly. For each posting below, write in Korean, plain and short.
Return ONLY a JSON array, one object per posting, in the same order, with these keys:
- "url": copy it exactly
- "summary": exactly 3 strings, each under 60 characters: 1) 어느 팀/제품에서 2) 무슨 일을 하는지 3) 주로 쓰는 기술·필요한 것
- "tags": up to 5 strings, only from this list and only when the text clearly says so: ${TAGS.join(", ")}
- "salary": only if the text states pay (e.g. "£45k–55k", "연 5,000만원"), else ""
- "start_info": 입사 시작일 as the text states it (e.g. "2027년 1월", "협의"), else "공고에 명시 없음"
- "requirements": up to 8 short strings of the must-have qualifications, keeping the original language; [] if the text has none
Use only what the text says; if the text is too short to tell, write what you can and keep the rest empty.

${batch.map((j, k) => `### ${k + 1}\nurl: ${j.url}\ncompany: ${j.company}\ntitle: ${j.title}\nlocation: ${j.location ?? ""}\nrequirements: ${(j.requirements ?? []).join(" / ")}\ntext:\n${j.description || "(no text)"}`).join("\n\n")}`;
  try {
    const out = parseJsonArray(await claude(prompt, 3000));
    for (const o of out) {
      const src = batch.find((j) => j.url === o?.url);
      if (!src) continue;
      summaries.push({
        url: src.url,
        summary: Array.isArray(o.summary) ? o.summary.slice(0, 3).map((x) => String(x).slice(0, 80)) : undefined,
        tags: Array.isArray(o.tags) ? o.tags.filter((t) => TAGS.includes(t)).slice(0, 5) : undefined,
        salary: typeof o.salary === "string" && o.salary.trim() ? o.salary.trim() : undefined,
        start_info: typeof o.start_info === "string" && o.start_info.trim() ? o.start_info.trim() : undefined,
        // only fill requirements where the posting has none yet
        requirements: !src.requirements?.length && Array.isArray(o.requirements) && o.requirements.length ? o.requirements.slice(0, 8).map(String) : undefined,
      });
    }
    console.log(`✓ postings ${i + 1}-${i + batch.length}`);
  } catch (e) {
    console.log(`✗ postings ${i + 1}-${i + batch.length}: ${e.message}`);
  }
}

/* ---------- companies, 10 per request ---------- */
const cos = [];
for (let i = 0; i < companies.length; i += 10) {
  const batch = companies.slice(i, i + 10);
  const prompt = `For each company below, write a short Korean profile for job seekers (new graduates).
Use the posting text and what is publicly known about the company. If you are not sure about something, leave it out or mark it "(추정)"; never invent numbers.
Return ONLY a JSON array, one object per company, same order, keys:
- "name": copy exactly
- "one_liner": under 50 characters, what the company does
- "industry": a few words (e.g. 의료 AI, 핀테크, 반도체, 로봇)
- "size": one of 스타트업 / 중견 / 대기업·빅테크 (best guess)
- "business": under 120 characters, what they make or sell
- "overview": 1-3 sentences: size, funding or listing, what matters for a new grad; mark guesses with "(추정)"
- "listing": e.g. 코스피 상장, 코스닥 상장, 나스닥 상장, 비상장 스타트업, ○○ 자회사; "" if unknown
- "hq": city, "" if unknown

${batch.map((c, k) => `### ${k + 1}\nname: ${c.name}\nsample posting: ${c.sample_title}\n${c.sample_text}`).join("\n\n")}`;
  try {
    const out = parseJsonArray(await claude(prompt, 3000));
    for (const o of out) {
      const src = batch.find((c) => c.name === o?.name);
      if (!src) continue;
      const row = { name: src.name, profile_sources: `Claude 요약 (${MODEL})` };
      if (!src.has_one_liner) Object.assign(row, pick(o, ["one_liner", "industry", "size"]));
      if (!src.has_profile) Object.assign(row, pick(o, ["business", "overview", "listing", "hq"]));
      cos.push(row);
    }
    console.log(`✓ companies ${i + 1}-${i + batch.length}`);
  } catch (e) {
    console.log(`✗ companies ${i + 1}-${i + batch.length}: ${e.message}`);
  }
}

console.log(`\n${summaries.length} summaries, ${cos.length} company profiles`);
if (DRY) {
  console.log(JSON.stringify({ summaries: summaries.slice(0, 3), companies: cos.slice(0, 3) }, null, 2));
  process.exit(0);
}
for (let i = 0; i < Math.max(summaries.length, cos.length); i += 40) {
  const res = await fetch(`${SITE_URL}/api/ingest`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${SECRET}` },
    body: JSON.stringify({ summaries: summaries.slice(i, i + 40), companies: cos.slice(i, i + 40) }),
  });
  console.log(`ingest ${i}: ${res.status} ${(await res.text()).slice(0, 300)}`);
  if (!res.ok) process.exitCode = 1;
}

/* ---------- helpers ---------- */

async function claude(prompt, maxTokens) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": KEY, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model: MODEL, max_tokens: maxTokens, messages: [{ role: "user", content: prompt }] }),
  });
  const j = await res.json();
  if (!res.ok) throw new Error(`Claude API ${res.status}: ${JSON.stringify(j).slice(0, 200)}`);
  return (j.content ?? []).map((c) => c.text ?? "").join("");
}

function parseJsonArray(text) {
  const start = text.indexOf("[");
  const end = text.lastIndexOf("]");
  if (start < 0 || end < start) throw new Error("no JSON array in reply");
  return JSON.parse(text.slice(start, end + 1));
}

function pick(o, keys) {
  const out = {};
  for (const k of keys) if (typeof o?.[k] === "string" && o[k].trim()) out[k] = o[k].trim();
  return out;
}
