"use client";

import { useEffect, useState } from "react";
import { getPostingInfo } from "@/app/actions";
import type { PostingInfo } from "@/lib/extract";
import PostingPanel from "./PostingPanel";

/** ▾ on a posting in the 공고 tab: loads the posting's details only when opened. */
export function DropButton({ open, onToggle, label }: { open: boolean; onToggle: () => void; label: string }) {
  return (
    <button
      type="button"
      className="xbtn"
      aria-expanded={open}
      aria-label={`${label} 공고 내용 ${open ? "닫기" : "열기"}`}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
    >
      {open ? "▴" : "▾"}
    </button>
  );
}

const cache = new Map<string, PostingInfo>();

export function PostingDetails({ jobId }: { jobId: string }) {
  const [p, setP] = useState<PostingInfo | null>(cache.get(jobId) ?? null);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (cache.has(jobId)) return;
    let alive = true;
    getPostingInfo(jobId)
      .then((r) => {
        if (!alive) return;
        if (r) {
          cache.set(jobId, r);
          setP(r);
        } else setErr("공고를 찾지 못했어요.");
      })
      .catch(() => alive && setErr("불러오지 못했어요. 다시 열어 보세요."));
    return () => {
      alive = false;
    };
  }, [jobId]);
  if (err) return <p className="dim" style={{ margin: 0 }}>{err}</p>;
  if (!p) return <p className="dim" style={{ margin: 0 }}>불러오는 중…</p>;
  return (
    <div className="jdetail one">
      <PostingPanel p={p} />
    </div>
  );
}
