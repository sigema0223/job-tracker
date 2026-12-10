// Server-side game state: everything is computed from the real records, so coins and titles can't be faked.
import "server-only";
import { createAdmin } from "@/lib/supabase/server";
import { PUBLIC_PROFILE_COLS, type Application, type Job, type PublicProfile, type Round } from "@/lib/constants";
import { personStats } from "@/lib/stats";
import { coinsOf, earnedTitles, monthRange, pointsBetween, type OfferEvent, type TitleCtx } from "@/lib/game";

export type GameData = Awaited<ReturnType<typeof loadGameData>>;

export async function loadGameData() {
  const db = createAdmin();
  const [jobs, apps, rounds, offers, people, acts, reacts] = await Promise.all([
    all<Pick<Job, "id" | "company" | "region" | "category" | "title">>((f, t) => db.from("jobs").select("id,company,region,category,title").range(f, t)),
    all<Application>((f, t) => db.from("applications").select("*").range(f, t)),
    all<Round>((f, t) => db.from("application_rounds").select("*").range(f, t)),
    all<OfferEvent>((f, t) => db.from("application_events").select("user_id,job_id,at").eq("status", "offer").range(f, t)),
    all<PublicProfile>((f, t) => db.from("profiles").select(PUBLIC_PROFILE_COLS).range(f, t)),
    all<{ id: number; user_id: string }>((f, t) => db.from("activities").select("id,user_id").range(f, t)),
    all<{ activity_id: number; user_id: string }>((f, t) => db.from("reactions").select("activity_id,user_id").range(f, t)),
  ]);
  const jobMap = new Map(jobs.map((j) => [j.id, j as Job]));
  const actOwner = new Map(acts.map((a) => [a.id, a.user_id]));
  return { jobs, jobMap, apps, rounds, offers, people, actOwner, reacts };
}

/** Winners of each finished month (ties share the win). */
export function monthWinners(d: GameData, months = 12) {
  const now = new Date();
  const out: { start: Date; winners: { id: string; pts: number }[] }[] = [];
  for (let i = 1; i <= months; i++) {
    const [from, to] = monthRange(now.getFullYear(), now.getMonth() - i);
    const scores = d.people.map((p) => ({
      id: p.id,
      pts: pointsBetween(
        d.apps.filter((a) => a.user_id === p.id),
        d.rounds.filter((r) => r.user_id === p.id),
        d.offers.filter((o) => o.user_id === p.id),
        from,
        to,
      ),
    }));
    const best = Math.max(0, ...scores.map((s) => s.pts));
    if (best > 0) out.push({ start: from, winners: scores.filter((s) => s.pts === best) });
  }
  return out;
}

export function playerState(d: GameData, userId: string, wins = monthWinners(d)) {
  const profile = d.people.find((p) => p.id === userId) ?? null;
  const s = personStats(
    d.apps.filter((a) => a.user_id === userId),
    d.rounds.filter((r) => r.user_id === userId),
    d.jobMap,
  );
  const ctx: TitleCtx = {
    s,
    reactsGiven: d.reacts.filter((r) => r.user_id === userId).length,
    reactsReceived: d.reacts.filter((r) => d.actOwner.get(r.activity_id) === userId && r.user_id !== userId).length,
    monthWins: wins.filter((m) => m.winners.some((w) => w.id === userId)).length,
    graduated: !!profile?.graduated_at,
  };
  return {
    profile,
    stats: s,
    ctx,
    coins: coinsOf(s.points, profile?.coins_spent ?? 0),
    earned: earnedTitles(ctx),
    hasOffer: d.apps.some((a) => a.user_id === userId && a.status === "offer"),
  };
}

type Page<T> = PromiseLike<{ data: T[] | null; error: unknown }>;
async function all<T>(q: (from: number, to: number) => Page<T>) {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await q(from, from + 999);
    out.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return out;
}
