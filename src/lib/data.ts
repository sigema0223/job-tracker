import { createAdmin, createClient } from "@/lib/supabase/server";
import type { Application, Company, Job, Profile, Round, Score } from "@/lib/constants";

export async function loadMe() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  // CV and keywords are not readable through the user's own session (column privileges),
  // so the server reads them with the service key, for this user only.
  const { data: profile } = await createAdmin()
    .from("profiles")
    .select("id,display_name,cv_text,keywords,avatar,graduated_at")
    .eq("id", user.id)
    .maybeSingle();
  return { supabase, user, profile: profile as (Profile & { avatar?: unknown; graduated_at?: string | null }) | null };
}

/** Everything the board, pipeline and compare views need, in one round of queries. */
export async function loadBoard() {
  const me = await loadMe();
  if (!me) throw new Error("Not signed in");
  const { supabase, user } = me;

  const [jobs, scores, apps, rounds, people, companies] = await Promise.all([
    fetchAll<Job>((from, to) =>
      supabase.from("jobs").select("id,url,source,company,title,location,region,category,deadline,posted_at,status,created_at,requirements,summary,tags,salary").order("created_at", { ascending: false }).range(from, to),
    ),
    fetchAll<Score>((from, to) => supabase.from("job_scores").select("job_id,user_id,score,reasons,gaps,scored_by").eq("user_id", user.id).range(from, to)),
    fetchAll<Application>((from, to) => supabase.from("applications").select("*").range(from, to)),
    fetchAll<Round>((from, to) => supabase.from("application_rounds").select("*").order("seq").range(from, to)),
    supabase.from("profiles").select("id,display_name"),
    fetchAll<Company>((from, to) => supabase.from("companies").select("name,one_liner,industry,size,pay_estimate,pay_source").range(from, to)),
  ]);

  const peopleList = (people.data ?? []) as Pick<Profile, "id" | "display_name">[];
  return {
    me: { id: user.id, name: me.profile?.display_name ?? "me" },
    jobs,
    myScores: new Map(scores.map((s) => [s.job_id, s])),
    apps,
    rounds,
    companies: new Map(companies.map((c) => [c.name, c])),
    people: peopleList,
  };
}

type Page<T> = PromiseLike<{ data: T[] | null; error: unknown }>;
async function fetchAll<T>(q: (from: number, to: number) => Page<T>) {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await q(from, from + 999);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}
