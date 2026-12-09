import { redirect } from "next/navigation";
import { loadMe } from "@/lib/data";
import { signOut } from "@/app/actions";
import Nav from "@/components/Nav";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await loadMe();
  if (!me) redirect("/login");
  return (
    <>
      <header className="top">
        <div className="top-in">
          <span className="brand">Job Tracker</span>
          <Nav />
          <div className="me">
            <span>{me.profile?.display_name}</span>
            <form action={signOut}>
              <button className="btn" style={{ padding: "4px 10px" }}>로그아웃</button>
            </form>
          </div>
        </div>
      </header>
      <main className="page">{children}</main>
    </>
  );
}
