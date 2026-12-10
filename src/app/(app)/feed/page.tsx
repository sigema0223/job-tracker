import { redirect } from "next/navigation";

// 친구 현황 moved into 랭킹 (under 명예의 전당); old links land there.
export default function FeedPage() {
  redirect("/compare#feed");
}
