import Link from "next/link";
import { loadMe } from "@/lib/data";
import { REGION_LABEL } from "@/components/bits";
import { AlertActions, MarkAllRead } from "@/components/Watch";

type Alert = { id: number; company: string; title: string; url: string; region: string; note: string; created_at: string; read_at: string | null };

export default async function AlertsPage() {
  const me = await loadMe();
  if (!me) return null;
  const { data, error } = await me.supabase
    .from("alerts")
    .select("id,company,title,url,region,note,created_at,read_at")
    .eq("user_id", me.user.id)
    .order("created_at", { ascending: false })
    .limit(200);
  const alerts = (data ?? []) as Alert[];
  const unread = alerts.filter((a) => !a.read_at).length;

  return (
    <>
      <div className="head">
        <div>
          <h1>알림</h1>
          <div className="sub">
            <Link href="/interest?tab=companies" className="link">관심 기업</Link> 공식 채용 페이지에 새로 올라온, 내 직무와 맞는 공고예요.
          </div>
        </div>
        {unread > 0 && <MarkAllRead />}
      </div>

      {error ? (
        <div className="card" style={{ padding: 24 }}>
          알림을 쓰려면 DB 테이블이 필요해요. Supabase → SQL Editor에서 <code>supabase/migrations/004_watch_alerts.sql</code> 내용을 한 번 실행해 주세요.
        </div>
      ) : alerts.length ? (
        <div className="alert-list">
          {alerts.map((a) => (
            <article key={a.id} className={`card alert ${a.read_at ? "" : "unread"}`}>
              <div className="interest-top">
                <div>
                  <span className="role">{a.company}</span>
                  <a href={a.url} target="_blank" rel="noopener noreferrer" className="co link">{a.title} ↗</a>
                </div>
                <span className="dim nowrap num" title={a.created_at}>{a.created_at.slice(0, 10)}</span>
              </div>
              <div className="tags">
                <span className="tag">{REGION_LABEL[a.region] ?? a.region}</span>
                {!a.read_at && <span className="chip strong">새 알림</span>}
                {a.note && <span className="dim">{a.note}</span>}
              </div>
              <div className="interest-foot" style={{ justifyContent: "flex-end" }}>
                <AlertActions id={a.id} />
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="card dim" style={{ textAlign: "center", padding: 40 }}>
          아직 알림이 없어요. 관심 기업 채용 페이지에 맞는 공고가 올라오면 여기에 떠요.
        </div>
      )}
    </>
  );
}
