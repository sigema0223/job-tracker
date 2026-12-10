"use client";

import { useOptimistic, useTransition } from "react";
import { toggleReaction } from "@/app/gameActions";

const KINDS = [
  { id: "like", icon: "👍", label: "좋아요" },
  { id: "fire", icon: "🔥", label: "화이팅" },
  { id: "sad", icon: "😢", label: "슬퍼요" },
] as const;
type Kind = (typeof KINDS)[number]["id"];

export default function Reactions({ activityId, counts, mine }: { activityId: number; counts: Record<Kind, string[]>; mine: string[] }) {
  const [, start] = useTransition();
  const [state, flip] = useOptimistic({ mine, counts }, (s, k: Kind) => {
    const on = s.mine.includes(k);
    return {
      mine: on ? s.mine.filter((x) => x !== k) : [...s.mine, k],
      counts: { ...s.counts, [k]: on ? s.counts[k].slice(1) : [...s.counts[k], "나"] },
    };
  });
  return (
    <div className="reacts">
      {KINDS.map((k) => {
        const n = state.counts[k.id].length;
        const on = state.mine.includes(k.id);
        return (
          <button
            key={k.id}
            className={`react ${on ? "on" : ""}`}
            aria-pressed={on}
            title={n ? state.counts[k.id].join(", ") : k.label}
            onClick={() =>
              start(async () => {
                flip(k.id);
                await toggleReaction(activityId, k.id);
              })
            }
          >
            <span aria-hidden="true">{k.icon}</span> {k.label}
            {n > 0 && <b className="num">{n}</b>}
          </button>
        );
      })}
    </div>
  );
}
