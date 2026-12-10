"use client";

import { useState } from "react";

/** The company's site icon (via Google's favicon service), or its first letter on a grey tile when there is none. */
export default function CompanyLogo({ name, domain, size = 22 }: { name: string; domain: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  const letter = (name.replace(/^\(주\)|^㈜/, "").trim()[0] ?? "?").toUpperCase();
  if (!domain || failed) {
    return (
      <span className="logo letter" style={{ width: size, height: size, fontSize: Math.round(size * 0.5) }} aria-hidden>
        {letter}
      </span>
    );
  }
  return (
    // a 64px favicon from an outside host: next/image would need that host whitelisted for no gain at this size
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className="logo"
      src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  );
}
