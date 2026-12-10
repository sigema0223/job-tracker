"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { signOut } from "@/app/actions";

const LINKS = [
  { href: "/", label: "공고" },
  { href: "/me", label: "내 현황" },
  { href: "/interest", label: "관심" },
  { href: "/applications", label: "지원 목록" },
  { href: "/alerts", label: "알림" },
  { href: "/compare", label: "랭킹" },
  { href: "/shop", label: "상점" },
  { href: "/add", label: "공고 추가" },
  { href: "/settings", label: "설정" },
];

const isActive = (href: string, path: string) =>
  href === "/" ? path === "/" || path.startsWith("/jobs")
  : href === "/me" ? path === "/me" || path.startsWith("/people")
  : path.startsWith(href);

/** Top menu: a row of links on a computer; on a phone, the current page's name and a ☰ that slides the menu in. */
export default function Nav({ unread = 0 }: { unread?: number }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const here = LINKS.find((l) => isActive(l.href, path));

  // close on navigation and on Esc; keep the page behind from scrolling while it is open
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open]);

  const links = LINKS.map((l) => (
    <Link key={l.href} href={l.href} aria-current={isActive(l.href, path) ? "page" : undefined} onClick={() => setOpen(false)}>
      {l.label}
      {l.href === "/alerts" && unread > 0 && <span className="badge" aria-label={`새 알림 ${unread}개`}>{unread}</span>}
    </Link>
  ));

  return (
    <>
      <nav className="nav">{links}</nav>
      {here && <span className="nav-here">{here.label}</span>}
      <button type="button" className="menu-btn" aria-label="메뉴 열기" aria-expanded={open} onClick={() => setOpen(true)}>
        <span aria-hidden>☰</span>
        {unread > 0 && <i className="menu-dot" aria-hidden />}
      </button>
      <div className={open ? "drawer-bg open" : "drawer-bg"} onClick={() => setOpen(false)} aria-hidden />
      <aside className={open ? "drawer open" : "drawer"} inert={!open} aria-label="메뉴">
        <div className="drawer-head">
          <span className="brand">Job Tracker</span>
          <button type="button" className="menu-btn" aria-label="메뉴 닫기" onClick={() => setOpen(false)}>✕</button>
        </div>
        <nav className="drawer-nav">{links}</nav>
        <form action={signOut} className="drawer-foot">
          <button className="btn">로그아웃</button>
        </form>
      </aside>
    </>
  );
}
