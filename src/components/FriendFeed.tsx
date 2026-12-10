import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { PUBLIC_PROFILE_COLS, type PublicProfile } from "@/lib/constants";
import { NameTag } from "@/components/Pixel";
import Reactions from "@/components/Reactions";

// 친구 소식: who applied where and how far they got, newest first, a page at a time (shown on 랭킹).

const PER_PAGE = 10;

type Activity = { id: number; user_id: string; job_id: string | null; kind: string; company: string; detail: string; created_at: string };

function sentence(a: Activity) {
  const c = a.company || "어딘가";
  switch (a.kind) {
    case "applied":
      return `${c} 지원`;
    case "invited":
      return `${c} 서류 통과${a.detail ? ` · 다음은 ${a.detail}` : ""}`;
    case "interview":
      return `${c} ${a.detail || "면접"} 일정 잡힘`;
    case "passed":
      return `${c} ${a.detail || "전형"} 통과!`;
    case "offer":
      return `${c} 오퍼 받음!`;
    case "rejected":
      return `${c} 불합격… 다음 거 가자`;
    case "graduated":
      return `${c}(으)로 성불했어요`;
    default:
      return c;
  }
}

const TONE: Record<string, string> = { offer: "good", graduated: "good", passed: "good", invited: "good", rejected: "bad" };

function ago(iso: string) {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "방금";
  if (m < 60) return `${m}분 전`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}시간 전`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d}일 전`;
  return iso.slice(0, 10);
}

export default async function FriendFeed({ supabase, meId, page, href }: { supabase: SupabaseClient; meId: string; page: number; href: (page: number) => string }) {
  const from = (page - 1) * PER_PAGE;
  const { data: rows, count } = await supabase
    .from("activities")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, from + PER_PAGE - 1);
  const acts = (rows ?? []) as Activity[];
  const pages = Math.max(1, Math.ceil((count ?? 0) / PER_PAGE));

  const ids = acts.map((a) => a.id);
  const [{ data: reacts }, { data: people }] = await Promise.all([
    ids.length ? supabase.from("reactions").select("activity_id,user_id,kind").in("activity_id", ids) : Promise.resolve({ data: [] as { activity_id: number; user_id: string; kind: string }[] }),
    supabase.from("profiles").select(PUBLIC_PROFILE_COLS),
  ]);
  const ppl = new Map(((people ?? []) as PublicProfile[]).map((p) => [p.id, p]));

  return (
    <>
      {acts.length ? (
        <ol className="feed">
          {acts.map((a) => {
            const p = ppl.get(a.user_id);
            const rs = (reacts ?? []).filter((r) => r.activity_id === a.id);
            const names = (k: string) => rs.filter((r) => r.kind === k).map((r) => ppl.get(r.user_id)?.display_name ?? "?");
            return (
              <li key={a.id} className={`post ${TONE[a.kind] ?? ""}`}>
                <div className="post-head">
                  {p ? (
                    <NameTag id={p.id} name={p.display_name} avatar={p.avatar} titleId={p.title_id} graduated={!!p.graduated_at} size={34} me={p.id === meId} />
                  ) : (
                    <span className="dim">떠난 친구</span>
                  )}
                  <span className="dim num" style={{ marginLeft: "auto", fontSize: 13 }}>{ago(a.created_at)}</span>
                </div>
                <p className="post-text">{a.job_id ? <Link href={`/jobs/${a.job_id}`}>{sentence(a)}</Link> : sentence(a)}</p>
                <Reactions
                  activityId={a.id}
                  counts={{ like: names("like"), sad: names("sad"), fire: names("fire") }}
                  mine={rs.filter((r) => r.user_id === meId).map((r) => r.kind)}
                />
              </li>
            );
          })}
        </ol>
      ) : (
        <div className="card dim" style={{ textAlign: "center", padding: 40 }}>
          아직 소식이 없어요. 지원 상태를 바꾸거나 전형 단계를 추가하면 여기에 떠요.
        </div>
      )}
      <PageLinks page={page} pages={pages} href={href} />
    </>
  );
}

/** 1 2 3 … page links that keep the rest of the URL (server-rendered, so only one page is ever loaded). */
export function PageLinks({ page, pages, href }: { page: number; pages: number; href: (page: number) => string }) {
  if (pages <= 1) return null;
  return (
    <nav className="pager" aria-label="페이지">
      <Link aria-disabled={page <= 1} href={href(Math.max(1, page - 1))} className="btn" scroll={false}>‹ 이전</Link>
      {Array.from({ length: pages }, (_, i) => i + 1)
        .filter((n) => n === 1 || n === pages || Math.abs(n - page) <= 2)
        .map((n, i, arr) => (
          <span key={n} style={{ display: "contents" }}>
            {i > 0 && n - arr[i - 1] > 1 && <span className="dim">…</span>}
            <Link href={href(n)} className={`btn ${n === page ? "primary" : ""}`} aria-current={n === page ? "page" : undefined} scroll={false}>
              {n}
            </Link>
          </span>
        ))}
      <Link aria-disabled={page >= pages} href={href(Math.min(pages, page + 1))} className="btn" scroll={false}>다음 ›</Link>
    </nav>
  );
}
