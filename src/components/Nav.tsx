"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/", label: "공고" },
  { href: "/me", label: "내 현황" },
  { href: "/applications", label: "지원 목록" },
  { href: "/feed", label: "친구 현황" },
  { href: "/compare", label: "랭킹" },
  { href: "/shop", label: "상점" },
  { href: "/add", label: "공고 추가" },
  { href: "/settings", label: "설정" },
];

export default function Nav() {
  const path = usePathname();
  return (
    <nav className="nav">
      {LINKS.map((l) => {
        const active =
          l.href === "/" ? path === "/" || path.startsWith("/jobs")
          : l.href === "/me" ? path === "/me" || path.startsWith("/people")
          : path.startsWith(l.href);
        return (
          <Link key={l.href} href={l.href} aria-current={active ? "page" : undefined}>
            {l.label}
          </Link>
        );
      })}
    </nav>
  );
}
