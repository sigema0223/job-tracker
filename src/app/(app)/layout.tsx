import { redirect } from "next/navigation";
import { loadMe } from "@/lib/data";
import { signOut } from "@/app/actions";
import Nav from "@/components/Nav";
import Link from "next/link";
import { PixelAvatar } from "@/components/Pixel";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await loadMe();
  if (!me) redirect("/login");
  // unread alerts for the nav badge (0 until migration 004 has been run)
  const { count: unread } = await me.supabase
    .from("alerts")
    .select("id", { count: "exact", head: true })
    .eq("user_id", me.user.id)
    .is("read_at", null);
  return (
    <>
      <header className="top">
        <div className="top-in">
          <span className="brand">Job Tracker</span>
          <Nav unread={unread ?? 0} />
          <div className="me">
            <Link href={`/u/${me.user.id}`} className="nametag" title="내 프로필">
              <PixelAvatar avatar={me.profile?.avatar} seed={me.user.id} size={26} halo={!!me.profile?.graduated_at} />
              <span className="nt-name">{me.profile?.display_name}</span>
            </Link>
            <form action={signOut} className="me-out">
              <button className="btn" style={{ padding: "4px 10px" }}>로그아웃</button>
            </form>
          </div>
        </div>
      </header>
      <main className="page">{children}</main>
    </>
  );
}
