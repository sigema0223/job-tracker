import { redirect } from "next/navigation";
import { loadMe } from "@/lib/data";

export default async function MePage() {
  const me = await loadMe();
  redirect(me ? `/people/${me.user.id}` : "/login");
}
